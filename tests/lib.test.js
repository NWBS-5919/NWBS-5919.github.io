/**
 * lib.js 순수 함수 테스트. 실행: npm test
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  escapeHtml,
  getZonedParts,
  formatMenuDate,
  weekdayNameKo,
  buildCalendar,
  clockAngles,
  stepSeat,
  seatStatus,
  summarizeSeats,
  formatDuration,
  createInitialSeats,
  SEAT_RULES,
  dockScale,
  pickNextActivity,
  routeBetween,
  yawToward,
  stepToward,
  lerpAngle,
  seatedExtents,
  backDepth,
  wheelTarget,
  fillLastHeight,
  isNotchWheel,
  formatStatusTime,
  pageIndex,
  flipTransform,
  flipFrame,
  filledMedia,
  boundsOf,
  rayHitsBox,
  parseRank,
  timeOfDayAt,
  resolveTimeOfDay,
  relativeLuminance,
  contrastRatio,
  isTap,
  TAP_LIMIT,
} from '../assets/js/lib.js';
import { readFileSync } from 'node:fs';
import data from '../assets/js/data.js';

/**
 * 테스트용 좌석을 만든다.
 * @param {Partial<import('../assets/js/lib.js').Seat>} over 덮어쓸 필드
 * @returns {import('../assets/js/lib.js').Seat} 좌석
 */
const seat = (over = {}) => ({ id: 'T', state: 'EMPTY', occupied: 0, away: 0, hasBag: false, lostItem: false, ...over });

test('escapeHtml은 특수문자를 바꾸고 null을 빈 문자열로 만든다', () => {
  assert.equal(escapeHtml('<a href="x">&\'</a>'), '&lt;a href=&quot;x&quot;&gt;&amp;&#39;&lt;/a&gt;');
  assert.equal(escapeHtml(null), '');
  assert.equal(escapeHtml(undefined), '');
});

test('getZonedParts는 서울 시간대로 변환한다', () => {
  // 2026-10-01 03:24:05 UTC = 서울 12:24:05, 목요일
  const p = getZonedParts(new Date(Date.UTC(2026, 9, 1, 3, 24, 5)), 'Asia/Seoul');
  assert.deepEqual(p, { year: 2026, month: 10, day: 1, weekday: 4, hour: 12, minute: 24, second: 5 });
});

test('getZonedParts는 자정을 0시로 돌려준다', () => {
  const p = getZonedParts(new Date(Date.UTC(2026, 9, 1, 15, 0, 0)), 'Asia/Seoul');
  assert.equal(p.hour, 0);
  assert.equal(p.day, 2);
});

test('formatMenuDate는 오전/오후와 12시간제를 쓴다', () => {
  assert.equal(formatMenuDate({ month: 10, day: 1, weekday: 4, hour: 12, minute: 4 }), '10월 1일 (목) 오후 12:04');
  assert.equal(formatMenuDate({ month: 1, day: 9, weekday: 0, hour: 0, minute: 30 }), '1월 9일 (일) 오전 12:30');
  assert.equal(formatMenuDate({ month: 3, day: 2, weekday: 1, hour: 23, minute: 59 }), '3월 2일 (월) 오후 11:59');
});

test('weekdayNameKo', () => {
  assert.equal(weekdayNameKo(4), '목요일');
  assert.equal(weekdayNameKo(0), '일요일');
});

test('buildCalendar: 2026년 10월은 목요일에 시작하고 31일까지 있다', () => {
  const weeks = buildCalendar(2026, 10);
  assert.equal(weeks.length, 5);
  assert.deepEqual(weeks[0], [null, null, null, null, 1, 2, 3]);
  assert.deepEqual(weeks[4], [25, 26, 27, 28, 29, 30, 31]);
  weeks.forEach((w) => assert.equal(w.length, 7));
});

test('buildCalendar: 윤년 2월', () => {
  const days = buildCalendar(2028, 2).flat().filter(Boolean);
  assert.equal(days.length, 29);
});

test('clockAngles', () => {
  assert.deepEqual(clockAngles({ hour: 15, minute: 30, second: 0 }), { hour: 105, minute: 180, second: 0 });
  assert.deepEqual(clockAngles({ hour: 0, minute: 0, second: 30 }), { hour: 0, minute: 3, second: 180 });
});

test('stepSeat: 빈 좌석은 확률을 넘지 못하면 그대로다', () => {
  const s = seat();
  assert.deepEqual(stepSeat(s, 2, 0.99), s);
});

test('stepSeat: 빈 좌석에 사람이 앉으면 분실물 표시가 지워진다', () => {
  const next = stepSeat(seat({ lostItem: true }), 2, 0.001);
  assert.equal(next.state, 'SEATED');
  assert.equal(next.lostItem, false);
  assert.equal(next.occupied, 0);
});

test('stepSeat: 짐을 두고 떠나면 AWAY, 짐 없이 떠나면 EMPTY', () => {
  assert.equal(stepSeat(seat({ state: 'SEATED', hasBag: true, occupied: 10 }), 2, 0).state, 'AWAY');
  const gone = stepSeat(seat({ state: 'SEATED', hasBag: false, occupied: 10 }), 2, 0);
  assert.equal(gone.state, 'EMPTY');
  assert.equal(gone.occupied, 0);
});

test('stepSeat: 착석과 자리비움 모두 이용 시간이 흐른다', () => {
  assert.equal(stepSeat(seat({ state: 'SEATED', occupied: 10 }), 2, 0.99).occupied, 12);
  const away = stepSeat(seat({ state: 'AWAY', occupied: 10, away: 4, hasBag: true }), 2, 0.99);
  assert.equal(away.occupied, 12);
  assert.equal(away.away, 6);
});

test('stepSeat: 자리비움이 한도를 넘으면 퇴장 처리되고 분실물로 남는다', () => {
  const s = seat({ state: 'AWAY', occupied: 50, away: SEAT_RULES.awayLimitMinutes - 1, hasBag: true });
  const next = stepSeat(s, 2, 0.99);
  assert.equal(next.state, 'EMPTY');
  assert.equal(next.lostItem, true);
  assert.equal(seatStatus(next), 'lost');
});

test('stepSeat: 입력 객체를 바꾸지 않는다', () => {
  const s = Object.freeze(seat({ state: 'SEATED', occupied: 3 }));
  assert.doesNotThrow(() => stepSeat(s, 2, 0.5));
});

test('seatStatus: 임계값 경계', () => {
  assert.equal(seatStatus(seat({ state: 'SEATED', occupied: 119 })), 'seated');
  assert.equal(seatStatus(seat({ state: 'SEATED', occupied: 120 })), 'over');
  assert.equal(seatStatus(seat({ state: 'AWAY', away: 23 })), 'away');
  assert.equal(seatStatus(seat({ state: 'AWAY', away: 24 })), 'away-warn');
  assert.equal(seatStatus(seat()), 'empty');
});

test('summarizeSeats: 초기 좌석은 모든 상태를 보여준다', () => {
  const seats = createInitialSeats();
  assert.equal(seats.length, 6);
  assert.deepEqual(summarizeSeats(seats), { seated: 2, over: 0, away: 2, empty: 1, lost: 1 });
  const kinds = new Set(seats.map((s) => seatStatus(s)));
  for (const k of ['seated', 'away', 'away-warn', 'empty', 'lost']) assert.ok(kinds.has(k), k);
});

test('formatDuration', () => {
  assert.equal(formatDuration(0), '0:00');
  assert.equal(formatDuration(102), '1:42');
  assert.equal(formatDuration(-5), '0:00');
  assert.equal(formatDuration(59.9), '0:59');
});

test('data.js: 필수 내용이 빠지지 않았다', () => {
  assert.ok(data.profile.name);
  for (const k of ['desk', 'tv', 'bed', 'window', 'walk']) assert.ok(data.room.status[k], `room.status.${k}`);
  assert.match(data.room.fallback, /^assets\/images\//);
  const ids = data.projects.map((p) => p.id);
  assert.equal(new Set(ids).size, ids.length, '프로젝트 id는 겹치면 안 된다');
  assert.ok(data.projects.some((p) => p.media.type === 'seat-demo'), '좌석 데모 프로젝트가 있어야 한다');
  for (const p of data.projects) {
    assert.ok(p.facts.length > 0, `${p.id} facts`);
    if (p.media.type === 'image' && !p.media.src) assert.match(p.media.hint, /^assets\/images\//);
  }
});

test('stripSkeleton: 아티팩트용으로 문서 골격만 걷어낸다', async () => {
  const { stripSkeleton } = await import('../scripts/build-preview.js');
  const out = stripSkeleton('<!doctype html>\n<html lang="ko">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="x">\n<title>T</title>\n</head>\n<body>\n<main>hi</main>\n</body>\n</html>\n');
  assert.equal(out.trim(), '<title>T</title>\n<main>hi</main>');
});

test('data.js: 소개용 섹션(수상·활동·학력)이 모두 있다', () => {
  for (const key of ['projects', 'awards', 'leadership', 'education']) {
    assert.ok(data.sections[key]?.title, `sections.${key}.title`);
  }
  assert.ok(data.awards.some((a) => !a.placeholder), '실제 수상·대회 항목이 하나 이상 있어야 한다');
  assert.ok(data.leadership.some((l) => !l.placeholder), '실제 활동 항목이 하나 이상 있어야 한다');
  assert.ok(data.education.some((e) => !e.placeholder), '실제 학력 항목이 하나 이상 있어야 한다');
  for (const n of data.now) assert.ok(n.target, `now 항목 ${n.title}에 이동 대상이 있어야 한다`);
});

test('dockScale: 가운데가 가장 크고 멀어질수록 1로 줄어든다', () => {
  assert.equal(dockScale(0), 1.5);
  assert.equal(dockScale(150), 1);
  assert.equal(dockScale(400), 1);
  assert.equal(dockScale(-40), dockScale(40), '좌우 대칭');
  assert.ok(dockScale(30) > dockScale(60) && dockScale(60) > dockScale(120), '거리에 따라 단조 감소');
  assert.equal(dockScale(0, { max: 2, range: 100 }), 2);
});

test('data.js: 독 도구 아이콘 파일이 모두 있다', async () => {
  const { existsSync } = await import('node:fs');
  for (const t of data.dockTools) {
    assert.ok(existsSync(new URL(`../assets/icons/${t.slug}.svg`, import.meta.url)), `${t.slug}.svg`);
  }
  assert.ok(data.dockTools.some((t) => t.slug === 'claude') && data.dockTools.some((t) => t.slug === 'notion'));
});

test('pickNextActivity: 같은 행동을 연달아 고르지 않는다', () => {
  const ids = ['desk', 'tv', 'bed'];
  for (const r of [0, 0.4, 0.99]) assert.notEqual(pickNextActivity('tv', ids, () => r), 'tv');
  assert.equal(pickNextActivity('desk', ids, () => 0), 'tv');
  assert.equal(pickNextActivity(null, ids, () => 0.99), 'bed');
  assert.equal(pickNextActivity('desk', ['desk'], () => 0.5), 'desk', '하나뿐이면 그대로');
});

test('routeBetween: 입구와 방 가운데를 거쳐 가고, 겹치는 점은 뺀다', () => {
  const hub = { x: 0, z: 0 };
  const a = { id: 'a', stand: { x: -3, z: -3 }, approach: { x: -1, z: -3 } };
  const b = { id: 'b', stand: { x: 4, z: 2 }, approach: { x: 4, z: 2 } };
  assert.deepEqual(routeBetween(a, b, hub), [{ x: -3, z: -3 }, { x: -1, z: -3 }, { x: 0, z: 0 }, { x: 4, z: 2 }]);
  assert.equal(routeBetween(b, b, hub).length, 3, '같은 자리면 가운데만 들렀다 돌아온다');
});

test('yawToward: 모델 정면(+z) 기준 방향각', () => {
  const o = { x: 0, z: 0 };
  assert.equal(yawToward(o, { x: 0, z: 1 }), 0);
  assert.ok(Math.abs(yawToward(o, { x: 1, z: 0 }) - Math.PI / 2) < 1e-9);
  assert.ok(Math.abs(Math.abs(yawToward(o, { x: 0, z: -1 })) - Math.PI) < 1e-9);
});

test('stepToward: 남은 거리보다 많이 가면 목표에서 멈춘다', () => {
  assert.deepEqual(stepToward({ x: 0, z: 0 }, { x: 3, z: 4 }, 1), { x: 0.6, z: 0.8, arrived: false });
  assert.deepEqual(stepToward({ x: 0, z: 0 }, { x: 3, z: 4 }, 5), { x: 3, z: 4, arrived: true });
  assert.deepEqual(stepToward({ x: 1, z: 1 }, { x: 1, z: 1 }, 0), { x: 1, z: 1, arrived: true });
});

test('lerpAngle: 경계를 넘을 때 짧은 쪽으로 돈다', () => {
  const a = Math.PI - 0.1, b = -Math.PI + 0.1;
  const mid = lerpAngle(a, b, 0.5);
  assert.ok(Math.abs(Math.abs(mid) - Math.PI) < 1e-9, `중간은 ±π여야 한다: ${mid}`);
  assert.equal(lerpAngle(0, 1, 1), 1);
  assert.equal(lerpAngle(0, 1, 0), 0);
});

test('seatedExtents: 엉덩이 아래·등·무릎·허벅지 위를 찾는다', () => {
  const hips = { x: 0, y: 1.0, z: -0.2 };
  const pts = [
    { x: 0, y: 0.72, z: -0.3 }, // 엉덩이 아래
    { x: 0.1, y: 0.8, z: 0.0 },
    { x: 0, y: 1.4, z: -0.55 }, // 등
    { x: 0, y: 0.95, z: 0.5 }, // 허벅지 위
    { x: 0, y: 0.85, z: 0.7 }, // 무릎 앞
    { x: 0, y: 0.05, z: 0.6 }, // 발 (엉덩이 아래면 후보에서 빠진다)
  ];
  const e = seatedExtents(pts, hips);
  assert.equal(e.seatY, 0.72);
  assert.equal(e.backZ, -0.55);
  assert.equal(e.kneeZ, 0.7);
  assert.equal(e.lapY, 0.95);
});

test('seatedExtents: 점이 없으면 뼈 위치로 어림한다', () => {
  const e = seatedExtents([], { x: 0, y: 1, z: 0 });
  assert.ok(Math.abs(e.seatY - 0.7) < 1e-9);
  assert.ok(e.backZ < 0 && e.kneeZ > 0);
});

test('backDepth: 엉덩이보다 높은 점 중 가장 뒤쪽까지의 거리', () => {
  const pts = [{ x: 0, y: 1.5, z: -0.4 }, { x: 0, y: 0.5, z: -1.2 }, { x: 0, y: 1.2, z: 0.5 }];
  assert.equal(backDepth(pts, 1.0), 0.4, '꼬리(낮은 점)는 빼야 한다');
  assert.equal(backDepth([], 1), 0);
});

test('wheelTarget: 창 끝에서 아래로 굴리면 다음 창, 시작에서 위로 굴리면 이전 창', () => {
  const stops = [0, 800, 1600, 2400];
  const view = 800, maxY = 3000;
  assert.equal(wheelTarget(stops, 0, view, 1, maxY), 800);
  assert.equal(wheelTarget(stops, 800, view, 1, maxY), 1600);
  assert.equal(wheelTarget(stops, 800, view, -1, maxY), 0);
  assert.equal(wheelTarget(stops, 0, view, -1, maxY), null, '맨 위에서는 더 갈 곳이 없다');
  assert.equal(wheelTarget(stops, 2400, view, 1, maxY), null, '마지막 창은 평소대로 스크롤');
});

test('wheelTarget: 화면보다 긴 창은 끝까지 평소대로 스크롤한 뒤 넘어간다', () => {
  const stops = [0, 800, 2000]; // 둘째 창 길이 1200 > 화면 800
  const view = 800, maxY = 2600;
  assert.equal(wheelTarget(stops, 800, view, 1, maxY), null, '아직 아래 내용이 남았다');
  assert.equal(wheelTarget(stops, 900, view, 1, maxY), null);
  assert.equal(wheelTarget(stops, 1100, view, 1, maxY), 2000, '남은 내용이 화면 1/4보다 적으면 넘어간다');
  assert.equal(wheelTarget(stops, 1200, view, 1, maxY), 2000, '끝까지 봤으면 다음 창');
  assert.equal(wheelTarget(stops, 2000, view, -1, maxY), 1200, '위로 가면 긴 창의 끝이 보이는 위치로');
  assert.equal(wheelTarget(stops, 1000, view, -1, maxY), null, '긴 창 중간에서는 평소대로');
});

test('wheelTarget: 화면보다 조금만 긴 이전 창으로 올라가면 그 창의 처음으로', () => {
  const stops = [0, 900, 1700]; // 첫 창(첫 화면 + 제목 줄) 900 = 화면 800 + 100
  const view = 800, maxY = 2600;
  assert.equal(wheelTarget(stops, 900, view, -1, maxY), 0, '제목 줄만 보이게 멈추지 않고 맨 위로');
  assert.equal(wheelTarget(stops, 0, view, 1, maxY), 900, '내려갈 때는 그대로 다음 창');
});

test('wheelTarget: 최대 스크롤보다 먼 창은 끝으로 모으고, 겹치는 위치는 하나로', () => {
  assert.equal(wheelTarget([0, 800, 5000, 6000], 800, 800, 1, 1500), 1500);
  assert.equal(wheelTarget([0, 800, 5000, 6000], 1500, 800, 1, 1500), null);
});

test('isNotchWheel: 마우스 휠 한 칸과 트랙패드 연속 스크롤을 가른다', () => {
  assert.equal(isNotchWheel({ deltaMode: 0, deltaY: 100 }, 1000), true, '첫 칸');
  assert.equal(isNotchWheel({ deltaMode: 0, deltaY: -120 }, 90), true, '빠르게 굴려도 한 칸씩');
  assert.equal(isNotchWheel({ deltaMode: 1, deltaY: 3 }, 10), true, '줄 단위는 마우스');
  assert.equal(isNotchWheel({ deltaMode: 0, deltaY: 4.5 }, 16), false, '트랙패드 작은 값');
  assert.equal(isNotchWheel({ deltaMode: 0, deltaY: 80 }, 16), false, '트랙패드 관성(간격이 짧다)');
});

test('formatStatusTime: 아이폰 상태 막대처럼 12시간제, 분은 두 자리', () => {
  assert.equal(formatStatusTime({ hour: 14, minute: 57 }), '2:57');
  assert.equal(formatStatusTime({ hour: 0, minute: 5 }), '12:05');
  assert.equal(formatStatusTime({ hour: 12, minute: 0 }), '12:00');
  assert.equal(formatStatusTime({ hour: 9, minute: 30 }), '9:30');
});

test('pageIndex: 가로 스크롤 위치를 페이지 번호로 바꾼다', () => {
  assert.equal(pageIndex(0, 390, 5), 0);
  assert.equal(pageIndex(390, 390, 5), 1);
  assert.equal(pageIndex(194, 390, 5), 0, '반 페이지가 안 되면 그대로');
  assert.equal(pageIndex(196, 390, 5), 1, '반 페이지를 넘으면 다음');
  assert.equal(pageIndex(5000, 390, 5), 4, '끝을 넘지 않는다');
  assert.equal(pageIndex(-30, 390, 5), 0, '튕김(음수)은 첫 페이지');
  assert.equal(pageIndex(100, 0, 5), 0, '폭이 0이면 첫 페이지');
});

test('flipTransform: 시작 사각형 자리로 옮기는 translate·scale', () => {
  const screen = { left: 0, top: 0, width: 390, height: 844 };
  const icon = { left: 39, top: 600, width: 60, height: 60 };
  const t = flipTransform(icon, screen);
  assert.equal(t.x, 39);
  assert.equal(t.y, 600);
  assert.ok(Math.abs(t.sx - 60 / 390) < 1e-9);
  assert.ok(Math.abs(t.sy - 60 / 844) < 1e-9);
  assert.deepEqual(flipTransform(screen, screen), { x: 0, y: 0, sx: 1, sy: 1 }, '같은 사각형이면 변화 없음');
});

test('flipFrame: 비율을 지켜 줄이고, 시작 사각형 높이만큼만 보이게 자른다', () => {
  const screen = { left: 0, top: 0, width: 390, height: 844 };
  const card = { left: 20, top: 200, width: 351, height: 105 };
  const f = flipFrame(card, screen, 22);
  assert.ok(Math.abs(f.scale - 0.9) < 1e-9);
  assert.ok(Math.abs((screen.height - f.clipBottom) * f.scale - card.height) < 1e-9, '줄인 뒤 보이는 높이 = 카드 높이');
  assert.ok(Math.abs(f.radius * f.scale - 22) < 1e-9, '줄인 뒤 둥글기 = 22px');
  assert.equal(f.x, 20);
  assert.equal(f.y, 200);
  const full = flipFrame(screen, screen, 0);
  assert.deepEqual(full, { x: 0, y: 0, scale: 1, clipBottom: 0, radius: 0 }, '화면 전체면 자르지 않는다');
  const tall = flipFrame({ left: 0, top: 0, width: 195, height: 900 }, screen, 10);
  assert.equal(tall.clipBottom, 0, '시작 사각형이 더 길어도 음수로 자르지 않는다');
});

test('filledMedia: 이미지가 있는 항목만 남긴다', () => {
  assert.deepEqual(filledMedia([{ src: 'a.jpg' }, { src: null }, { src: '' }, {}, null]), [{ src: 'a.jpg' }]);
  assert.deepEqual(filledMedia(undefined), []);
});

test('boundsOf: 점들을 감싸는 상자를 pad만큼 넓힌다', () => {
  const b = boundsOf([{ x: 0, y: 1, z: -1 }, { x: 2, y: -1, z: 3 }], 0.5);
  assert.deepEqual(b, { min: { x: -0.5, y: -1.5, z: -1.5 }, max: { x: 2.5, y: 1.5, z: 3.5 } });
  assert.deepEqual(boundsOf([{ x: 1, y: 2, z: 3 }]), { min: { x: 1, y: 2, z: 3 }, max: { x: 1, y: 2, z: 3 } }, '점 하나면 크기 0 상자');
  assert.equal(boundsOf([]), null);
  assert.equal(boundsOf(undefined), null);
});

test('rayHitsBox: 광선이 상자에 맞으면 처음 닿는 거리, 아니면 null', () => {
  const box = { min: { x: -1, y: 0, z: -1 }, max: { x: 1, y: 2, z: 1 } };
  assert.equal(rayHitsBox({ x: 0, y: 1, z: 10 }, { x: 0, y: 0, z: -1 }, box), 9, '정면에서 맞음');
  assert.equal(rayHitsBox({ x: 0, y: 1, z: 10 }, { x: 0, y: 0, z: -2 }, box), 4.5, '방향 길이 단위로 센다');
  assert.equal(rayHitsBox({ x: 0, y: 1, z: 10 }, { x: 0, y: 0, z: 1 }, box), null, '등 뒤 상자는 안 맞음');
  assert.equal(rayHitsBox({ x: 3, y: 1, z: 10 }, { x: 0, y: 0, z: -1 }, box), null, '옆으로 빗나감');
  assert.equal(rayHitsBox({ x: 0, y: 5, z: 0 }, { x: 0, y: -1, z: 0 }, box), 3, '축과 나란한 광선 (x·z 방향 0)');
  assert.equal(rayHitsBox({ x: 0, y: 1, z: 0 }, { x: 1, y: 0, z: 0 }, box), 0, '안에서 쏘면 0');
  // 비스듬히: 카메라처럼 위에서 내려다보며 맞음/빗나감
  const t = rayHitsBox({ x: 4, y: 6, z: 8 }, { x: -4, y: -5, z: -8 }, box);
  assert.ok(t !== null && t > 0 && t < 1);
  assert.equal(rayHitsBox({ x: 4, y: 6, z: 8 }, { x: -4, y: 1, z: -8 }, box), null, '위로 빗나감');
  assert.equal(rayHitsBox({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 }, null), null, '상자가 없으면 null');
});

/* ------------------------------------------------------------ 수상 카드·대표작 */

test('parseRank는 결과 문구에서 상 이름과 순위 숫자를 뽑는다', () => {
  assert.deepEqual(parseRank('최우수상 (2위)'), { name: '최우수상', rank: '2', unit: '위' });
  assert.deepEqual(parseRank('대상 (1위)'), { name: '대상', rank: '1', unit: '위' });
  assert.deepEqual(parseRank(' 장려상(10위) '), { name: '장려상', rank: '10', unit: '위' });
  assert.deepEqual(parseRank('우수상 (3등)'), { name: '우수상', rank: '3', unit: '등' });
});

test('parseRank는 순위가 없거나 비어 있으면 null', () => {
  assert.equal(parseRank('본선 진출'), null);
  assert.equal(parseRank(''), null);
  assert.equal(parseRank(null), null);
  assert.equal(parseRank(undefined), null);
});

test('data.js 수상 결과는 모두 순위 숫자로 바뀐다', () => {
  for (const a of data.awards.filter((x) => !x.placeholder && x.result)) {
    assert.ok(parseRank(a.result), `${a.title}: ${a.result}`);
  }
});

test('대표작 수치(stats)는 그 프로젝트 메모(facts)에 이미 있는 값만 쓴다', () => {
  const featured = data.projects.filter((p) => p.featured);
  assert.ok(featured.length >= 1);
  for (const p of featured) {
    const text = p.facts.map((f) => `${f.title} ${f.desc}`).join(' ');
    for (const st of p.stats ?? []) assert.ok(text.includes(st.value), `${p.tab}: ${st.value}`);
    assert.ok((p.stats ?? []).length <= 3);
  }
});

/* ------------------------------------------------------------ 시간대 */

test('timeOfDayAt: 낮 6~17시, 저녁 17~19시, 밤 19~6시', () => {
  const want = {
    0: 'night', 5: 'night', 6: 'day', 12: 'day', 16: 'day', 17: 'evening', 18: 'evening', 19: 'night', 23: 'night',
  };
  for (const [h, phase] of Object.entries(want)) assert.equal(timeOfDayAt(Number(h)), phase, `${h}시`);
});

test('timeOfDayAt은 범위 밖 시도 24로 돌려서 본다', () => {
  assert.equal(timeOfDayAt(24 + 7), 'day');
  assert.equal(timeOfDayAt(-1), 'night');
});

test('timeOfDayAt은 getZonedParts의 서울 시각과 맞물린다', () => {
  // 2026-12-05 08:30 UTC = 서울 17:30 → 저녁
  assert.equal(timeOfDayAt(getZonedParts(new Date(Date.UTC(2026, 11, 5, 8, 30)), 'Asia/Seoul').hour), 'evening');
  // 2026-12-05 12:00 UTC = 서울 21:00 → 밤
  assert.equal(timeOfDayAt(getZonedParts(new Date(Date.UTC(2026, 11, 5, 12, 0)), 'Asia/Seoul').hour), 'night');
});

test('resolveTimeOfDay: 고른 값이 있으면 그대로, auto나 엉뚱한 값이면 시각으로', () => {
  assert.equal(resolveTimeOfDay('night', 12), 'night');
  assert.equal(resolveTimeOfDay('day', 22), 'day');
  assert.equal(resolveTimeOfDay('evening', 3), 'evening');
  assert.equal(resolveTimeOfDay('auto', 12), 'day');
  assert.equal(resolveTimeOfDay('auto', 18), 'evening');
  assert.equal(resolveTimeOfDay(null, 22), 'night');
  assert.equal(resolveTimeOfDay('noon', 22), 'night');
});

/* ------------------------------------------------------------ 색 대비 */

test('relativeLuminance와 contrastRatio는 WCAG 값과 맞는다', () => {
  assert.equal(relativeLuminance('#000'), 0);
  assert.equal(relativeLuminance('#ffffff'), 1);
  assert.ok(Math.abs(contrastRatio('#000000', '#ffffff') - 21) < 1e-9);
  assert.ok(Math.abs(contrastRatio('#777777', '#ffffff') - 4.48) < 0.01);
  assert.equal(contrastRatio('#123456', '#123456'), 1);
  assert.throws(() => relativeLuminance('red'));
});

/**
 * style.css에서 선택자 블록 하나의 CSS 변수 값을 읽는다.
 * @param {string} css 스타일시트 전체
 * @param {string} selector 블록 선택자 (정확히 같은 글자)
 * @returns {Record<string, string>} 변수 이름 → 값
 */
function cssVars(css, selector) {
  const start = css.indexOf(`${selector} {`);
  assert.ok(start >= 0, `${selector} 블록이 없음`);
  const body = css.slice(start, css.indexOf('}', start));
  /** @type {Record<string, string>} */
  const out = {};
  for (const m of body.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) out[m[1]] = m[2].trim();
  return out;
}

test('밤 모드 글자색은 배경 위에서 WCAG AA(4.5:1)를 넘는다', () => {
  const css = readFileSync(new URL('../assets/css/style.css', import.meta.url), 'utf8');
  const v = cssVars(css, ':root[data-time="night"]');
  for (const bg of ['--paper', '--desk', '--tile', '--fold-a', '--fold-b', '--note-bg']) {
    for (const fg of ['--ink', '--ink-2', '--ink-3']) {
      const r = contrastRatio(v[fg], v[bg]);
      assert.ok(r >= 4.5, `${fg} ${v[fg]} on ${bg} ${v[bg]} = ${r.toFixed(2)}`);
    }
  }
});

test('낮 모드 본문 글자색도 AA를 넘는다', () => {
  const css = readFileSync(new URL('../assets/css/style.css', import.meta.url), 'utf8');
  const v = cssVars(css, ':root');
  for (const fg of ['--ink', '--ink-2']) assert.ok(contrastRatio(v[fg], v['--paper']) >= 4.5, fg);
});

test('fillLastHeight: 화면보다 짧은 창은 마지막 섹션을 늘려 화면을 채운다', () => {
  assert.equal(fillLastHeight([741], 850), 850, '섹션 하나면 화면 높이만큼');
  assert.equal(fillLastHeight([365, 357], 850), 485, '묶음이면 앞 섹션을 뺀 나머지');
  assert.equal(fillLastHeight([900], 850), 0, '이미 길면 그대로');
  assert.equal(fillLastHeight([], 850), 0);
});

/* ------------------------------------------------------------ 짧은 탭 */

test('isTap: 10px 미만으로 움직이고 300ms 안에 떼면 탭', () => {
  assert.equal(isTap(0, 0, 80), true);
  assert.equal(isTap(6, 7, 299), true, '대각선 9.2px');
  assert.equal(isTap(-3, 2, 0), true);
});

test('isTap: 많이 움직였거나 오래 눌렀으면 탭이 아니다', () => {
  assert.equal(isTap(TAP_LIMIT.move, 0, 50), false, '10px는 이미 넘기기');
  assert.equal(isTap(8, 8, 50), false, '대각선 11.3px');
  assert.equal(isTap(-120, 4, 200), false, '가로 스와이프');
  assert.equal(isTap(0, 0, TAP_LIMIT.ms), false, '300ms는 길게 누르기');
  assert.equal(isTap(0, 0, -1), false);
  assert.equal(isTap(NaN, 0, 10), false);
});

/**
 * 'rgba(r, g, b, a)' 색을 바탕색 위에 얹은 결과를 '#rrggbb'로 돌려준다.
 * @param {string} rgba 반투명 색
 * @param {[number, number, number]} under 바탕색 RGB
 * @returns {string} 섞인 색
 */
function overlay(rgba, under) {
  const m = rgba.match(/rgba\(\s*(\d+),\s*(\d+),\s*(\d+),\s*([\d.]+)\s*\)/);
  assert.ok(m, `rgba 형식이 아님: ${rgba}`);
  const a = Number(m[4]);
  return `#${[1, 2, 3].map((i) => Math.round(Number(m[i]) * a + under[i - 1] * (1 - a)).toString(16).padStart(2, '0')).join('')}`;
}

test('폰 밤 모드 카드 글자도 AA(4.5:1)를 넘는다 (카드 뒤가 중간 회색이어도)', () => {
  const css = readFileSync(new URL('../assets/css/style.css', import.meta.url), 'utf8');
  const v = cssVars(css, '  :root[data-time="night"] .phone');
  const card = overlay(v['--m-card'], [128, 128, 128]);
  for (const bg of [card, v['--tile'], v['--note-bg'], v['--window-bg'], v['--clock-face']]) {
    for (const fg of ['--ink', '--ink-2', '--ink-3']) {
      const r = contrastRatio(v[fg], bg);
      assert.ok(r >= 4.5, `${fg} ${v[fg]} on ${bg} = ${r.toFixed(2)}`);
    }
  }
  assert.ok(contrastRatio(v['--m-link'], card) >= 4.5, '복사 버튼 파란 글자');
});

test('폰 낮 모드 회색 보조 글자도 흰 유리 카드 위에서 AA를 넘는다', () => {
  const css = readFileSync(new URL('../assets/css/style.css', import.meta.url), 'utf8');
  const v = cssVars(css, '  .phone');
  const card = overlay(v['--m-card'], [200, 190, 178]); // 낮 방 배경(베이지)을 흐린 정도
  assert.ok(contrastRatio(v['--ink-3'], card) >= 4.5, `${v['--ink-3']} on ${card}`);
});
