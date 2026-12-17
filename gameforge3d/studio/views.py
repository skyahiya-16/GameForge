from django.shortcuts import render, redirect, get_object_or_404
from django.contrib.auth.decorators import login_required
from django.views.decorators.csrf import csrf_exempt
from django.http import JsonResponse
import json

from django.contrib.auth import authenticate, login, logout
from django.contrib.auth.models import User
from django.contrib import messages

from .models import GameProject, GameScene, Asset, PROJECT_TYPES
from .template_3d_engine import get_3d_template
import os
from django.conf import settings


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
    return render(request, "studio/dashboard.html", {"projects": projects})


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

        Asset.objects.create(
            project=project,
            name=f.name,
            file=f,
            asset_type=asset_type
        )
        messages.success(request, "Asset uploaded ✅")

    return redirect("project_detail", pk=project.id)



@login_required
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
    except:
        pass

    asset.delete()

    messages.success(request, "Asset deleted ✅")

    return redirect("project_detail", pk=project_id)



@login_required
def toggle_publish(request, project_id):
    project = get_object_or_404(GameProject, id=project_id, owner=request.user)

    project.is_published = not project.is_published
    project.save()

    if project.is_published:
        messages.success(request, "Project published ✅ Public link enabled")
    else:
        messages.success(request, "Project unpublished ✅")

    return redirect("project_detail", pk=project.id)


# -------------------------
# EDITOR
# -------------------------
@login_required
def editor3d(request, scene_id):
    scene = get_object_or_404(GameScene, id=scene_id, project__owner=request.user)
    assets = scene.project.assets.all().order_by("-id")
    
    for asset in assets:
        print(f"Asset: {asset.name} → URL: {asset.file.url}")
    
    return render(request, "studio/editor3d.html", {"scene": scene, "assets": assets})


@csrf_exempt
@login_required
def save_scene(request, scene_id):
    scene = get_object_or_404(GameScene, id=scene_id, project__owner=request.user)

    if request.method == "POST":
        try:
            payload = json.loads(request.body.decode("utf-8"))
            # safe defaults
            if "entities" not in payload:
                payload["entities"] = []
            if "settings" not in payload:
                payload["settings"] = {}

            scene.scene_data = payload
            scene.save()
            return JsonResponse({"status": "success"})
        except Exception as e:
            return JsonResponse({"status": "failed", "error": str(e)}, status=400)

    return JsonResponse({"status": "failed"}, status=400)


# -------------------------
# PLAY
# -------------------------
@login_required
def play3d(request, scene_id):
    scene = get_object_or_404(GameScene, id=scene_id, project__owner=request.user)
    return render(request, "studio/play3d.html", {"scene": scene})


def play_public(request, slug):
    project = get_object_or_404(GameProject, slug=slug, is_published=True)
    scene = project.scenes.first()
    return render(request, "studio/play_public.html", {"scene": scene, "project": project})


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
