/**
 * 첫 화면 전체를 채우는 3D 방.
 * 벌꿀오소리가 방을 돌아다니며 책상에서 코딩하고, 소파에서 TV를 보고, 침대에 누워 휴대폰을 보고, 창밖을 구경한다.
 * 카메라는 방 안에서 캐릭터를 부드럽게 따라간다. 캐릭터를 클릭(탭)하면 인사한다.
 * 가구의 앉는 면·등받이·매트리스 높이는 캐릭터 자세마다 몸 표면 점을 재서 맞춘다 (몸이 가구에 파묻히지 않게).
 * three.js는 index.html의 importmap으로 CDN에서 불러온다.
 * @module room
 */

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createLogger } from './logger.js';
import { pickNextActivity, routeBetween, yawToward, stepToward, lerpAngle, seatedExtents, backDepth, boundsOf, rayHitsBox } from './lib.js';

const log = createLogger('room');

const MODEL_URL = 'assets/models/ratel.glb';
const DRACO_URL = 'https://www.gstatic.com/draco/versioned/decoders/1.5.7/';

/** 방 크기. 앞쪽(+z)은 카메라 뒤까지 바닥과 옆벽이 이어진다. */
const ROOM = { x0: -6.5, x1: 6.5, z0: -4.5, zFront: 13, wallH: 7 };

/** 가구·벽 색 */
const C = {
  floor: '#e2c49c',
  plank: '#d4b38a',
  wall: '#f6efe4',
  wallSide: '#f1e7d8',
  oak: '#d8b98e',
  oakDark: '#b8966c',
  chair: '#5b7fa6',
  metal: '#8e8a82',
  sofa: '#8fb3a0',
  sofaDark: '#7a9d8a',
  rug: '#f1d9a7',
  bed: '#f4f1ea',
  blanket: '#f2c45a',
  pillow: '#ffffff',
  tv: '#2a2d33',
  pot: '#d98b62',
  leaf: '#6f9a5b',
  frame: '#ffffff',
  laptop: '#c9ccd2',
  phone: '#2b2e35',
};

/** 캐릭터 크기 배율 (원래 키 ≈ 2) */
const SCALE = 1.2;
/** 의자·소파 좌석 윗면 높이. 다리가 짧아 앉는 동작이 바닥 가까이 내려가므로, 앉을 때 몸을 이만큼 올린다 */
const SEAT_TOP = 0.5;
/** 걸음 속도 (단위/초) */
const WALK_SPEED = 1.8;
/** 행동별로 머무는 시간 (초) */
const STAY = { desk: 12, tv: 10, bed: 10, window: 5 };
/** 방 가운데 빈 바닥: 자리 사이를 오갈 때 지나는 점 */
const HUB = { x: 0.6, z: 0.8 };
/** 카메라가 캐릭터를 따라갈 때 허용하는 범위 (벽 밖이 보이지 않게) */
const FOCUS_BOX = { x0: -3.0, x1: 3.7, z0: -2.4, z1: 2.2 };
/** 카메라 위치 = 초점 + 이 값 */
const CAM_OFFSET = new THREE.Vector3(2.4, 3.9, 8.2);
/** 클릭 판정: 뼈 위치를 감싼 상자를 사방으로 이만큼 넓힌다 (뼈는 몸 안쪽에 있으므로) */
const HIT_PAD = 0.3;
/** 인사 문구를 보여 주는 시간 (밀리초) */
const HELLO_MS = 1600;
/** 하트가 떠올랐다 사라지는 시간 (초) */
const HEART_SEC = 1.5;
/** 앉거나 누워 있을 때 머리만 끄덕이는 시간 (초)과 크기 (라디안) */
const HEAD_NOD = { sec: 0.9, angle: 0.28 };
/** 시간대가 바뀔 때 조명이 옮겨 가는 시간 (초) */
const TOD_SEC = 0.8;

/**
 * 시간대별 조명과 창밖 하늘. 낮은 원래 장면 그대로다.
 * hemi*: 주변광(하늘색·바닥색·세기), sun*: 해(그림자를 만드는 빛), win*: 창가 점광, lamp: 책상 위 따뜻한 점광 세기,
 * clear: 캔버스 바탕색, sky: 창밖 그림(위·가운데·아래 색, 구름, 노을 해, 별, 달)
 */
const TIME_LOOKS = {
  day: {
    hemiSky: '#ffffff', hemiGround: '#d9c4a5', hemi: 1.7,
    sun: '#fff4e0', sunI: 2.3,
    win: '#dff1ff', winI: 4,
    lamp: 0,
    clear: '#f6efe4',
    sky: { top: '#9fd0f0', mid: '#c3e2f5', bottom: '#e6f4fb', cloud: '#ffffff', cloudA: 1, glow: '#fff3c4', glowA: 0, starA: 0, moonA: 0 },
  },
  evening: {
    hemiSky: '#ffd6ae', hemiGround: '#b98a6a', hemi: 1.2,
    sun: '#ff9d5c', sunI: 1.9,
    win: '#ffb27a', winI: 3.6,
    lamp: 2.5,
    clear: '#ecd0b4',
    sky: { top: '#6f7fb8', mid: '#f2a37a', bottom: '#ffd59a', cloud: '#ffc6a3', cloudA: 0.85, glow: '#fff3c4', glowA: 0.95, starA: 0, moonA: 0 },
  },
  night: {
    hemiSky: '#7f8cc4', hemiGround: '#2e2a3a', hemi: 0.42,
    sun: '#8fa3e0', sunI: 0.3,
    win: '#6f86d6', winI: 1.6,
    lamp: 7,
    clear: '#1a1c26',
    sky: { top: '#0b1230', mid: '#16224a', bottom: '#273a6c', cloud: '#3a4670', cloudA: 0.35, glow: '#fff3c4', glowA: 0, starA: 1, moonA: 1 },
  },
};

/** 밤하늘 별 위치 (128×128 캔버스 기준 x, y, 반지름) */
const STARS = [[12, 14, 1.2], [28, 30, 0.9], [48, 10, 1.1], [70, 22, 0.8], [84, 8, 1.3], [110, 18, 0.9], [118, 44, 1], [20, 56, 0.8], [58, 48, 1], [100, 60, 0.8], [36, 76, 0.9], [76, 70, 0.7]];

/**
 * 두 시간대 모습 사이를 보간한다. 색 문자열은 색으로, 숫자는 숫자로, 객체는 안쪽까지 섞는다.
 * @param {object} a 시작 모습
 * @param {object} b 끝 모습
 * @param {number} t 0~1
 * @returns {object} 섞인 모습
 */
function mixLook(a, b, t) {
  /** @type {Record<string, any>} */
  const out = {};
  for (const k of Object.keys(b)) {
    const x = a[k], y = b[k];
    if (typeof y === 'number') out[k] = x + (y - x) * t;
    else if (typeof y === 'string') out[k] = `#${new THREE.Color(x).lerp(new THREE.Color(y), t).getHexString()}`;
    else out[k] = mixLook(x, y, t);
  }
  return out;
}

/**
 * 창밖 하늘을 그린다. 낮에는 구름, 저녁에는 지평선 쪽 노을 해, 밤에는 별과 달.
 * @param {CanvasRenderingContext2D} g 128×128 캔버스
 * @param {typeof TIME_LOOKS.day.sky} k 하늘 모습
 * @returns {void}
 */
function drawSky(g, k) {
  const gr = g.createLinearGradient(0, 0, 0, 128);
  gr.addColorStop(0, k.top);
  gr.addColorStop(0.55, k.mid);
  gr.addColorStop(1, k.bottom);
  g.globalAlpha = 1;
  g.fillStyle = gr;
  g.fillRect(0, 0, 128, 128);
  if (k.glowA > 0.01) {
    const rg = g.createRadialGradient(92, 118, 4, 92, 118, 60);
    rg.addColorStop(0, k.glow);
    rg.addColorStop(0.25, k.glow);
    rg.addColorStop(1, 'rgba(255,243,196,0)');
    g.globalAlpha = k.glowA;
    g.fillStyle = rg;
    g.fillRect(0, 0, 128, 128);
  }
  if (k.starA > 0.01) {
    g.globalAlpha = k.starA;
    g.fillStyle = '#ffffff';
    for (const [x, y, r] of STARS) { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); }
  }
  if (k.moonA > 0.01) {
    g.globalAlpha = k.moonA;
    g.fillStyle = '#f4f1de';
    g.beginPath(); g.arc(96, 30, 9, 0, Math.PI * 2); g.fill();
    g.fillStyle = k.top; // 초승달 모양으로 한쪽을 가린다
    g.beginPath(); g.arc(100, 27, 8, 0, Math.PI * 2); g.fill();
  }
  if (k.cloudA > 0.01) {
    g.globalAlpha = k.cloudA;
    g.fillStyle = k.cloud;
    [[30, 40, 14], [44, 36, 18], [60, 42, 12], [92, 80, 10], [104, 76, 14]].forEach(([x, y, r]) => {
      g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    });
  }
  g.globalAlpha = 1;
}

/* ------------------------------------------------------------ 작은 도구 */

/**
 * 둥근 상자를 만들어 parent에 붙인다. y는 바닥면 높이다.
 * @param {THREE.Object3D} parent 붙일 대상
 * @param {number} w 가로(x)
 * @param {number} h 높이(y)
 * @param {number} d 깊이(z)
 * @param {string} color 색
 * @param {number} x 중심 x
 * @param {number} y 바닥면 y
 * @param {number} z 중심 z
 * @param {number} [r=0.06] 모서리 반지름
 * @returns {THREE.Mesh} 만든 상자
 */
function box(parent, w, h, d, color, x, y, z, r = 0.06) {
  const rr = Math.max(0.001, Math.min(r, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001));
  const m = new THREE.Mesh(
    new RoundedBoxGeometry(w, h, d, 3, rr),
    new THREE.MeshStandardMaterial({ color, roughness: 0.85 }),
  );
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
 * 인사할 때 머리 위에 뜨는 하트 질감.
 * @returns {THREE.CanvasTexture} 질감
 */
function heartTexture() {
  return canvasTexture(128, 128, (g) => {
    g.beginPath();
    g.moveTo(64, 108);
    g.bezierCurveTo(18, 78, 10, 52, 22, 34);
    g.bezierCurveTo(36, 14, 60, 20, 64, 40);
    g.bezierCurveTo(68, 20, 92, 14, 106, 34);
    g.bezierCurveTo(118, 52, 110, 78, 64, 108);
    g.closePath();
    g.lineJoin = 'round';
    g.lineWidth = 10;
    g.strokeStyle = '#ffffff';
    g.stroke();
    g.fillStyle = '#ef5d5d';
    g.fill();
  });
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
 * @param {number} rx 가로 반복 수
 * @param {number} rz 세로 반복 수
 * @returns {THREE.CanvasTexture} 질감
 */
function floorTexture(rx, rz) {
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
  t.repeat.set(rx, rz);
  t.anisotropy = 4;
  return t;
}

/**
 * 캐릭터 기준 좌표를 y축 회전과 위치로 방 좌표로 옮긴다.
 * @param {{x:number, z:number}} o 캐릭터 기준 xz
 * @param {number} yaw 캐릭터가 바라보는 각도
 * @param {{x:number, z:number}} at 캐릭터 위치
 * @returns {{x:number, z:number}} 방 좌표
 */
function toWorld(o, yaw, at) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  return { x: at.x + o.x * c + o.z * s, z: at.z - o.x * s + o.z * c };
}

/* ------------------------------------------------------------- 방 꾸미기 */

/**
 * 바닥·벽·창문·장식처럼 캐릭터 자세와 상관없는 것들을 놓는다.
 * @param {THREE.Scene} scene 장면
 * @returns {{poster?: THREE.Mesh, sky?: THREE.CanvasTexture}} 나중에 켜고 끌 소품, 시간대에 따라 다시 그릴 창밖 하늘
 */
function buildShell(scene) {
  /** @type {{poster?: THREE.Mesh, sky?: THREE.CanvasTexture}} */
  const shell = {};
  const { x0, x1, z0, zFront, wallH } = ROOM;
  const W = x1 - x0, D = zFront - z0;
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(W, D),
    new THREE.MeshStandardMaterial({ map: floorTexture(W / 5, D / 5), roughness: 0.9 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.set((x0 + x1) / 2, 0, (z0 + zFront) / 2);
  floor.receiveShadow = true;
  scene.add(floor);
  // 벽 세 면 (뒤·왼쪽·오른쪽)
  box(scene, W + 0.6, wallH, 0.3, C.wall, (x0 + x1) / 2, 0, z0 - 0.15, 0.02);
  box(scene, 0.3, wallH, D, C.wallSide, x0 - 0.15, 0, (z0 + zFront) / 2, 0.02);
  box(scene, 0.3, wallH, D, C.wallSide, x1 + 0.15, 0, (z0 + zFront) / 2, 0.02);
  // 걸레받이
  box(scene, W, 0.16, 0.06, C.oakDark, (x0 + x1) / 2, 0, z0 + 0.03, 0.02);
  box(scene, 0.06, 0.16, D, C.oakDark, x0 + 0.03, 0, (z0 + zFront) / 2, 0.02);
  box(scene, 0.06, 0.16, D, C.oakDark, x1 - 0.03, 0, (z0 + zFront) / 2, 0.02);

  // 창문 (뒷벽 가운데)
  const wx = -0.2, wy = 1.6, ww = 2.4, wh = 1.9;
  box(scene, ww + 0.22, wh + 0.22, 0.08, C.frame, wx, wy - 0.11, z0 + 0.04, 0.04);
  const sky = canvasTexture(128, 128, (g) => drawSky(g, TIME_LOOKS.day.sky));
  shell.sky = sky;
  const pane = new THREE.Mesh(new THREE.PlaneGeometry(ww, wh), new THREE.MeshBasicMaterial({ map: sky }));
  pane.position.set(wx, wy + wh / 2, z0 + 0.09);
  scene.add(pane);
  box(scene, 0.07, wh, 0.05, C.frame, wx, wy, z0 + 0.11, 0.02);
  box(scene, ww, 0.07, 0.05, C.frame, wx, wy + wh / 2 - 0.035, z0 + 0.11, 0.02);
  box(scene, ww + 0.3, 0.08, 0.3, C.frame, wx, wy - 0.12, z0 + 0.15, 0.03); // 창턱
  plant(scene, wx + 0.8, z0 + 0.18, 0.42, wy - 0.04);

  // 책상 위 코드 포스터
  const poster = canvasTexture(128, 160, (g) => {
    g.fillStyle = '#2f3a4f';
    g.fillRect(0, 0, 128, 160);
    g.lineWidth = 10;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.strokeStyle = '#f2c45a';
    g.beginPath(); g.moveTo(44, 56); g.lineTo(24, 80); g.lineTo(44, 104); g.stroke();
    g.beginPath(); g.moveTo(84, 56); g.lineTo(104, 80); g.lineTo(84, 104); g.stroke();
    g.strokeStyle = '#7fd1b9';
    g.beginPath(); g.moveTo(72, 50); g.lineTo(56, 110); g.stroke();
  });
  const pm = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 1.18), new THREE.MeshStandardMaterial({ map: poster, roughness: 0.8 }));
  pm.position.set(-3.6, 2.9, z0 + 0.02);
  scene.add(pm);
  shell.poster = pm;
  // 오른쪽 벽 액자 (침대 위)
  [[-0.9, '#f28b82'], [0.2, '#8ab4f8']].forEach(([dz, col], i) => {
    box(scene, 0.06, 0.8, 0.66, C.frame, x1 - 0.04, 2.3 + i * 0.25, -3.0 + dz, 0.02);
    box(scene, 0.03, 0.62, 0.48, col, x1 - 0.08, 2.39 + i * 0.25, -3.0 + dz, 0.01);
  });
  // 책장 (왼쪽 벽)
  const bx = x0 + 0.35, bz = -2.4;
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
  const rug = new THREE.Mesh(new THREE.CylinderGeometry(2.0, 2.0, 0.03, 48), new THREE.MeshStandardMaterial({ color: C.rug, roughness: 1 }));
  rug.scale.set(1.3, 1, 0.85);
  rug.position.set(HUB.x + 0.2, 0.016, HUB.z + 0.4);
  rug.receiveShadow = true;
  scene.add(rug);
  plant(scene, x1 - 0.6, 2.4, 0.95);
  plant(scene, x0 + 0.55, 1.9, 0.8);
  plant(scene, x0 + 0.55, z0 + 0.55, 0.85);
  plant(scene, 1.45, z0 + 0.45, 0.7);
  return shell;
}

/* ---------------------------------------------------------- 몸 표면 재기 */

/**
 * 지금 자세에서 캐릭터 몸 표면 점들을 root 기준 좌표로 모은다.
 * @param {THREE.SkinnedMesh} mesh 캐릭터 메쉬
 * @param {THREE.Object3D} root 캐릭터 최상위 그룹
 * @param {number} [step=3] 몇 개마다 하나씩 볼지
 * @returns {{x:number,y:number,z:number}[]} 점 목록
 */
function sampleBody(mesh, root, step = 3) {
  root.updateMatrixWorld(true);
  const inv = root.matrixWorld.clone().invert();
  const n = mesh.geometry.attributes.position.count;
  const v = new THREE.Vector3();
  const out = [];
  for (let i = 0; i < n; i += step) {
    mesh.getVertexPosition(i, v);
    v.applyMatrix4(mesh.matrixWorld).applyMatrix4(inv);
    out.push({ x: v.x, y: v.y, z: v.z });
  }
  return out;
}

/* ---------------------------------------------------------------- 시작 */

/**
 * 3D 방을 container 안에 띄운다.
 * @param {HTMLElement} container 캔버스를 넣을 요소
 * @param {{labels: Record<string,string>, onStatus?: (text:string) => void, still?: boolean, sidePanels?: () => {left:number, right:number}, viewShiftY?: () => number, compactView?: () => boolean}} opts
 *   labels: 행동 id → 상태 문구, onStatus: 상태가 바뀔 때 부름, still: true면 움직이지 않는 한 장면만 그림,
 *   sidePanels: 화면 양옆을 가리는 위젯 폭(px). 캐릭터가 그 사이 가운데에 보이도록 화면을 민다.
 *   viewShiftY: 화면을 위아래로 미는 정도(화면 높이에 대한 비율, 양수면 장면이 아래로 내려감). 폰 세로 화면에서
 *   캐릭터를 위젯과 아이콘 사이에 두려고 쓴다. 기본은 0이라 다른 화면에는 영향이 없다.
 *   compactView: true면 벽 포스터를 숨긴다. 폰에서 위젯 사이로 포스터가 비치는 것을 막는다.
 *   labels.hello가 있으면 캐릭터를 클릭했을 때 잠깐 그 문구를 보여 준다.
 *   timeOfDay: 처음 시간대 ('day' | 'evening' | 'night', 기본 'day').
 * @returns {Promise<{setTimeOfDay: (phase: 'day'|'evening'|'night', opts?: {instant?: boolean}) => void, greetAt: (clientX: number, clientY: number) => boolean}>}
 *   모델을 다 불러오면 방 조작 함수를 돌려준다. 실패하면 거부된다.
 *   setTimeOfDay: 조명·창밖을 그 시간대로 TOD_SEC초 동안 옮긴다 (still이거나 instant면 바로).
 *   greetAt: 화면 좌표가 캐릭터에 닿으면 인사하고 true를 돌려준다.
 */
export async function mountRoom(container, { labels, onStatus = () => {}, still = false, sidePanels = () => ({ left: 0, right: 0 }), viewShiftY = () => 0, compactView = () => false, timeOfDay = 'day' }) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.setClearColor('#f6efe4');
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 80);

  const hemi = new THREE.HemisphereLight('#ffffff', '#d9c4a5', 1.7);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight('#fff4e0', 2.3);
  sun.position.set(5, 11, 9);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10, near: 1, far: 40 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  scene.add(sun);
  const windowLight = new THREE.PointLight('#dff1ff', 4, 9, 1.4);
  windowLight.position.set(-0.2, 2.6, ROOM.z0 + 1.2);
  scene.add(windowLight);

  const shell = buildShell(scene);

  // 상태 문구. 인사 문구를 보여 주는 동안 바뀐 상태는 기억해 두었다가 인사가 끝나면 보여 준다.
  let statusText = '';
  let helloTimer = 0;
  /**
   * 지금 하는 일 문구를 바꾼다.
   * @param {string} text 문구
   * @returns {void}
   */
  function say(text) {
    statusText = text;
    if (!helloTimer) onStatus(text);
  }
  /**
   * 인사 문구를 HELLO_MS 동안 보여 준 뒤 원래 문구로 되돌린다.
   * @returns {void}
   */
  function sayHello() {
    if (!labels.hello) return;
    clearTimeout(helloTimer);
    onStatus(labels.hello);
    helloTimer = setTimeout(() => {
      helloTimer = 0;
      onStatus(statusText);
    }, HELLO_MS);
  }

  /** 화면 크기에 맞춰 카메라 비율과 옆 위젯만큼 민 화면을 맞춘다. */
  function resize() {
    const w = container.clientWidth || 1, h = container.clientHeight || 1;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = camera.aspect < 1 ? 48 : 36;
    const { left, right } = sidePanels();
    const shift = (left - right) / 2;
    const shiftY = (viewShiftY() || 0) * h;
    if (shell.poster) shell.poster.visible = !compactView();
    if (shift || shiftY) camera.setViewOffset(w, h, -shift, -shiftY, w, h);
    else camera.clearViewOffset();
    camera.updateProjectionMatrix();
  }
  resize();

  // ----- 캐릭터
  const draco = new DRACOLoader().setDecoderPath(DRACO_URL);
  const gltf = await new GLTFLoader().setDRACOLoader(draco).loadAsync(MODEL_URL);
  const root = new THREE.Group();
  const tilt = new THREE.Group();
  const model = gltf.scene;
  model.position.y = 1.0;
  let body = null;
  model.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.frustumCulled = false;
    }
    if (o.isSkinnedMesh) body = o;
  });
  tilt.add(model);
  tilt.scale.setScalar(SCALE);
  root.add(tilt);
  scene.add(root);

  const bone = (n) => model.getObjectByName(`mixamorig${n}`);
  const hips = bone('Hips'), lHand = bone('LeftHand'), rHand = bone('RightHand'), head = bone('Head');
  const headTop = bone('HeadTop_End') ?? head;
  const mixer = new THREE.AnimationMixer(model);
  const clips = Object.fromEntries(gltf.animations.map((c) => [c.name, c]));
  const act = Object.fromEntries(Object.entries(clips).map(([k, c]) => [k, mixer.clipAction(c)]));
  for (const k of ['StandToSit', 'Nod']) {
    act[k].setLoop(THREE.LoopOnce, 1);
    act[k].clampWhenFinished = true;
  }
  const sitDur = clips.StandToSit.duration;

  /**
   * 한 동작의 한 순간으로 캐릭터를 세우고 몸 치수를 잰다. (root는 원점, 정면 +z)
   * @param {string} name 동작 이름
   * @param {number} time 시각(초)
   * @returns {{pts: {x:number,y:number,z:number}[], hips: THREE.Vector3, hands: THREE.Vector3}} 몸 표면 점과 뼈 위치
   */
  function poseAt(name, time) {
    mixer.stopAllAction();
    act[name].reset().play();
    act[name].time = time;
    mixer.update(0);
    root.updateMatrixWorld(true);
    const local = (b) => root.worldToLocal(b.getWorldPosition(new THREE.Vector3()));
    const out = {
      pts: sampleBody(body, root),
      hips: local(hips),
      hands: local(lHand).add(local(rHand)).multiplyScalar(0.5),
    };
    mixer.stopAllAction();
    return out;
  }
  const typing = poseAt('Typing', 1.2);
  const seatedT = seatedExtents(typing.pts, typing.hips);
  const sitting = poseAt('SittingIdle', 0.5);
  const seatedS = seatedExtents(sitting.pts, sitting.hips);
  const lying = poseAt('LiePhone', 0);
  const lieDepth = backDepth(lying.pts, lying.hips.y);
  log.debug('몸 치수', JSON.stringify({ seatedT, seatedS, lieDepth, typingHips: typing.hips, sittingHips: sitting.hips, hands: typing.hands }));

  // ----- 책상 (뒷벽 왼쪽, 카메라 쪽을 보고 앉음)
  // 서 있는 채로 책상에 붙으면 몸이 상판에 박히므로, 떨어져 앉은 뒤 의자째 당겨 붙는다
  const deskFace = 0;
  const raiseT = SEAT_TOP - seatedT.seatY;
  const scoot = 0.45;
  const deskD = 1.0, deskW = 2.6, deskX = -3.4;
  const deskIn = { x: deskX - typing.hands.x, z: ROOM.z0 + 0.32 + scoot - seatedT.backZ };
  const deskOut = { x: deskIn.x, z: deskIn.z - scoot };
  const handsW = toWorld(typing.hands, deskFace, deskIn);
  const deskNear = handsW.z - 0.3; // 손이 상판 앞 끝에서 0.3 안쪽에 온다
  const deskTop = typing.hands.y + raiseT - 0.07;
  box(scene, deskW, 0.09, deskD, C.oak, deskX, deskTop - 0.09, deskNear + deskD / 2, 0.04);
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) =>
    box(scene, 0.09, deskTop - 0.09, 0.09, C.oakDark, deskX + sx * (deskW / 2 - 0.1), 0, deskNear + deskD / 2 + sz * (deskD / 2 - 0.1), 0.02));
  // 노트북: 손 밑에 키보드, 그 너머(카메라 쪽)에 화면이 캐릭터를 본다
  const lapZ = handsW.z + 0.12;
  box(scene, 0.95, 0.035, 0.6, C.laptop, handsW.x, deskTop, lapZ, 0.03);
  const lid = new THREE.Group();
  lid.position.set(handsW.x, deskTop + 0.035, lapZ + 0.29);
  lid.rotation.x = 0.2;
  scene.add(lid);
  box(lid, 0.95, 0.64, 0.035, C.laptop, 0, 0, 0, 0.03);
  const code = codeTexture();
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 0.55), new THREE.MeshBasicMaterial({ map: code }));
  screen.position.set(0, 0.32, -0.02);
  screen.rotation.y = Math.PI;
  lid.add(screen);
  const sticker = new THREE.Mesh(new THREE.CircleGeometry(0.09, 24), new THREE.MeshStandardMaterial({ color: C.blanket }));
  sticker.position.set(0.2, 0.42, 0.02);
  lid.add(sticker);
  cyl(scene, 0.09, 0.08, 0.2, '#ffffff', handsW.x + 0.85, deskTop, lapZ - 0.05); // 머그컵
  // 저녁·밤에 켜지는 책상 위 따뜻한 불빛 (노트북 화면과 스탠드 불빛 느낌)
  const deskLamp = new THREE.PointLight('#ffb866', 0, 5.5, 1.5);
  deskLamp.position.set(handsW.x, deskTop + 0.85, lapZ + 0.1);
  scene.add(deskLamp);

  // ----- 시간대 (낮·저녁·밤)
  let look = TIME_LOOKS[timeOfDay] ?? TIME_LOOKS.day;
  /** @type {null | {from: object, to: object, t: number}} 진행 중인 시간대 전환 */
  let lookAnim = null;
  const skyCtx = shell.sky?.image.getContext('2d');
  /**
   * 시간대 모습을 조명·바탕색·창밖에 적용한다.
   * @param {typeof TIME_LOOKS.day} k 모습
   * @returns {void}
   */
  function applyLook(k) {
    hemi.color.set(k.hemiSky);
    hemi.groundColor.set(k.hemiGround);
    hemi.intensity = k.hemi;
    sun.color.set(k.sun);
    sun.intensity = k.sunI;
    windowLight.color.set(k.win);
    windowLight.intensity = k.winI;
    deskLamp.intensity = k.lamp;
    renderer.setClearColor(k.clear);
    if (skyCtx) {
      drawSky(skyCtx, k.sky);
      shell.sky.needsUpdate = true;
    }
  }
  applyLook(look);
  plant(scene, deskX - 1.0, deskNear + 0.55, 0.35, deskTop);

  // 의자: 비어 있을 땐 옆에 빼 두고, 앉을 때 엉덩이 밑으로 밀어 넣는다
  const chair = new THREE.Group();
  const seatDepth = 0.8;
  // 의자 기준점 = 좌석 뒤쪽 끝(등받이 앞면). 좌석은 -z 쪽으로 뻗는다
  box(chair, 0.95, 0.1, seatDepth, C.chair, 0, SEAT_TOP - 0.1, -seatDepth / 2, 0.05);
  box(chair, 0.95, 0.7, 0.12, C.chair, 0, SEAT_TOP + 0.4, 0.06, 0.05);
  [-0.35, 0.35].forEach((sx) => box(chair, 0.06, 0.5, 0.06, C.metal, sx, SEAT_TOP - 0.05, 0.06, 0.02));
  cyl(chair, 0.05, 0.05, SEAT_TOP - 0.1, C.metal, 0, 0, -seatDepth / 2);
  cyl(chair, 0.38, 0.38, 0.06, C.metal, 0, 0, -seatDepth / 2);
  const chairYaw = deskFace + Math.PI; // 의자 앞(-z)이 캐릭터 정면과 같은 쪽
  scene.add(chair);
  const chairAt = (at) => toWorld({ x: typing.hips.x, z: seatedT.backZ - 0.03 }, deskFace, at);
  const chairPark = { x: chairAt(deskOut).x - 1.25, z: chairAt(deskOut).z + 0.15 };

  // ----- 소파 (왼쪽 벽, +x를 보고 앉음)와 TV
  const sofaFace = Math.PI / 2, sofaZ = 4.6, sofaW = 2.8;
  const backFront = ROOM.x0 + 0.48; // 등받이 앞면
  const raiseS = SEAT_TOP - seatedS.seatY;
  const sofaIn = { x: backFront - seatedS.backZ + 0.02, z: sofaZ };
  const sofaOut = { x: sofaIn.x + 0.4, z: sofaZ };
  const seatFront = sofaIn.x + 0.2;
  const seatY = SEAT_TOP;
  box(scene, seatFront - ROOM.x0, seatY - 0.22, sofaW, C.sofaDark, (seatFront + ROOM.x0) / 2, 0, sofaZ, 0.12);
  box(scene, seatFront - backFront, 0.24, sofaW - 0.56, C.sofa, (seatFront + backFront) / 2, seatY - 0.24, sofaZ, 0.1);
  box(scene, backFront - ROOM.x0, seatY + 0.75, sofaW, C.sofa, (backFront + ROOM.x0) / 2, 0, sofaZ, 0.14);
  [-1, 1].forEach((s) => box(scene, seatFront - ROOM.x0, seatY + 0.18, 0.28, C.sofaDark, (seatFront + ROOM.x0) / 2, 0, sofaZ + s * (sofaW / 2 - 0.14), 0.12));
  box(scene, 0.22, 0.45, 0.45, C.blanket, backFront + 0.12, seatY, sofaZ + 0.85, 0.1); // 쿠션
  const tvX = -2.2, tvZ = sofaZ;
  box(scene, 0.7, 0.62, 2.0, C.oak, tvX, 0, tvZ, 0.05);
  box(scene, 0.12, 0.08, 0.5, C.tv, tvX, 0.62, tvZ, 0.02);
  box(scene, 0.12, 1.05, 1.8, C.tv, tvX, 0.7, tvZ, 0.04);
  const tvScreenMat = new THREE.MeshBasicMaterial({ color: '#30343c' });
  const tvScreen = new THREE.Mesh(new THREE.PlaneGeometry(1.66, 0.92), tvScreenMat);
  tvScreen.position.set(tvX - 0.065, 0.7 + 0.525, tvZ);
  tvScreen.rotation.y = -Math.PI / 2;
  scene.add(tvScreen);
  const tvLight = new THREE.PointLight('#8ab4f8', 0, 7, 1.2);
  tvLight.position.set(tvX - 0.6, 1.4, tvZ);
  scene.add(tvLight);

  // ----- 침대 (뒷벽 오른쪽, 머리는 오른쪽 벽)
  const bedX0 = 2.0, bedX1 = ROOM.x1 - 0.05, bedZ0 = ROOM.z0 + 0.05, bedZ1 = -1.9;
  const bedZ = (bedZ0 + bedZ1) / 2, bedXc = (bedX0 + bedX1) / 2;
  box(scene, bedX1 - bedX0, 0.42, bedZ1 - bedZ0, C.oak, bedXc, 0, bedZ, 0.06);
  box(scene, 0.18, 1.35, bedZ1 - bedZ0, C.oakDark, bedX1 - 0.09, 0, bedZ, 0.06);
  const mattressTop = 0.42 + 0.34;
  box(scene, bedX1 - bedX0 - 0.25, 0.34, bedZ1 - bedZ0 - 0.1, C.bed, bedXc - 0.1, 0.42, bedZ, 0.12);
  const pillowX = bedX1 - 0.6;
  box(scene, 0.62, 0.14, 1.2, C.pillow, pillowX, mattressTop, bedZ, 0.07);
  box(scene, 1.9, 0.06, bedZ1 - bedZ0 - 0.02, C.blanket, bedX0 + 1.0, mattressTop - 0.01, bedZ, 0.03);
  // 누운 자세: 발끝이 이 점, 머리는 +x(베개) 쪽. 등이 매트리스 위에 닿는 높이
  const lieLen = 1.96 * SCALE;
  const lie = { x: pillowX + 0.25 - lieLen, y: mattressTop + lieDepth - 0.04, z: bedZ, yaw: -Math.PI / 2, tilt: -Math.PI / 2 };

  // 휴대폰
  const phone = new THREE.Group();
  box(phone, 0.26, 0.48, 0.04, C.phone, 0, -0.24, 0, 0.04);
  const phoneScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.42), new THREE.MeshBasicMaterial({ color: '#9fd0f0' }));
  phoneScreen.position.z = 0.022;
  phone.add(phoneScreen);
  phone.visible = false;
  scene.add(phone);

  // ----- 자리
  /** @type {Record<string, {id:string, stand:{x:number,z:number}, approach:{x:number,z:number}, face:number}>} */
  const SPOTS = {
    desk: { id: 'desk', stand: deskOut, approach: { x: deskOut.x + 2.3, z: deskOut.z }, face: deskFace },
    tv: { id: 'tv', stand: sofaOut, approach: { x: -3.6, z: 3.0 }, face: sofaFace },
    bed: { id: 'bed', stand: { x: 3.9, z: bedZ1 + 0.75 }, approach: { x: 3.9, z: bedZ1 + 1.2 }, face: Math.PI },
    window: { id: 'window', stand: { x: -0.2, z: ROOM.z0 + 0.9 }, approach: { x: -0.2, z: -2.2 }, face: Math.PI },
  };

  // ----- 움직임
  let cur = null;
  /** 지금 자세. 클릭했을 때 어떻게 인사할지 정한다. 'busy'는 앉고 일어서는 등 자세를 바꾸는 중 @type {'sit'|'lie'|'stand'|'walk'|'busy'} */
  let pose = 'sit';
  /** true면 인사하는 동안 행동 순서(대기 시간)와 걷기를 멈춘다 */
  let greetHold = false;
  /**
   * 동작을 바꾼다. 같은 동작이면 그대로 둔다.
   * @param {string} name 동작 이름
   * @param {number} [fade=0.35] 섞는 시간(초)
   * @param {number} [timeScale=1] 재생 속도 (음수면 거꾸로)
   * @returns {void}
   */
  function play(name, fade = 0.35, timeScale = 1) {
    const next = act[name];
    if (cur === next && timeScale === next.timeScale) return;
    next.reset();
    next.timeScale = timeScale;
    if (timeScale < 0) next.time = next.getClip().duration;
    next.setEffectiveWeight(1).play();
    if (cur && cur !== next) cur.crossFadeTo(next, fade, false);
    cur = next;
  }

  // 화면 밖이거나 탭이 숨으면 시간을 멈춘다. 대기와 보간도 이 시간으로 센다.
  const timers = [];
  /**
   * 장면 시간으로 sec초 기다린다.
   * @param {number} sec 초
   * @returns {Promise<void>} 끝나면 풀리는 약속
   */
  const sleep = (sec) => new Promise((resolve) => timers.push({ left: sec, resolve }));
  const tweens = new Set();
  /**
   * sec초 동안 0→1로 부드럽게 진행하며 fn(t)를 부른다. 여러 개가 동시에 돌 수 있다.
   * @param {number} sec 걸리는 시간
   * @param {(t:number) => void} fn 진행 함수
   * @returns {Promise<void>} 끝나면 풀리는 약속
   */
  function over(sec, fn) {
    return new Promise((resolve) => {
      let el = 0;
      const tw = (dt) => {
        el = Math.min(sec, el + dt);
        const t = el / sec;
        fn(t * t * (3 - 2 * t));
        if (el >= sec) { tweens.delete(tw); resolve(); }
      };
      tweens.add(tw);
    });
  }
  /** @type {null | {pts:{x:number,z:number}[], i:number, done:() => void}} */
  let path = null;

  /**
   * 경로를 따라 걷는다.
   * @param {{x:number,z:number}[]} pts 지나갈 점 (첫 점은 지금 위치)
   * @returns {Promise<void>} 도착하면 풀리는 약속
   */
  function walk(pts) {
    play('Walking', 0.3);
    pose = 'walk';
    say(labels.walk);
    return new Promise((done) => { path = { pts, i: 1, done }; });
  }

  /**
   * 걷기 한 프레임.
   * @param {number} dt 지난 시간
   * @returns {void}
   */
  function stepWalk(dt) {
    if (!path) return;
    const p = { x: root.position.x, z: root.position.z };
    const goal = path.pts[path.i];
    if (Math.hypot(goal.x - p.x, goal.z - p.z) > 0.02) {
      root.rotation.y = lerpAngle(root.rotation.y, yawToward(p, goal), Math.min(1, dt * 9));
    }
    const n = stepToward(p, goal, WALK_SPEED * dt);
    root.position.x = n.x;
    root.position.z = n.z;
    if (n.arrived && ++path.i >= path.pts.length) {
      const done = path.done;
      path = null;
      pose = 'busy';
      done();
    }
  }

  /**
   * 제자리에서 각도를 돌린다.
   * @param {number} yaw 목표 각도
   * @returns {Promise<void>} 다 돌면 풀리는 약속
   */
  function turn(yaw) {
    const from = root.rotation.y;
    play('Idle', 0.25);
    return over(0.4, (t) => { root.rotation.y = lerpAngle(from, yaw, t); });
  }

  /**
   * 물건을 a에서 b로 옮긴다 (위치와 각도).
   * @param {THREE.Object3D} obj 옮길 것
   * @param {{x:number,z:number}} b 도착 위치
   * @param {number} yaw 도착 각도
   * @param {number} sec 시간
   * @returns {Promise<void>} 끝나면 풀리는 약속
   */
  function slide(obj, b, yaw, sec) {
    const a = { x: obj.position.x, z: obj.position.z }, y0 = obj.rotation.y;
    return over(sec, (t) => {
      obj.position.x = a.x + (b.x - a.x) * t;
      obj.position.z = a.z + (b.z - a.z) * t;
      obj.rotation.y = lerpAngle(y0, yaw, t);
    });
  }

  let typingNow = false;
  let watching = false;

  /**
   * 각 행동. 자리에서 하는 일만 하고, 걸어가는 건 run()이 한다.
   * @type {Record<string, {start: () => Promise<void>, stop: () => Promise<void>}>}
   */
  const ACTS = {
    desk: {
      async start() {
        await turn(deskFace);
        play('StandToSit', 0.25);
        const y0 = root.position.y;
        await Promise.all([
          over(sitDur - 0.3, (t) => { root.position.y = y0 + (raiseT - y0) * t; }),
          sleep(0.15).then(() => slide(chair, chairAt(deskOut), chairYaw, sitDur * 0.5)),
        ]);
        // 의자째 책상으로 당겨 앉는다
        const c0 = chair.position.z;
        await over(0.55, (t) => {
          root.position.z = deskOut.z + scoot * t;
          chair.position.z = c0 + scoot * t;
        });
        play('Typing', 0.45);
        typingNow = true;
        pose = 'sit';
        say(labels.desk);
      },
      async stop() {
        pose = 'busy';
        typingNow = false;
        const c0 = chair.position.z;
        await over(0.45, (t) => {
          root.position.z = deskIn.z - scoot * t;
          chair.position.z = c0 - scoot * t;
        });
        play('StandToSit', 0.25, -1.3);
        await Promise.all([
          over(sitDur / 1.3 - 0.2, (t) => { root.position.y = raiseT * (1 - t); }),
          slide(chair, chairPark, chairYaw + 0.6, sitDur / 1.3),
        ]);
      },
    },
    tv: {
      async start() {
        await turn(sofaFace);
        play('StandToSit', 0.25);
        // 앉으면서 소파에 올라가 엉덩이를 깊숙이 뺀다
        await over(sitDur - 0.3, (t) => {
          root.position.x = sofaOut.x + (sofaIn.x - sofaOut.x) * t;
          root.position.y = raiseS * t;
        });
        play('SittingIdle', 0.45);
        watching = true;
        pose = 'sit';
        say(labels.tv);
      },
      async stop() {
        pose = 'busy';
        watching = false;
        tvScreenMat.color.set('#30343c');
        tvLight.intensity = 0;
        play('StandToSit', 0.25, -1.3);
        await over(sitDur / 1.3 - 0.2, (t) => {
          root.position.x = sofaIn.x + (sofaOut.x - sofaIn.x) * t;
          root.position.y = raiseS * (1 - t);
        });
      },
    },
    bed: {
      async start() {
        await turn(SPOTS.bed.face);
        const p0 = root.position.clone(), y0 = root.rotation.y;
        play('LiePhone', 0.8);
        await over(1.0, (t) => {
          const hop = Math.sin(t * Math.PI) * 0.45;
          root.position.set(p0.x + (lie.x - p0.x) * t, lie.y * t + hop, p0.z + (lie.z - p0.z) * t);
          root.rotation.y = lerpAngle(y0, lie.yaw, t);
          tilt.rotation.x = lie.tilt * t;
        });
        phone.visible = true;
        pose = 'lie';
        say(labels.bed);
      },
      async stop() {
        pose = 'busy';
        phone.visible = false;
        const stand = SPOTS.bed.stand;
        play('Idle', 0.7);
        await over(0.9, (t) => {
          const hop = Math.sin(t * Math.PI) * 0.4;
          root.position.set(lie.x + (stand.x - lie.x) * t, lie.y * (1 - t) + hop, lie.z + (stand.z - lie.z) * t);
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
        pose = 'stand';
        say(labels.window);
        await sleep(1.6);
        play('Nod', 0.3);
        await sleep(clips.Nod.duration - 0.3);
        play('Idle', 0.4);
      },
      async stop() {},
    },
  };

  // 처음엔 책상에 앉아 코딩 중
  root.position.set(deskIn.x, raiseT, deskIn.z);
  root.rotation.y = deskFace;
  const chairStart = chairAt(deskIn);
  chair.position.set(chairStart.x, 0, chairStart.z);
  chair.rotation.y = chairYaw;
  play('Typing', 0);
  act.Typing.time = 3;
  typingNow = true;
  say(labels.desk);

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

  // ----- 카메라: 캐릭터를 부드럽게 따라간다
  const focus = new THREE.Vector3();
  /**
   * 카메라 초점을 캐릭터 쪽으로 옮긴다.
   * @param {number} k 0~1 따라가는 비율 (1이면 바로)
   * @returns {void}
   */
  function follow(k) {
    const tx = THREE.MathUtils.clamp(root.position.x, FOCUS_BOX.x0, FOCUS_BOX.x1);
    const tz = THREE.MathUtils.clamp(root.position.z, FOCUS_BOX.z0, FOCUS_BOX.z1);
    focus.x += (tx - focus.x) * k;
    focus.z += (tz - focus.z) * k;
    camera.position.set(focus.x + CAM_OFFSET.x, CAM_OFFSET.y, focus.z + CAM_OFFSET.z);
    camera.lookAt(focus.x, 1.25, focus.z);
  }
  follow(1);

  // ----- 클릭하면 인사
  const bones = body.skeleton.bones;
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const bv = new THREE.Vector3();
  const heart = new THREE.Sprite(new THREE.SpriteMaterial({ map: heartTexture(), transparent: true, depthTest: false }));
  heart.renderOrder = 10;
  heart.visible = false;
  scene.add(heart);
  let heartT = -1; // 하트가 뜬 뒤 지난 시간, 음수면 없음
  let nodT = -1; // 머리 끄덕임 진행 시간, 음수면 안 함
  let greeting = false;

  /**
   * 화면의 한 점(clientX, clientY)이 캐릭터를 가리키는지 판정한다. 뼈 위치를 감싼 상자로 근사한다.
   * @param {number} clientX 화면 x
   * @param {number} clientY 화면 y
   * @returns {boolean} 캐릭터에 맞으면 true
   */
  function hitsCharacter(clientX, clientY) {
    const r = renderer.domElement.getBoundingClientRect();
    if (!r.width || !r.height) return false;
    ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    camera.updateMatrixWorld();
    raycaster.setFromCamera(ndc, camera);
    root.updateMatrixWorld(true);
    const pts = bones.map((b) => {
      b.getWorldPosition(bv);
      return { x: bv.x, y: bv.y, z: bv.z };
    });
    return rayHitsBox(raycaster.ray.origin, raycaster.ray.direction, boundsOf(pts, HIT_PAD)) !== null;
  }

  /**
   * 캐릭터가 인사한다. 문구는 늘 바뀌고, 움직이는 모드에서는 머리 위에 하트가 뜬다.
   * 서 있거나 걷는 중이면 멈춰 서서 카메라 쪽을 보고 끄덕인 뒤 하던 일을 잇는다.
   * 앉거나 누워 있으면 머리만 끄덕인다. 자세를 바꾸는 중에는 문구와 하트만.
   * @returns {Promise<void>} 인사가 끝나면 풀리는 약속
   */
  async function greet() {
    sayHello();
    if (still) return; // 움직임 줄이기: 문구만
    heartT = 0;
    heart.visible = true;
    if (greeting) return;
    if (pose === 'sit' || pose === 'lie') {
      nodT = 0;
      return;
    }
    if (pose !== 'stand' && pose !== 'walk') return;
    greeting = true;
    greetHold = true;
    const wasWalking = pose === 'walk';
    const prev = cur;
    const y0 = root.rotation.y;
    const yc = yawToward(root.position, camera.position);
    play('Idle', 0.25);
    await over(0.35, (t) => { root.rotation.y = lerpAngle(y0, yc, t); });
    play('Nod', 0.25);
    await over(Math.max(0.6, clips.Nod.duration - 0.2), () => {});
    play('Idle', 0.3);
    await over(0.35, (t) => { root.rotation.y = lerpAngle(yc, y0, t); });
    if (wasWalking) play('Walking', 0.3);
    else if (prev && prev !== act.Nod) play(prev.getClip().name, 0.3);
    greetHold = false;
    greeting = false;
  }

  /**
   * 인사 효과(하트·머리 끄덕임) 한 프레임. mixer.update 뒤에 불러야 머리 회전이 쌓이지 않는다.
   * @param {number} dt 지난 시간
   * @returns {void}
   */
  function stepGreet(dt) {
    if (nodT >= 0) {
      nodT += dt;
      const k = nodT / HEAD_NOD.sec;
      if (k >= 1) nodT = -1;
      else head.rotateX(HEAD_NOD.angle * Math.sin(k * Math.PI * 2) ** 2); // 두 번 끄덕
    }
    if (heartT >= 0) {
      heartT += dt;
      const k = heartT / HEART_SEC;
      if (k >= 1) {
        heartT = -1;
        heart.visible = false;
      } else {
        root.updateMatrixWorld(true);
        headTop.getWorldPosition(bv);
        const pop = Math.min(1, k * 5);
        const s = 0.45 * (1 + 0.25 * Math.sin(pop * Math.PI)) * pop;
        heart.position.set(bv.x, bv.y + 0.35 + k * 0.4, bv.z);
        heart.scale.set(s, s, 1);
        heart.material.opacity = k < 0.65 ? 1 : 1 - (k - 0.65) / 0.35;
      }
    }
  }

  const canvas = renderer.domElement;
  let hoverRaf = 0;
  let lastPointer = { x: 0, y: 0 };
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    lastPointer = { x: e.clientX, y: e.clientY };
    if (hoverRaf) return;
    hoverRaf = requestAnimationFrame(() => {
      hoverRaf = 0;
      canvas.style.cursor = hitsCharacter(lastPointer.x, lastPointer.y) ? 'pointer' : '';
    });
  });
  canvas.addEventListener('pointerleave', () => { canvas.style.cursor = ''; });
  canvas.addEventListener('click', (e) => {
    if (hitsCharacter(e.clientX, e.clientY)) greet().catch((err) => log.warn('인사 중 오류', err));
  });

  // ----- 그리기
  const clock = new THREE.Clock();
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
    if (lookAnim) {
      lookAnim.t = Math.min(1, lookAnim.t + dt / TOD_SEC);
      const e = lookAnim.t * lookAnim.t * (3 - 2 * lookAnim.t); // 부드럽게 시작하고 멈춘다
      look = lookAnim.t >= 1 ? lookAnim.to : mixLook(lookAnim.from, lookAnim.to, e);
      applyLook(look);
      if (lookAnim.t >= 1) lookAnim = null;
    }
    mixer.update(dt);
    stepGreet(dt);
    if (!greetHold) {
      for (let i = timers.length - 1; i >= 0; i--) {
        timers[i].left -= dt;
        if (timers[i].left <= 0) timers.splice(i, 1)[0].resolve();
      }
    }
    for (const tw of [...tweens]) tw(dt);
    if (!greetHold) stepWalk(dt);
    follow(Math.min(1, dt * 1.6));
    if (typingNow) code.offset.y = (code.offset.y + dt * 0.08) % 1;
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
      phone.position.y += 0.1;
      phone.lookAt(v3);
    }
    renderer.render(scene, camera);
  }

  new ResizeObserver(() => {
    resize();
    if (still) frame(0);
  }).observe(container);

  /** 밖에서 쓰는 방 조작 함수 */
  const api = {
    /**
     * 시간대를 바꾼다. 움직임 줄이기(still)거나 instant면 바로, 아니면 TOD_SEC초 동안 옮긴다.
     * @param {'day'|'evening'|'night'} phase 시간대
     * @param {{instant?: boolean}} [opts] instant: 보간 없이 바로
     * @returns {void}
     */
    setTimeOfDay(phase, { instant = false } = {}) {
      const target = TIME_LOOKS[phase];
      if (!target) return;
      if (still || instant) {
        lookAnim = null;
        look = target;
        applyLook(look);
        frame(0);
        return;
      }
      lookAnim = { from: look, to: target, t: 0 };
    },
    /**
     * 화면의 한 점(clientX, clientY)이 캐릭터를 가리키면 인사한다. 캔버스 위를 다른 층이 덮고 있는
     * 폰 화면에서 탭 좌표를 넘겨 쓴다(캔버스 click과 같은 판정).
     * @param {number} clientX 화면 x
     * @param {number} clientY 화면 y
     * @returns {boolean} 캐릭터에 맞아 인사했으면 true
     */
    greetAt(clientX, clientY) {
      if (!hitsCharacter(clientX, clientY)) return false;
      greet().catch((err) => log.warn('인사 중 오류', err));
      return true;
    },
  };

  container.classList.add('is-ready');
  if (still) {
    frame(0);
    return api;
  }
  new IntersectionObserver(([e]) => {
    onScreen = e.isIntersecting;
    clock.getDelta();
  }).observe(container);
  document.addEventListener('visibilitychange', () => clock.getDelta());

  /** requestAnimationFrame 반복 */
  function loop() {
    const dt = Math.min(clock.getDelta(), 0.1);
    if (onScreen && !document.hidden) frame(dt);
    requestAnimationFrame(loop);
  }
  run().catch((err) => log.error('행동 반복 중 오류', err));
  clock.getDelta();
  loop();
  return api;
}
