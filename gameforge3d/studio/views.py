from django.shortcuts import render, redirect, get_object_or_404
from django.contrib.auth.decorators import login_required
from django.contrib.auth.views import redirect_to_login
from django.views.decorators.http import require_POST
from django.http import Http404, JsonResponse
import json
import os
from pathlib import Path

from django.contrib.auth import authenticate, login, logout
from django.contrib.auth.models import User
from django.contrib import messages
from PIL import Image, UnidentifiedImageError

from .models import GameProject, GameScene, Asset, GameScore, PROJECT_TYPES, ASSET_TYPES
from .template_3d_engine import get_3d_template

MAX_GLB_SIZE_BYTES = 50 * 1024 * 1024
MAX_TEXTURE_SIZE_BYTES = 10 * 1024 * 1024
ALLOWED_GLB_CONTENT_TYPES = {
    "",
    "model/gltf-binary",
    "application/octet-stream",
    "application/x-glb",
}
ALLOWED_TEXTURE_EXTENSIONS = {".png", ".jpg", ".jpeg", ".webp"}
ALLOWED_TEXTURE_CONTENT_TYPES = {
    "",
    "image/png",
    "image/jpeg",
    "image/webp",
}
ALLOWED_ASSET_TYPES = {choice[0] for choice in ASSET_TYPES}


# -------------------------
# AUTH
# -------------------------
def register_view(request):
    if request.method == "POST":
        username = request.POST.get("username")
        password = request.POST.get("password")
        confirm = request.POST.get("confirm")

        if not username or not password:
            messages.error(request, "Username and password required")
            return redirect("register")

        if password != confirm:
            messages.error(request, "Passwords do not match")
            return redirect("register")

        if User.objects.filter(username=username).exists():
            messages.error(request, "Username already exists")
            return redirect("register")

        User.objects.create_user(username=username, password=password)
        messages.success(request, "Account created successfully!")
        return redirect("login")

    return render(request, "auth/register.html")


def login_view(request):
    if request.method == "POST":
        username = request.POST.get("username")
        password = request.POST.get("password")

        user = authenticate(request, username=username, password=password)
        if user:
            login(request, user)
            return redirect("dashboard")

        messages.error(request, "Invalid Credentials")
        return redirect("login")

    return render(request, "auth/login.html")


def logout_view(request):
    logout(request)
    return redirect("login")


# -------------------------
# DASHBOARD
# -------------------------
@login_required
def dashboard(request):
    projects = GameProject.objects.filter(owner=request.user).order_by("-created_at")
    high_scores = GameScore.objects.select_related("project").order_by("-score", "time_seconds")[:5]
    return render(
        request,
        "studio/dashboard.html",
        {"projects": projects, "high_scores": high_scores},
    )


# -------------------------
# PROJECTS
# -------------------------
@login_required
def create_project(request):
    if request.method == "POST":
        title = request.POST.get("title")
        desc = request.POST.get("description", "")
        project_type = request.POST.get("project_type", "3d_sandbox")

        if not title:
            messages.error(request, "Project title required")
            return redirect("create_project")

        project = GameProject.objects.create(
            owner=request.user,
            title=title,
            description=desc,
            project_type=project_type
        )

        template = get_3d_template(project_type)

        GameScene.objects.create(
            project=project,
            name="Scene1",
            scene_data=template
        )

        messages.success(request, "Project created ✅")
        return redirect("project_detail", pk=project.id)

    return render(request, "studio/create_project.html", {"project_types": PROJECT_TYPES})


@login_required
def project_detail(request, pk):
    project = get_object_or_404(GameProject, pk=pk, owner=request.user)
    scenes = project.scenes.all().order_by("id")
    assets = project.assets.all().order_by("-id")
    return render(request, "studio/project_detail.html", {
        "project": project,
        "scenes": scenes,
        "assets": assets
    })


@login_required
def upload_asset(request, project_id):
    project = get_object_or_404(GameProject, id=project_id, owner=request.user)

    if request.method == "POST":
        f = request.FILES.get("file")
        asset_type = request.POST.get("asset_type", "model_glb")

        if not f:
            messages.error(request, "No file selected")
            return redirect("project_detail", pk=project.id)

        if asset_type not in ALLOWED_ASSET_TYPES:
            messages.error(request, "Invalid asset type.")
            return redirect("project_detail", pk=project.id)

        clean_name = os.path.basename(f.name)
        ext = Path(clean_name).suffix.lower()
        content_type = (getattr(f, "content_type", "") or "").split(";")[0].strip().lower()

        if asset_type == "model_glb":
            if ext != ".glb":
                messages.error(request, "Invalid file extension. Only .glb models are allowed.")
                return redirect("project_detail", pk=project.id)
            if f.size > MAX_GLB_SIZE_BYTES:
                messages.error(request, "3D model file exceeds the 50 MB limit.")
                return redirect("project_detail", pk=project.id)
            if content_type not in ALLOWED_GLB_CONTENT_TYPES:
                messages.error(request, "Unsupported content type for a .glb 3D model.")
                return redirect("project_detail", pk=project.id)
            header = f.read(4)
            f.seek(0)
            if header != b"glTF":
                messages.error(request, "Invalid .glb file header.")
                return redirect("project_detail", pk=project.id)

        elif asset_type == "texture":
            if ext not in ALLOWED_TEXTURE_EXTENSIONS:
                messages.error(request, "Invalid texture extension. Allowed: .png, .jpg, .jpeg, .webp.")
                return redirect("project_detail", pk=project.id)
            if f.size > MAX_TEXTURE_SIZE_BYTES:
                messages.error(request, "Texture file exceeds the 10 MB limit.")
                return redirect("project_detail", pk=project.id)
            if content_type not in ALLOWED_TEXTURE_CONTENT_TYPES:
                messages.error(request, "Unsupported content type for a texture image.")
                return redirect("project_detail", pk=project.id)
            try:
                with Image.open(f) as img:
                    img.verify()
            except (UnidentifiedImageError, OSError, ValueError):
                messages.error(request, "Uploaded file is not a valid image.")
                return redirect("project_detail", pk=project.id)
            finally:
                f.seek(0)

        Asset.objects.create(
            project=project,
            name=clean_name[:150],
            file=f,
            asset_type=asset_type
        )
        messages.success(request, "Asset uploaded ✅")

    return redirect("project_detail", pk=project.id)


@login_required
@require_POST
def delete_asset(request, asset_id):

    asset = get_object_or_404(
        Asset,
        id=asset_id,
        project__owner=request.user
    )

    project_id = asset.project.id

    # delete file
    try:
        if asset.file and os.path.isfile(asset.file.path):
            os.remove(asset.file.path)
    except OSError:
        pass

    asset.delete()

    messages.success(request, "Asset deleted ✅")

    return redirect("project_detail", pk=project_id)


@login_required
@require_POST
def toggle_publish(request, project_id):
    project = get_object_or_404(GameProject, id=project_id, owner=request.user)

    project.is_published = not project.is_published
    project.save()

    if project.is_published:
        messages.success(request, "Project published ✅ Public link enabled")
    else:
        messages.success(request, "Project unpublished ✅")

    return redirect("project_detail", pk=project.id)


@login_required
@require_POST
def create_scene(request, project_id):
    project = get_object_or_404(GameProject, id=project_id, owner=request.user)
    raw_name = (request.POST.get("name") or "").strip()
    scene_name = raw_name[:120] if raw_name else f"Scene{project.scenes.count() + 1}"
    scene = GameScene.objects.create(
        project=project,
        name=scene_name,
        scene_data=get_3d_template(project.project_type),
    )
    messages.success(request, f"Scene '{scene.name}' created")
    return redirect("editor3d", scene_id=scene.id)


# -------------------------
# EDITOR
# -------------------------
STARTER_MODELS = [
    {"label": "Animated Hero (Character)", "file": "assets3d/Character_Animated.glb", "scale": 1},
    {"label": "Mannequin UAL2 (43 Anims)", "file": "assets3d/Mannequin_UAL2.glb", "scale": 1},
    {"label": "Female Mannequin (UAL2)", "file": "assets3d/Mannequin_F.glb", "scale": 1},
    {"label": "Zombie Enemy", "file": "assets3d/Zombie.glb", "scale": 1},
    {"label": "Sports Car", "file": "assets3d/Car.glb", "scale": 0.05},
    {"label": "Motorcycle", "file": "assets3d/Motorcycle.glb", "scale": 0.05},
    {"label": "Golden Key", "file": "assets3d/Key.glb", "scale": 1},
    {"label": "Rock Prop", "file": "assets3d/Rock.glb", "scale": 1},
]


@login_required
def editor3d(request, scene_id):
    scene = get_object_or_404(GameScene, id=scene_id, project__owner=request.user)
    assets = scene.project.assets.all().order_by("-id")
    return render(
        request,
        "studio/editor3d.html",
        {"scene": scene, "assets": assets, "starter_models": STARTER_MODELS},
    )


@login_required
@require_POST
def save_scene(request, scene_id):
    scene = get_object_or_404(GameScene, id=scene_id, project__owner=request.user)

    try:
        payload = json.loads(request.body.decode("utf-8"))
        if not isinstance(payload, dict):
            return JsonResponse({"status": "failed", "error": "Scene payload must be a JSON object."}, status=400)

        entities = payload.get("entities", [])
        scene_settings = payload.get("settings", {})
        if not isinstance(entities, list) or not isinstance(scene_settings, dict):
            return JsonResponse({"status": "failed", "error": "Invalid entities or settings format."}, status=400)

        payload["entities"] = entities
        payload["settings"] = scene_settings

        scene.scene_data = payload
        scene.save()
        return JsonResponse({"status": "success"})
    except (json.JSONDecodeError, UnicodeDecodeError) as e:
        return JsonResponse({"status": "failed", "error": f"Invalid JSON: {e}"}, status=400)


# -------------------------
# PLAY
# -------------------------
def play3d(request, scene_id):
    scene = get_object_or_404(GameScene, id=scene_id)
    if not scene.project.is_published:
        if not request.user.is_authenticated:
            return redirect_to_login(request.get_full_path())
        if scene.project.owner != request.user:
            raise Http404("Scene not found")
    return render(request, "studio/play3d.html", {"scene": scene})


def play_public(request, slug):
    project = get_object_or_404(GameProject, slug=slug, is_published=True)
    scene = project.scenes.order_by("id").first()
    top_scores = project.scores.order_by("-score", "time_seconds")[:5]
    return render(request, "studio/play_public.html", {"scene": scene, "project": project, "top_scores": top_scores})


@require_POST
def submit_score(request, scene_id):
    scene = get_object_or_404(GameScene, id=scene_id)
    if not scene.project.is_published:
        if not request.user.is_authenticated or scene.project.owner != request.user:
            raise Http404("Scene not found")

    try:
        payload = json.loads(request.body.decode("utf-8"))
        if not isinstance(payload, dict):
            return JsonResponse({"status": "failed", "error": "Invalid JSON object."}, status=400)
        score_val = max(0, int(payload.get("score", 0)))
        time_val = max(0, int(payload.get("time_seconds", 0)))
    except (json.JSONDecodeError, UnicodeDecodeError, TypeError, ValueError):
        return JsonResponse({"status": "failed", "error": "Invalid score payload."}, status=400)

    if request.user.is_authenticated:
        player_name = request.user.username[:80]
    else:
        raw_name = str(payload.get("player_name") or "").strip()
        player_name = raw_name[:80] if raw_name else "Arcade Guest"

    entry = GameScore.objects.create(
        project=scene.project,
        player_name=player_name,
        score=score_val,
        time_seconds=time_val,
    )
    rank = GameScore.objects.filter(project=scene.project, score__gt=entry.score).count() + 1
    return JsonResponse({"status": "success", "rank": rank})


@login_required
def delete_project(request, pk):
    project = get_object_or_404(GameProject, pk=pk, owner=request.user)

    if request.method == "POST":
        # delete uploaded asset files
        for a in project.assets.all():
            try:
                if a.file and os.path.isfile(a.file.path):
                    os.remove(a.file.path)
            except:
                pass

        project.delete()
        messages.success(request, "Project deleted successfully ✅")
        return redirect("dashboard")

    return render(request, "studio/delete_project.html", {"project": project})
