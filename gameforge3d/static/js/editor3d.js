const GF = {};
window.GF = GF;

const rawSceneData = window.SCENE_DATA;
const data = (rawSceneData && typeof rawSceneData === "object") ? rawSceneData : {};
if (!Array.isArray(data.entities)) data.entities = [];
if (!data.settings || typeof data.settings !== "object") data.settings = {};

const canvas = document.getElementById("renderCanvas");
const engine = new BABYLON.Engine(canvas, true);
const scene = new BABYLON.Scene(engine);
scene.clearColor = new BABYLON.Color4(0.055, 0.085, 0.075, 1.0);

const camera = new BABYLON.ArcRotateCamera(
  "cam",
  Math.PI / 2,
  1.2,
  40,
  BABYLON.Vector3.Zero(),
  scene
);
camera.attachControl(canvas, true);

new BABYLON.HemisphericLight("l", new BABYLON.Vector3(0, 1, 0), scene);

const gizmo = new BABYLON.GizmoManager(scene);
gizmo.positionGizmoEnabled = true;
gizmo.rotationGizmoEnabled = false;
gizmo.scaleGizmoEnabled = false;
gizmo.usePointerToAttachGizmos = false;

let selected = null;
let hierarchyFilter = "";

function showToast(msg, type = "success") {
  const host = document.getElementById("toastHost");
  if (!host) return;
  const el = document.createElement("div");
  el.className = "editor-toast " + type;
  el.textContent = msg;
  host.appendChild(el);
  setTimeout(() => el.remove(), 2600);
}

function round3(v) {
  return Math.round(Number(v) * 1000) / 1000;
}

function syncSelectedFromNode() {
  if (!selected) return;
  const node = scene.getNodeById(selected.id);
  if (!node) return;

  selected.pos = [
    round3(node.position.x),
    round3(node.position.y),
    round3(node.position.z)
  ];

  let euler = node.rotation;
  if (node.rotationQuaternion) {
    euler = node.rotationQuaternion.toEulerAngles();
  }
  selected.rot = [
    round3(euler.x),
    round3(euler.y),
    round3(euler.z)
  ];

  selected.scale = [
    round3(node.scaling.x),
    round3(node.scaling.y),
    round3(node.scaling.z)
  ];

  fillInspector();
}

function attachGizmoSync() {
  ["positionGizmo", "rotationGizmo", "scaleGizmo"].forEach((key) => {
    const g = gizmo.gizmos && gizmo.gizmos[key];
    if (g && g.onDragEndObservable && !g._gfBound) {
      g._gfBound = true;
      g.onDragEndObservable.add(() => syncSelectedFromNode());
    }
  });
}

attachGizmoSync();

GF.setGizmoMode = function (mode) {
  gizmo.positionGizmoEnabled = mode === "move";
  gizmo.rotationGizmoEnabled = mode === "rotate";
  gizmo.scaleGizmoEnabled = mode === "scale";
  attachGizmoSync();

  const btnMap = {
    move: "gizmoMoveBtn",
    rotate: "gizmoRotBtn",
    scale: "gizmoScaleBtn"
  };
  Object.entries(btnMap).forEach(([k, id]) => {
    const btn = document.getElementById(id);
    if (btn) btn.classList.toggle("active-tool", k === mode);
  });

  if (selected) {
    const node = scene.getNodeById(selected.id);
    if (node) gizmo.attachToMesh(node);
  }
};

GF.focusSelected = function () {
  if (!selected) return;
  const node = scene.getNodeById(selected.id);
  if (!node) return;
  camera.setTarget(node.position.clone());
};

/* ================= COMPONENT SYSTEM ================= */

const ALL_COMPONENTS = [
  "PlayerController",
  "Health",
  "Collectible",
  "DamageZone",
  "Goal",
  "Teleport",
  "EnemyAI",
  "MovingPlatform",
  "Checkpoint",
  "Door",
  "KeyItem",
  "StaticCollider",
  "Renderer"
];

const COMPONENT_META = {
  PlayerController: { label: "🕹️ Playable Hero", hint: "Move with WASD + Space" },
  Health: { label: "❤️ Health Bar", hint: "Tracks HP & damage" },
  Collectible: { label: "🪙 Gold Coin", hint: "Collect for +10 score" },
  DamageZone: { label: "🔥 Lava / Hazard", hint: "Hurts player on touch" },
  Goal: { label: "🏆 Finish Goal", hint: "Wins level & saves score" },
  Teleport: { label: "🌀 Magic Portal", hint: "Warps to another portal" },
  EnemyAI: { label: "🧟 Chasing Monster", hint: "Hunts player & can be fought" },
  MovingPlatform: { label: "🌉 Moving Bridge", hint: "Slides back and forth" },
  Checkpoint: { label: "🚩 Save Flag", hint: "Saves respawn spot" },
  Door: { label: "🚪 Locked Gate", hint: "Opens when player holds a Key" },
  KeyItem: { label: "🗝️ Golden Key", hint: "Unlocks Locked Gates" },
  StaticCollider: { label: "🧱 Solid Surface", hint: "Blocks walking through it" },
  Renderer: { label: "✨ Visual Only", hint: "Decorative prop" }
};

/* ================= UTILS ================= */

function uid() {
  return "ent_" + Math.random().toString(16).slice(2);
}

/* ================= BUILD ================= */

function rebuild() {

  gizmo.attachToMesh(null);
  scene.meshes.slice().forEach(m => m.dispose());
  scene.transformNodes.slice().forEach(n => n.dispose());

  data.entities.forEach(e => {
    if (e.type === "primitive") buildPrimitive(e);
    else if (e.type === "model") buildModel(e);
    else if (e.type === "player") buildPlayer(e);
  });

  renderHierarchy();
}

/* ================= PRIMITIVES ================= */

function buildPrimitive(e) {

  let m;

  if (e.primitive === "box")
    m = BABYLON.MeshBuilder.CreateBox(e.id, {}, scene);

  if (e.primitive === "sphere")
    m = BABYLON.MeshBuilder.CreateSphere(e.id, {}, scene);

  if (e.primitive === "cylinder")
    m = BABYLON.MeshBuilder.CreateCylinder(e.id, {}, scene);

  if (e.primitive === "ground")
    m = BABYLON.MeshBuilder.CreateGround(e.id, { width: 60, height: 60 }, scene);

  if (!m) return;

  m.id = e.id;

  m.position.set(...e.pos);
  m.rotation.set(...e.rot);
  m.scaling.set(...e.scale);

  // 🎨 restore saved color
  if (e.material && e.material.color) {
    const mat = new BABYLON.StandardMaterial("mat_" + e.id, scene);
    mat.diffuseColor = BABYLON.Color3.FromHexString(e.material.color);
    m.material = mat;
  }

  m.actionManager = new BABYLON.ActionManager(scene);
  m.actionManager.registerAction(
    new BABYLON.ExecuteCodeAction(
      BABYLON.ActionManager.OnPickTrigger,
      () => select(e.id)
    )
  );
}

/* ================= PLAYER ================= */

function buildPlayer(e) {
  if (e.url) {
    return buildModel(e);
  }
  const m = typeof BABYLON.MeshBuilder.CreateCapsule === "function"
    ? BABYLON.MeshBuilder.CreateCapsule(e.id, { radius: 0.45, height: 1.8 }, scene)
    : BABYLON.MeshBuilder.CreateBox(e.id, { width: 0.9, height: 1.8, depth: 0.9 }, scene);

  m.id = e.id;

  const pos = Array.isArray(e.pos) ? e.pos : [0, 1, 0];
  const rot = Array.isArray(e.rot) ? e.rot : [0, 0, 0];
  const scale = Array.isArray(e.scale) ? e.scale : [1, 1, 1];

  m.position.set(Number(pos[0]) || 0, Number(pos[1]) || 0, Number(pos[2]) || 0);
  m.rotation.set(Number(rot[0]) || 0, Number(rot[1]) || 0, Number(rot[2]) || 0);
  m.scaling.set(Number(scale[0]) || 1, Number(scale[1]) || 1, Number(scale[2]) || 1);

  const color = (e.material && e.material.color) ? e.material.color : "#00d0ff";
  const mat = new BABYLON.StandardMaterial("mat_" + e.id, scene);
  mat.diffuseColor = BABYLON.Color3.FromHexString(color);
  m.material = mat;

  m.actionManager = new BABYLON.ActionManager(scene);
  m.actionManager.registerAction(
    new BABYLON.ExecuteCodeAction(
      BABYLON.ActionManager.OnPickTrigger,
      () => select(e.id)
    )
  );
}

/* ================= MODELS ================= */

function applyColorToNode(node, hexColor) {
  if (!node || !hexColor) return;
  const mat = new BABYLON.StandardMaterial("mat_" + node.id + "_" + Date.now(), scene);
  mat.diffuseColor = BABYLON.Color3.FromHexString(hexColor);

  const childMeshes = typeof node.getChildMeshes === "function" ? node.getChildMeshes() : [];
  if (childMeshes.length > 0) {
    childMeshes.forEach(m => { m.material = mat; });
  }
  if ("material" in node && typeof node.getTotalVertices === "function") {
    node.material = mat;
  }
}

async function buildModel(e) {
  try {
    const res = await BABYLON.SceneLoader.ImportMeshAsync("", "", e.url, scene);

    const root = new BABYLON.TransformNode(e.id, scene);
    root.id = e.id;

    if (res.meshes.length > 0 && res.meshes[0]) {
      res.meshes[0].parent = root;
    }
    res.meshes.forEach(m => {
      if (m.name !== "__root__") {
        m.actionManager = new BABYLON.ActionManager(scene);
        m.actionManager.registerAction(
          new BABYLON.ExecuteCodeAction(
            BABYLON.ActionManager.OnPickTrigger,
            () => select(e.id)
          )
        );
      }
    });

    if (Array.isArray(res.animationGroups) && res.animationGroups.length > 0) {
      res.animationGroups.forEach(ag => ag.stop());
      const idleAnim =
        res.animationGroups.find(ag => /idle/i.test(ag.name)) ||
        res.animationGroups[0];
      if (idleAnim) idleAnim.start(true, 1.0, idleAnim.from, idleAnim.to, false);
    }

    root.position.set(...e.pos);
    root.rotation.set(...e.rot);
    root.scaling.set(...e.scale);

    if (e.material && e.material.color) {
      applyColorToNode(root, e.material.color);
    }

    if (selected && selected.id === e.id) {
      gizmo.attachToMesh(root);
    }
  } catch (err) {
    console.error("Failed to load model:", e.url, err);
    showToast("Failed to load model: " + (e.name || e.url), "error");
  }
}

/* ================= SELECT ================= */

function select(id) {

  selected = data.entities.find(e => e.id === id) || null;
  if (!selected) return;

  if (!Array.isArray(selected.components)) selected.components = [];
  if (!Array.isArray(selected.pos)) selected.pos = [0, 0, 0];
  if (!Array.isArray(selected.rot)) selected.rot = [0, 0, 0];
  if (!Array.isArray(selected.scale)) selected.scale = [1, 1, 1];

  const node = scene.getNodeById(id);
  gizmo.attachToMesh(node || null);

  document.getElementById("selectedInfo").textContent = selected.name || selected.id;

  fillInspector();
  renderHierarchy();
  renderComponents();

  // load color into picker
  if (selected.material && selected.material.color) {
    document.getElementById("colorPicker").value = selected.material.color;
  }

}

/* ================= INSPECTOR ================= */

function fillInspector() {

  if (!selected) return;

  px.value = selected.pos[0];
  py.value = selected.pos[1];
  pz.value = selected.pos[2];

  rx.value = selected.rot[0];
  ry.value = selected.rot[1];
  rz.value = selected.rot[2];

  sx.value = selected.scale[0];
  sy.value = selected.scale[1];
  sz.value = selected.scale[2];
}

GF.applyTransform = function () {

  if (!selected) return;

  selected.pos = [+px.value || 0, +py.value || 0, +pz.value || 0];
  selected.rot = [+rx.value || 0, +ry.value || 0, +rz.value || 0];
  selected.scale = [+sx.value || 1, +sy.value || 1, +sz.value || 1];

  const node = scene.getNodeById(selected.id);
  if (!node) return;

  node.rotationQuaternion = null;
  node.position.set(...selected.pos);
  node.rotation.set(...selected.rot);
  node.scaling.set(...selected.scale);

};

/* ================= HIERARCHY ================= */

function renderHierarchy() {

  const box = document.getElementById("hierarchyBox");
  box.innerHTML = "";
  const term = hierarchyFilter.trim().toLowerCase();

  data.entities
    .filter(e => !term || (e.name || e.id || "").toLowerCase().includes(term) || (e.type || "").toLowerCase().includes(term))
    .forEach(e => {

    const d = document.createElement("div");

    d.className = "item" + (selected === e ? " active" : "");

    const nameEl = document.createElement("div");
    nameEl.textContent = e.name || e.id || "Unnamed";

    const compCount = Array.isArray(e.components) ? e.components.length : 0;
    const subEl = document.createElement("div");
    subEl.className = "sub";
    subEl.textContent = (e.type || "entity") + (compCount ? ` • ${compCount} comp` : "");

    d.appendChild(nameEl);
    d.appendChild(subEl);

    d.onclick = () => select(e.id);

    box.appendChild(d);
  });
}

GF.filterHierarchy = function () {
  const input = document.getElementById("hierarchySearch");
  hierarchyFilter = input ? input.value : "";
  renderHierarchy();
};

function initSettingsUI() {
  const s = data.settings;
  const gEl = document.getElementById("settingGravity");
  const spEl = document.getElementById("settingSpeed");
  const jEl = document.getElementById("settingJump");
  const mEl = document.getElementById("settingMouseSens");
  if (gEl) gEl.value = s.gravity ?? 9.81;
  if (spEl) spEl.value = s.player_speed ?? 6;
  if (jEl) jEl.value = s.jump_force ?? 7;
  if (mEl) mEl.value = s.mouse_sensitivity ?? 0.0022;
}

GF.updateSettings = function () {
  const gEl = document.getElementById("settingGravity");
  const spEl = document.getElementById("settingSpeed");
  const jEl = document.getElementById("settingJump");
  const mEl = document.getElementById("settingMouseSens");

  data.settings.gravity = gEl && +gEl.value > 0 ? +gEl.value : 9.81;
  data.settings.player_speed = spEl && +spEl.value > 0 ? +spEl.value : 6;
  data.settings.jump_force = jEl && +jEl.value > 0 ? +jEl.value : 7;
  data.settings.mouse_sensitivity = mEl && +mEl.value > 0 ? +mEl.value : 0.0022;
};

/* ================= COMPONENTS ================= */

function renderComponents() {

  const box = document.getElementById("componentBox");
  box.innerHTML = "";

  if (!selected) {
    box.innerHTML = "<div class='sub'>Click any object in the 3D view to give it superpowers!</div>";
    return;
  }

  ALL_COMPONENTS.forEach(c => {

    const active = selected.components.some(x =>
      (x.type || x) === c
    );
    const meta = COMPONENT_META[c] || { label: c, hint: "" };

    const d = document.createElement("div");
    d.className = "item" + (active ? " active" : "");

    const nameEl = document.createElement("div");
    nameEl.textContent = meta.label;

    const subEl = document.createElement("div");
    subEl.className = "sub";
    subEl.textContent = (active ? "ON — " : "") + meta.hint;

    d.appendChild(nameEl);
    d.appendChild(subEl);

    d.onclick = () => toggleComponent(c);

    box.appendChild(d);
  });
}

function toggleComponent(name) {

  const i = selected.components.findIndex(c =>
    (c.type || c) === name
  );

  if (i >= 0)
    selected.components.splice(i, 1);
  else
    selected.components.push({ type: name });

  renderComponents();
}

/* ================= ADD OBJECT ================= */

GF.addPrimitive = function (type) {

  const customName = objectNameInput.value.trim();
  const isGround = type === "ground";

  const ent = {
    id: uid(),
    name: customName || type,
    type: "primitive",
    primitive: type,
    pos: isGround ? [0, 0, 0] : [0, 1, 0],
    rot: [0, 0, 0],
    scale: [1, 1, 1],
    material: { color: isGround ? "#1a2234" : "#cbd5e1" },
    components: [{ type: "StaticCollider" }]
  };

  data.entities.push(ent);
  objectNameInput.value = "";
  rebuild();
  select(ent.id);
};

GF.addPreset = function (preset) {
  const customName = objectNameInput.value.trim();
  const presets = {
    coin: {
      name: "Gold Coin",
      primitive: "sphere",
      pos: [0, 1.2, 0],
      scale: [0.55, 0.55, 0.55],
      color: "#ffd000",
      components: [{ type: "Collectible", score: 10 }]
    },
    lava: {
      name: "Lava Trap",
      primitive: "box",
      pos: [0, 0.15, 0],
      scale: [5, 0.3, 4],
      color: "#ff385c",
      components: [{ type: "DamageZone", damage: 25, cooldown: 0.6 }]
    },
    bridge: {
      name: "Moving Bridge",
      primitive: "box",
      pos: [0, 0.7, 0],
      scale: [3.5, 0.35, 3.5],
      color: "#3b82f6",
      components: [{ type: "StaticCollider" }, { type: "MovingPlatform" }]
    },
    checkpoint: {
      name: "Save Flag",
      primitive: "box",
      pos: [0, 0.15, 0],
      scale: [3.2, 0.25, 3.2],
      color: "#00f0b5",
      components: [{ type: "Checkpoint" }]
    },
    portal: {
      name: "Magic Portal",
      primitive: "cylinder",
      pos: [0, 1.1, 0],
      scale: [1.4, 2.2, 1.4],
      color: "#a855f7",
      components: [{ type: "Teleport" }]
    },
    goal: {
      name: "Finish Goal",
      primitive: "box",
      pos: [0, 0.25, 0],
      scale: [4, 0.4, 4],
      color: "#00d0ff",
      components: [{ type: "Goal" }]
    }
  };
  const p = presets[preset];
  if (!p) return;

  const ent = {
    id: uid(),
    name: customName || p.name,
    type: "primitive",
    primitive: p.primitive,
    pos: p.pos.slice(),
    rot: [0, 0, 0],
    scale: p.scale.slice(),
    material: { color: p.color },
    components: p.components
  };
  data.entities.push(ent);
  objectNameInput.value = "";
  rebuild();
  select(ent.id);
  showToast("Added " + ent.name, "success");
};


GF.addModel = function () {

  const selectEl = document.getElementById("assetModel");
  const f = selectEl.value;
  if (!f) return;

  const opt = selectEl.options[selectEl.selectedIndex];
  const defaultScale = opt && opt.dataset && Number(opt.dataset.scale) > 0 ? Number(opt.dataset.scale) : 1;
  const customName = objectNameInput.value.trim();

  const modelURL = f.startsWith('/') ? f : '/media/' + f;
  const cleanLabel = (opt ? opt.textContent : f).split("(")[0].trim();

  data.entities.push({
    id: uid(),
    name: customName || cleanLabel || f.replace(".glb", ""),
    type: "model",
    url: modelURL,
    pos: [0, 1, 0],
    rot: [0, 0, 0],
    scale: [defaultScale, defaultScale, defaultScale],
    components: []
  });

  objectNameInput.value = "";

  rebuild();
};

/* ================= Apply Color ================= */

GF.applyColor = function () {

  if (!selected) {
    showToast("Select an object first!", "error");
    return;
  }

  const color = document.getElementById("colorPicker").value;

  // save color in entity data
  selected.material = selected.material || {};
  selected.material.color = color;

  // apply directly to mesh or model child meshes
  const node = scene.getNodeById(selected.id);
  applyColorToNode(node, color);
  showToast("Color applied", "success");

};


/* ================= ACTIONS ================= */

GF.deleteSelected = function () {

  if (!selected) return;

  data.entities = data.entities.filter(e => e !== selected);
  selected = null;

  rebuild();
};

GF.duplicate = function () {

  if (!selected) return;

  const copy = JSON.parse(JSON.stringify(selected));
  copy.id = uid();
  copy.name += "_copy";
  copy.pos[0] += 2;

  data.entities.push(copy);

  rebuild();
};

/* ================= SAVE ================= */

function getCsrfToken() {
  if (window.CSRF_TOKEN) return window.CSRF_TOKEN;
  const meta = document.querySelector('meta[name="csrf-token"]');
  if (meta && meta.content) return meta.content;
  const match = document.cookie.match(/(?:^|;\s*)csrftoken=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : "";
}

GF.save = async function () {
  try {
    const res = await fetch(`/scene/${window.SCENE_ID}/save/`, {
      method: "POST",
      credentials: "same-origin",
      headers: {
        "Content-Type": "application/json",
        "X-CSRFToken": getCsrfToken()
      },
      body: JSON.stringify(data)
    });

    const contentType = res.headers.get("content-type") || "";
    const payload = contentType.includes("application/json") ? await res.json() : null;

    if (!res.ok || !payload || payload.status !== "success") {
      const errMsg = (payload && payload.error) ? payload.error : `HTTP ${res.status}`;
      showToast(`Save failed: ${errMsg}`, "error");
      return;
    }

    showToast("Scene saved", "success");
  } catch (err) {
    showToast(`Save failed: ${err.message}`, "error");
  }
};


/* ================= RUN ================= */

initSettingsUI();
rebuild();
renderComponents();

window.addEventListener("keydown", (ev) => {
  const tag = (document.activeElement && document.activeElement.tagName) || "";
  if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "s") {
    ev.preventDefault();
    GF.save();
    return;
  }
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
  const k = ev.key.toLowerCase();
  if (k === "w") GF.setGizmoMode("move");
  else if (k === "e") GF.setGizmoMode("rotate");
  else if (k === "r") GF.setGizmoMode("scale");
  else if (k === "f") GF.focusSelected();
  else if (ev.key === "Delete" && selected) GF.deleteSelected();
});

engine.runRenderLoop(() => scene.render());

window.addEventListener("resize", () => engine.resize());