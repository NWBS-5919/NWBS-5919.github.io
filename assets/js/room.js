/**
 * 바탕화면 가운데의 3D 방.
 * 벌꿀오소리가 방을 돌아다니며 책상에서 코딩하고, 소파에서 TV를 보고, 침대에 누워 휴대폰을 보고, 창밖을 구경한다.
 * three.js는 index.html의 importmap으로 CDN에서 불러온다.
 * @module room
 */

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createLogger } from './logger.js';
import { pickNextActivity, routeBetween, yawToward, stepToward, lerpAngle } from './lib.js';

const log = createLogger('room');

const MODEL_URL = 'assets/models/ratel.glb';
const DRACO_URL = 'https://www.gstatic.com/draco/versioned/decoders/1.5.7/';

/** 방 크기 (모델 키 ≈ 2) */
const ROOM = { x0: -6, x1: 6, z0: -4.5, z1: 4.5, wallH: 3.7, wallT: 0.28 };

/** 가구·벽 색 */
const C = {
  floor: '#e2c49c',
  plank: '#d4b38a',
  wall: '#f6efe4',
  wallSide: '#efe5d6',
  base: '#c9ab84',
  oak: '#d8b98e',
  oakDark: '#b8966c',
  chair: '#5b7fa6',
  sofa: '#8fb3a0',
  sofaDark: '#7a9d8a',
  rug: '#f1d9a7',
  bed: '#f4f1ea',
  blanket: '#f2c45a',
  pillow: '#ffffff',
  tv: '#2a2d33',
  pot: '#d98b62',
  leaf: '#6f9a5b',
  sky: '#bfe0f5',
  frame: '#ffffff',
  laptop: '#c9ccd2',
  phone: '#2b2e35',
};

/** 캐릭터 크기 배율 (원래 키 ≈ 2) */
const SCALE = 1.2;
/** 걸음 속도 (단위/초) */
const WALK_SPEED = 1.8;
/** 행동별로 머무는 시간 (초) */
const STAY = { desk: 11, tv: 9, bed: 9, window: 5 };
/** 방 가운데 빈 바닥: 자리 사이를 오갈 때 지나는 점 */
const HUB = { x: 0.6, z: 0.9 };

/**
 * 행동 자리. stand: 행동을 시작하는 위치, approach: 가구를 피해 들어가는 입구, face: 바라보는 각도.
 * @type {Record<string, {id:string, stand:{x:number,z:number}, approach:{x:number,z:number}, face:number}>}
 */
const SPOTS = {
  desk: { id: 'desk', stand: { x: -3.2, z: -3.05 }, approach: { x: -1.3, z: -3.1 }, face: 0 },
  tv: { id: 'tv', stand: { x: -4.4, z: 3.0 }, approach: { x: -3.3, z: 1.7 }, face: Math.PI / 2 },
  bed: { id: 'bed', stand: { x: 3.0, z: -1.55 }, approach: { x: 3.0, z: -1.2 }, face: Math.PI },
  window: { id: 'window', stand: { x: 0.1, z: -3.3 }, approach: { x: 0.3, z: -2.2 }, face: Math.PI },
};

/* ------------------------------------------------------------ 작은 도구 */

/**
 * 둥근 상자를 만들어 parent에 붙인다. y는 바닥면 높이다.
 * @param {THREE.Object3D} parent 붙일 대상
 * @param {number} w 가로(x)
 * @param {number} h 높이(y)
 * @param {number} d 깊이(z)
 * @param {string|THREE.Material} color 색 또는 재질
 * @param {number} x 중심 x
 * @param {number} y 바닥면 y
 * @param {number} z 중심 z
 * @param {number} [r=0.06] 모서리 반지름
 * @returns {THREE.Mesh} 만든 상자
 */
function box(parent, w, h, d, color, x, y, z, r = 0.06) {
  const rr = Math.min(r, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001);
  const mat = typeof color === 'string' ? new THREE.MeshStandardMaterial({ color, roughness: 0.85 }) : color;
  const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, Math.max(0.001, rr)), mat);
  m.position.set(x, y + h / 2, z);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

/**
 * 원기둥을 만들어 parent에 붙인다. y는 바닥면 높이다.
 * @param {THREE.Object3D} parent 붙일 대상
 * @param {number} rTop 위 반지름
 * @param {number} rBot 아래 반지름
 * @param {number} h 높이
 * @param {string} color 색
 * @param {number} x 중심 x
 * @param {number} y 바닥면 y
 * @param {number} z 중심 z
 * @returns {THREE.Mesh} 만든 원기둥
 */
function cyl(parent, rTop, rBot, h, color, x, y, z) {
  const m = new THREE.Mesh(
    new THREE.CylinderGeometry(rTop, rBot, h, 28),
    new THREE.MeshStandardMaterial({ color, roughness: 0.85 }),
  );
  m.position.set(x, y + h / 2, z);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

/**
 * 화분 하나를 놓는다.
 * @param {THREE.Object3D} parent 붙일 대상
 * @param {number} x 위치 x
 * @param {number} z 위치 z
 * @param {number} [s=1] 크기 배율
 * @param {number} [y=0] 놓을 높이
 * @returns {void}
 */
function plant(parent, x, z, s = 1, y = 0) {
  cyl(parent, 0.32 * s, 0.24 * s, 0.5 * s, C.pot, x, y, z);
  const leafMat = new THREE.MeshStandardMaterial({ color: C.leaf, roughness: 0.9, flatShading: true });
  [[0, 0.95, 0, 0.42], [0.22, 0.78, 0.12, 0.3], [-0.2, 0.8, -0.1, 0.32], [0.05, 1.2, -0.05, 0.28]].forEach(([dx, dy, dz, r]) => {
    const leaf = new THREE.Mesh(new THREE.IcosahedronGeometry(r * s, 0), leafMat);
    leaf.position.set(x + dx * s, y + dy * s, z + dz * s);
    leaf.castShadow = true;
    parent.add(leaf);
  });
}

/**
 * 캔버스로 질감을 만든다.
 * @param {number} w 가로 픽셀
 * @param {number} h 세로 픽셀
 * @param {(g: CanvasRenderingContext2D) => void} draw 그리는 함수
 * @returns {THREE.CanvasTexture} 질감
 */
function canvasTexture(w, h, draw) {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  draw(cv.getContext('2d'));
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/**
 * 노트북 화면용 코드 줄 질감 (세로로 반복해 흘려 보낸다).
 * @returns {THREE.CanvasTexture} 질감
 */
function codeTexture() {
  const colors = ['#7fd1b9', '#f2c45a', '#8ab4f8', '#f28b82', '#c3a6ff', '#e8eaed'];
  const t = canvasTexture(256, 512, (g) => {
    g.fillStyle = '#1f2430';
    g.fillRect(0, 0, 256, 512);
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let y = 10; y < 512; y += 18) {
      let x = 14 + Math.floor(rnd() * 3) * 16;
      const n = 1 + Math.floor(rnd() * 3);
      for (let k = 0; k < n && x < 230; k++) {
        const w = 20 + rnd() * 70;
        g.fillStyle = colors[Math.floor(rnd() * colors.length)];
        g.fillRect(x, y, Math.min(w, 240 - x), 8);
        x += w + 10;
      }
    }
  });
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1, 0.5);
  return t;
}

/**
 * 나무 바닥 질감.
 * @returns {THREE.CanvasTexture} 질감
 */
function floorTexture() {
  const t = canvasTexture(512, 512, (g) => {
    g.fillStyle = C.floor;
    g.fillRect(0, 0, 512, 512);
    g.strokeStyle = C.plank;
    g.lineWidth = 3;
    for (let y = 0; y <= 512; y += 64) {
      g.beginPath(); g.moveTo(0, y); g.lineTo(512, y); g.stroke();
      const off = (y / 64) % 2 ? 170 : 340;
      g.beginPath(); g.moveTo(off, y); g.lineTo(off, y + 64); g.stroke();
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(2, 1.5);
  return t;
}

/* --------------------------------------------------------- 캐릭터 준비 */

/**
 * 동작 하나를 끝 프레임(또는 지정 시각)에 세워 두고 뼈 위치를 잰다.
 * @param {THREE.AnimationMixer} mixer 믹서
 * @param {THREE.AnimationAction} action 잴 동작
 * @param {number} time 잴 시각(초)
 * @param {THREE.Object3D} root 캐릭터 최상위 그룹
 * @param {THREE.Object3D[]} bones 잴 뼈들 (평균 위치를 돌려준다)
 * @returns {THREE.Vector3} root 기준 평균 위치
 */
function measure(mixer, action, time, root, bones) {
  mixer.stopAllAction();
  action.reset().play();
  action.time = time;
  mixer.update(0);
  root.updateMatrixWorld(true);
  const sum = new THREE.Vector3();
  const v = new THREE.Vector3();
  for (const b of bones) sum.add(b.getWorldPosition(v));
  mixer.stopAllAction();
  return root.worldToLocal(sum.divideScalar(bones.length));
}

/**
 * y축 회전을 적용한 xz 오프셋.
 * @param {{x:number, z:number}} o 오프셋
 * @param {number} yaw 회전각
 * @returns {{x:number, z:number}} 돌린 오프셋
 */
function rotXZ(o, yaw) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  return { x: o.x * c + o.z * s, z: -o.x * s + o.z * c };
}

/* ------------------------------------------------------------- 방 꾸미기 */

/**
 * 바닥·벽·창문·장식처럼 캐릭터 자세와 상관없는 것들을 놓는다.
 * @param {THREE.Scene} scene 장면
 * @returns {void}
 */
function buildShell(scene) {
  const { x0, x1, z0, z1, wallH, wallT } = ROOM;
  const W = x1 - x0, D = z1 - z0;
  // 받침과 바닥
  box(scene, W + 0.5, 0.5, D + 0.5, C.base, (x0 + x1) / 2 - 0.1, -0.5, (z0 + z1) / 2 - 0.1, 0.2);
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(W, D),
    new THREE.MeshStandardMaterial({ map: floorTexture(), roughness: 0.9 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.set((x0 + x1) / 2, 0.001, (z0 + z1) / 2);
  floor.receiveShadow = true;
  scene.add(floor);
  // 뒷벽, 왼쪽 벽
  box(scene, W + wallT, wallH, wallT, C.wall, (x0 + x1) / 2 - wallT / 2, 0, z0 - wallT / 2, 0.04);
  box(scene, wallT, wallH, D, C.wallSide, x0 - wallT / 2, 0, (z0 + z1) / 2, 0.04);
  // 걸레받이
  box(scene, W, 0.16, 0.06, C.oakDark, (x0 + x1) / 2, 0, z0 + 0.03, 0.02);
  box(scene, 0.06, 0.16, D, C.oakDark, x0 + 0.03, 0, (z0 + z1) / 2, 0.02);

  // 창문 (뒷벽 가운데)
  const wx = 0.15, wy = 1.5, ww = 2.2, wh = 1.7;
  box(scene, ww + 0.2, wh + 0.2, 0.08, C.frame, wx, wy - 0.1, z0 + 0.04, 0.04);
  const sky = canvasTexture(128, 128, (g) => {
    const gr = g.createLinearGradient(0, 0, 0, 128);
    gr.addColorStop(0, '#9fd0f0');
    gr.addColorStop(1, '#e6f4fb');
    g.fillStyle = gr;
    g.fillRect(0, 0, 128, 128);
    g.fillStyle = '#ffffff';
    [[30, 40, 14], [44, 36, 18], [60, 42, 12], [92, 80, 10], [104, 76, 14]].forEach(([x, y, r]) => {
      g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    });
  });
  const pane = new THREE.Mesh(new THREE.PlaneGeometry(ww, wh), new THREE.MeshBasicMaterial({ map: sky }));
  pane.position.set(wx, wy + wh / 2, z0 + 0.09);
  scene.add(pane);
  box(scene, 0.07, wh, 0.05, C.frame, wx, wy, z0 + 0.11, 0.02);
  box(scene, ww, 0.07, 0.05, C.frame, wx, wy + wh / 2 - 0.035, z0 + 0.11, 0.02);
  box(scene, ww + 0.3, 0.08, 0.28, C.frame, wx, wy - 0.12, z0 + 0.14, 0.03); // 창턱
  plant(scene, wx + 0.75, z0 + 0.18, 0.42, wy - 0.04);

  // 책상 위 벽에 붙은 코드 포스터
  const poster = canvasTexture(128, 160, (g) => {
    g.fillStyle = '#2f3a4f';
    g.fillRect(0, 0, 128, 160);
    g.strokeStyle = '#f2c45a';
    g.lineWidth = 10;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.beginPath(); g.moveTo(44, 56); g.lineTo(24, 80); g.lineTo(44, 104); g.stroke();
    g.beginPath(); g.moveTo(84, 56); g.lineTo(104, 80); g.lineTo(84, 104); g.stroke();
    g.strokeStyle = '#7fd1b9';
    g.beginPath(); g.moveTo(72, 50); g.lineTo(56, 110); g.stroke();
  });
  const pm = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 1.12), new THREE.MeshStandardMaterial({ map: poster, roughness: 0.8 }));
  pm.position.set(-3.6, 2.55, z0 + 0.02);
  scene.add(pm);
  // 왼쪽 벽 액자 두 개
  [[-0.6, '#f28b82'], [0.5, '#8ab4f8']].forEach(([dz, col], i) => {
    box(scene, 0.06, 0.8, 0.66, C.frame, x0 + 0.04, 2.35 + i * 0.2, 0.6 + dz, 0.02);
    box(scene, 0.03, 0.62, 0.48, col, x0 + 0.08, 2.44 + i * 0.2, 0.6 + dz, 0.01);
  });
  // 책장 (왼쪽 벽, 소파와 책상 사이)
  const bx = x0 + 0.35, bz = -0.6;
  box(scene, 0.6, 2.1, 1.3, C.oak, bx, 0, bz, 0.04);
  const bookCols = ['#f28b82', '#8ab4f8', '#f2c45a', '#7fd1b9', '#c3a6ff', '#ffffff'];
  [0.45, 1.15].forEach((sy, row) => {
    box(scene, 0.62, 0.05, 1.3, C.oakDark, bx, sy - 0.05, bz, 0.01);
    for (let k = 0; k < 6; k++) {
      const h = 0.42 + ((k * 7 + row * 3) % 4) * 0.06;
      box(scene, 0.4, h, 0.13, bookCols[(k + row * 2) % bookCols.length], bx + 0.02, sy, bz - 0.5 + k * 0.17, 0.015);
    }
  });
  plant(scene, bx, bz, 0.4, 2.1);

  // 러그, 화분
  const rug = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 1.9, 0.03, 48), new THREE.MeshStandardMaterial({ color: C.rug, roughness: 1 }));
  rug.scale.set(1.25, 1, 0.85);
  rug.position.set(HUB.x + 0.2, 0.016, HUB.z + 0.5);
  rug.receiveShadow = true;
  scene.add(rug);
  plant(scene, x1 - 0.55, z1 - 0.7, 0.9);
  plant(scene, -1.7, z0 + 0.45, 0.75);
}

/* ---------------------------------------------------------------- 시작 */

/**
 * 3D 방을 container 안에 띄운다.
 * @param {HTMLElement} container 캔버스를 넣을 요소
 * @param {{labels: Record<string,string>, onStatus?: (text:string) => void, still?: boolean}} opts
 *   labels: 행동 id → 상태 문구, onStatus: 상태가 바뀔 때 부름, still: true면 움직이지 않는 한 장면만 그림
 * @returns {Promise<void>} 모델을 다 불러오면 끝난다. 실패하면 거부된다.
 */
export async function mountRoom(container, { labels, onStatus = () => {}, still = false }) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
  const camDir = new THREE.Vector3(1, 0.82, 1.08).normalize();
  const target = new THREE.Vector3(-0.2, 1.3, 0);
  camera.position.copy(target).addScaledVector(camDir, 40);
  camera.lookAt(target);

  scene.add(new THREE.HemisphereLight('#ffffff', '#d9c4a5', 1.9));
  const sun = new THREE.DirectionalLight('#fff4e0', 2.4);
  sun.position.set(6, 12, 8);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10, near: 1, far: 40 });
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.03;
  scene.add(sun);

  buildShell(scene);

  /** 창 크기에 맞춰 방 전체가 보이도록 카메라를 맞춘다. */
  function resize() {
    const w = container.clientWidth || 1, h = container.clientHeight || 1;
    renderer.setSize(w, h, false);
    const aspect = w / h;
    const halfH = Math.max(5.85, 8.4 / aspect);
    camera.left = -halfH * aspect;
    camera.right = halfH * aspect;
    camera.top = halfH;
    camera.bottom = -halfH;
    camera.updateProjectionMatrix();
  }
  resize();
  new ResizeObserver(resize).observe(container);

  // ----- 캐릭터
  const draco = new DRACOLoader().setDecoderPath(DRACO_URL);
  const gltf = await new GLTFLoader().setDRACOLoader(draco).loadAsync(MODEL_URL);
  const root = new THREE.Group();
  const tilt = new THREE.Group();
  const model = gltf.scene;
  model.position.y = 1.0;
  model.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.frustumCulled = false;
    }
  });
  tilt.add(model);
  tilt.scale.setScalar(SCALE);
  root.add(tilt);
  scene.add(root);

  const bone = (n) => model.getObjectByName(`mixamorig${n}`);
  const hips = bone('Hips'), lHand = bone('LeftHand'), rHand = bone('RightHand'), head = bone('Head');
  const mixer = new THREE.AnimationMixer(model);
  const clips = Object.fromEntries(gltf.animations.map((c) => [c.name, c]));
  const act = Object.fromEntries(Object.entries(clips).map(([k, c]) => [k, mixer.clipAction(c)]));
  for (const k of ['StandToSit', 'Nod']) {
    act[k].setLoop(THREE.LoopOnce, 1);
    act[k].clampWhenFinished = true;
  }
  const sitDur = clips.StandToSit.duration;

  // 앉은 자세의 엉덩이, 타이핑 자세의 손 위치를 재서 가구를 맞춘다
  const sitHips = measure(mixer, act.StandToSit, sitDur - 0.01, root, [hips]);
  const typeHands = measure(mixer, act.Typing, 1.2, root, [lHand, rHand]);
  log.debug('자세 측정', sitHips, typeHands);
  const seatTop = Math.max(0.55, sitHips.y - 0.3);

  // 책상과 의자
  const desk = SPOTS.desk;
  const chairAt = rotXZ(sitHips, desk.face);
  const cx = desk.stand.x + chairAt.x, cz = desk.stand.z + chairAt.z;
  box(scene, 0.95, 0.12, 0.9, C.chair, cx, seatTop - 0.12, cz, 0.06);
  box(scene, 0.95, 1.0, 0.14, C.chair, cx, seatTop - 0.05, cz - 0.42, 0.06);
  cyl(scene, 0.06, 0.06, seatTop - 0.12, '#8e8a82', cx, 0, cz);
  cyl(scene, 0.4, 0.4, 0.06, '#8e8a82', cx, 0, cz);
  const deskTop = Math.max(seatTop + 0.35, typeHands.y - 0.1);
  const deskNear = desk.stand.z + typeHands.z - 0.35;
  const deskD = 1.15, deskX = desk.stand.x + typeHands.x;
  box(scene, 2.5, 0.1, deskD, C.oak, deskX, deskTop - 0.1, deskNear + deskD / 2, 0.04);
  [[-1.15, -0.5], [1.15, -0.5], [-1.15, 0.5], [1.15, 0.5]].forEach(([dx, dz]) =>
    box(scene, 0.09, deskTop - 0.1, 0.09, C.oakDark, deskX + dx, 0, deskNear + deskD / 2 + dz * 0.9, 0.02));
  // 노트북: 손 앞에 키보드, 그 너머에 화면
  const lapZ = desk.stand.z + typeHands.z + 0.05;
  box(scene, 0.95, 0.04, 0.62, C.laptop, deskX, deskTop, lapZ, 0.03);
  const lid = new THREE.Group();
  lid.position.set(deskX, deskTop + 0.04, lapZ + 0.3);
  lid.rotation.x = -0.22;
  scene.add(lid);
  box(lid, 0.95, 0.66, 0.035, C.laptop, 0, 0, 0, 0.03);
  const code = codeTexture();
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 0.56), new THREE.MeshBasicMaterial({ map: code }));
  screen.position.set(0, 0.33, -0.02);
  screen.rotation.y = Math.PI;
  lid.add(screen);
  const sticker = new THREE.Mesh(new THREE.CircleGeometry(0.09, 24), new THREE.MeshStandardMaterial({ color: C.blanket }));
  sticker.position.set(0.18, 0.4, 0.02);
  lid.add(sticker);
  cyl(scene, 0.09, 0.08, 0.2, '#ffffff', deskX + 0.9, deskTop, lapZ - 0.05); // 머그컵

  // 소파와 TV
  const tv = SPOTS.tv;
  const sofaAt = rotXZ(sitHips, tv.face);
  const sx = tv.stand.x + sofaAt.x, sz = tv.stand.z + sofaAt.z;
  const sofaBack = ROOM.x0 + 0.05;
  const seatFront = sx + 0.5;
  const sofaW = 2.6;
  box(scene, seatFront - sofaBack, seatTop - 0.18, sofaW, C.sofaDark, (seatFront + sofaBack) / 2, 0, sz, 0.12);
  box(scene, seatFront - sofaBack - 0.35, 0.2, sofaW - 0.5, C.sofa, (seatFront + sofaBack + 0.35) / 2, seatTop - 0.2, sz, 0.1);
  box(scene, 0.38, 1.25, sofaW, C.sofa, sofaBack + 0.19, seatTop - 0.2, sz, 0.14);
  [-1, 1].forEach((s) => box(scene, seatFront - sofaBack, 0.62, 0.28, C.sofaDark, (seatFront + sofaBack) / 2, seatTop - 0.2, sz + s * (sofaW / 2 - 0.14), 0.12));
  box(scene, 0.22, 0.45, 0.45, C.blanket, sofaBack + 0.48, seatTop, sz + 0.85, 0.1); // 쿠션
  const tvX = -1.0;
  box(scene, 0.75, 0.62, 2.0, C.oak, tvX, 0, sz, 0.05);
  box(scene, 0.12, 0.08, 0.5, C.tv, tvX, 0.62, sz, 0.02);
  box(scene, 0.12, 1.05, 1.8, C.tv, tvX, 0.7, sz, 0.04);
  const tvScreenMat = new THREE.MeshBasicMaterial({ color: '#30343c' });
  const tvScreen = new THREE.Mesh(new THREE.PlaneGeometry(1.66, 0.92), tvScreenMat);
  tvScreen.position.set(tvX - 0.065, 0.7 + 0.525, sz);
  tvScreen.rotation.y = -Math.PI / 2;
  scene.add(tvScreen);
  const tvLight = new THREE.PointLight('#8ab4f8', 0, 7, 1.2);
  tvLight.position.set(tvX - 0.6, 1.3, sz);
  scene.add(tvLight);

  // 침대
  const bedX0 = 1.6, bedX1 = 5.75, bedZ0 = ROOM.z0 + 0.05, bedZ1 = -2.15;
  const bedZ = (bedZ0 + bedZ1) / 2, bedXc = (bedX0 + bedX1) / 2;
  box(scene, bedX1 - bedX0, 0.42, bedZ1 - bedZ0, C.oak, bedXc, 0, bedZ, 0.06);
  box(scene, 0.18, 1.35, bedZ1 - bedZ0, C.oakDark, bedX1 - 0.09, 0, bedZ, 0.06);
  const mattressTop = 0.42 + 0.34;
  box(scene, bedX1 - bedX0 - 0.25, 0.34, bedZ1 - bedZ0 - 0.1, C.bed, bedXc - 0.1, 0.42, bedZ, 0.12);
  box(scene, 0.62, 0.2, 1.2, C.pillow, bedX1 - 0.55, mattressTop, bedZ, 0.1);
  box(scene, 1.9, 0.08, bedZ1 - bedZ0 - 0.02, C.blanket, bedX0 + 1.0, mattressTop - 0.02, bedZ, 0.04);
  // 누운 자세: 발끝이 이 점, 머리는 +x(베개) 쪽
  const lie = { x: bedX1 - 0.55 - 2.05 * SCALE, y: mattressTop + 0.36 * SCALE, z: bedZ, yaw: -Math.PI / 2, tilt: -Math.PI / 2 };

  // 휴대폰
  const phone = new THREE.Group();
  box(phone, 0.26, 0.48, 0.04, C.phone, 0, -0.24, 0, 0.04);
  const phoneScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.42), new THREE.MeshBasicMaterial({ color: '#9fd0f0' }));
  phoneScreen.position.z = 0.022;
  phone.add(phoneScreen);
  phone.visible = false;
  scene.add(phone);

  // ----- 움직임
  let cur = null;
  /**
   * 동작을 바꾼다. 같은 동작이면 그대로 둔다.
   * @param {string} name 동작 이름
   * @param {number} [fade=0.35] 섞는 시간(초)
   * @param {number} [timeScale=1] 재생 속도 (음수면 거꾸로)
   * @returns {THREE.AnimationAction} 재생 중인 동작
   */
  function play(name, fade = 0.35, timeScale = 1) {
    const next = act[name];
    if (cur === next && timeScale === next.timeScale) return next;
    next.reset();
    next.timeScale = timeScale;
    if (timeScale < 0) next.time = next.getClip().duration;
    next.setEffectiveWeight(1).play();
    if (cur && cur !== next) cur.crossFadeTo(next, fade, false);
    cur = next;
    return next;
  }

  // 화면 밖이거나 탭이 숨으면 시간을 멈춘다. 대기도 이 시간으로 센다.
  const timers = [];
  /**
   * 장면 시간으로 sec초 기다린다.
   * @param {number} sec 초
   * @returns {Promise<void>} 끝나면 풀리는 약속
   */
  const sleep = (sec) => new Promise((resolve) => timers.push({ left: sec, resolve }));
  /** @type {null | ((dt:number) => boolean)} 매 프레임 부르는 진행 함수. true를 돌려주면 끝 */
  let tween = null;
  /**
   * 매 프레임 step(dt)를 부르다가 true가 나오면 끝낸다.
   * @param {(dt:number) => boolean} step 진행 함수
   * @returns {Promise<void>} 끝나면 풀리는 약속
   */
  const animate = (step) => new Promise((resolve) => {
    tween = (dt) => {
      if (step(dt)) { tween = null; resolve(); }
    };
  });

  /**
   * 정해진 시간 동안 0→1로 진행하는 보간.
   * @param {number} sec 걸리는 시간
   * @param {(t:number) => void} fn t(0~1, 부드럽게)를 받아 상태를 바꾸는 함수
   * @returns {Promise<void>} 끝나면 풀리는 약속
   */
  function over(sec, fn) {
    let el = 0;
    return animate((dt) => {
      el = Math.min(sec, el + dt);
      const t = el / sec;
      fn(t * t * (3 - 2 * t));
      return el >= sec;
    });
  }

  /**
   * 경로를 따라 걷는다.
   * @param {{x:number,z:number}[]} pts 지나갈 점 (첫 점은 지금 위치)
   * @returns {Promise<void>} 도착하면 풀리는 약속
   */
  function walk(pts) {
    let i = 1;
    play('Walking', 0.3);
    onStatus(labels.walk);
    return animate((dt) => {
      if (i >= pts.length) return true;
      const p = { x: root.position.x, z: root.position.z };
      const goal = pts[i];
      const n = stepToward(p, goal, WALK_SPEED * dt);
      if (Math.hypot(goal.x - p.x, goal.z - p.z) > 0.01) {
        root.rotation.y = lerpAngle(root.rotation.y, yawToward(p, goal), Math.min(1, dt * 10));
      }
      root.position.x = n.x;
      root.position.z = n.z;
      if (n.arrived) i++;
      return i >= pts.length;
    });
  }

  /**
   * 제자리에서 각도를 돌린다.
   * @param {number} yaw 목표 각도
   * @returns {Promise<void>} 다 돌면 풀리는 약속
   */
  function turn(yaw) {
    const from = root.rotation.y;
    return over(0.35, (t) => { root.rotation.y = lerpAngle(from, yaw, t); });
  }

  /** 앉아 있던 자세에서 일어선다. */
  async function standUp() {
    play('StandToSit', 0.25, -1.4);
    await sleep(sitDur / 1.4 - 0.15);
  }

  /**
   * 각 행동. 자리에서 하는 일만 하고, 걸어가는 건 run()이 한다.
   * @type {Record<string, {start: () => Promise<void>, stop: () => Promise<void>}>}
   */
  const ACTS = {
    desk: {
      async start() {
        await turn(desk.face);
        play('StandToSit', 0.25);
        await sleep(sitDur - 0.3);
        play('Typing', 0.4);
        typing = true;
        onStatus(labels.desk);
      },
      async stop() { typing = false; await standUp(); },
    },
    tv: {
      async start() {
        await turn(tv.face);
        play('StandToSit', 0.25);
        await sleep(sitDur - 0.3);
        play('SittingIdle', 0.4);
        watching = true;
        onStatus(labels.tv);
      },
      async stop() {
        watching = false;
        tvScreenMat.color.set('#30343c');
        tvLight.intensity = 0;
        await standUp();
      },
    },
    bed: {
      async start() {
        await turn(SPOTS.bed.face);
        play('Idle', 0.3);
        const p0 = root.position.clone(), y0 = root.rotation.y;
        play('LiePhone', 0.7);
        await over(0.9, (t) => {
          root.position.set(p0.x + (lie.x - p0.x) * t, p0.y + (lie.y - p0.y) * Math.sin(t * Math.PI / 2) + Math.sin(t * Math.PI) * 0.35, p0.z + (lie.z - p0.z) * t);
          root.rotation.y = lerpAngle(y0, lie.yaw, t);
          tilt.rotation.x = lie.tilt * t;
        });
        phone.visible = true;
        onStatus(labels.bed);
      },
      async stop() {
        phone.visible = false;
        const stand = SPOTS.bed.stand;
        play('Idle', 0.6);
        await over(0.8, (t) => {
          root.position.set(lie.x + (stand.x - lie.x) * t, lie.y * (1 - t) + Math.sin(t * Math.PI) * 0.3, lie.z + (stand.z - lie.z) * t);
          root.rotation.y = lerpAngle(lie.yaw, SPOTS.bed.face, t);
          tilt.rotation.x = lie.tilt * (1 - t);
        });
        root.position.y = 0;
        tilt.rotation.x = 0;
      },
    },
    window: {
      async start() {
        await turn(SPOTS.window.face);
        play('Idle', 0.3);
        onStatus(labels.window);
        await sleep(1.6);
        play('Nod', 0.3);
        await sleep(clips.Nod.duration - 0.3);
        play('Idle', 0.4);
      },
      async stop() {},
    },
  };

  let typing = false;
  let watching = false;

  // 처음엔 책상에 앉아 코딩 중
  root.position.set(desk.stand.x, 0, desk.stand.z);
  root.rotation.y = desk.face;
  play('Typing', 0);
  act.Typing.time = 3;
  typing = true;
  onStatus(labels.desk);

  /** 행동을 골라 걸어가서 하고, 다시 고르기를 반복한다. */
  async function run() {
    let at = 'desk';
    await sleep(STAY.desk * 0.6);
    for (;;) {
      const next = pickNextActivity(at, Object.keys(STAY));
      await ACTS[at].stop();
      await walk(routeBetween(SPOTS[at], SPOTS[next], HUB));
      await ACTS[next].start();
      await sleep(STAY[next]);
      at = next;
    }
  }

  // ----- 그리기
  const clock = new THREE.Clock();
  let running = !still;
  let onScreen = true;
  let tvT = 0;
  const tvColors = ['#8ab4f8', '#f28b82', '#7fd1b9', '#f2c45a', '#c3a6ff'].map((c) => new THREE.Color(c));
  const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3();

  /**
   * 한 프레임을 진행하고 그린다.
   * @param {number} dt 지난 시간(초)
   * @returns {void}
   */
  function frame(dt) {
    mixer.update(dt);
    for (let i = timers.length - 1; i >= 0; i--) {
      timers[i].left -= dt;
      if (timers[i].left <= 0) timers.splice(i, 1)[0].resolve();
    }
    if (tween) tween(dt);
    if (typing) code.offset.y = (code.offset.y + dt * 0.08) % 1;
    if (watching) {
      tvT += dt * 0.6;
      const k = Math.floor(tvT) % tvColors.length;
      const c = tvColors[k].clone().lerp(tvColors[(k + 1) % tvColors.length], tvT % 1);
      tvScreenMat.color.copy(c);
      tvLight.color.copy(c);
      tvLight.intensity = 6 + Math.sin(tvT * 9) * 1.2;
    }
    if (phone.visible) {
      root.updateMatrixWorld(true);
      lHand.getWorldPosition(v1);
      rHand.getWorldPosition(v2);
      head.getWorldPosition(v3);
      phone.position.copy(v1).add(v2).multiplyScalar(0.5);
      phone.position.y += 0.12;
      phone.lookAt(v3);
    }
    renderer.render(scene, camera);
  }

  /** requestAnimationFrame 반복 */
  function loop() {
    const dt = Math.min(clock.getDelta(), 0.1);
    if (running && onScreen && !document.hidden) frame(dt);
    requestAnimationFrame(loop);
  }

  container.classList.add('is-ready');
  if (still) {
    frame(0);
    return;
  }
  new IntersectionObserver(([e]) => {
    onScreen = e.isIntersecting;
    clock.getDelta();
  }).observe(container);
  document.addEventListener('visibilitychange', () => clock.getDelta());
  run().catch((err) => log.error('행동 반복 중 오류', err));
  clock.getDelta();
  loop();
}
