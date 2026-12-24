# GameForge — No-Code 3D Game Studio

Web-based **No-Code 3D Game Development Platform** built with **Django** and **Babylon.js**—designed for non-technical creators and gamers to build, customize, and play 3D worlds right in the browser.

## Screenshots

### Dashboard & 3D Game Hub
![GameForge Dashboard](docs/screenshots/dashboard.jpg)

### 3D World Builder
![GameForge 3D World Builder](docs/screenshots/editor3d.png)

### Play 3D & In-Game HUD
![GameForge Play 3D HUD](docs/screenshots/play3d.png)

## Features
- **4 Playable 3D Templates**: `3D Sandbox`, `3D FPS (Zombie Arena)`, `3D Racing`, and `3D Obby / Maze`.
- **Starter 3D Asset Library**: Includes animated UAL2 characters (`Mannequin_UAL2.glb`, `Mannequin_F.glb`), `Character_Animated.glb`, `Zombie.glb`, `Car.glb`, `Motorcycle.glb`, `Key.glb`, and `Rock.glb`, plus custom `.glb` and texture uploads.
- **Non-Tech Friendly World Builder**: One-click **Quick Game Pieces** (Coins, Lava Traps, Moving Bridges, Save Flags, Portals, Finish Goals), gizmo drag-to-save (`Move`, `Rotate`, `Scale`), color painting, and plain-English **Make It Do Something** behavior toggles.
- **Animations, Combat & Audio**: Automatic animation state machine (`Idle`, `Walk`, `Run`, `Jump`, `Attack`, `Hit`, `Zombie Walk/Attack`), `Q`/Click melee combat, PSX surface footsteps (`grass`, `concrete`, `metal`, `stone`), and synthesized retro SFX.
- **Game HUD & High Scores**: Retro tactical HP bar (`HP`, `SCORE`, `COINS`, `KEY`, `TIME`), public shareable `/play/public/<slug>/` links, and persistent **High Scores** leaderboard.

## Local Setup

```bash
cd gameforge3d
python -m venv ../.venv
# Activate venv, then install Django, whitenoise, dj-database-url, python-dotenv, pillow
python manage.py migrate
python manage.py test
python manage.py runserver
```
