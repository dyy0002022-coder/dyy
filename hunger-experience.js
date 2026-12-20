import * as THREE from 'three';
import { GLTFLoader } from './vendor/three/GLTFLoader.js';
import { OrbitControls } from './vendor/three/OrbitControls.js';

// Retry only the failed asset, keeping already loaded geometry and textures.
async function retryAsset(load) {
  for (let attempt = 0; ; attempt++) {
    try { return await load(attempt); }
    catch (error) {
      if (attempt >= 2) throw error;
      await new Promise(resolve => setTimeout(resolve, attempt ? 2000 : 500));
    }
  }
}

async function readAsset(path) {
  return retryAsset(async attempt=>{
    const controller = new AbortController();
    const timer = setTimeout(()=>controller.abort(), 90000);
    try {
      const response = await fetch(path,{signal:controller.signal,cache:attempt?'reload':'default'});
      if (!response.ok || response.headers.get('Content-Type')?.includes('text/html')) throw new Error('Asset unavailable: '+path);
      return new Uint8Array(await response.arrayBuffer());
    } finally { clearTimeout(timer); }
  });
}
const world = document.querySelector('#hunger-world');
const status = document.querySelector('#hunger-status');
const canvas = document.querySelector('#hunger-canvas');
const detailDialog = document.getElementById('hunger-food-dialog');
const detailStage = document.getElementById('hunger-food-stage');
const foodPicker = document.getElementById('hunger-food-choice');
const openFoodButton = document.getElementById('hunger-food-open');
const localise = (zh, en) => document.documentElement.lang === 'en' ? en : zh;
const foodLabels = { rice: () => localise('米饭拼盘', 'Rice platter'), food: () => localise('麻辣烫', 'Malatang'), hanbao: () => localise('汉堡拼盘', 'Burger platter'), gaodian: () => localise('甜点拼盘', 'Dessert platter') };
const availableFoods = new Map();
let detailViewer = null;
let previousFocus = null;
let renderer, scene, camera, controls;
let viewerVisible = false;
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
const foodPivots = new Map();
let activeFoodPivot = null;
let lastPointer = null;

async function loadSegmentedAsset(prefix, count, onProgress) {
  const chunks = new Array(count);
  let nextIndex = 0;
  let completed = 0;
  const worker = async () => {
    while (true) {
      const index = nextIndex++;
      if (index >= count) return;
      const part = String(index).padStart(2, '0');
      chunks[index] = await readAsset('assets/hunger-media/'+prefix+'-'+part+'.bin');
      completed += 1;
      onProgress?.(completed, count);
    }
  };
  await Promise.all(Array.from({ length: Math.min(4, count) }, worker));
  const merged = new Uint8Array(chunks.reduce((total, chunk) => total + chunk.byteLength, 0));
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return merged.buffer;
}

function sealBrassBowl(bowl) {
  bowl.geometry.computeBoundingBox();
  const center = bowl.geometry.boundingBox.getCenter(new THREE.Vector3());
  // The source mesh has a 26 mm bore between its floor and underside.
  const floor = .978;
  const underside = .950;
  const plug = new THREE.Mesh(
    new THREE.CylinderGeometry(.0262, .0262, floor - underside + .0002, 96),
    bowl.material,
  );
  plug.name = 'Brass bowl floor';
  plug.position.set(center.x, (floor + underside) / 2, center.z);
  plug.castShadow = bowl.castShadow;
  plug.receiveShadow = bowl.receiveShadow;
  bowl.add(plug);
}

function fitFoodIntoBowl(food, bowl, bowlBounds) {
  const model = food.clone();
  const bounds = new THREE.Box3().setFromObject(model);
  const size = bounds.getSize(new THREE.Vector3());
  const center = bounds.getCenter(new THREE.Vector3());
  const bowlSize = bowlBounds.getSize(new THREE.Vector3());
  const width = Math.min(bowlSize.x, bowlSize.z);
  const scale = width * .72 / Math.max(size.x, size.z);
  const origin = bowlBounds.getCenter(new THREE.Vector3());
  const probe = new THREE.Raycaster();
  const down = new THREE.Vector3(0, -1, 0);
  let seatY = bowlBounds.min.y + bowlSize.y * .18;
  // Sample the bowl's inner surface where the food base meets it.
  for (let index = 0; index < 8; index++) {
    const angle = index * Math.PI / 4;
    probe.set(new THREE.Vector3(
      origin.x + width * .30 * Math.cos(angle),
      bowlBounds.max.y + .01,
      origin.z + width * .30 * Math.sin(angle),
    ), down);
    const [hit] = probe.intersectObject(bowl, true);
    if (hit && hit.point.y < bowlBounds.max.y - bowlSize.y * .15) seatY = Math.max(seatY, hit.point.y);
  }
  model.scale.multiplyScalar(scale);
  model.position.set(-center.x * scale, -bounds.min.y * scale, -center.z * scale);
  return { model, seatY };
}

function attachScreenVideo(overhead) {
  const video = document.querySelector('#hunger-screen-video');
  const texture = new THREE.VideoTexture(video);
  texture.flipY = false;
  texture.colorSpace = THREE.SRGBColorSpace;

  overhead.traverse((object) => {
    if (!object.isMesh || !/^Screen_Mukbang_Overhead_[0-2]$/.test(object.name)) return;
    const original = object.material;
    video.addEventListener('playing', () => {
      object.material = new THREE.MeshBasicMaterial({
        map: texture, side: THREE.FrontSide, toneMapped: false,
      });
      original.dispose();
    }, { once: true });
  });

  const play = () => {
    if (viewerVisible) video.play().catch(() => {});
  };
  document.addEventListener('visibilitychange', play);
  world.addEventListener('pointerdown', play);
  return video;
}

function createDeviceFeeds(installation, loader) {
  const screens = [];
  const obsoleteFood = [];
  installation.traverse((object) => {
    const name = object.userData.name ?? object.name;
    if (/^FoodModel_\d+_/.test(name)) obsoleteFood.push(object);
    if (/^Screen_i(?:Phone|Pad)_\d+$/.test(name)) screens.push(object);
  });
  obsoleteFood.forEach((object) => object.removeFromParent());

  const feedScene = new THREE.Scene();
  feedScene.background = new THREE.Color('#f7f7f4');
  scene.children.filter((child) => child.isLight).forEach((light) => feedScene.add(light.clone()));
  const feedModel = installation.clone();
  feedScene.add(feedModel);
  feedScene.updateMatrixWorld(true);

  // Fit food against the transformed bowl that is actually drawn in each feed.
  const bowl = feedModel.getObjectByName('Single_reference_brass_bowl');
  if (!bowl) throw new Error('Missing brass bowl in the device feeds');
  const bowlBounds = new THREE.Box3().setFromObject(bowl, true);
  const bowlCenter = bowlBounds.getCenter(new THREE.Vector3());
  const subject = bowlCenter.clone().setY(bowlBounds.max.y);

  const darkScreen = new THREE.MeshBasicMaterial({ color: 0x303234 });
  const clonedScreens = new Map();
  const fixtures = [];
  feedModel.traverse((object) => {
    if (/^(26cm weighted base|Black telescopic stand|Stand clamp)/.test(object.userData.name ?? '')) fixtures.push(object);
    if (!/^Screen_i(?:Phone|Pad)_\d+$/.test(object.name)) return;
    object.material = darkScreen;
    clonedScreens.set(object.name, object);
  });

  const foodDirectory = 'assets/hunger-media/food-v7/';
  const foods = new Map();
  for (const screen of screens) {
    const isPhone = screen.name.includes('iPhone');
    const alternate = Number(screen.name.slice(-2)) % 2;
    const kind = (isPhone ? ['hanbao', 'gaodian'] : ['rice', 'food'])[alternate];
    if (!foods.has(kind)) {
      const model = kind === 'rice'
        ? Promise.all(['aa','ab'].map(async (part) => {
            return readAsset(foodDirectory+'rice.glb.part-'+part);
          })).then(async (parts) => loader.parseAsync(await new Blob(parts).arrayBuffer(), foodDirectory))
        : retryAsset(()=>loader.loadAsync(`${foodDirectory}${kind}.glb`));
      foods.set(kind, model);
    }

    screen.geometry.computeBoundingBox();
    const screenSize = screen.geometry.boundingBox.getSize(new THREE.Vector3());
    const aspect = screenSize.x / screenSize.y;
    const compact = matchMedia("(max-width: 740px)").matches;
    const feedHeight = Math.min(compact ? 640 : 1024, Math.floor(renderer.capabilities.maxTextureSize / Math.max(1, aspect)));
    const target = new THREE.WebGLRenderTarget(Math.round(feedHeight * aspect), feedHeight, {samples: compact ? 0 : 2});
    target.texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    target.texture.repeat.y = -1;
    target.texture.offset.y = 1;

    const cameraFeed = new THREE.PerspectiveCamera(isPhone ? 73 : 55, aspect, .025, 12);
    const feedScreen = clonedScreens.get(screen.name);
    const position = feedScreen.getWorldPosition(new THREE.Vector3());
    const radial = position.clone().sub(bowlCenter).setY(0).normalize();
    cameraFeed.position.copy(position).addScaledVector(radial, .20);
    cameraFeed.position.y += .08;
    cameraFeed.lookAt(subject);

    const pivot = new THREE.Group();
    pivot.position.copy(bowlCenter);
    pivot.visible = false;
    feedScene.add(pivot);
    screen.material = new THREE.MeshBasicMaterial({
      map: target.texture, side: THREE.FrontSide, toneMapped: false,
    });
    const station = feedScreen.parent;
    const stationPosition = station.getWorldPosition(new THREE.Vector3()).setY(0);
    const hiddenInFeed = fixtures.filter((fixture) =>
      fixture.getWorldPosition(new THREE.Vector3()).setY(0).distanceTo(stationPosition) < .04);
    const feed = {
      kind, pivot, target, feedScene, cameraFeed, hiddenInFeed: [station, ...hiddenInFeed],
      dirty: true, hasFood: false,
    };
    foodPivots.set(screen, feed);
    foods.get(kind).then(({ scene: food }) => {
      const { model, seatY } = fitFoodIntoBowl(food, bowl, bowlBounds);
      pivot.position.y = seatY;
      pivot.add(model);
      feed.hasFood = true;
      feed.dirty = true;
      if (!availableFoods.has(kind)) {
        availableFoods.set(kind, food);
        foodPicker.querySelector('option[value="' + kind + '"]').disabled = false;
        if (openFoodButton.disabled) {
          foodPicker.value = kind;
          foodPicker.disabled = false;
          openFoodButton.disabled = false;
        }
      }
    }).catch((error) => console.error(`Hunger food model ${kind} did not load`, error));
  }
}

function renderFoodScreens() {
  for (const feed of foodPivots.values()) {
    if (!feed.dirty) continue;
    feed.hiddenInFeed.forEach((object) => { object.visible = false; });
    feed.pivot.visible = true;
    renderer.setRenderTarget(feed.target);
    renderer.render(feed.feedScene, feed.cameraFeed);
    feed.pivot.visible = false;
    feed.hiddenInFeed.forEach((object) => { object.visible = true; });
    feed.dirty = false;
  }
  renderer.setRenderTarget(null);
}

function getScreenFood(event) {
  const rect = canvas.getBoundingClientRect();
  pointer.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
  raycaster.setFromCamera(pointer, camera);
  const hit = raycaster.intersectObjects(scene.children, true)[0];
  const feed = hit && foodPivots.get(hit.object);
  return feed?.hasFood ? feed : null;
}

function installFoodDrag() {
  let touchTap = null;
  let dragMoved = false;

  canvas.addEventListener('pointerdown', event => {
    if (detailViewer || event.button !== 0 || !event.isPrimary) return;
    activeFoodPivot = getScreenFood(event);
    if (!activeFoodPivot) return;
    lastPointer = { x: event.clientX, y: event.clientY };
    dragMoved = false;
    controls.enabled = false;
    canvas.setPointerCapture(event.pointerId);
  }, { capture: true });

  canvas.addEventListener('pointermove', event => {
    if (!activeFoodPivot || !lastPointer || !event.isPrimary) return;
    const dx = event.clientX - lastPointer.x;
    const dy = event.clientY - lastPointer.y;
    if (!dragMoved && Math.hypot(dx, dy) < 5) return;
    dragMoved = true;
    activeFoodPivot.pivot.rotation.y += dx * .012;
    activeFoodPivot.dirty = true;
    lastPointer = { x: event.clientX, y: event.clientY };
  });

  const finish = event => {
    if (!activeFoodPivot) return;
    const feed = activeFoodPivot;
    activeFoodPivot = null;
    lastPointer = null;
    controls.enabled = true;
    if (event.type !== 'pointerup' || event.pointerType !== 'touch' || dragMoved) {
      touchTap = null;
      return;
    }
    const now = performance.now();
    if (touchTap && touchTap.feed === feed && now - touchTap.time < 350 &&
        Math.hypot(event.clientX - touchTap.x, event.clientY - touchTap.y) < 28) {
      touchTap = null;
      openFoodDetail(feed.kind, feed.pivot.rotation.y);
      return;
    }
    touchTap = { feed, time: now, x: event.clientX, y: event.clientY };
  };
  canvas.addEventListener('pointerup', finish);
  canvas.addEventListener('pointercancel', finish);
  canvas.addEventListener('lostpointercapture', finish);
  canvas.addEventListener('dblclick', event => {
    if (detailViewer) return;
    const feed = getScreenFood(event);
    if (feed) openFoodDetail(feed.kind, feed.pivot.rotation.y);
  });
}

function loadOriginalColorMaps(model, kind, viewer) {
  const materials = new Map();
  const maps = new Map();
  model.traverse(object => {
    if (!object.isMesh) return;
    const upgrade = material => {
      const sourceMap = material.map;
      if (!sourceMap?.name) return material;
      if (!materials.has(material)) {
        const copy = material.clone();
        materials.set(material, copy);
        viewer.materials.add(copy);
        if (!maps.has(sourceMap)) maps.set(sourceMap, []);
        maps.get(sourceMap).push(copy);
      }
      return materials.get(material);
    };
    object.material = Array.isArray(object.material) ? object.material.map(upgrade) : upgrade(object.material);
  });

  const loader = new THREE.TextureLoader();
  for (const [sourceMap, users] of maps) {
    const file = encodeURIComponent(sourceMap.name) + '.webp';
    retryAsset(()=>loader.loadAsync('assets/hunger-media/food-hd/' + kind + '/' + file)).then(original => {
      if (detailViewer === viewer) {
        const map = sourceMap.clone();
        map.source = original.source;
        map.anisotropy = Math.min(12, renderer.capabilities.getMaxAnisotropy());
        map.needsUpdate = true;
        viewer.textures.add(map);
        for (const material of users) {
          material.map = map;
          material.needsUpdate = true;
        }
      }
      original.dispose();
    }).catch(error => console.warn('Hunger detail texture unavailable:', file, error));
  }
}

function openFoodDetail(kind, angle = 0) {
  const food = availableFoods.get(kind);
  if (!food || detailViewer) return;
  const model = food.clone();
  const bounds = new THREE.Box3().setFromObject(model);
  const center = bounds.getCenter(new THREE.Vector3());
  const radius = bounds.getBoundingSphere(new THREE.Sphere()).radius;
  model.position.sub(center);
  const pivot = new THREE.Group();
  pivot.rotation.y = angle;
  pivot.add(model);
  const preview = new THREE.Scene();
  preview.background = new THREE.Color('#f7f7f4');
  scene.children.filter(child => child.isLight).forEach(light => preview.add(light.clone()));
  preview.add(pivot);

  previousFocus = document.activeElement;
  controls.enabled = false;
  controls.disconnect();
  detailStage.append(canvas);

  const previewCamera = new THREE.PerspectiveCamera(38, 1, .001, 20);
  const orbit = new OrbitControls(previewCamera, canvas);
  orbit.enableDamping = true;
  orbit.enablePan = false;
  orbit.minDistance = radius * 1.4;
  orbit.maxDistance = radius * 11;
  orbit.minPolarAngle = .03;
  orbit.maxPolarAngle = Math.PI - .03;
  previewCamera.position.set(1, .63, 1.2).setLength(radius * 4.2);
  orbit.update();

  document.getElementById('hunger-food-title').textContent = foodLabels[kind]();
  detailViewer = {
    scene: preview, camera: previewCamera, controls: orbit, radius,
    materials: new Set(), textures: new Set(),
  };
  loadOriginalColorMaps(model, kind, detailViewer);
  canvas.setAttribute('aria-label', localise('拖动 360° 查看食物模型，滚动或捏合缩放', 'Drag to rotate the food model. Scroll or pinch to zoom.'));
  detailDialog.showModal();
  resize();
}

openFoodButton.addEventListener('click', () => openFoodDetail(foodPicker.value));
detailDialog.addEventListener('close', () => {
  if (!detailViewer) return;
  detailViewer.controls.dispose();
  for (const material of detailViewer.materials) material.dispose();
  for (const texture of detailViewer.textures) texture.dispose();
  detailViewer = null;
  world.prepend(canvas);
  controls.connect(canvas);
  canvas.style.touchAction = 'pan-y';
  canvas.setAttribute('aria-label', localise('拖动旋转 Hunger 装置', 'Drag to rotate the Hunger installation'));
  controls.enabled = true;
  resize();
  previousFocus?.focus({ preventScroll: true });
});

function resize() {
  if (!renderer) return;
  const viewport = detailViewer ? detailStage : world;
  const width = viewport.clientWidth;
  const height = viewport.clientHeight;
  if (!width || !height) return;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, detailViewer ? 2.5 : 2));
  renderer.setSize(width, height, false);
  const currentCamera = detailViewer?.camera ?? camera;
  currentCamera.aspect = width / height;
  currentCamera.updateProjectionMatrix();
  if (detailViewer) {
    const field = Math.atan(Math.tan(THREE.MathUtils.degToRad(currentCamera.fov / 2)) * Math.min(1, currentCamera.aspect));
    const distance = detailViewer.radius / Math.sin(field) * 1.14;
    const offset = currentCamera.position.clone().sub(detailViewer.controls.target);
    if (detailViewer.fitAspect === undefined) currentCamera.position.copy(offset.setLength(distance));
    detailViewer.fitAspect = currentCamera.aspect;
  }
}

function animate() {
  requestAnimationFrame(animate);
  if (document.hidden) return;
  if (detailViewer) {
    detailViewer.controls.update();
    renderer.render(detailViewer.scene, detailViewer.camera);
    return;
  }
  if (!viewerVisible) return;
  controls.update();
  renderFoodScreens();
  renderer.render(scene, camera);
}

function prepareViewer() {
  scene = new THREE.Scene();
  scene.background = new THREE.Color('#f7f7f4');
  camera = new THREE.PerspectiveCamera(34, 1, 0.01, 1000);
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.02;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  scene.add(new THREE.HemisphereLight(0xffffff, 0x77766f, 1.7));
  const key = new THREE.DirectionalLight(0xffffff, 2.4);
  key.position.set(-5, 9, 7);
  key.castShadow = true;
  scene.add(key);
  const fill = new THREE.DirectionalLight(0xffffff, 1.0);
  fill.position.set(7, 5, -6);
  scene.add(fill);
  controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.enableZoom = false;
  canvas.style.touchAction = 'pan-y';
  for (const button of world.querySelectorAll('[data-hunger-zoom]')) {
    button.addEventListener('click', () => {
      const offset = camera.position.clone().sub(controls.target);
      const distance = THREE.MathUtils.clamp(
        offset.length() * Number(button.dataset.hungerZoom),
        controls.minDistance, controls.maxDistance,
      );
      camera.position.copy(controls.target).add(offset.setLength(distance));
      controls.update();
    });
  }
  controls.dampingFactor = 0.065;
  controls.minDistance = 1;
  controls.maxDistance = 80;
  controls.maxPolarAngle = Math.PI * .49;
  controls.target.set(0, 0, 0);
  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(world);
  resizeObserver.observe(detailStage);
  window.addEventListener('resize', resize, { passive: true });
  resize();

  const loader = new GLTFLoader();
  const installationPromise = loadSegmentedAsset('eating-installation-web', 12, (loaded, total) => {
    status.textContent = `${localise('正在载入 3D 装置…', 'Loading the 3D installation…')} ${Math.round(loaded / total * 100)}%`;
  }).then((data) => loader.parseAsync(data, 'assets/hunger-media/'));

  Promise.all([installationPromise, retryAsset(()=>loader.loadAsync('assets/hunger-media/hunger-overhead-v7.glb'))])
    .then(([gltf, overheadModel]) => {
    const installation = gltf.scene;
    const overhead = overheadModel.scene;
    const replaced = [];
    installation.traverse((object) => {
      if (/^(Screen_Mukbang_Overhead_[0-2]_Orientation|Overhead signal wire|Jib end mounting link|Jib horizontal forward beam|Jib hinge cross pin\.001|Parallel jib diagonal(?:\.001)?|Jib pivot mast)$/.test(object.userData.name ?? object.name)) {
        replaced.push(object);
      }
    });
    replaced.forEach((object) => object.removeFromParent());
    installation.add(overhead);
    const bounds = new THREE.Box3().setFromObject(installation);
    const center = bounds.getCenter(new THREE.Vector3());
    installation.position.x -= center.x;
    installation.position.z -= center.z;
    installation.position.y -= bounds.min.y;
    scene.add(installation);
    const brassBowl = installation.getObjectByName('Single_reference_brass_bowl');
    if (brassBowl?.isMesh) sealBrassBowl(brassBowl);
    installation.updateWorldMatrix(true, true);
    createDeviceFeeds(installation, loader);
    installFoodDrag();
    const size = bounds.getSize(new THREE.Vector3());
    const span = Math.max(size.x, size.y, size.z, 1);
    const viewCenterY = size.y * .48;
    // Start at the forward screen. Orbit to see the other two faces.
    camera.position.set(span * .62, viewCenterY + span * .35, span * 1.45);
    camera.near = Math.max(span / 800, .01);
    camera.far = span * 12;
    camera.updateProjectionMatrix();
    controls.target.set(0, viewCenterY, 0);
    controls.minDistance = span * .72;
    controls.maxDistance = span * 3.8;
    controls.update();

    status.hidden = true;
    world.classList.add('is-ready');
    const video = attachScreenVideo(overhead);
    new IntersectionObserver(([entry]) => {
      viewerVisible = entry.isIntersecting;
      if (viewerVisible) video.play().catch(() => {});
      else video.pause();
    }).observe(world);
    animate();
  }).catch(showModelError);
}

function showModelError(error) {
  status.hidden=false;
  world.classList.remove('is-ready');
  status.textContent = localise('暂时无法载入 3D 装置，可继续浏览项目介绍', 'The 3D installation could not load. You can still read about the project.');
  console.error('Hunger installation failed to load', error);
}

// The installation may share the first mobile viewport with the opening film.
const intro = document.getElementById('hunger-intro-video');
let started = false, visible = false, ready = false, bufferTimer;
function beginWhenVisible() {
  if (started || !visible || !ready) return;
  started = true;
  observer.disconnect();
  clearTimeout(limit);
  clearTimeout(bufferTimer);
  window.removeEventListener('scroll', allowModel);
  world.removeEventListener('pointerdown', allowModel);
  intro?.removeEventListener('playing', onFilmStart);
  requestAnimationFrame(() => {
    try { prepareViewer(); } catch (error) { showModelError(error); }
  });
}
function allowModel() {
  ready = true;
  beginWhenVisible();
}
function onFilmStart() {
  if (!bufferTimer) bufferTimer = setTimeout(allowModel, 2800);
}
const observer = new IntersectionObserver(entries => {
  const last = entries[entries.length-1];
  visible = last.isIntersecting && last.intersectionRatio >= .16;
  beginWhenVisible();
}, { threshold: .16 });
const limit = setTimeout(allowModel, 14000);
observer.observe(world);
window.addEventListener('scroll', allowModel, {passive:true});
world.addEventListener('pointerdown', allowModel, {passive:true});
intro?.addEventListener('playing', onFilmStart);
if (intro && !intro.paused && intro.readyState >= 3) onFilmStart();
if (scrollY > 0 || location.hash === '#hunger-world') allowModel();
