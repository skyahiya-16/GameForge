from django.db import models
from django.contrib.auth.models import User
from django.utils.text import slugify

PROJECT_TYPES = [
    ("3d_sandbox", "3D Sandbox"),
    ("3d_fps", "3D FPS"),
    ("3d_racing", "3D Racing"),
    ("3d_obby", "3D Obby / Maze"),
]

ASSET_TYPES = [
    ("model_glb", "3D Model (.glb)"),
    ("texture", "Texture"),
]

class GameProject(models.Model):
    owner = models.ForeignKey(User, on_delete=models.CASCADE, related_name="projects")
    title = models.CharField(max_length=150)
    slug = models.SlugField(max_length=170, unique=True, blank=True)
    description = models.TextField(blank=True)
    project_type = models.CharField(max_length=40, choices=PROJECT_TYPES, default="3d_sandbox")
    is_published = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    def save(self, *args, **kwargs):
        if not self.slug:
            base = slugify(self.title)
            slug = base
            i = 1
            while GameProject.objects.filter(slug=slug).exists():
                i += 1
                slug = f"{base}-{i}"
            self.slug = slug
        super().save(*args, **kwargs)

    def __str__(self):
        return self.title


class GameScene(models.Model):
    project = models.ForeignKey(GameProject, on_delete=models.CASCADE, related_name="scenes")
    name = models.CharField(max_length=120, default="Scene1")
    width = models.IntegerField(default=1280)
    height = models.IntegerField(default=720)
    scene_data = models.JSONField(default=dict)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"{self.project.title} - {self.name}"


class Asset(models.Model):
    project = models.ForeignKey(GameProject, on_delete=models.CASCADE, related_name="assets")
    name = models.CharField(max_length=150)
    file = models.FileField(upload_to="assets3d/")
    asset_type = models.CharField(max_length=40, choices=ASSET_TYPES, default="model_glb")
    uploaded_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return self.name


class GameScore(models.Model):
    project = models.ForeignKey(GameProject, on_delete=models.CASCADE, related_name="scores")
    player_name = models.CharField(max_length=80, default="Player")
    score = models.IntegerField(default=0)
    time_seconds = models.IntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-score", "time_seconds", "-created_at"]

    def __str__(self):
        return f"{self.player_name} - {self.project.title}: {self.score}"
