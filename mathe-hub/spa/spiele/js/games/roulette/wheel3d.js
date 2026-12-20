/**
 * Three.js-Rad (npm "three", kein CDN).
 * Procedural, falls models/wheel.glb fehlt.
 * Bei vorhandenem GLB: Wheel_Rotor, Wheel_Static, Ball, Pocket_00..36.
 */

import { resolveAsset, loadAssetManifest } from "./assets.js";

const DEFAULT_ORDER = [
  0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16,
  33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26,
];

const RED = new Set([
  1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36,
]);

function pocketHex(n) {
  if (n === 0) return 0x0d7a45;
  return RED.has(n) ? 0xb01828 : 0x151515;
}

/**
 * @param {HTMLElement} container
 * @param {{ wheelOrder?: number[] }} options
 */
export async function createWheel3d(container, options = {}) {
  const THREE = await import("three");
  const wheelOrder = options.wheelOrder?.length ? [...options.wheelOrder] : [...DEFAULT_ORDER];

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0a1a12);

  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
  camera.position.set(0, 3.2, 4.2);
  camera.lookAt(0, 0, 0);

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  container.append(renderer.domElement);
  renderer.domElement.classList.add("rou-wheel-canvas", "rou-wheel-3d");

  const ambient = new THREE.AmbientLight(0xfff2dc, 0.55);
  const key = new THREE.DirectionalLight(0xffe6b0, 1.1);
  key.position.set(3, 6, 2);
  scene.add(ambient, key);

  const rotor = new THREE.Group();
  const staticRoot = new THREE.Group();
  const ball = new THREE.Mesh(
    new THREE.SphereGeometry(0.06, 16, 16),
    new THREE.MeshStandardMaterial({ color: 0xf5f0e6, roughness: 0.35, metalness: 0.1 }),
  );
  scene.add(staticRoot, rotor, ball);

  const pocketMarkers = new Map();
  let highlightMesh = null;
  let wheelAngle = 0;
  let ballAngle = 0;
  let ballRadiusT = 0.9;
  let ballRadius = 0.54;
  let ballHeight = 0;
  let ballPhase = "";
  let raf = 0;
  let disposed = false;

  const manifest = await loadAssetManifest();
  const glbRel = manifest.models?.wheel || "models/wheel.glb";
  const glbUrl = await resolveAsset(glbRel);
  let usedGlb = false;

  if (glbUrl) {
    try {
      const { GLTFLoader } = await import("three/addons/loaders/GLTFLoader.js");
      const loader = new GLTFLoader();
      const gltf = await new Promise((resolve, reject) => {
        loader.load(glbUrl, resolve, undefined, reject);
      });
      const root = gltf.scene;
      const rotorNode = root.getObjectByName("Wheel_Rotor");
      const staticNode = root.getObjectByName("Wheel_Static");
      const ballNode = root.getObjectByName("Ball");
      if (rotorNode) {
        rotor.clear();
        rotor.add(rotorNode);
      }
      if (staticNode) {
        staticRoot.clear();
        staticRoot.add(staticNode);
      }
      if (ballNode) {
        ball.geometry.dispose();
        ball.material.dispose();
        ball.visible = false;
        scene.add(ballNode);
        ball.userData.external = ballNode;
      }
      for (let n = 0; n <= 36; n += 1) {
        const name = `Pocket_${String(n).padStart(2, "0")}`;
        const node = root.getObjectByName(name);
        if (node) pocketMarkers.set(n, node);
      }
      usedGlb = true;
    } catch {
      usedGlb = false;
    }
  }

  if (!usedGlb) {
    const loader = new THREE.TextureLoader();
    const loadTex = async (rel) => {
      const url = await resolveAsset(rel);
      if (!url) return null;
      return new Promise((resolve) => {
        loader.load(
          url,
          (tex) => {
            tex.colorSpace = THREE.SRGBColorSpace;
            tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
            resolve(tex);
          },
          undefined,
          () => resolve(null),
        );
      });
    };
    const [woodTex, metalTex, centerTex, envTex] = await Promise.all([
      loadTex(manifest.wheel?.wood || "wheel/wheel_wood.webp"),
      loadTex(manifest.wheel?.metal || "wheel/wheel_metal.webp"),
      loadTex(manifest.wheel?.center || "wheel/wheel_center.webp"),
      loadTex(manifest.env?.equirect || "env/env.jpg"),
    ]);
    if (envTex) {
      envTex.mapping = THREE.EquirectangularReflectionMapping;
      scene.environment = envTex;
      scene.background = envTex;
    }
    buildProcedural(THREE, rotor, staticRoot, wheelOrder, pocketMarkers, {
      woodTex,
      metalTex,
      centerTex,
    });
  }

  function resize() {
    const size = Math.max(120, Math.floor(Math.min(container.clientWidth, container.clientHeight) || 280));
    camera.aspect = 1;
    camera.updateProjectionMatrix();
    renderer.setSize(size, size, false);
    renderer.domElement.style.width = `${size}px`;
    renderer.domElement.style.height = `${size}px`;
  }

  function applyPose() {
    rotor.rotation.y = wheelAngle;
    const trackR = Number.isFinite(ballRadius) ? ballRadius : 1.24 * (0.35 + ballRadiusT * 0.65);
    const y = 0.12 + ballHeight * 1.4 + ballRadiusT * 0.08;
    const target = ball.userData.external || ball;
    target.position.set(
      Math.sin(ballAngle) * trackR,
      y,
      Math.cos(ballAngle) * trackR,
    );
    target.scale.setScalar(1.3);
    // Sanfte Kamerafahrt, sobald die Kugel auf die Fächer trifft.
    const camY = ballPhase === "bounce" || ballPhase === "drop" ? 3.45 : 3.2;
    camera.position.y += (camY - camera.position.y) * 0.08;
    camera.lookAt(0, 0, 0);
  }

  function render() {
    if (disposed) return;
    applyPose();
    renderer.render(scene, camera);
    raf = requestAnimationFrame(render);
  }

  function setPose(state) {
    wheelAngle = state.wheelAngle;
    ballAngle = state.ballAngle;
    ballRadiusT = state.ballRadiusT;
    if (Number.isFinite(state.ballRadius)) ballRadius = state.ballRadius;
    ballHeight = Number.isFinite(state.ballHeight) ? state.ballHeight : 0;
    ballPhase = state.phase || "";
    if ("highlight" in state && state.highlight != null) setHighlight(state.highlight);
  }

  function setHighlight(n) {
    if (highlightMesh) {
      highlightMesh.material.emissive?.setHex?.(0x000000);
      highlightMesh = null;
    }
    const marker = pocketMarkers.get(n);
    if (marker?.material) {
      const mat = Array.isArray(marker.material) ? marker.material[0] : marker.material;
      if (mat.emissive) {
        mat.emissive.setHex(0xc4a35a);
        mat.emissiveIntensity = 0.8;
        highlightMesh = marker;
      }
    }
  }

  function pocketAngle(result) {
    const index = wheelOrder.indexOf(result);
    const slice = (Math.PI * 2) / wheelOrder.length;
    return index * slice;
  }

  function destroy() {
    disposed = true;
    cancelAnimationFrame(raf);
    resizeObserver.disconnect();
    renderer.dispose();
    renderer.domElement.remove();
  }

  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(container);
  resize();
  raf = requestAnimationFrame(render);

  return {
    setPose,
    setHighlight,
    destroy,
    pocketAngle,
    wheelOrder,
    resize,
    is3d: true,
  };
}

function buildProcedural(THREE, rotor, staticRoot, wheelOrder, pocketMarkers, textures = {}) {
  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(1.35, 0.08, 12, 64),
    new THREE.MeshStandardMaterial({
      color: 0x3a1c12,
      roughness: 0.7,
      map: textures.woodTex || null,
    }),
  );
  rim.rotation.x = Math.PI / 2;
  staticRoot.add(rim);

  const cone = new THREE.Mesh(
    new THREE.ConeGeometry(0.45, 0.35, 32),
    new THREE.MeshStandardMaterial({
      color: 0xc4a35a,
      metalness: 0.55,
      roughness: 0.35,
      map: textures.centerTex || textures.metalTex || null,
    }),
  );
  cone.position.y = 0.05;
  staticRoot.add(cone);

  const slice = (Math.PI * 2) / wheelOrder.length;
  const inner = 0.55;
  const outer = 1.25;

  for (let i = 0; i < wheelOrder.length; i += 1) {
    const n = wheelOrder[i];
    const shape = new THREE.Shape();
    const a0 = i * slice;
    const a1 = a0 + slice;
    shape.moveTo(Math.cos(a0) * inner, Math.sin(a0) * inner);
    shape.lineTo(Math.cos(a0) * outer, Math.sin(a0) * outer);
    shape.absarc(0, 0, outer, a0, a1, false);
    shape.lineTo(Math.cos(a1) * inner, Math.sin(a1) * inner);
    shape.absarc(0, 0, inner, a1, a0, true);

    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.08, bevelEnabled: false });
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshStandardMaterial({
      color: pocketHex(n),
      roughness: 0.55,
      emissive: 0x000000,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = `Pocket_${String(n).padStart(2, "0")}`;
    rotor.add(mesh);
    pocketMarkers.set(n, mesh);
  }

  // Frets
  for (let i = 0; i < wheelOrder.length; i += 1) {
    const a = i * slice;
    const fret = new THREE.Mesh(
      new THREE.BoxGeometry(0.02, 0.12, 0.7),
      new THREE.MeshStandardMaterial({ color: 0xc4a35a, metalness: 0.6, roughness: 0.4 }),
    );
    fret.position.set(Math.cos(a) * 0.9, 0.08, Math.sin(a) * 0.9);
    fret.lookAt(0, 0.08, 0);
    rotor.add(fret);
  }
}
