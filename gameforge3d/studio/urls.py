from django.urls import path
from . import views

urlpatterns = [
    path("", views.dashboard, name="dashboard"),

    path("register/", views.register_view, name="register"),
    path("login/", views.login_view, name="login"),
    path("logout/", views.logout_view, name="logout"),

    path("project/create/", views.create_project, name="create_project"),
    path("project/<int:pk>/", views.project_detail, name="project_detail"),
    path("project/<int:pk>/delete/", views.delete_project, name="delete_project"),

    path("project/<int:project_id>/assets/upload/", views.upload_asset, name="upload_asset"),
    path("project/<int:project_id>/scenes/create/", views.create_scene, name="create_scene"),
    path("project/<int:project_id>/publish/", views.toggle_publish, name="toggle_publish"),

    path("asset/<int:asset_id>/delete/", views.delete_asset, name="delete_asset"),

    path("scene/<int:scene_id>/editor3d/", views.editor3d, name="editor3d"),
    path("scene/<int:scene_id>/save/", views.save_scene, name="save_scene"),
    path("scene/<int:scene_id>/play3d/", views.play3d, name="play3d"),
    path("scene/<int:scene_id>/score/", views.submit_score, name="submit_score"),

    path("play/public/<slug:slug>/", views.play_public, name="play_public"),
]
