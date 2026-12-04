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
} from '../assets/js/lib.js';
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
