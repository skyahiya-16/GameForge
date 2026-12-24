from django.contrib import admin
from .models import GameProject, GameScene, Asset, GameScore

admin.site.register(GameProject)
admin.site.register(GameScene)
admin.site.register(Asset)
admin.site.register(GameScore)

