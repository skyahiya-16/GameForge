import io
import json
import tempfile
from pathlib import Path

from django.contrib.auth.models import User
from django.contrib.staticfiles import finders
from django.contrib.staticfiles.views import serve as staticfiles_serve
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import Client, RequestFactory, TestCase, override_settings
from django.urls import reverse
from PIL import Image

from .models import Asset, GameProject, GameScene, GameScore
from .template_3d_engine import get_3d_template


class Phase1CoreAndSecurityTests(TestCase):
    def setUp(self):
        self.owner = User.objects.create_user(username="owner", password="Password123!")
        self.other_user = User.objects.create_user(username="other", password="Password123!")
        self.project = GameProject.objects.create(
            owner=self.owner,
            title="Test Sandbox",
            project_type="3d_sandbox",
            is_published=False,
        )
        self.scene = GameScene.objects.create(
            project=self.project,
            name="Scene1",
            scene_data=get_3d_template("3d_sandbox"),
        )

    def test_editor3d_serializes_valid_json_and_escapes_script_tags(self):
        self.scene.scene_data["entities"].append(
            {
                "id": "xss_test",
                "name": "</script><script>alert(1)</script>",
                "type": "primitive",
                "primitive": "box",
                "pos": [0, 1, 0],
                "rot": [0, 0, 0],
                "scale": [1, 1, 1],
                "components": [],
            }
        )
        self.scene.save()

        self.client.force_login(self.owner)
        response = self.client.get(reverse("editor3d", args=[self.scene.id]))
        self.assertEqual(response.status_code, 200)
        html = response.content.decode("utf-8")

        self.assertIn('id="scene-data" type="application/json"', html)
        self.assertNotIn("True", html)
        self.assertNotIn("<script>alert(1)</script>", html)

        start = html.index('<script id="scene-data" type="application/json">') + len(
            '<script id="scene-data" type="application/json">'
        )
        end = html.index("</script>", start)
        parsed = json.loads(html[start:end])
        self.assertTrue(parsed["ui"]["show_hud"])
        self.assertEqual(parsed["entities"][1]["type"], "player")

    def test_save_scene_requires_csrf_and_valid_json(self):
        csrf_client = Client(enforce_csrf_checks=True)
        csrf_client.force_login(self.owner)

        url = reverse("save_scene", args=[self.scene.id])
        payload = json.dumps({"entities": [], "settings": {"gravity": 9.81}})

        # Missing CSRF token must be rejected
        res_no_csrf = csrf_client.post(url, data=payload, content_type="application/json")
        self.assertEqual(res_no_csrf.status_code, 403)

        # Fetch editor page to obtain CSRF token
        editor_res = csrf_client.get(reverse("editor3d", args=[self.scene.id]))
        csrf_token = editor_res.cookies["csrftoken"].value

        # Valid CSRF token succeeds
        res_ok = csrf_client.post(
            url,
            data=payload,
            content_type="application/json",
            HTTP_X_CSRFTOKEN=csrf_token,
        )
        self.assertEqual(res_ok.status_code, 200)
        self.assertEqual(res_ok.json()["status"], "success")

        # Invalid JSON payload returns 400
        res_bad_json = csrf_client.post(
            url,
            data="{not valid json",
            content_type="application/json",
            HTTP_X_CSRFTOKEN=csrf_token,
        )
        self.assertEqual(res_bad_json.status_code, 400)

        # Non-owner cannot save
        csrf_client.force_login(self.other_user)
        other_csrf_token = csrf_client.get(reverse("create_project")).cookies["csrftoken"].value
        res_forbidden = csrf_client.post(
            url,
            data=payload,
            content_type="application/json",
            HTTP_X_CSRFTOKEN=other_csrf_token,
        )
        self.assertEqual(res_forbidden.status_code, 404)

    def test_public_playback_access_and_missing_scene_handling(self):
        play_url = reverse("play3d", args=[self.scene.id])
        public_url = reverse("play_public", args=[self.project.slug])

        # Unpublished project redirects anonymous user to login
        res_anon_private = self.client.get(play_url)
        self.assertEqual(res_anon_private.status_code, 302)
        self.assertIn("/login/", res_anon_private.url)

        # Unpublished project returns 404 for another logged-in user
        self.client.force_login(self.other_user)
        res_other_private = self.client.get(play_url)
        self.assertEqual(res_other_private.status_code, 404)
        self.client.logout()

        # Publish project -> anonymous user can access both play_public and play3d
        self.project.is_published = True
        self.project.save()

        res_public = self.client.get(public_url)
        self.assertEqual(res_public.status_code, 200)
        self.assertContains(res_public, play_url)

        res_play = self.client.get(play_url)
        self.assertEqual(res_play.status_code, 200)
        self.assertContains(res_play, 'id="scene-data"')

        # Missing scenes on a published project should not raise NoReverseMatch
        self.scene.delete()
        res_no_scene = self.client.get(public_url)
        self.assertEqual(res_no_scene.status_code, 200)
        self.assertContains(res_no_scene, "does not have any playable scenes")

    def test_asset_upload_validation_and_post_delete(self):
        self.client.force_login(self.owner)
        upload_url = reverse("upload_asset", args=[self.project.id])

        with tempfile.TemporaryDirectory() as tmp_media:
            with override_settings(MEDIA_ROOT=Path(tmp_media)):
                # Reject HTML script upload
                bad_html = SimpleUploadedFile(
                    "evil.html",
                    b"<script>alert(1)</script>",
                    content_type="text/html",
                )
                self.client.post(upload_url, {"asset_type": "model_glb", "file": bad_html})
                self.assertEqual(Asset.objects.filter(project=self.project).count(), 0)

                # Reject fake GLB without glTF magic header
                fake_glb = SimpleUploadedFile(
                    "fake.glb",
                    b"NOT_A_GLB_FILE",
                    content_type="model/gltf-binary",
                )
                self.client.post(upload_url, {"asset_type": "model_glb", "file": fake_glb})
                self.assertEqual(Asset.objects.filter(project=self.project).count(), 0)

                # Reject invalid asset_type
                valid_glb_bytes = b"glTF" + b"\x02\x00\x00\x00" + b"\x0c\x00\x00\x00"
                bad_type_glb = SimpleUploadedFile(
                    "model.glb",
                    valid_glb_bytes,
                    content_type="model/gltf-binary",
                )
                self.client.post(upload_url, {"asset_type": "executable", "file": bad_type_glb})
                self.assertEqual(Asset.objects.filter(project=self.project).count(), 0)

                # Accept valid GLB
                valid_glb = SimpleUploadedFile(
                    "ship.glb",
                    valid_glb_bytes,
                    content_type="model/gltf-binary",
                )
                self.client.post(upload_url, {"asset_type": "model_glb", "file": valid_glb})
                self.assertEqual(Asset.objects.filter(project=self.project).count(), 1)

                # Accept valid PNG texture
                img_buf = io.BytesIO()
                Image.new("RGBA", (8, 8), (0, 208, 255, 255)).save(img_buf, format="PNG")
                valid_png = SimpleUploadedFile(
                    "tex.png",
                    img_buf.getvalue(),
                    content_type="image/png",
                )
                self.client.post(upload_url, {"asset_type": "texture", "file": valid_png})
                self.assertEqual(Asset.objects.filter(project=self.project).count(), 2)

                # GET delete_asset must be rejected (405)
                asset = Asset.objects.filter(project=self.project).first()
                del_url = reverse("delete_asset", args=[asset.id])
                res_get_del = self.client.get(del_url)
                self.assertEqual(res_get_del.status_code, 405)
                self.assertEqual(Asset.objects.filter(project=self.project).count(), 2)

                # POST delete_asset succeeds
                res_post_del = self.client.post(del_url)
                self.assertEqual(res_post_del.status_code, 302)
                self.assertEqual(Asset.objects.filter(project=self.project).count(), 1)

    def test_login_register_dashboard_and_stylesheet_serving(self):
        # Login page includes base layout and style.css link
        res_login = self.client.get(reverse("login"))
        self.assertEqual(res_login.status_code, 200)
        self.assertContains(res_login, 'href="/static/css/style.css"')
        self.assertContains(res_login, 'class="card"')
        self.assertContains(res_login, 'class="btn"')

        # Register page includes base layout and style.css link
        res_register = self.client.get(reverse("register"))
        self.assertEqual(res_register.status_code, 200)
        self.assertContains(res_register, 'href="/static/css/style.css"')
        self.assertContains(res_register, 'class="card"')

        # Dashboard renders project grid and style.css when authenticated
        self.client.force_login(self.owner)
        res_dash = self.client.get(reverse("dashboard"))
        self.assertEqual(res_dash.status_code, 200)
        self.assertContains(res_dash, 'href="/static/css/style.css"')
        self.assertContains(res_dash, 'class="grid"')
        self.assertContains(res_dash, self.project.title)

        # Static stylesheet is resolvable and served with 200 OK in debug mode
        style_path = finders.find("css/style.css")
        self.assertIsNotNone(style_path)
        rf = RequestFactory()
        with override_settings(DEBUG=True):
            res_css = staticfiles_serve(rf.get("/static/css/style.css"), "css/style.css")
        self.assertEqual(res_css.status_code, 200)
        self.assertIn("text/css", res_css["Content-Type"])
        css_bytes = b"".join(res_css.streaming_content)
        self.assertIn(b".muted{color:var(--muted);}", css_bytes)

    def test_create_scene_and_editor_controls_rendering(self):
        self.client.force_login(self.owner)
        create_url = reverse("create_scene", args=[self.project.id])

        # GET must be rejected
        self.assertEqual(self.client.get(create_url).status_code, 405)

        # POST creates a new scene and redirects to editor3d
        res = self.client.post(create_url, {"name": "Level 2"})
        self.assertEqual(res.status_code, 302)
        new_scene = GameScene.objects.get(project=self.project, name="Level 2")
        self.assertRedirects(res, reverse("editor3d", args=[new_scene.id]))

        # Non-owner cannot create scene
        self.client.force_login(self.other_user)
        self.assertEqual(self.client.post(create_url, {"name": "Hack"}).status_code, 404)

        # Editor page includes world settings and gizmo mode buttons
        self.client.force_login(self.owner)
        editor_res = self.client.get(reverse("editor3d", args=[new_scene.id]))
        self.assertEqual(editor_res.status_code, 200)
        self.assertContains(editor_res, 'id="gizmoMoveBtn"')
        self.assertContains(editor_res, 'id="settingGravity"')
        self.assertContains(editor_res, 'id="hierarchySearch"')
        self.assertContains(editor_res, "assets3d/Mannequin_UAL2.glb")
        self.assertContains(editor_res, "assets3d/Mannequin_F.glb")

    def test_all_templates_include_player_and_goal(self):
        for ptype in ("3d_sandbox", "3d_fps", "3d_racing", "3d_obby"):
            tpl = get_3d_template(ptype)
            types = [e.get("type") for e in tpl["entities"]]
            comps = [c.get("type") for e in tpl["entities"] for c in e.get("components", [])]
            self.assertIn("player", types)
            self.assertIn("Goal", comps)

    def test_submit_score_and_dashboard_arcade_cabinet(self):
        self.client.force_login(self.owner)
        score_url = reverse("submit_score", args=[self.scene.id])

        # Non-owner cannot submit score on unpublished project
        self.client.force_login(self.other_user)
        self.assertEqual(
            self.client.post(
                score_url,
                data=json.dumps({"score": 120, "time_seconds": 15}),
                content_type="application/json",
            ).status_code,
            404,
        )

        # Owner submits valid score
        self.client.force_login(self.owner)
        res = self.client.post(
            score_url,
            data=json.dumps({"score": 120, "time_seconds": 15}),
            content_type="application/json",
        )
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.json()["rank"], 1)
        self.assertEqual(GameScore.objects.count(), 1)

        # Dashboard renders clean header and High Scores panel
        dash = self.client.get(reverse("dashboard"))
        self.assertEqual(dash.status_code, 200)
        self.assertContains(dash, "Your 3D Worlds")
        self.assertContains(dash, "HIGH SCORES")
        self.assertContains(dash, "120 PTS")
