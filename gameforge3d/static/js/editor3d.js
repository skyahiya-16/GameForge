const GF = {};
window.GF = GF;

const rawSceneData = window.SCENE_DATA;
const data = (rawSceneData && typeof rawSceneData === "object") ? rawSceneData : {};
if (!Array.isArray(data.entities)) data.entities = [];
if (!data.settings || typeof data.settings !== "object") data.settings = {};

const canvas = document.getElementById("renderCanvas");
const engine = new BABYLON.Engine(canvas, true);
const scene = new BABYLON.Scene(engine);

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
gizmo.rotationGizmoEnabled = true;
gizmo.scaleGizmoEnabled = true;

let selected = null;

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

async function buildModel(e) {

  const res = await BABYLON.SceneLoader.ImportMeshAsync("", "", e.url, scene);

  const root = new BABYLON.TransformNode(e.id, scene);
  root.id = e.id;

  res.meshes.forEach(m => {
    if (m.name !== "__root__") m.parent = root;
  });

  root.position.set(...e.pos);
  root.rotation.set(...e.rot);
  root.scaling.set(...e.scale);

  root.actionManager = new BABYLON.ActionManager(scene);
  root.actionManager.registerAction(
    new BABYLON.ExecuteCodeAction(
      BABYLON.ActionManager.OnPickTrigger,
      () => select(e.id)
    )
  );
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

  data.entities.forEach(e => {

    const d = document.createElement("div");

    d.className = "item" + (selected === e ? " active" : "");

    const nameEl = document.createElement("div");
    nameEl.textContent = e.name || e.id || "Unnamed";

    const subEl = document.createElement("div");
    subEl.className = "sub";
    subEl.textContent = e.type || "entity";

    d.appendChild(nameEl);
    d.appendChild(subEl);

    d.onclick = () => select(e.id);

    box.appendChild(d);
  });
}

/* ================= COMPONENTS ================= */

function renderComponents() {

  const box = document.getElementById("componentBox");
  box.innerHTML = "";

  if (!selected) {
    box.innerHTML = "<div class='sub'>Select object</div>";
    return;
  }

  ALL_COMPONENTS.forEach(c => {

    const active = selected.components.some(x =>
      (x.type || x) === c
    );

    const d = document.createElement("div");
    d.className = "item";

    if (active) d.style.background = "#1d6bff";

    const nameEl = document.createElement("div");
    nameEl.textContent = c;

    const subEl = document.createElement("div");
    subEl.className = "sub";
    subEl.textContent = active ? "Added" : "Click to add";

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

  data.entities.push({
    id: uid(),
    name: customName || type,
    type: "primitive",
    primitive: type,
    pos: [0, 1, 0],
    rot: [0, 0, 0],
    scale: [1, 1, 1],
    components: []
  });

  objectNameInput.value = ""; // clear after add

  rebuild();
};


GF.addModel = function () {

  const f = assetModel.value;
  if (!f) return;

  const customName = objectNameInput.value.trim();

  // ✅ FIX: Full URL path
  const modelURL = f.startsWith('/') ? f : '/media/' + f;
  
  console.log("🚗 Adding model:", modelURL);  // Debug

  data.entities.push({
    id: uid(),
    name: customName || f.replace(".glb", ""),
    type: "model",
    url: modelURL,  // ✅ Use full URL
    pos: [0, 1, 0],
    rot: [0, 0, 0],
    scale: [1, 1, 1],
    components: []
  });

  objectNameInput.value = "";

  rebuild();
};

/* ================= Apply Color ================= */

GF.applyColor = function () {

  if (!selected) {
    alert("Select object first!");
    return;
  }

  const color = document.getElementById("colorPicker").value;

  // save color in entity data
  selected.material = selected.material || {};
  selected.material.color = color;

  // apply directly to mesh
  const node = scene.getNodeById(selected.id);

  if (node) {
    const mat = new BABYLON.StandardMaterial(
      "mat_live_" + Math.random(),
      scene
    );

    mat.diffuseColor = BABYLON.Color3.FromHexString(color);

    node.material = mat;
  }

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
      alert(`Save failed: ${errMsg}`);
      return;
    }

    alert("Saved ✅");
  } catch (err) {
    alert(`Save failed: ${err.message}`);
  }
};


/* ================= RUN ================= */

rebuild();

engine.runRenderLoop(() => scene.render());

window.addEventListener("resize", () => engine.resize());