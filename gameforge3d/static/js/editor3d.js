const GF = {};
window.GF = GF;

const data = window.SCENE_DATA || {};
if (!data.entities) data.entities = [];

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

  scene.meshes.slice().forEach(m => m.dispose());
  scene.transformNodes.slice().forEach(n => n.dispose());

  data.entities.forEach(e => {
    if (e.type === "primitive") buildPrimitive(e);
    if (e.type === "model") buildModel(e);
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

  selected = data.entities.find(e => e.id === id);

  const node = scene.getNodeById(id);
  gizmo.attachToMesh(node);

  document.getElementById("selectedInfo").innerText = selected.name;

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

  selected.pos = [+px.value, +py.value, +pz.value];
  selected.rot = [+rx.value, +ry.value, +rz.value];
  selected.scale = [+sx.value, +sy.value, +sz.value];

  const node = scene.getNodeById(selected.id);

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

    d.innerHTML = `
      ${e.name}
      <div class="sub">${e.type}</div>
    `;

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

    d.innerHTML = `
      ${c}
      <div class="sub">${active ? "Added" : "Click to add"}</div>
    `;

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

GF.save = async function () {

  await fetch(`/scene/${window.SCENE_ID}/save/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data)
  });

  alert("Saved ✅");
};


/* ================= RUN ================= */

rebuild();

engine.runRenderLoop(() => scene.render());

window.addEventListener("resize", () => engine.resize());