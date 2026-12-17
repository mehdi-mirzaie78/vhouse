import * as THREE from "three";

/**
 * Three.js level model: one bevelled hexagonal plate per level stacked on a lit pedestal,
 * with a floating crystal on top. Plates dock one after another when the scene starts,
 * then the stack turns slowly.
 */

export type LevelSceneHandle = { setRunning(running: boolean): void; dispose(): void };

const PLATE_GAP = 0.34;

function glowTexture() {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const context = canvas.getContext("2d")!;
  const gradient = context.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, "rgba(255,255,255,1)");
  gradient.addColorStop(.35, "rgba(255,255,255,.35)");
  gradient.addColorStop(1, "rgba(255,255,255,0)");
  context.fillStyle = gradient;
  context.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(canvas);
}

const easeOutBack = (t: number) => 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2;

export function createLevelScene(canvas: HTMLCanvasElement, options: { level: number; color: string; animate: boolean }): LevelSceneHandle {
  const { level, animate } = options;
  const tier = new THREE.Color(options.color);
  const deep = tier.clone().lerp(new THREE.Color("#0b1018"), .62);

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "low-power" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, .1, 50);
  const disposables: { dispose(): void }[] = [renderer];
  const track = <T extends { dispose(): void }>(item: T) => { disposables.push(item); return item; };

  scene.add(new THREE.HemisphereLight(0xdde8ff, 0x0b0f16, 1.25));
  const key = new THREE.DirectionalLight(0xffffff, 2.4);
  key.position.set(3, 6, 4);
  scene.add(key);
  const rim = new THREE.DirectionalLight(tier, 2.2);
  rim.position.set(-4, 2, -3);
  scene.add(rim);

  // Pedestal: dark disc, lit rim and a soft pool of light.
  const pedestal = new THREE.Group();
  const discMaterial = track(new THREE.MeshStandardMaterial({ color: 0x141a24, metalness: .6, roughness: .45 }));
  const disc = new THREE.Mesh(track(new THREE.CylinderGeometry(1.5, 1.62, .16, 64)), discMaterial);
  pedestal.add(disc);
  const ringMaterial = track(new THREE.MeshBasicMaterial({ color: tier, toneMapped: false }));
  const ring = new THREE.Mesh(track(new THREE.TorusGeometry(1.5, .025, 8, 96)), ringMaterial);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = .08;
  pedestal.add(ring);
  const glow = track(glowTexture());
  const poolMaterial = track(new THREE.MeshBasicMaterial({ map: glow, color: tier, transparent: true, opacity: .55, depthWrite: false, blending: THREE.AdditiveBlending }));
  const pool = new THREE.Mesh(track(new THREE.PlaneGeometry(3.6, 3.6)), poolMaterial);
  pool.rotation.x = -Math.PI / 2;
  pool.position.y = .09;
  pedestal.add(pool);
  scene.add(pedestal);

  // Plates: one hexagonal prism per level, narrowing as the stack climbs.
  const stack = new THREE.Group();
  stack.position.y = .08;
  scene.add(stack);
  const plateMaterial = track(new THREE.MeshStandardMaterial({ color: deep, metalness: .75, roughness: .28, emissive: tier, emissiveIntensity: .08 }));
  const faceMaterial = track(new THREE.MeshStandardMaterial({ color: tier, metalness: .3, roughness: .35, emissive: tier, emissiveIntensity: .35 }));
  const edgeMaterial = track(new THREE.LineBasicMaterial({ color: tier, transparent: true, opacity: .9 }));
  const plates: THREE.Group[] = [];
  for (let index = 0; index < level; index++) {
    const radius = 1.18 - index * .11;
    const plate = new THREE.Group();
    const body = track(new THREE.CylinderGeometry(radius, radius * 1.04, .24, 6));
    plate.add(new THREE.Mesh(body, plateMaterial));
    plate.add(new THREE.LineSegments(track(new THREE.EdgesGeometry(body)), edgeMaterial));
    const face = new THREE.Mesh(track(new THREE.CylinderGeometry(radius * .7, radius * .7, .02, 6)), faceMaterial);
    face.position.y = .13;
    plate.add(face);
    plate.position.y = .2 + index * PLATE_GAP;
    plate.rotation.y = index * Math.PI / 6;
    plate.userData.home = plate.position.y;
    stack.add(plate);
    plates.push(plate);
  }

  // Crystal: an octahedron with a halo, floating over the top plate.
  const crystal = new THREE.Group();
  const crystalMaterial = track(new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: .2, roughness: .12, emissive: tier, emissiveIntensity: .9, flatShading: true }));
  const gem = new THREE.Mesh(track(new THREE.OctahedronGeometry(.34)), crystalMaterial);
  gem.scale.y = 1.45;
  crystal.add(gem);
  const haloMaterial = track(new THREE.SpriteMaterial({ map: glow, color: tier, transparent: true, opacity: .8, depthWrite: false, blending: THREE.AdditiveBlending }));
  const halo = new THREE.Sprite(haloMaterial);
  halo.scale.setScalar(1.6);
  crystal.add(halo);
  const crystalHome = .2 + level * PLATE_GAP + .45;
  crystal.position.y = crystalHome;
  scene.add(crystal);
  const light = new THREE.PointLight(tier, 6, 4, 1.6);
  light.position.y = crystalHome;
  scene.add(light);

  // Sparks rising around the stack; higher levels get more.
  const sparkCount = 10 + level * 8;
  const sparkPositions = new Float32Array(sparkCount * 3);
  const sparkSeeds = Array.from({ length: sparkCount }, () => ({ angle: Math.random() * Math.PI * 2, radius: 1 + Math.random() * .6, speed: .25 + Math.random() * .35, offset: Math.random() }));
  const sparkGeometry = track(new THREE.BufferGeometry());
  sparkGeometry.setAttribute("position", new THREE.BufferAttribute(sparkPositions, 3));
  const sparkMaterial = track(new THREE.PointsMaterial({ map: glow, color: tier, size: .12, transparent: true, opacity: .85, depthWrite: false, blending: THREE.AdditiveBlending }));
  scene.add(new THREE.Points(sparkGeometry, sparkMaterial));
  const height = crystalHome + .6;

  // Frame the whole model whatever the level.
  camera.position.set(0, height * .5 + 2, 6 + level * .35);
  camera.lookAt(0, height * .3, 0);

  function resize() {
    const { clientWidth: width, clientHeight: h } = canvas;
    if (!width || !h) return;
    renderer.setSize(width, h, false);
    camera.aspect = width / h;
    camera.updateProjectionMatrix();
  }
  const observer = new ResizeObserver(() => { resize(); if (!running) render(elapsed()); });
  observer.observe(canvas);
  resize();

  let started = 0;
  const elapsed = () => started ? (performance.now() - started) / 1000 : 0;
  let running = false;
  let frame = 0;

  function render(t: number) {
    plates.forEach((plate, index) => {
      const local = animate ? Math.min(1, Math.max(0, (t - index * .16) / .75)) : 1;
      plate.position.y = plate.userData.home + (1 - easeOutBack(local)) * 1.6;
      plate.scale.setScalar(.7 + .3 * Math.min(1, local * 1.4));
    });
    const docked = animate ? Math.min(1, Math.max(0, (t - level * .16 - .2) / .6)) : 1;
    stack.rotation.y = animate ? t * .35 : .5;
    crystal.position.y = crystalHome + (animate ? Math.sin(t * 1.8) * .08 : 0) + (1 - docked) * .8;
    crystal.scale.setScalar(Math.max(.001, docked));
    gem.rotation.y = animate ? -t * 1.2 : .4;
    haloMaterial.opacity = .55 + (animate ? Math.sin(t * 2.4) * .2 : 0);
    sparkSeeds.forEach((seed, index) => {
      const progress = animate ? (seed.offset + t * seed.speed * .4) % 1 : seed.offset;
      const angle = seed.angle + (animate ? t * .3 : 0);
      sparkPositions.set([Math.cos(angle) * seed.radius, .1 + progress * height, Math.sin(angle) * seed.radius], index * 3);
    });
    sparkGeometry.attributes.position.needsUpdate = true;
    sparkMaterial.opacity = .85 * docked;
    renderer.render(scene, camera);
  }

  function loop() {
    frame = requestAnimationFrame(loop);
    render(elapsed());
  }

  render(animate ? 0 : 1);
  return {
    setRunning(next) {
      if (!animate || next === running) return;
      running = next;
      if (running) {
        started = performance.now();
        loop();
      } else {
        cancelAnimationFrame(frame);
      }
    },
    dispose() {
      cancelAnimationFrame(frame);
      observer.disconnect();
      disposables.forEach((item) => item.dispose());
    },
  };
}
