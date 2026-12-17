def _base_scene():
    return {
        "version": 1,
        "mode": "3d",
        "settings": {
            "gravity": 9.81,
            "player_speed": 6,
            "jump_force": 7,
            "mouse_sensitivity": 0.0022,
        },
        "entities": [],
        "events": [],
        "ui": {"show_hud": True}
    }


def template_sandbox():
    data = _base_scene()
    data["game_type"] = "sandbox"
    data["entities"] = [
        {
            "id": "ground",
            "name": "Ground",
            "type": "primitive",
            "primitive": "ground",
            "pos": [0, 0, 0],  # ✅ FIXED: Direct, not nested
            "rot": [0, 0, 0],
            "scale": [1, 1, 1],
            "material": {"color": "#202733"},
            "components": [{"type": "StaticCollider"}]
        },
        {
            "id": "player",
            "name": "Player",
            "type": "player",
            "pos": [0, 2, -8],
            "rot": [0, 0, 0],
            "scale": [1, 1, 1],
            "material": {"color": "#00d0ff"},
            "components": [{"type": "PlayerController"}, {"type": "Health", "max": 100}]
        },
        {
            "id": "coin1",
            "name": "Coin",
            "type": "primitive",
            "primitive": "sphere",
            "pos": [2, 1, 2],
            "rot": [0, 0, 0],
            "scale": [0.4, 0.4, 0.4],
            "material": {"color": "#ffd000"},
            "components": [{"type": "Collectible", "score": 10}]
        },
        {
            "id": "damage_zone",
            "name": "Lava",
            "type": "primitive",
            "primitive": "box",
            "pos": [-4, 0.2, 3],
            "rot": [0, 0, 0],
            "scale": [6, 0.4, 6],
            "material": {"color": "#ff385c"},
            "components": [{"type": "DamageZone", "damage": 10, "cooldown": 0.2}]
        }
    ]
    return data


def template_fps():
    data = template_sandbox()
    data["game_type"] = "fps"
    data["entities"].append({
        "id": "enemy1",
        "name": "Enemy",
        "type": "primitive",
        "primitive": "box",
        "pos": [0, 1, 6],
        "rot": [0, 0, 0],
        "scale": [1, 2, 1],
        "material": {"color": "#ff385c"},
        "components": [{"type": "EnemyAI"}]
    })
    return data


def template_racing():
    data = _base_scene()
    data["game_type"] = "racing"
    data["entities"] = [
        {
            "id": "ground",
            "name": "Track",
            "type": "primitive",
            "primitive": "ground",
            "pos": [0, 0, 0],
            "rot": [0, 0, 0],
            "scale": [1, 1, 1],
            "material": {"color": "#1f2838"},
            "components": [{"type": "StaticCollider"}]
        },
        {
            "id": "player",
            "name": "Car",
            "type": "player",
            "pos": [0, 2, -12],
            "rot": [0, 0, 0],
            "scale": [1, 1, 1],
            "material": {"color": "#00d0ff"},
            "components": [{"type": "PlayerController"}, {"type": "Health", "max": 100}]
        }
    ]
    return data


def template_obby():
    data = template_sandbox()
    data["game_type"] = "obby"
    data["entities"].append({
        "id": "wall1",
        "name": "Wall",
        "type": "primitive",
        "primitive": "box",
        "pos": [0, 1, 10],
        "rot": [0, 0, 0],
        "scale": [8, 2, 0.6],
        "material": {"color": "#aaaaaa"},
        "components": [{"type": "StaticCollider"}]
    })
    return data


def get_3d_template(project_type: str):
    if project_type == "3d_fps":
        return template_fps()
    if project_type == "3d_racing":
        return template_racing()
    if project_type == "3d_obby":
        return template_obby()
    return template_sandbox()