const canvas = document.getElementById("renderCanvas");
const engine = new BABYLON.Engine(canvas, true);
const scene = new BABYLON.Scene(engine);

scene.collisionsEnabled = true;
scene.gravity = new BABYLON.Vector3(0, -0.9, 0);
scene.clearColor = new BABYLON.Color3(0.8, 0.9, 1);


/* ================= LIGHT ================= */

const light = new BABYLON.HemisphericLight("light", new BABYLON.Vector3(0, 1, 0), scene);
light.intensity = 1.5;

const dirLight = new BABYLON.DirectionalLight("dirLight", new BABYLON.Vector3(-1, -2, -1), scene);
dirLight.intensity = 0.5;

/* ================= CAMERA SETTINGS ================= */

let cameraDistance = 10;
let cameraHeight = 5;
let mouseRotationX = 0;
let mouseRotationY = Math.PI / 3;

const camera = new BABYLON.UniversalCamera("cam", new BABYLON.Vector3(0, 5, -10), scene);
camera.speed = 0.5;
camera.angularSensibility = 1000;

scene.activeCamera = camera;
camera.attachControl(canvas, true);


/* ================= MOUSE CONTROLS ================= */

let isMouseLocked = false;

canvas.addEventListener("click", function () {
  canvas.requestPointerLock = canvas.requestPointerLock ||
    canvas.mozRequestPointerLock ||
    canvas.webkitRequestPointerLock;
  if (canvas.requestPointerLock) canvas.requestPointerLock();
});

document.addEventListener("pointerlockchange", lockChangeAlert, false);
document.addEventListener("mozpointerlockchange", lockChangeAlert, false);
document.addEventListener("webkitpointerlockchange", lockChangeAlert, false);

function lockChangeAlert() {
  if (document.pointerLockElement === canvas ||
    document.mozPointerLockElement === canvas ||
    document.webkitPointerLockElement === canvas) {
    isMouseLocked = true;
    console.log("Mouse locked - Camera controls active!");
  } else {
    isMouseLocked = false;
    console.log("Mouse unlocked - Click to lock");
  }
}

document.addEventListener("mousemove", function (e) {
  if (!isMouseLocked) return;
  mouseRotationX -= e.movementX * 0.003;
  mouseRotationY -= e.movementY * 0.003;
  mouseRotationY = Math.max(0.2, Math.min(Math.PI - 0.2, mouseRotationY));
});

canvas.addEventListener("wheel", function (e) {
  e.preventDefault();
  cameraDistance += e.deltaY * 0.01;
  console.log("Zoom:", cameraDistance.toFixed(1));
}, { passive: false });

/* ================= DATA ================= */

const DATA = window.SCENE_DATA || { entities: [] };
console.log("Scene loaded - Entities:", DATA.entities.length);

/* ================= INPUT ================= */

let keys = {};
window.addEventListener("keydown", function (e) {
  keys[e.key.toLowerCase()] = true;
  if (e.key === "Escape") document.exitPointerLock();
});
window.addEventListener("keyup", function (e) {
  keys[e.key.toLowerCase()] = false;
});

/* ================= PLAYER VARIABLES ================= */
let velocity = 0;
let steering = 0;
let moveSpeed = 0;
let turnSpeed = 0;

const TURN_ACCEL = 0.04;
const TURN_FRICTION = 0.85;

const GRAVITY = -0.04;


const ACCEL = 0.018;
const BRAKE = 0.08;
const MAX_SPEED = 0.6;

const FRICTION = 0.94;
const TURN_SPEED = 0.035;
const TURN_DAMP = 0.92;

let playerMesh = null;
let playerEntity = null;
let playerVelocity = new BABYLON.Vector3(0, 0, 0);
let playerSpeed = 0;
let playerRotation = 0;

let spawnPoint = new BABYLON.Vector3(0, 1, -5);
let hasKey = false;

let gameStartTime = Date.now();
let collectiblesCollected = 0;
let totalCollectibles = 0;
let gameWon = false;
let gamePaused = false;

/* ================= WORLD MESHES ================= */

const meshes = [];
let modelsLoading = 0;
let modelsLoaded = 0;

/* ================= COMPONENT CHECK ================= */
// MUST be declared before BUILD WORLD

function hasComponent(entity, name) {
  if (!entity || !entity.components) return false;
  return entity.components.some(function (c) { return (c.type || c) === name; });
}

/* ================= BUILD WORLD ================= */

DATA.entities.forEach(function (ent, index) {
  console.log("[" + (index + 1) + "/" + DATA.entities.length + "] Building: " + ent.name + " (" + ent.type + ")");

  if (hasComponent(ent, "Collectible")) {
  totalCollectibles++;
}
  /* ---------- MODELS ---------- */
  if (ent.type === "model") {
    // Safe position - editor always saves arrays but just in case
    var px = (ent.pos && ent.pos[0] != null) ? Number(ent.pos[0]) : 0;
    var py = (ent.pos && ent.pos[1] != null) ? Number(ent.pos[1]) : 0.5;
    var pz = (ent.pos && ent.pos[2] != null) ? Number(ent.pos[2]) : 0;

    // Safe rotation - editor saves full [rx, ry, rz]
    var rx = (ent.rot && ent.rot[0] != null) ? Number(ent.rot[0]) : 0;
    var ry = (ent.rot && ent.rot[1] != null) ? Number(ent.rot[1]) : 0;
    var rz = (ent.rot && ent.rot[2] != null) ? Number(ent.rot[2]) : 0;

    // Safe scale
    var sx = (ent.scale && ent.scale[0] != null) ? Number(ent.scale[0]) : 1;
    var sy = (ent.scale && ent.scale[1] != null) ? Number(ent.scale[1]) : 1;
    var sz = (ent.scale && ent.scale[2] != null) ? Number(ent.scale[2]) : 1;

    console.log("  pos:", px, py, pz, "| rot:", rx, ry, rz, "| scale:", sx, sy, sz);
    console.log("  url:", ent.url);

    // Invisible collider - handles movement
    var collider = BABYLON.MeshBuilder.CreateBox(ent.id + "_collider",
      { width: 0.8, height: 1.6, depth: 0.8 }, scene);

    collider.isVisible = false;
    collider.checkCollisions = true;
    collider.position.x = px;
    collider.position.y = py;
    collider.position.z = pz;
    // Collider gets Y rotation only (game loop will control this)
    collider.rotation.y = ry;

    collider.components = ent.components || [];
    collider.entityData = ent;

    // ❌ Key ke liye collision OFF
if (hasComponent(ent, "KeyItem")) {
  collider.checkCollisions = false;
}

// Count collectibles
if (hasComponent(ent, "Collectible")) {
  totalCollectibles++;
}


    // Visual root - matches EXACTLY what editor does
    // Editor: root.rotation.set(rx, ry, rz)
    // Runner: root is child of collider, so Y is handled by collider
    //         root gets X and Z, collider gets Y
    var root = new BABYLON.TransformNode(ent.id + "_root", scene);
    root.parent = collider;
    root.rotation.x = rx;
    root.rotation.y = 0; // collider handles Y
    root.rotation.z = rz;
    root.scaling.x = sx;
    root.scaling.y = sy;
    root.scaling.z = sz;

    modelsLoading++;

    // Capture root in closure so async callback uses correct reference
    (function (capturedRoot, capturedEnt, capturedCollider, capturedRy) {
      BABYLON.SceneLoader.ImportMesh("", "", capturedEnt.url, scene,
        function (loadedMeshes) {
          console.log("  Model loaded:", capturedEnt.name, "- meshes:", loadedMeshes.length);
          loadedMeshes.forEach(function (m) {
            if (m.name !== "__root__") {
              m.parent = capturedRoot;
            }
          });
          modelsLoaded++;
          console.log("  Progress:", modelsLoaded + "/" + modelsLoading);

          // Set player AFTER model loads (async)
          if (hasComponent(capturedEnt, "PlayerController")) {
            playerMesh = capturedCollider;
            playerEntity = capturedEnt;
            spawnPoint = capturedCollider.position.clone();
            playerRotation = capturedRy; // Start with editor's Y rotation
            console.log("  PLAYER SET:", capturedEnt.name, "| rotation:", capturedRy);
          }
        },
        null,
        function (s, msg) {
          console.error("  Model FAILED:", capturedEnt.name, msg);
          modelsLoaded++;
        }
      );
    })(root, ent, collider, ry);

    meshes.push(collider);
    console.log("  Collider added:", collider.name);
    return; // Skip primitive code below
  }

  /* ---------- PRIMITIVES ---------- */

var mesh = null;

if (ent.type === "primitive") {

  if (ent.primitive === "box")
    mesh = BABYLON.MeshBuilder.CreateBox(ent.id, {}, scene);

  else if (ent.primitive === "sphere")
    mesh = BABYLON.MeshBuilder.CreateSphere(ent.id, {}, scene);

  else if (ent.primitive === "cylinder")
    mesh = BABYLON.MeshBuilder.CreateCylinder(ent.id, {}, scene);

  else if (ent.primitive === "ground")
    mesh = BABYLON.MeshBuilder.CreateGround(ent.id, { width: 60, height: 60 }, scene);
}

/* 🔥 VERY IMPORTANT */
if (ent.type === "primitive" && !mesh) {
  console.warn("Invalid primitive type:", ent.primitive);
  return;
}


  /* ---------- TRANSFORM ---------- */
  if (ent.pos && Array.isArray(ent.pos)) mesh.position.set(ent.pos[0], ent.pos[1], ent.pos[2]);
  if (ent.rot && Array.isArray(ent.rot)) mesh.rotation.set(ent.rot[0], ent.rot[1], ent.rot[2]);
  if (ent.scale && Array.isArray(ent.scale)) mesh.scaling.set(ent.scale[0], ent.scale[1], ent.scale[2]);

  mesh.checkCollisions = true;
  mesh.components = ent.components || [];
  mesh.entityData = ent;

  /* ---------- COLOR ---------- */
  if (ent.material && ent.material.color) {
    var mat = new BABYLON.StandardMaterial("m_" + ent.id, scene);
    mat.diffuseColor = BABYLON.Color3.FromHexString(ent.material.color);
    mesh.material = mat;
  }

  if (ent.type === "primitive" && hasComponent(ent, "PlayerController")) {
    playerMesh = mesh;
    playerEntity = ent;
    spawnPoint = mesh.position.clone();
    console.log("  PLAYER SET (primitive):", ent.name);
  }

  meshes.push(mesh);
});

console.log("World built - Total meshes:", meshes.length);

/* ================= GAME LOOP ================= */

var lastGroundY = 0;
var airTime = 0;

scene.onBeforeRenderObservable.add(function () {

  if (!playerMesh || gamePaused) return;

  /* ---------- INPUT ---------- */
  var moveForward = 0;
  var moveRight = 0;

  if (keys["w"]) moveForward = 1;
  if (keys["s"]) moveForward = -1;
  if (keys["a"]) moveRight = -1;
  if (keys["d"]) moveRight = 1;

  if (keys["arrowup"]) moveForward = 1;
  if (keys["arrowdown"]) moveForward = -1;
  if (keys["arrowleft"]) moveRight = -1;
  if (keys["arrowright"]) moveRight = 1;

  if (keys[" "]) playerSpeed *= 0.95;

/* ===== UNIVERSAL REAL GAME CONTROLLER ===== */


// FORWARD INPUT
let forwardInput = 0;

if(keys["w"] || keys["arrowup"])
forwardInput = 1;

if(keys["s"] || keys["arrowdown"])
forwardInput = -1;


// TURN INPUT
let turnInput = 0;

if(keys["a"] || keys["arrowleft"])
turnInput = 1;

if(keys["d"] || keys["arrowright"])
turnInput = -1;



// ACCELERATION
if(forwardInput != 0){

moveSpeed += forwardInput * ACCEL;

}else{

moveSpeed *= FRICTION;

}



// LIMIT SPEED
moveSpeed = Math.max(-MAX_SPEED, Math.min(MAX_SPEED, moveSpeed));



// TURN SMOOTH
if(turnInput != 0){

turnSpeed += turnInput * TURN_ACCEL;

}else{

turnSpeed *= TURN_FRICTION;

}



// APPLY ROTATION
playerRotation += turnSpeed
playerMesh.rotation.y = playerRotation;



// GET FORWARD DIRECTION
let forward = playerMesh.getDirection(BABYLON.Axis.Z);

forward.y = 0;

forward.normalize();



// APPLY GRAVITY
velocity.y += GRAVITY;



// APPLY MOVEMENT
playerMesh.moveWithCollisions(

new BABYLON.Vector3(

forward.x * moveSpeed,

velocity.y,

forward.z * moveSpeed

)

);
  /* ---------- GROUND CHECK ---------- */
  var groundLevel = (playerEntity && playerEntity.pos && playerEntity.pos[1] != null) ? playerEntity.pos[1] : 0.5;

  if (playerMesh.position.y <= groundLevel + 0.1) {
    playerMesh.position.y = groundLevel;
    playerVelocity.y = 0;
    lastGroundY = playerMesh.position.y;
    airTime = 0;
  } else {
    airTime += 1;
  }

  /* ---------- FALL DETECTION ---------- */
  if (playerMesh.position.y < groundLevel - 5 || airTime > 180) {
    console.log("FELL OFF TRACK - Respawning!");
    playerMesh.position.x = spawnPoint.x;
    playerMesh.position.y = spawnPoint.y;
    playerMesh.position.z = spawnPoint.z;
    playerVelocity = new BABYLON.Vector3(0, 0, 0);
    playerSpeed = 0;
    playerRotation = spawnPoint.z < 0 ? 0 : Math.PI;
    airTime = 0;
  }

  /* ---------- CAMERA FOLLOW WITH ZOOM ---------- */
  var camX = playerMesh.position.x - Math.sin(mouseRotationX) * Math.sin(mouseRotationY) * cameraDistance;
  var camY = playerMesh.position.y + Math.cos(mouseRotationY) * cameraDistance + cameraHeight;
  var camZ = playerMesh.position.z - Math.cos(mouseRotationX) * Math.sin(mouseRotationY) * cameraDistance;

  camera.position.set(camX, camY, camZ);
  camera.setTarget(playerMesh.position);

  /* ================= COMPONENT LOGIC ================= */
  for (var i = meshes.length - 1; i >= 0; i--) {
    var m = meshes[i];
    if (!m || !m.components || m === playerMesh) continue;
    var ent = m.entityData || {};

    if (hasComponent(ent, "Collectible") && m.intersectsMesh(playerMesh, false)) {
      console.log("Collected:", m.name || m.id);
      collectiblesCollected++;
      m.dispose();
      meshes.splice(i, 1);
      continue;
    }

    if (hasComponent(ent, "DamageZone") && m.intersectsMesh(playerMesh, false)) {
      console.log("Hit damage! Respawning...");
      playerMesh.position.x = spawnPoint.x;
      playerMesh.position.y = spawnPoint.y;
      playerMesh.position.z = spawnPoint.z;
      playerVelocity = new BABYLON.Vector3(0, 0, 0);
      playerSpeed = 0;
      airTime = 0;
    }

    if (hasComponent(ent, "Goal") && m.intersectsMesh(playerMesh, false)) {
      console.log("FINISH LINE!");
      if (!gameWon) {
  gameWon = true;
  gamePaused = true;
  showWinScreen();
}
    }

    if (hasComponent(ent, "MovingPlatform")) {
      if (!m.dir) m.dir = 1;
      m.position.x += 0.03 * m.dir;
      if (m.position.x > 5 || m.position.x < -5) m.dir *= -1;
    }

    if (hasComponent(ent, "KeyItem") && m.intersectsMesh(playerMesh, false)) {
      console.log("Key collected!");
      hasKey = true;
      m.dispose();
      meshes.splice(i, 1);
      continue;
    }

    if (hasComponent(ent, "Door") && hasKey && m.intersectsMesh(playerMesh, false)) {
      console.log("Door opened!");
      m.dispose();
      meshes.splice(i, 1);
      continue;
    }

    if (hasComponent(ent, "Checkpoint") && m.intersectsMesh(playerMesh, false)) {
      spawnPoint = playerMesh.position.clone();
      console.log("Checkpoint saved");
    }

    if (hasComponent(ent, "EnemyAI")) {
      var d = playerMesh.position.subtract(m.position).normalize();
      m.position.addInPlace(d.scale(0.03));
      if (m.intersectsMesh(playerMesh, false)) {
        console.log("Enemy hit! Respawning...");
        playerMesh.position.x = spawnPoint.x;
        playerMesh.position.y = spawnPoint.y;
        playerMesh.position.z = spawnPoint.z;
        playerVelocity = new BABYLON.Vector3(0, 0, 0);
        playerSpeed = 0;
      }
    }
  }
});

/* ================= UI - DEBUG INFO ================= */

var advancedTexture = BABYLON.GUI.AdvancedDynamicTexture.CreateFullscreenUI("UI");
var debugText = new BABYLON.GUI.TextBlock();
debugText.text = "Loading...";
debugText.color = "white";
debugText.fontSize = 16;
debugText.textHorizontalAlignment = BABYLON.GUI.Control.HORIZONTAL_ALIGNMENT_LEFT;
debugText.textVerticalAlignment = BABYLON.GUI.Control.VERTICAL_ALIGNMENT_TOP;
debugText.paddingTop = "10px";
debugText.paddingLeft = "10px"; 
advancedTexture.addControl(debugText);

// ✅ NEW: Win Screen
var winPanel = null;

function showWinScreen() {
  document.exitPointerLock();
  
  var timeTaken = Math.floor((Date.now() - gameStartTime) / 1000);
  var minutes = Math.floor(timeTaken / 60);
  var seconds = timeTaken % 60;
  
  // Background overlay
  var overlay = new BABYLON.GUI.Rectangle();
  overlay.width = "100%";
  overlay.height = "100%";
  overlay.background = "rgba(0, 0, 0, 0.85)";
  overlay.thickness = 0;
  advancedTexture.addControl(overlay);
  
  // Win panel
  winPanel = new BABYLON.GUI.Rectangle();
  winPanel.width = "600px";
  winPanel.height = "450px";
  winPanel.cornerRadius = 20;
  winPanel.background = "linear-gradient(180deg, #0d1d40, #070d22)";
  winPanel.color = "#1d6bff";
  winPanel.thickness = 3;
  winPanel.shadowBlur = 30;
  winPanel.shadowColor = "rgba(29, 107, 255, 0.5)";
  advancedTexture.addControl(winPanel);
  
  // Stack panel for content
  var stackPanel = new BABYLON.GUI.StackPanel();
  stackPanel.width = "100%";
  stackPanel.paddingTop = "30px";
  stackPanel.paddingBottom = "30px";
  winPanel.addControl(stackPanel);
  
  // Trophy icon
  var trophyText = new BABYLON.GUI.TextBlock();
  trophyText.text = "🏆";
  trophyText.fontSize = 80;
  trophyText.height = "100px";
  trophyText.color = "#ffd000";
  stackPanel.addControl(trophyText);
  
  // Title
  var titleText = new BABYLON.GUI.TextBlock();
  titleText.text = "VICTORY!";
  titleText.fontSize = 48;
  titleText.height = "70px";
  titleText.color = "#00d0ff";
  titleText.fontWeight = "900";
  stackPanel.addControl(titleText);
  
  // Subtitle
  var subtitleText = new BABYLON.GUI.TextBlock();
  subtitleText.text = "You Won!";
  subtitleText.fontSize = 20;
  subtitleText.height = "40px";
  subtitleText.color = "rgba(255, 255, 255, 0.7)";
  stackPanel.addControl(subtitleText);
  
  // Stats panel
  var statsPanel = new BABYLON.GUI.StackPanel();
  statsPanel.width = "400px";
  statsPanel.height = "120px";
  statsPanel.paddingTop = "20px";
  stackPanel.addControl(statsPanel);
  
  // Time stat
  var timeText = new BABYLON.GUI.TextBlock();
  timeText.text = "⏱️ Time: " + minutes + "m " + seconds + "s";
  timeText.fontSize = 18;
  timeText.height = "35px";
  timeText.color = "white";
  statsPanel.addControl(timeText);
  
  // Collectibles stat
  var collectText = new BABYLON.GUI.TextBlock();
  collectText.text = "💰 Collectibles: " + collectiblesCollected + "/" + totalCollectibles;
  collectText.fontSize = 18;
  collectText.height = "35px";
  collectText.color = "white";
  statsPanel.addControl(collectText);
  
  // Completion
  var completion = totalCollectibles > 0 ? Math.floor((collectiblesCollected / totalCollectibles) * 100) : 100;
  var completionText = new BABYLON.GUI.TextBlock();
  completionText.text = "✅ Completion: " + completion + "%";
  completionText.fontSize = 18;
  completionText.height = "35px";
  completionText.color = "#00ffb2";
  statsPanel.addControl(completionText);
  
  // Buttons panel
  var buttonsPanel = new BABYLON.GUI.StackPanel();
  buttonsPanel.isVertical = false;
  buttonsPanel.height = "60px";
  buttonsPanel.paddingTop = "30px";
  stackPanel.addControl(buttonsPanel);
  
  // Play Again button
  var playAgainBtn = BABYLON.GUI.Button.CreateSimpleButton("playAgain", "🔄 Play Again");
  playAgainBtn.width = "200px";
  playAgainBtn.height = "50px";
  playAgainBtn.color = "white";
  playAgainBtn.background = "#1d6bff";
  playAgainBtn.cornerRadius = 12;
  playAgainBtn.fontSize = 18;
  playAgainBtn.fontWeight = "700";
  playAgainBtn.paddingLeft = "10px";
  playAgainBtn.paddingRight = "10px";
  playAgainBtn.onPointerClickObservable.add(function() {
    location.reload();
  });
  playAgainBtn.onPointerEnterObservable.add(function() {
    playAgainBtn.background = "#2d7bff";
  });
  playAgainBtn.onPointerOutObservable.add(function() {
    playAgainBtn.background = "#1d6bff";
  });
  buttonsPanel.addControl(playAgainBtn);
  
  // Spacer
  var spacer = new BABYLON.GUI.Rectangle();
  spacer.width = "20px";
  spacer.thickness = 0;
  buttonsPanel.addControl(spacer);
  
  // Back to Menu button
  var menuBtn = BABYLON.GUI.Button.CreateSimpleButton("menu", "🏠 Menu");
  menuBtn.width = "200px";
  menuBtn.height = "50px";
  menuBtn.color = "white";
  menuBtn.background = "rgba(255, 255, 255, 0.1)";
  menuBtn.cornerRadius = 12;
  menuBtn.fontSize = 18;
  menuBtn.fontWeight = "700";
  menuBtn.paddingLeft = "10px";
  menuBtn.paddingRight = "10px";
  menuBtn.onPointerClickObservable.add(function() {
    // Go back to scene list or dashboard
    window.location.href = window.location.origin;
  });
  menuBtn.onPointerEnterObservable.add(function() {
    menuBtn.background = "rgba(255, 255, 255, 0.15)";
  });
  menuBtn.onPointerOutObservable.add(function() {
    menuBtn.background = "rgba(255, 255, 255, 0.1)";
  });
  buttonsPanel.addControl(menuBtn);
}

setInterval(function () {
  if (gameWon) return;
  if (!playerMesh) {
    debugText.text = "Loading player... (" + modelsLoaded + "/" + modelsLoading + ")";
    return;
  }

  var status = isMouseLocked ? "LOCKED" : "Click to lock";
  var playerName = playerMesh.name || playerMesh.id || "Player";
  var pos = playerMesh.position;
  var speedKmh = Math.round(Math.abs(moveSpeed) * 200);

  var timePlayed = Math.floor((Date.now() - gameStartTime) / 1000);

  debugText.text = status + "\nControls:\n  WASD/Arrows: Drive | Space: Brake\n  Mouse: Look around | Scroll: Zoom (" + cameraDistance.toFixed(1) + ")\n  ESC: Release mouse\n\nPlayer: " + playerName + "\nPosition: " + pos.x.toFixed(1) + ", " + pos.y.toFixed(1) + ", " + pos.z.toFixed(1) + "\nSpeed: " + speed + " km/h\nCollectibles: " + collectiblesCollected + "/" + totalCollectibles + "\nTime: " + timePlayed + "s";
}, 100);


/* ================= RUN ================= */

console.log("Game starting...");
engine.runRenderLoop(function () { scene.render(); });
window.addEventListener("resize", function () { engine.resize(); });
console.log("Game initialized!");
console.log("Click canvas to start!");