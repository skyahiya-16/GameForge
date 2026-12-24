def _base_scene():
    return {
        "version": 1,
        "mode": "3d",
        "settings": {
            "gravity": 9.81,
            "player_speed": 7,
            "jump_force": 8,
            "mouse_sensitivity": 0.0022,
        },
        "entities": [],
        "events": [],
        "ui": {"show_hud": True},
    }


def _ground(color="#1a2234"):
    return {
        "id": "ground",
        "name": "Ground",
        "type": "primitive",
        "primitive": "ground",
        "pos": [0, 0, 0],
        "rot": [0, 0, 0],
        "scale": [1, 1, 1],
        "material": {"color": color},
        "components": [{"type": "StaticCollider"}],
    }


def _player(url="/media/assets3d/Character_Animated.glb", pos=None, scale=None, name="Hero"):
    return {
        "id": "player",
        "name": name,
        "type": "player",
        "url": url,
        "pos": pos or [0, 1, -18],
        "rot": [0, 0, 0],
        "scale": scale or [1, 1, 1],
        "material": {"color": "#00d0ff"},
        "components": [{"type": "PlayerController"}, {"type": "Health", "max": 100}],
    }


def _coin(eid, pos, score=10):
    return {
        "id": eid,
        "name": "Coin",
        "type": "primitive",
        "primitive": "sphere",
        "pos": pos,
        "rot": [0, 0, 0],
        "scale": [0.55, 0.55, 0.55],
        "material": {"color": "#ffd000"},
        "components": [{"type": "Collectible", "score": score}],
    }


def _box(eid, name, pos, scale, color, components=None):
    return {
        "id": eid,
        "name": name,
        "type": "primitive",
        "primitive": "box",
        "pos": pos,
        "rot": [0, 0, 0],
        "scale": scale,
        "material": {"color": color},
        "components": components or [{"type": "StaticCollider"}],
    }


def _model(eid, name, url, pos, rot=None, scale=None, components=None):
    return {
        "id": eid,
        "name": name,
        "type": "model",
        "url": url,
        "pos": pos,
        "rot": rot or [0, 0, 0],
        "scale": scale or [1, 1, 1],
        "components": components or [],
    }


def template_sandbox():
    data = _base_scene()
    data["game_type"] = "sandbox"
    data["entities"] = [
        _ground("#1a2234"),
        _player("/media/assets3d/Character_Animated.glb", [0, 1, -18], [1, 1, 1], "Hero"),
        _model("guide_npc", "Knight Guide (UAL2)", "/media/assets3d/Mannequin_UAL2.glb", [-3.5, 1, -14], [0, 2.5, 0]),
        _coin("coin1", [0, 1.0, -11]),
        _coin("coin2", [0, 1.0, -6]),
        _box("lava_pit", "Lava Hazard", [0, 0.12, 0], [12, 0.25, 6], "#ff385c", [{"type": "DamageZone", "damage": 25, "cooldown": 0.6}]),
        _box("bridge", "Moving Bridge", [0, 0.55, 0], [3.5, 0.35, 3.5], "#3b82f6", [{"type": "StaticCollider"}, {"type": "MovingPlatform"}]),
        _box("checkpoint1", "Checkpoint", [0, 0.12, 6], [3.5, 0.2, 3.5], "#00ffb2", [{"type": "Checkpoint"}]),
        _model("key1", "Golden Key", "/media/assets3d/Key.glb", [6, 1.2, 9], [0, 0, 0], [1.4, 1.4, 1.4], [{"type": "KeyItem"}]),
        _coin("coin3", [6, 1.0, 6]),
        _box("door1", "Locked Gate", [0, 1.5, 13], [6, 3, 0.7], "#ff9f1c", [{"type": "Door"}, {"type": "StaticCollider"}]),
        _box("wall_left", "Gate Wall L", [-6.5, 1.5, 13], [7, 3, 0.7], "#475569"),
        _box("wall_right", "Gate Wall R", [6.5, 1.5, 13], [7, 3, 0.7], "#475569"),
        _model("enemy1", "Zombie Guard", "/media/assets3d/Zombie.glb", [-3, 1, 17], [0, 3.14, 0], [1, 1, 1], [{"type": "EnemyAI"}]),
        _model("rock1", "Boulder", "/media/assets3d/Rock.glb", [-7, 1, -8], [0, 0.5, 0], [1.8, 1.8, 1.8], [{"type": "StaticCollider"}]),
        _model("rock2", "Boulder", "/media/assets3d/Rock.glb", [7.5, 1, -2], [0, 1.8, 0], [2.0, 2.0, 2.0], [{"type": "StaticCollider"}]),
        _box("goal1", "Finish Goal", [0, 0.25, 22], [4.5, 0.4, 4.5], "#00d0ff", [{"type": "Goal"}]),
    ]
    return data


def template_fps():
    data = _base_scene()
    data["game_type"] = "fps"
    data["entities"] = [
        _ground("#1b1f2e"),
        _player("/media/assets3d/Character_Animated.glb", [0, 1, -18], [1, 1, 1], "Fighter"),
        _box("cover1", "Cover Crate", [-4, 1, -8], [2.5, 2, 1.5], "#64748b"),
        _box("cover2", "Cover Crate", [4, 1, -3], [2.5, 2, 1.5], "#64748b"),
        _model("rock_arena", "Arena Rock", "/media/assets3d/Rock.glb", [0, 1, 2], [0, 0.4, 0], [2.2, 2.2, 2.2], [{"type": "StaticCollider"}]),
        _model("zombie1", "Zombie", "/media/assets3d/Zombie.glb", [-5, 1, 6], [0, 3.14, 0], [1, 1, 1], [{"type": "EnemyAI"}]),
        _model("zombie2", "Zombie", "/media/assets3d/Zombie.glb", [5, 1, 9], [0, 3.14, 0], [1, 1, 1], [{"type": "EnemyAI"}]),
        _model("brute1", "UAL2 Brute", "/media/assets3d/Mannequin_UAL2.glb", [0, 1, 14], [0, 3.14, 0], [1.15, 1.15, 1.15], [{"type": "EnemyAI"}]),
        _coin("coin1", [-4, 1, -11]),
        _coin("coin2", [4, 1, 1]),
        _coin("coin3", [0, 1, 10]),
        _box("goal1", "Extraction Goal", [0, 0.25, 22], [4.5, 0.4, 4.5], "#00d0ff", [{"type": "Goal"}]),
    ]
    return data


def template_racing():
    data = _base_scene()
    data["game_type"] = "racing"
    data["settings"]["player_speed"] = 11
    data["entities"] = [
        _ground("#19202e"),
        _player("/media/assets3d/Car.glb", [0, 1, -20], [0.05, 0.05, 0.05], "Sports Car"),
        _model("moto_prop", "Pit Motorcycle", "/media/assets3d/Motorcycle.glb", [-5, 1, -18], [0, 0.4, 0], [0.05, 0.05, 0.05], [{"type": "StaticCollider"}]),
        _box("track_l1", "Barrier L", [-7, 0.8, 0], [0.8, 1.6, 48], "#ef4444"),
        _box("track_r1", "Barrier R", [7, 0.8, 0], [0.8, 1.6, 48], "#ef4444"),
        _box("chicane1", "Chicane Block", [-2.5, 0.7, -4], [4.5, 1.4, 1.2], "#f59e0b"),
        _box("chicane2", "Chicane Block", [2.5, 0.7, 7], [4.5, 1.4, 1.2], "#f59e0b"),
        _coin("boost1", [0, 1.0, -12], 25),
        _coin("boost2", [2.5, 1.0, -4], 25),
        _coin("boost3", [-2.5, 1.0, 7], 25),
        _coin("boost4", [0, 1.0, 15], 25),
        _box("goal1", "Finish Line", [0, 0.25, 22], [12, 0.4, 3], "#00d0ff", [{"type": "Goal"}]),
    ]
    return data


def template_obby():
    data = _base_scene()
    data["game_type"] = "obby"
    data["settings"]["jump_force"] = 9
    data["entities"] = [
        _ground("#171c2b"),
        _player("/media/assets3d/Mannequin_UAL2.glb", [0, 1.5, -18], [1, 1, 1], "Ninja Runner"),
        _box("pad_start", "Start Pad", [0, 0.3, -18], [5, 0.6, 5], "#334155"),
        _box("lava_floor", "Lava Pit", [0, 0.1, 0], [20, 0.2, 26], "#ff385c", [{"type": "DamageZone", "damage": 35, "cooldown": 0.5}]),
        _box("step1", "Platform 1", [0, 0.7, -11], [3.5, 0.5, 3.5], "#3b82f6"),
        _box("step2", "Platform 2", [2.5, 1.1, -6], [3.5, 0.5, 3.5], "#3b82f6"),
        _box("mover1", "Moving Platform", [0, 1.3, 0], [3.5, 0.5, 3.5], "#00d0ff", [{"type": "StaticCollider"}, {"type": "MovingPlatform"}]),
        _box("cp1", "Checkpoint Pad", [0, 1.1, 6], [4, 0.5, 4], "#00ffb2", [{"type": "Checkpoint"}]),
        _coin("coin1", [0, 2.0, -11]),
        _coin("coin2", [2.5, 2.4, -6]),
        _coin("coin3", [0, 2.4, 6]),
        _model("key1", "Obby Key", "/media/assets3d/Key.glb", [4.5, 2.2, 11], [0, 0, 0], [1.4, 1.4, 1.4], [{"type": "KeyItem"}]),
        _box("step3", "Key Platform", [4.5, 1.1, 11], [3.5, 0.5, 3.5], "#f59e0b"),
        _box("door1", "Finish Door", [0, 2.0, 16], [5, 3, 0.7], "#ff9f1c", [{"type": "Door"}, {"type": "StaticCollider"}]),
        _box("goal1", "Victory Pad", [0, 0.6, 21], [5, 0.6, 5], "#00d0ff", [{"type": "Goal"}]),
    ]
    return data


def get_3d_template(project_type: str):
    if project_type == "3d_fps":
        return template_fps()
    if project_type == "3d_racing":
        return template_racing()
    if project_type == "3d_obby":
        return template_obby()
    return template_sandbox()
