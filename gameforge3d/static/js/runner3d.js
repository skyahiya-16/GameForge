const canvas = document.getElementById("renderCanvas");
const engine = new BABYLON.Engine(canvas, true);
const scene = new BABYLON.Scene(engine);

scene.collisionsEnabled = true;
scene.gravity = new BABYLON.Vector3(0, -0.9, 0);
scene.clearColor = new BABYLON.Color4(0.11, 0.16, 0.14, 1.0);
scene.fogMode = BABYLON.Scene.FOGMODE_EXP2;
scene.fogDensity = 0.0055;
scene.fogColor = new BABYLON.Color3(0.11, 0.16, 0.14);

/* ================= LIGHT ================= */

const light = new BABYLON.HemisphericLight("light", new BABYLON.Vector3(0, 1, 0), scene);
light.intensity = 1.15;
light.groundColor = new BABYLON.Color3(0.22, 0.25, 0.34);

const dirLight = new BABYLON.DirectionalLight("dirLight", new BABYLON.Vector3(-0.7, -1.6, -0.9), scene);
dirLight.intensity = 0.85;

/* ================= DATA ================= */

const rawData = window.SCENE_DATA;
const DATA = (rawData && typeof rawData === "object") ? rawData : {};
if (!Array.isArray(DATA.entities)) DATA.entities = [];
const SETTINGS = (DATA.settings && typeof DATA.settings === "object") ? DATA.settings : {};

/* ================= CAMERA SETTINGS ================= */

let cameraDistance = 8.5;
let cameraHeight = 2.4;
let mouseRotationX = 0;
let mouseRotationY = Math.PI / 3;

const camera = new BABYLON.UniversalCamera("cam", new BABYLON.Vector3(0, 5, -10), scene);
camera.speed = 0.5;
camera.angularSensibility = 1000;
scene.activeCamera = camera;

/* ================= PLAYER VARIABLES ================= */

let moveSpeed = 0;
let turnSpeed = 0;
let isGrounded = false;

const GRAVITY = (Number(SETTINGS.gravity) > 0) ? Number(SETTINGS.gravity) : 9.81;
const JUMP_FORCE = (Number(SETTINGS.jump_force) > 0) ? Number(SETTINGS.jump_force) : 7;
const MAX_SPEED = ((Number(SETTINGS.player_speed) > 0) ? Number(SETTINGS.player_speed) : 6) * 1.5;
const MOUSE_SENSITIVITY = (Number(SETTINGS.mouse_sensitivity) > 0) ? Number(SETTINGS.mouse_sensitivity) : 0.0025;
const ACCEL = MAX_SPEED * 4;
const BRAKE_DAMP = 0.82;
const FRICTION = 0.88;
const TURN_ACCEL = 6.0;
const TURN_MAX = 2.6;
const TURN_FRICTION = 0.82;

let playerMesh = null;
let playerEntity = null;
let playerVelocity = new BABYLON.Vector3(0, 0, 0);
let playerSpeed = 0;
let playerRotation = 0;

let spawnPoint = new BABYLON.Vector3(0, 1, -5);
let hasKey = false;
let maxHealth = 100;
let playerHealth = 100;
let score = 0;
let lastDamageAt = 0;
let lastTeleportAt = 0;
let attackTimer = 0;
let hitTimer = 0;

let gameStartTime = Date.now();
let collectiblesCollected = 0;
let totalCollectibles = 0;
let hasKeyInScene = false;
let hasEnemyInScene = false;
let hasGoalInScene = false;
let gameWon = false;
let gamePaused = false;
let gameStarted = false;

/* ================= AUDIO ENGINE (PSX FOOTSTEPS + RETRO SFX) ================= */

let soundEnabled = true;
let audioCtx = null;
let stepTimer = 0;

function ensureAudio() {
  if (!soundEnabled) return null;
  if (!audioCtx) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (Ctx) audioCtx = new Ctx();
  }
  if (audioCtx && audioCtx.state === "suspended") {
    audioCtx.resume().catch(function () {});
  }
  return audioCtx;
}

function playTone(freq, endFreq, duration, type, vol) {
  if (!soundEnabled) return;
  const ctx = ensureAudio();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type || "square";
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq && endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }
    gain.gain.setValueAtTime(vol || 0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration);
  } catch (_e) {}
}

const SFX = {
  jump: function () { playTone(210, 460, 0.14, "triangle", 0.10); },
  coin: function () {
    playTone(740, 980, 0.08, "square", 0.07);
    setTimeout(function () { playTone(1175, 1320, 0.11, "square", 0.07); }, 65);
  },
  attack: function () { playTone(320, 110, 0.11, "sawtooth", 0.08); },
  hitEnemy: function () { playTone(160, 65, 0.14, "square", 0.11); },
  hurt: function () { playTone(200, 75, 0.22, "sawtooth", 0.12); },
  key: function () {
    playTone(523, 659, 0.08, "triangle", 0.1);
    setTimeout(function () { playTone(659, 784, 0.08, "triangle", 0.1); }, 70);
    setTimeout(function () { playTone(784, 1046, 0.16, "triangle", 0.1); }, 140);
  },
  door: function () { playTone(180, 420, 0.22, "triangle", 0.11); },
  checkpoint: function () {
    playTone(440, 554, 0.09, "sine", 0.09);
    setTimeout(function () { playTone(659, 880, 0.14, "sine", 0.09); }, 80);
  },
  teleport: function () { playTone(280, 920, 0.22, "sine", 0.1); },
  win: function () {
    [523, 659, 784, 1046].forEach(function (f, idx) {
      setTimeout(function () { playTone(f, f * 1.03, 0.18, "triangle", 0.11); }, idx * 95);
    });
  }
};

const FOOTSTEP_BASE = window.FOOTSTEP_BASE || "/static/audio/footsteps/";
const footstepPools = {
  grass: ["grass_1.ogg", "grass_2.ogg", "grass_3.ogg"],
  concrete: ["concrete_1.ogg", "concrete_2.ogg", "concrete_3.ogg"],
  metal: ["metal_1.ogg", "metal_2.ogg", "metal_3.ogg"],
  stone: ["stone_1.ogg", "stone_2.ogg", "stone_3.ogg"]
};

function playFootstep(surface) {
  if (!soundEnabled || !gameStarted) return;
  const list = footstepPools[surface] || footstepPools.concrete;
  const file = list[Math.floor(Math.random() * list.length)];
  try {
    const audio = new Audio(FOOTSTEP_BASE + file);
    audio.volume = 0.28;
    audio.play().catch(function () {});
  } catch (_e) {}
}

window.toggleGameSound = function () {
  soundEnabled = !soundEnabled;
  const btn = document.getElementById("soundToggleBtn");
  if (btn) btn.textContent = soundEnabled ? "🔊 Sound: ON (M)" : "🔇 Sound: OFF (M)";
};

const startOverlay = document.getElementById("startOverlay");
const pressStartBtn = document.getElementById("pressStartBtn");
function safeRequestPointerLock() {
  try {
    const req = canvas.requestPointerLock ||
      canvas.mozRequestPointerLock ||
      canvas.webkitRequestPointerLock;
    if (!req) return;
    const maybePromise = req.call(canvas);
    if (maybePromise && typeof maybePromise.catch === "function") {
      maybePromise.catch(function () {});
    }
  } catch (_e) {}
}

if (pressStartBtn) {
  pressStartBtn.addEventListener("click", function () {
    gameStarted = true;
    ensureAudio();
    if (startOverlay) startOverlay.style.display = "none";
    safeRequestPointerLock();
  });
}

/* ================= MOUSE & KEY INPUT ================= */

let isMouseLocked = false;
let keys = {};

let isDraggingLook = false;

canvas.addEventListener("mousedown", function (e) {
  if (e.button === 0 && !isMouseLocked) isDraggingLook = true;
});
window.addEventListener("mouseup", function () {
  isDraggingLook = false;
});

canvas.addEventListener("click", function () {
  if (!isMouseLocked) {
    safeRequestPointerLock();
  } else if (!gameWon && !gamePaused) {
    triggerAttack();
  }
});

document.addEventListener("pointerlockchange", lockChangeAlert, false);
document.addEventListener("mozpointerlockchange", lockChangeAlert, false);
document.addEventListener("webkitpointerlockchange", lockChangeAlert, false);

function lockChangeAlert() {
  isMouseLocked = (
    document.pointerLockElement === canvas ||
    document.mozPointerLockElement === canvas ||
    document.webkitPointerLockElement === canvas
  );
}

document.addEventListener("mousemove", function (e) {
  if (!isMouseLocked && !isDraggingLook) return;
  mouseRotationX -= e.movementX * MOUSE_SENSITIVITY;
  mouseRotationY -= e.movementY * MOUSE_SENSITIVITY;
  mouseRotationY = Math.max(0.2, Math.min(Math.PI - 0.2, mouseRotationY));
});

canvas.addEventListener("wheel", function (e) {
  e.preventDefault();
  cameraDistance = Math.max(3.5, Math.min(35, cameraDistance + e.deltaY * 0.01));
}, { passive: false });

window.addEventListener("keydown", function (e) {
  const k = e.key.toLowerCase();
  keys[k] = true;
  if (e.code === "Space" || k.startsWith("arrow")) {
    e.preventDefault();
  }
  if (e.key === "Escape" && document.pointerLockElement) {
    document.exitPointerLock();
  }
  if (k === "r" && !gameWon) {
    respawnPlayer();
  }
  if (k === "q" && !gameWon && !gamePaused) {
    triggerAttack();
  }
  if (k === "m") {
    window.toggleGameSound();
  }
});

window.addEventListener("keyup", function (e) {
  keys[e.key.toLowerCase()] = false;
});

/* ================= ANIMATION HELPERS ================= */

function findAnimGroup(groups, candidates) {
  if (!groups || !groups.length) return null;
  for (var c = 0; c < candidates.length; c++) {
    var target = candidates[c].toLowerCase();
    for (var i = 0; i < groups.length; i++) {
      var gName = (groups[i].name || "").toLowerCase();
      if (gName === target || gName.endsWith("|" + target)) return groups[i];
    }
  }
  for (var c2 = 0; c2 < candidates.length; c2++) {
    var target2 = candidates[c2].toLowerCase();
    for (var j = 0; j < groups.length; j++) {
      if ((groups[j].name || "").toLowerCase().indexOf(target2) !== -1) return groups[j];
    }
  }
  return null;
}

function playModelAnim(ctrl, candidates, loop, speed) {
  if (!ctrl || !ctrl.groups || !ctrl.groups.length) return;
  var next = findAnimGroup(ctrl.groups, candidates);
  if (!next) return;
  if (ctrl.current === next) return;
  if (ctrl.current) ctrl.current.stop();
  next.start(loop !== false, speed || 1.0, next.from, next.to, false);
  ctrl.current = next;
}

/* ================= WORLD MESHES & HELPERS ================= */

const meshes = [];
let modelsLoading = 0;
let modelsLoaded = 0;

function getComponent(entity, name) {
  if (!entity || !Array.isArray(entity.components)) return null;
  for (var i = 0; i < entity.components.length; i++) {
    var c = entity.components[i];
    if ((c.type || c) === name) return c;
  }
  return null;
}

function hasComponent(entity, name) {
  return Boolean(getComponent(entity, name));
}

function createGridGroundMaterial(id, baseHex) {
  var mat = new BABYLON.StandardMaterial("m_" + id, scene);
  var tex = new BABYLON.DynamicTexture("gridTex_" + id, { width: 512, height: 512 }, scene, true);
  var ctx = tex.getContext();
  ctx.fillStyle = baseHex || "#1a2234";
  ctx.fillRect(0, 0, 512, 512);
  ctx.strokeStyle = "rgba(0, 240, 181, 0.55)";
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, 502, 502);
  ctx.strokeStyle = "rgba(255, 255, 255, 0.16)";
  ctx.lineWidth = 4;
  for (var g = 128; g < 512; g += 128) {
    ctx.beginPath();
    ctx.moveTo(g, 0);
    ctx.lineTo(g, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, g);
    ctx.lineTo(512, g);
    ctx.stroke();
  }
  tex.update(false);
  tex.uScale = 14;
  tex.vScale = 14;
  mat.diffuseTexture = tex;
  mat.emissiveColor = new BABYLON.Color3(0.06, 0.10, 0.16);
  mat.specularColor = new BABYLON.Color3(0.08, 0.08, 0.08);
  return mat;
}

/* ================= BUILD WORLD ================= */

DATA.entities.forEach(function (ent) {
  if (hasComponent(ent, "Collectible")) totalCollectibles++;
  if (hasComponent(ent, "KeyItem")) hasKeyInScene = true;
  if (hasComponent(ent, "EnemyAI")) hasEnemyInScene = true;
  if (hasComponent(ent, "Goal")) hasGoalInScene = true;

  /* ---------- GLB MODELS (including player with .url) ---------- */
  if (ent.type === "model" || (ent.type === "player" && ent.url)) {
    var px = (ent.pos && ent.pos[0] != null) ? Number(ent.pos[0]) : 0;
    var py = (ent.pos && ent.pos[1] != null) ? Number(ent.pos[1]) : 0.8;
    var pz = (ent.pos && ent.pos[2] != null) ? Number(ent.pos[2]) : 0;

    var rx = (ent.rot && ent.rot[0] != null) ? Number(ent.rot[0]) : 0;
    var ry = (ent.rot && ent.rot[1] != null) ? Number(ent.rot[1]) : 0;
    var rz = (ent.rot && ent.rot[2] != null) ? Number(ent.rot[2]) : 0;

    var sx = (ent.scale && ent.scale[0] != null) ? Number(ent.scale[0]) : 1;
    var sy = (ent.scale && ent.scale[1] != null) ? Number(ent.scale[1]) : 1;
    var sz = (ent.scale && ent.scale[2] != null) ? Number(ent.scale[2]) : 1;

    var collider = BABYLON.MeshBuilder.CreateBox(
      (ent.id || "model") + "_collider",
      { width: 0.9, height: 1.6, depth: 0.9 },
      scene
    );
    collider.isVisible = false;
    collider.checkCollisions = true;
    collider.ellipsoid = new BABYLON.Vector3(0.45, 0.8, 0.45);
    collider.position.set(px, py, pz);
    collider.rotation.y = ry;
    collider.components = ent.components || [];
    collider.entityData = ent;
    collider.startPos = collider.position.clone();

    if (
      hasComponent(ent, "KeyItem") ||
      hasComponent(ent, "Collectible") ||
      hasComponent(ent, "Goal") ||
      hasComponent(ent, "Teleport") ||
      hasComponent(ent, "Checkpoint") ||
      hasComponent(ent, "DamageZone")
    ) {
      collider.checkCollisions = false;
    }

    if (hasComponent(ent, "EnemyAI")) {
      collider.enemyHp = 100;
    }

    var root = new BABYLON.TransformNode((ent.id || "model") + "_root", scene);
    root.parent = collider;
    root.rotation.set(rx, 0, rz);
    root.scaling.set(sx, sy, sz);

    modelsLoading++;

    (function (capturedRoot, capturedEnt, capturedCollider, capturedRy) {
      BABYLON.SceneLoader.ImportMesh(
        "",
        "",
        capturedEnt.url,
        scene,
        function (loadedMeshes, _ps, _sk, animationGroups) {
          if (loadedMeshes.length > 0 && loadedMeshes[0]) {
            loadedMeshes[0].parent = capturedRoot;
          }

          // Align visual model bottom to collider bottom so feet/tires touch the ground
          capturedRoot.computeWorldMatrix(true);
          var minY = Infinity;
          loadedMeshes.forEach(function (m) {
            if (m.name !== "__root__" && m.getTotalVertices && m.getTotalVertices() > 0) {
              m.computeWorldMatrix(true);
              var bb = m.getBoundingInfo().boundingBox;
              if (bb.minimumWorld.y < minY) minY = bb.minimumWorld.y;
            }
          });
          if (isFinite(minY)) {
            var targetBottomY = capturedCollider.position.y - 0.8;
            capturedRoot.position.y += (targetBottomY - minY);
          }

          if (capturedEnt.material && capturedEnt.material.color && capturedEnt.type !== "player") {
            var tintMat = new BABYLON.StandardMaterial("tint_" + capturedEnt.id, scene);
            tintMat.diffuseColor = BABYLON.Color3.FromHexString(capturedEnt.material.color);
            loadedMeshes.forEach(function (m) {
              if (m.name !== "__root__" && m.getTotalVertices && m.getTotalVertices() > 0 && !m.material) {
                m.material = tintMat;
              }
            });
          }

          var groups = Array.isArray(animationGroups) ? animationGroups : [];
          groups.forEach(function (ag) { ag.stop(); });
          capturedCollider.animCtrl = { groups: groups, current: null };
          modelsLoaded++;

          if (capturedEnt.type === "player" || hasComponent(capturedEnt, "PlayerController")) {
            playerMesh = capturedCollider;
            playerEntity = capturedEnt;
            spawnPoint = capturedCollider.position.clone();
            playerRotation = capturedRy;
            var hComp = getComponent(capturedEnt, "Health");
            maxHealth = (hComp && Number(hComp.max) > 0) ? Number(hComp.max) : 100;
            playerHealth = maxHealth;
            playModelAnim(capturedCollider.animCtrl, ["Idle", "Idle_FoldArms_Loop", "Attacking_Idle"], true, 1.0);
          } else if (hasComponent(capturedEnt, "EnemyAI")) {
            playModelAnim(capturedCollider.animCtrl, ["Zombie_Walk_Fwd_Loop", "Walk", "Idle"], true, 1.0);
          } else {
            playModelAnim(capturedCollider.animCtrl, ["Idle_FoldArms_Loop", "Idle", "Idle_Rail_Loop"], true, 1.0);
          }
        },
        null,
        function (_s, msg) {
          console.error("Model FAILED:", capturedEnt.name, msg);
          modelsLoaded++;
        }
      );
    })(root, ent, collider, ry);

    meshes.push(collider);
    return;
  }

  /* ---------- PLAYER CAPSULE FALLBACK / PRIMITIVES ---------- */
  var mesh = null;
  if (ent.type === "player") {
    mesh = typeof BABYLON.MeshBuilder.CreateCapsule === "function"
      ? BABYLON.MeshBuilder.CreateCapsule(ent.id || "player", { radius: 0.45, height: 1.8 }, scene)
      : BABYLON.MeshBuilder.CreateBox(ent.id || "player", { width: 0.9, height: 1.8, depth: 0.9 }, scene);
  } else if (ent.type === "primitive") {
    if (ent.primitive === "box") mesh = BABYLON.MeshBuilder.CreateBox(ent.id, {}, scene);
    else if (ent.primitive === "sphere") mesh = BABYLON.MeshBuilder.CreateSphere(ent.id, {}, scene);
    else if (ent.primitive === "cylinder") mesh = BABYLON.MeshBuilder.CreateCylinder(ent.id, {}, scene);
    else if (ent.primitive === "ground") mesh = BABYLON.MeshBuilder.CreateGround(ent.id, { width: 70, height: 70 }, scene);
  }

  if (!mesh) return;

  if (ent.pos && Array.isArray(ent.pos)) mesh.position.set(Number(ent.pos[0]) || 0, Number(ent.pos[1]) || 0, Number(ent.pos[2]) || 0);
  if (ent.rot && Array.isArray(ent.rot)) mesh.rotation.set(Number(ent.rot[0]) || 0, Number(ent.rot[1]) || 0, Number(ent.rot[2]) || 0);
  if (ent.scale && Array.isArray(ent.scale)) mesh.scaling.set(Number(ent.scale[0]) || 1, Number(ent.scale[1]) || 1, Number(ent.scale[2]) || 1);

  const isTriggerOnly = (
    hasComponent(ent, "Collectible") ||
    hasComponent(ent, "Goal") ||
    hasComponent(ent, "Teleport") ||
    hasComponent(ent, "Checkpoint") ||
    hasComponent(ent, "KeyItem") ||
    hasComponent(ent, "DamageZone")
  ) && !hasComponent(ent, "StaticCollider");

  mesh.checkCollisions = !isTriggerOnly;
  mesh.components = ent.components || [];
  mesh.entityData = ent;
  mesh.startPos = mesh.position.clone();

  if (hasComponent(ent, "EnemyAI")) {
    mesh.enemyHp = 100;
  }

  if (ent.primitive === "ground") {
    var gColor = (ent.material && ent.material.color) ? ent.material.color : "#1a2234";
    mesh.material = createGridGroundMaterial(ent.id || "ground", gColor);
  } else if (ent.material && ent.material.color) {
    var mat = new BABYLON.StandardMaterial("m_" + ent.id, scene);
    var col = BABYLON.Color3.FromHexString(ent.material.color);
    mat.diffuseColor = col;
    if (hasComponent(ent, "Goal")) {
      mat.emissiveColor = new BABYLON.Color3(0, 0.45, 0.65);
    } else if (hasComponent(ent, "Collectible") || hasComponent(ent, "KeyItem")) {
      mat.emissiveColor = new BABYLON.Color3(0.35, 0.25, 0);
    } else if (hasComponent(ent, "DamageZone")) {
      mat.emissiveColor = new BABYLON.Color3(0.45, 0.05, 0.12);
    } else if (hasComponent(ent, "Checkpoint")) {
      mat.emissiveColor = new BABYLON.Color3(0, 0.35, 0.22);
    }
    mesh.material = mat;
  }

  // Add a tall glowing finish beacon above Goal pads so players see where to go
  if (hasComponent(ent, "Goal")) {
    var beacon = BABYLON.MeshBuilder.CreateCylinder(ent.id + "_beacon", { diameter: 0.45, height: 10 }, scene);
    beacon.position.set(mesh.position.x, mesh.position.y + 5, mesh.position.z);
    beacon.isPickable = false;
    beacon.checkCollisions = false;
    var bMat = new BABYLON.StandardMaterial("bm_" + ent.id, scene);
    bMat.diffuseColor = new BABYLON.Color3(0, 0.85, 1);
    bMat.emissiveColor = new BABYLON.Color3(0, 0.85, 1);
    bMat.alpha = 0.32;
    beacon.material = bMat;
  }

  if (ent.type === "player" || hasComponent(ent, "PlayerController")) {
    mesh.checkCollisions = true;
    mesh.ellipsoid = new BABYLON.Vector3(0.45, 0.9, 0.45);
    playerMesh = mesh;
    playerEntity = ent;
    spawnPoint = mesh.position.clone();
    playerRotation = (ent.rot && ent.rot[1] != null) ? Number(ent.rot[1]) : 0;
    var pHealthComp = getComponent(ent, "Health");
    maxHealth = (pHealthComp && Number(pHealthComp.max) > 0) ? Number(pHealthComp.max) : 100;
    playerHealth = maxHealth;
  }

  meshes.push(mesh);
});

/* ================= COMBAT & DAMAGE ================= */

function showBanner(text, color) {
  const el = document.getElementById("hudEventBanner");
  if (!el) return;
  el.textContent = text;
  el.style.color = color || "#9fc8ac";
  el.classList.add("show");
  eventBannerTimer = 2.0;
}

function respawnPlayer() {
  if (!playerMesh) return;
  playerMesh.position.copyFrom(spawnPoint);
  playerVelocity.set(0, 0, 0);
  moveSpeed = 0;
  turnSpeed = 0;
  playerSpeed = 0;
  playerHealth = maxHealth;
  isGrounded = false;
  showBanner("Respawned at Checkpoint", "#00d0ff");
}

function applyDamage(amount, cooldownSec) {
  var now = Date.now();
  var cdMs = ((Number(cooldownSec) > 0) ? Number(cooldownSec) : 0.5) * 1000;
  if (now - lastDamageAt < cdMs) return;
  lastDamageAt = now;
  hitTimer = 0.35;
  playerHealth = Math.max(0, playerHealth - amount);
  SFX.hurt();
  showBanner("-" + amount + " HP!", "#ff385c");
  if (playerHealth <= 0) {
    respawnPlayer();
  }
}

function triggerAttack() {
  if (!playerMesh || attackTimer > 0) return;
  attackTimer = 0.45;
  SFX.attack();
  for (var i = meshes.length - 1; i >= 0; i--) {
    var m = meshes[i];
    if (!m || m === playerMesh || !hasComponent(m.entityData, "EnemyAI")) continue;
    var dist = BABYLON.Vector3.Distance(playerMesh.position, m.position);
    if (dist <= 3.3) {
      SFX.hitEnemy();
      m.enemyHp = (m.enemyHp != null ? m.enemyHp : 100) - 50;
      // Knock enemy back slightly
      var push = m.position.subtract(playerMesh.position);
      push.y = 0;
      if (push.lengthSquared() > 0.001) {
        push.normalize();
        m.position.addInPlace(push.scale(1.1));
      }
      if (m.enemyHp <= 0) {
        score += 50;
        showBanner("Enemy Defeated! +50", "#00ffb2");
        m.getChildTransformNodes && m.getChildTransformNodes().forEach(function (n) { n.dispose(); });
        m.dispose();
        meshes.splice(i, 1);
      } else {
        showBanner("Hit Enemy!", "#ffd000");
      }
    }
  }
}

/* ================= GAME LOOP ================= */

var eventBannerTimer = 0;

scene.onBeforeRenderObservable.add(function () {
  if (!playerMesh || gamePaused) return;

  var dt = Math.min(engine.getDeltaTime() / 1000, 0.05);
  if (dt <= 0) return;

  if (attackTimer > 0) attackTimer = Math.max(0, attackTimer - dt);
  if (hitTimer > 0) hitTimer = Math.max(0, hitTimer - dt);
  if (eventBannerTimer > 0) {
    eventBannerTimer = Math.max(0, eventBannerTimer - dt);
    if (eventBannerTimer === 0) {
      const el = document.getElementById("hudEventBanner");
      if (el) el.classList.remove("show");
    }
  }

  /* ---------- INPUT ---------- */
  var forwardInput = 0;
  if (keys["w"] || keys["arrowup"]) forwardInput += 1;
  if (keys["s"] || keys["arrowdown"]) forwardInput -= 1;

  var turnInput = 0;
  if (keys["a"] || keys["arrowleft"]) turnInput -= 1;
  if (keys["d"] || keys["arrowright"]) turnInput += 1;

  if (keys["shift"]) {
    moveSpeed *= Math.pow(BRAKE_DAMP, dt * 60);
  } else if (forwardInput !== 0) {
    moveSpeed += forwardInput * ACCEL * dt;
  } else {
    moveSpeed *= Math.pow(FRICTION, dt * 60);
  }

  moveSpeed = Math.max(-MAX_SPEED, Math.min(MAX_SPEED, moveSpeed));
  playerSpeed = moveSpeed;

  if (turnInput !== 0) {
    turnSpeed += turnInput * TURN_ACCEL * dt;
  } else {
    turnSpeed *= Math.pow(TURN_FRICTION, dt * 60);
  }
  turnSpeed = Math.max(-TURN_MAX, Math.min(TURN_MAX, turnSpeed));

  playerRotation += turnSpeed * dt;
  playerMesh.rotation.y = playerRotation;

  var forward = playerMesh.getDirection(BABYLON.Axis.Z);
  forward.y = 0;
  if (forward.lengthSquared() > 0.0001) forward.normalize();

  /* ---------- JUMP & GRAVITY ---------- */
  if (isGrounded && keys[" "]) {
    playerVelocity.y = JUMP_FORCE;
    isGrounded = false;
    SFX.jump();
  }

  playerVelocity.y = Math.max(-35, playerVelocity.y - GRAVITY * dt);

  var prevY = playerMesh.position.y;
  var displacement = new BABYLON.Vector3(
    forward.x * moveSpeed * dt,
    playerVelocity.y * dt,
    forward.z * moveSpeed * dt
  );

  playerMesh.moveWithCollisions(displacement);

  /* ---------- GROUND CHECK ---------- */
  var halfHeight = (playerMesh.ellipsoid && playerMesh.ellipsoid.y) ? playerMesh.ellipsoid.y : 0.9;
  var ray = new BABYLON.Ray(playerMesh.position, new BABYLON.Vector3(0, -1, 0), halfHeight + 0.18);
  var hit = scene.pickWithRay(ray, function (m) {
    return m !== playerMesh && m.checkCollisions;
  });

  var collisionBlockedDown = (displacement.y < -0.0001) && ((playerMesh.position.y - prevY) > displacement.y + 0.001);

  if (playerVelocity.y <= 0 && (collisionBlockedDown || (hit && hit.hit))) {
    playerVelocity.y = 0;
    isGrounded = true;
  } else {
    isGrounded = false;
  }

  /* ---------- PLAYER ANIMATION STATE & FOOTSTEPS ---------- */
  var absSpd = Math.abs(moveSpeed);
  if (isGrounded && absSpd > 0.65 && gameStarted) {
    stepTimer -= dt;
    if (stepTimer <= 0) {
      var surf = "concrete";
      if (hit && hit.pickedMesh && hasComponent(hit.pickedMesh.entityData, "MovingPlatform")) {
        surf = "metal";
      } else if (hit && hit.pickedMesh && hit.pickedMesh.entityData && hit.pickedMesh.entityData.primitive === "ground") {
        surf = "grass";
      }
      playFootstep(surf);
      stepTimer = absSpd > MAX_SPEED * 0.55 ? 0.27 : 0.40;
    }
  } else {
    stepTimer = 0.05;
  }

  if (playerMesh.animCtrl) {
    if (attackTimer > 0) {
      playModelAnim(playerMesh.animCtrl, ["Sword_Regular_A", "Dagger_Attack", "Punch", "Melee_Hook"], false, 1.3);
    } else if (hitTimer > 0) {
      playModelAnim(playerMesh.animCtrl, ["Hit_Knockback", "RecieveHit"], false, 1.1);
    } else if (!isGrounded) {
      playModelAnim(playerMesh.animCtrl, ["NinjaJump_Idle_Loop", "Roll", "Jump"], true, 1.0);
    } else if (absSpd > MAX_SPEED * 0.55) {
      playModelAnim(playerMesh.animCtrl, ["Run", "Walk_Carry_Loop", "Walk"], true, 1.1);
    } else if (absSpd > 0.45) {
      playModelAnim(playerMesh.animCtrl, ["Walk", "Walk_Carry_Loop", "Run"], true, 1.0);
    } else {
      playModelAnim(playerMesh.animCtrl, ["Idle", "Idle_FoldArms_Loop", "Attacking_Idle"], true, 1.0);
    }
  }

  /* ---------- FALL DETECTION ---------- */
  if (playerMesh.position.y < -15) {
    respawnPlayer();
  }

  /* ---------- CAMERA FOLLOW WITH ZOOM ---------- */
  var camX = playerMesh.position.x - Math.sin(mouseRotationX) * Math.sin(mouseRotationY) * cameraDistance;
  var camY = playerMesh.position.y + Math.cos(mouseRotationY) * cameraDistance + cameraHeight;
  var camZ = playerMesh.position.z - Math.cos(mouseRotationX) * Math.sin(mouseRotationY) * cameraDistance;

  camera.position.set(camX, camY, camZ);
  camera.setTarget(new BABYLON.Vector3(playerMesh.position.x, playerMesh.position.y + 0.8, playerMesh.position.z));

  /* ================= COMPONENT LOGIC ================= */
  var groundedMesh = (hit && hit.hit) ? hit.pickedMesh : null;
  var nowMs = Date.now();
  var bob = Math.sin(nowMs * 0.004) * 0.14;

  for (var i = meshes.length - 1; i >= 0; i--) {
    var m = meshes[i];
    if (!m || !m.components || m === playerMesh) continue;
    var ent = m.entityData || {};

    if (hasComponent(ent, "Collectible")) {
      m.rotation.y += 2.2 * dt;
      if (m.startPos) m.position.y = m.startPos.y + bob;
      if (m.intersectsMesh(playerMesh, false)) {
        var colComp = getComponent(ent, "Collectible");
        var pts = (colComp && Number(colComp.score) > 0) ? Number(colComp.score) : 10;
        score += pts;
        collectiblesCollected++;
        SFX.coin();
        showBanner("+" + pts + " Coin!", "#ffd000");
        m.dispose();
        meshes.splice(i, 1);
        continue;
      }
    }

    if (hasComponent(ent, "DamageZone") && m.intersectsMesh(playerMesh, false)) {
      var dmgComp = getComponent(ent, "DamageZone");
      var dmgAmount = (dmgComp && Number(dmgComp.damage) > 0) ? Number(dmgComp.damage) : 25;
      var dmgCooldown = (dmgComp && Number(dmgComp.cooldown) > 0) ? Number(dmgComp.cooldown) : 0.5;
      applyDamage(dmgAmount, dmgCooldown);
    }

    if (hasComponent(ent, "Goal") && m.intersectsMesh(playerMesh, false)) {
      if (!gameWon) {
        gameWon = true;
        gamePaused = true;
        SFX.win();
        showWinScreen();
      }
    }

    if (hasComponent(ent, "Teleport") && m.intersectsMesh(playerMesh, false) && (nowMs - lastTeleportAt > 1000)) {
      var teleports = meshes.filter(function (cand) {
        return cand && cand !== m && hasComponent(cand.entityData, "Teleport");
      });
      lastTeleportAt = nowMs;
      if (teleports.length > 0) {
        var dest = teleports[0];
        playerMesh.position.set(dest.position.x, dest.position.y + 1.2, dest.position.z);
      } else {
        playerMesh.position.copyFrom(spawnPoint);
      }
      playerVelocity.set(0, 0, 0);
      SFX.teleport();
      showBanner("Teleported!", "#00d0ff");
    }

    if (hasComponent(ent, "MovingPlatform")) {
      if (!m.dir) m.dir = 1;
      var baseX = m.startPos ? m.startPos.x : 0;
      var deltaX = 3.0 * dt * m.dir;
      m.position.x += deltaX;
      if (groundedMesh === m) {
        playerMesh.position.x += deltaX;
      }
      if (m.position.x > baseX + 5) m.dir = -1;
      else if (m.position.x < baseX - 5) m.dir = 1;
    }

    if (hasComponent(ent, "KeyItem")) {
      m.rotation.y += 1.8 * dt;
      if (m.startPos) m.position.y = m.startPos.y + bob;
      if (m.intersectsMesh(playerMesh, false)) {
        hasKey = true;
        SFX.key();
        showBanner("Key Collected! Gate Unlocked", "#ffd000");
        m.dispose();
        meshes.splice(i, 1);
        continue;
      }
    }

    if (hasComponent(ent, "Door") && m.intersectsMesh(playerMesh, false)) {
      if (hasKey) {
        SFX.door();
        showBanner("Gate Opened!", "#00ffb2");
        m.dispose();
        meshes.splice(i, 1);
        continue;
      } else {
        showBanner("Locked! Find the Golden Key first", "#ff9f1c");
      }
    }

    if (hasComponent(ent, "Checkpoint") && m.intersectsMesh(playerMesh, false)) {
      if (BABYLON.Vector3.Distance(spawnPoint, playerMesh.position) > 1.5) {
        spawnPoint = playerMesh.position.clone();
        SFX.checkpoint();
        showBanner("Checkpoint Saved!", "#00ffb2");
      }
    }

    if (hasComponent(ent, "EnemyAI")) {
      var toPlayer = new BABYLON.Vector3(
        playerMesh.position.x - m.position.x,
        0,
        playerMesh.position.z - m.position.z
      );
      var distToPlayer = toPlayer.length();
      if (distToPlayer > 0.4 && distToPlayer < 24) {
        toPlayer.normalize();
        m.position.addInPlace(toPlayer.scale(2.4 * dt));
        m.rotation.y = Math.atan2(toPlayer.x, toPlayer.z);
        if (m.animCtrl) {
          playModelAnim(m.animCtrl, ["Zombie_Walk_Fwd_Loop", "Walk", "Run"], true, 1.0);
        }
      } else if (m.animCtrl && distToPlayer >= 24) {
        playModelAnim(m.animCtrl, ["Zombie_Idle_Loop", "Idle"], true, 1.0);
      }
      if (m.intersectsMesh(playerMesh, false)) {
        if (m.animCtrl) playModelAnim(m.animCtrl, ["Zombie_Scratch", "Attack"], true, 1.2);
        applyDamage(20, 0.75);
      }
    }
  }
});

/* ================= HUD & OBJECTIVE UI ================= */

var advancedTexture = BABYLON.GUI.AdvancedDynamicTexture.CreateFullscreenUI("UI");

var hudObjectiveEl = document.getElementById("hudObjective");
if (hudObjectiveEl) {
  if (DATA.game_type === "racing") {
    hudObjectiveEl.textContent = "Hit Boost Orbs & cross the Finish Line";
  } else if (hasKeyInScene && hasGoalInScene) {
    hudObjectiveEl.textContent = "Find the Key, unlock Gate & reach Goal";
  } else if (hasEnemyInScene && hasGoalInScene) {
    hudObjectiveEl.textContent = "Fight enemies & reach the Goal";
  } else if (hasGoalInScene) {
    hudObjectiveEl.textContent = "Collect Coins & reach the Goal";
  } else {
    hudObjectiveEl.textContent = "Explore the 3D World";
  }
}

var hudKeySlot = document.getElementById("hudKeySlot");
if (hudKeySlot && hasKeyInScene) {
  hudKeySlot.style.display = "flex";
}

var winPanel = null;

function showWinScreen() {
  document.exitPointerLock();

  var timeTaken = Math.floor((Date.now() - gameStartTime) / 1000);
  var minutes = Math.floor(timeTaken / 60);
  var seconds = timeTaken % 60;

  var overlay = new BABYLON.GUI.Rectangle();
  overlay.width = "100%";
  overlay.height = "100%";
  overlay.background = "rgba(0, 0, 0, 0.85)";
  overlay.thickness = 0;
  advancedTexture.addControl(overlay);

  winPanel = new BABYLON.GUI.Rectangle();
  winPanel.width = "540px";
  winPanel.height = "420px";
  winPanel.cornerRadius = 10;
  winPanel.background = "#131d19";
  winPanel.color = "#546c5f";
  winPanel.thickness = 2;
  advancedTexture.addControl(winPanel);

  var stackPanel = new BABYLON.GUI.StackPanel();
  stackPanel.width = "100%";
  stackPanel.paddingTop = "28px";
  winPanel.addControl(stackPanel);

  var trophyText = new BABYLON.GUI.TextBlock();
  trophyText.text = "🏆";
  trophyText.fontSize = 68;
  trophyText.height = "86px";
  stackPanel.addControl(trophyText);

  var titleText = new BABYLON.GUI.TextBlock();
  titleText.text = "VICTORY!";
  titleText.fontSize = 42;
  titleText.height = "62px";
  titleText.color = "#c4b382";
  titleText.fontWeight = "900";
  stackPanel.addControl(titleText);

  var statsPanel = new BABYLON.GUI.StackPanel();
  statsPanel.width = "400px";
  statsPanel.height = "135px";
  statsPanel.paddingTop = "12px";
  stackPanel.addControl(statsPanel);

  var timeText = new BABYLON.GUI.TextBlock();
  timeText.text = "⏱️ Time: " + minutes + "m " + seconds + "s";
  timeText.fontSize = 18;
  timeText.height = "34px";
  timeText.color = "white";
  statsPanel.addControl(timeText);

  var scoreText = new BABYLON.GUI.TextBlock();
  scoreText.text = "⭐ Score: " + score;
  scoreText.fontSize = 18;
  scoreText.height = "34px";
  scoreText.color = "#ffd000";
  statsPanel.addControl(scoreText);

  if (window.SCENE_ID && window.CSRF_TOKEN) {
    fetch("/scene/" + window.SCENE_ID + "/score/", {
      method: "POST",
      credentials: "same-origin",
      headers: {
        "Content-Type": "application/json",
        "X-CSRFToken": window.CSRF_TOKEN
      },
      body: JSON.stringify({ score: score, time_seconds: timeTaken })
    })
      .then(function (r) { return r.json(); })
      .then(function (res) {
        if (res && res.status === "success") {
          scoreText.text = "⭐ Score: " + score + " (Rank #" + res.rank + ")";
        }
      })
      .catch(function () {});
  }

  var collectText = new BABYLON.GUI.TextBlock();
  collectText.text = "💰 Collectibles: " + collectiblesCollected + "/" + totalCollectibles;
  collectText.fontSize = 18;
  collectText.height = "34px";
  collectText.color = "#00ffb2";
  statsPanel.addControl(collectText);

  var buttonsPanel = new BABYLON.GUI.StackPanel();
  buttonsPanel.isVertical = false;
  buttonsPanel.height = "60px";
  buttonsPanel.paddingTop = "20px";
  stackPanel.addControl(buttonsPanel);

  var playAgainBtn = BABYLON.GUI.Button.CreateSimpleButton("playAgain", "🔄 Play Again");
  playAgainBtn.width = "190px";
  playAgainBtn.height = "46px";
  playAgainBtn.color = "#eaf7ed";
  playAgainBtn.background = "#355444";
  playAgainBtn.cornerRadius = 6;
  playAgainBtn.fontSize = 16;
  playAgainBtn.fontWeight = "700";
  playAgainBtn.onPointerClickObservable.add(function () { location.reload(); });
  buttonsPanel.addControl(playAgainBtn);

  var spacer = new BABYLON.GUI.Rectangle();
  spacer.width = "20px";
  spacer.thickness = 0;
  buttonsPanel.addControl(spacer);

  var menuBtn = BABYLON.GUI.Button.CreateSimpleButton("menu", "🏠 Dashboard");
  menuBtn.width = "190px";
  menuBtn.height = "46px";
  menuBtn.color = "#b8d7bf";
  menuBtn.background = "#1b2823";
  menuBtn.cornerRadius = 6;
  menuBtn.fontSize = 16;
  menuBtn.fontWeight = "700";
  menuBtn.onPointerClickObservable.add(function () { window.location.href = window.location.origin; });
  buttonsPanel.addControl(menuBtn);
}

setInterval(function () {
  if (gameWon) return;

  var hpFillEl = document.getElementById("hudHpFill");
  var hpTextEl = document.getElementById("hudHpText");
  var scoreEl = document.getElementById("hudScore");
  var coinsEl = document.getElementById("hudCoins");
  var keyEl = document.getElementById("hudKey");
  var timeEl = document.getElementById("hudTime");

  if (!playerMesh) {
    if (hpTextEl) hpTextEl.textContent = "LOADING " + modelsLoaded + "/" + modelsLoading;
    return;
  }

  var pct = maxHealth > 0 ? Math.max(0, Math.min(100, Math.round((playerHealth / maxHealth) * 100))) : 100;
  if (hpFillEl) hpFillEl.style.width = pct + "%";
  if (hpTextEl) hpTextEl.textContent = playerHealth + " / " + maxHealth;
  if (scoreEl) scoreEl.textContent = String(score).padStart(4, "0");
  if (coinsEl) coinsEl.textContent = collectiblesCollected + "/" + totalCollectibles;
  if (keyEl) {
    keyEl.textContent = hasKey ? "READY" : "NEED";
    keyEl.className = "hud-slot-v " + (hasKey ? "ok" : "warn");
  }
  if (timeEl) {
    var sec = Math.floor((Date.now() - gameStartTime) / 1000);
    var mm = String(Math.floor(sec / 60)).padStart(2, "0");
    var ss = String(sec % 60).padStart(2, "0");
    timeEl.textContent = mm + ":" + ss;
  }
}, 100);

/* ================= RUN ================= */

engine.runRenderLoop(function () { scene.render(); });
window.addEventListener("resize", function () { engine.resize(); });
