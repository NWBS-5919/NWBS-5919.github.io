/**
 * DOM에 의존하지 않는 순수 함수 모음.
 * 날짜·달력·시계 계산과 좌석 모니터 시뮬레이션 규칙을 담고 있으며 node:test로 검증한다.
 * @module lib
 */

const WEEKDAYS_KO = ['일', '월', '화', '수', '목', '금', '토'];
const WEEKDAYS_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/**
 * HTML 특수문자를 이스케이프한다.
 * @param {unknown} value 이스케이프할 값 (null/undefined는 빈 문자열)
 * @returns {string} 안전하게 innerHTML에 넣을 수 있는 문자열
 */
export function escapeHtml(value) {
  const table = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  return String(value ?? '').replace(/[&<>"']/g, (c) => table[c]);
}

/**
 * 지정한 시간대 기준의 날짜·시각 구성요소를 구한다.
 * @param {Date} date 기준 시각
 * @param {string} [timeZone='Asia/Seoul'] IANA 시간대
 * @returns {{year:number, month:number, day:number, weekday:number, hour:number, minute:number, second:number}}
 *   month는 1~12, weekday는 0(일)~6(토), hour는 0~23
 */
export function getZonedParts(date, timeZone = 'Asia/Seoul') {
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
    weekday: 'short',
    hourCycle: 'h23',
  });
  /** @type {Record<string, string>} */
  const map = {};
  for (const part of fmt.formatToParts(date)) map[part.type] = part.value;
  return {
    year: Number(map.year),
    month: Number(map.month),
    day: Number(map.day),
    weekday: WEEKDAYS_EN.indexOf(map.weekday),
    hour: Number(map.hour) % 24,
    minute: Number(map.minute),
    second: Number(map.second),
  };
}

/**
 * 메뉴 막대에 표시할 한국어 날짜·시각 문자열을 만든다.
 * @param {{month:number, day:number, weekday:number, hour:number, minute:number}} parts getZonedParts 결과
 * @returns {string} 예: "10월 1일 (목) 오후 12:24"
 */
export function formatMenuDate(parts) {
  const ampm = parts.hour < 12 ? '오전' : '오후';
  const h12 = parts.hour % 12 || 12;
  const mm = String(parts.minute).padStart(2, '0');
  return `${parts.month}월 ${parts.day}일 (${WEEKDAYS_KO[parts.weekday]}) ${ampm} ${h12}:${mm}`;
}

/**
 * 요일 번호를 한국어 요일 이름으로 바꾼다.
 * @param {number} weekday 0(일)~6(토)
 * @returns {string} 예: "목요일"
 */
export function weekdayNameKo(weekday) {
  return `${WEEKDAYS_KO[weekday]}요일`;
}

/**
 * 한 달짜리 달력 격자를 만든다. 주는 일요일부터 시작한다.
 * @param {number} year 연도
 * @param {number} month 월 (1~12)
 * @returns {(number|null)[][]} 주 단위 배열, 각 주는 7칸이며 빈 칸은 null
 */
export function buildCalendar(year, month) {
  const firstWeekday = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  /** @type {(number|null)[]} */
  const cells = Array(firstWeekday).fill(null);
  for (let d = 1; d <= daysInMonth; d += 1) cells.push(d);
  while (cells.length % 7 !== 0) cells.push(null);
  const weeks = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

/**
 * 아날로그 시계 바늘 각도(12시 방향 0도, 시계 방향)를 계산한다.
 * @param {{hour:number, minute:number, second:number}} parts 시각
 * @returns {{hour:number, minute:number, second:number}} 각 바늘의 각도(도)
 */
export function clockAngles(parts) {
  return {
    hour: (parts.hour % 12) * 30 + parts.minute * 0.5,
    minute: parts.minute * 6 + parts.second * 0.1,
    second: parts.second * 6,
  };
}

/* ---------------------------------------------------------------------------
 * 좌석 모니터 시뮬레이션
 * 카페 점유 감지 프로젝트의 상태 전이 규칙을 화면 데모용으로 단순화한 것이다.
 *  - 착석 중 사람이 사라질 때 짐이 남아 있으면 AWAY, 없으면 EMPTY
 *  - AWAY 동안에도 이용 시간은 계속 흐른다
 *  - AWAY가 awayLimit을 넘으면 자동으로 EMPTY가 되고, 남은 짐은 분실물로 표시한다
 * ------------------------------------------------------------------------- */

/** 데모 기본 규칙 (분 단위). 실제 프로젝트 기본값과 같다. */
export const SEAT_RULES = Object.freeze({ overMinutes: 120, awayLimitMinutes: 30, awayWarnRatio: 0.8 });

/** 분당 이벤트 확률 */
const RATES = Object.freeze({ arrive: 0.03, leave: 0.012, comeBack: 0.05 });

/**
 * @typedef {Object} Seat
 * @property {string} id 좌석 이름
 * @property {'EMPTY'|'SEATED'|'AWAY'} state 현재 상태
 * @property {number} occupied 누적 이용 시간(분)
 * @property {number} away 자리비움 경과 시간(분)
 * @property {boolean} hasBag 착석자가 짐을 두었는지
 * @property {boolean} lostItem 퇴장 후 남은 소지품이 있는지
 */

/**
 * 좌석 하나를 dt분만큼 진행시킨다. 입력 객체는 바꾸지 않는다.
 * @param {Seat} seat 현재 좌석
 * @param {number} dt 진행할 시간(분)
 * @param {number} roll 0 이상 1 미만의 난수 (테스트에서는 고정값을 넣는다)
 * @param {typeof SEAT_RULES} [rules=SEAT_RULES] 임계값
 * @returns {Seat} 다음 상태의 좌석
 */
export function stepSeat(seat, dt, roll, rules = SEAT_RULES) {
  const chance = (rate) => roll < Math.min(1, rate * dt);
  const next = { ...seat };

  if (seat.state === 'EMPTY') {
    if (chance(RATES.arrive)) {
      return { ...next, state: 'SEATED', occupied: 0, away: 0, hasBag: roll < RATES.arrive * dt * 0.7, lostItem: false };
    }
    return next;
  }

  if (seat.state === 'SEATED') {
    next.occupied = seat.occupied + dt;
    if (chance(RATES.leave)) {
      return seat.hasBag
        ? { ...next, state: 'AWAY', away: 0 }
        : { ...next, state: 'EMPTY', occupied: 0, away: 0, lostItem: false };
    }
    return next;
  }

  // AWAY
  next.occupied = seat.occupied + dt;
  next.away = seat.away + dt;
  if (next.away >= rules.awayLimitMinutes) {
    return { ...next, state: 'EMPTY', occupied: 0, away: 0, hasBag: false, lostItem: true };
  }
  if (chance(RATES.comeBack)) return { ...next, state: 'SEATED', away: 0 };
  return next;
}

/**
 * 좌석을 화면 표시용 상태로 분류한다.
 * @param {Seat} seat 좌석
 * @param {typeof SEAT_RULES} [rules=SEAT_RULES] 임계값
 * @returns {'empty'|'lost'|'seated'|'over'|'away'|'away-warn'} 표시 상태
 */
export function seatStatus(seat, rules = SEAT_RULES) {
  if (seat.state === 'EMPTY') return seat.lostItem ? 'lost' : 'empty';
  if (seat.state === 'AWAY') {
    return seat.away >= rules.awayLimitMinutes * rules.awayWarnRatio ? 'away-warn' : 'away';
  }
  return seat.occupied >= rules.overMinutes ? 'over' : 'seated';
}

/**
 * 좌석 목록의 표시 상태별 개수를 센다.
 * @param {Seat[]} seats 좌석 목록
 * @returns {{seated:number, over:number, away:number, empty:number, lost:number}} 개수 요약 (away-warn은 away에 포함)
 */
export function summarizeSeats(seats) {
  const sum = { seated: 0, over: 0, away: 0, empty: 0, lost: 0 };
  for (const seat of seats) {
    const s = seatStatus(seat);
    if (s === 'away-warn') sum.away += 1;
    else sum[s] += 1;
  }
  return sum;
}

/**
 * 분 단위 시간을 "h:mm" 형식으로 바꾼다.
 * @param {number} minutes 분
 * @returns {string} 예: 102분 → "1:42"
 */
export function formatDuration(minutes) {
  const total = Math.max(0, Math.floor(minutes));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

/**
 * 데모 시작 시 보여줄 좌석 6개를 만든다. 모든 상태가 한 번씩 보이도록 고정값을 쓴다.
 * @returns {Seat[]} 초기 좌석 목록
 */
export function createInitialSeats() {
  return [
    { id: 'A1', state: 'SEATED', occupied: 47, away: 0, hasBag: true, lostItem: false },
    { id: 'A2', state: 'SEATED', occupied: 116, away: 0, hasBag: false, lostItem: false },
    { id: 'A3', state: 'AWAY', occupied: 63, away: 12, hasBag: true, lostItem: false },
    { id: 'B1', state: 'EMPTY', occupied: 0, away: 0, hasBag: false, lostItem: false },
    { id: 'B2', state: 'AWAY', occupied: 88, away: 25, hasBag: true, lostItem: false },
    { id: 'B3', state: 'EMPTY', occupied: 0, away: 0, hasBag: false, lostItem: true },
  ];
}

/**
 * 독 아이콘 확대 배율을 계산한다. 마우스와 가까울수록 크고, range 밖이면 1이다.
 * macOS 독처럼 코사인 곡선으로 부드럽게 줄어든다.
 * @param {number} distance 마우스와 아이콘 중심 사이 가로 거리(px)
 * @param {{max?:number, range?:number}} [opts] max: 최대 배율, range: 영향 반경(px)
 * @returns {number} 1 이상 max 이하의 배율
 */
export function dockScale(distance, { max = 1.5, range = 150 } = {}) {
  const d = Math.abs(distance);
  if (d >= range) return 1;
  const t = (1 + Math.cos((Math.PI * d) / range)) / 2; // 중심 1 → 가장자리 0
  return 1 + (max - 1) * t;
}

/* ------------------------------------------------------------ 3D 방 */

/**
 * @typedef {{x:number, z:number}} FloorPoint 바닥 위 좌표 (y는 쓰지 않는다)
 * @typedef {{id:string, stand:FloorPoint, approach:FloorPoint}} RoomSpot
 *   stand: 행동을 시작하는 자리, approach: 가구를 피해 그 자리로 들어가는 입구
 */

/**
 * 지금과 다른 다음 행동을 고른다. 같은 행동이 연달아 나오지 않는다.
 * @param {string|null} current 지금 행동 id (처음이면 null)
 * @param {string[]} ids 고를 수 있는 행동 id 목록
 * @param {() => number} [rand=Math.random] 0 이상 1 미만 난수 함수
 * @returns {string} 다음 행동 id
 */
export function pickNextActivity(current, ids, rand = Math.random) {
  const pool = ids.length > 1 ? ids.filter((id) => id !== current) : ids;
  const i = Math.min(pool.length - 1, Math.floor(rand() * pool.length));
  return pool[i];
}

/**
 * 한 자리에서 다른 자리로 걸어갈 경로를 만든다.
 * 지금 자리 → 그 입구 → 방 가운데(hub) → 목표 입구 → 목표 자리 순서로 가구를 피한다.
 * 바로 이어지는 같은 점은 한 번만 넣는다.
 * @param {RoomSpot} from 출발 자리
 * @param {RoomSpot} to 도착 자리
 * @param {FloorPoint} hub 방 가운데 빈 바닥
 * @returns {FloorPoint[]} 지나갈 점 목록 (첫 점 = 출발 자리)
 */
export function routeBetween(from, to, hub) {
  const pts = [from.stand, from.approach, hub, to.approach, to.stand];
  const out = [];
  for (const p of pts) {
    const last = out[out.length - 1];
    if (!last || Math.hypot(last.x - p.x, last.z - p.z) > 1e-6) out.push({ x: p.x, z: p.z });
  }
  return out;
}

/**
 * 한 점에서 다른 점을 바라보는 방향(y축 회전각)을 구한다. three.js에서 모델 정면은 +z다.
 * @param {FloorPoint} from 서 있는 점
 * @param {FloorPoint} to 바라볼 점
 * @returns {number} 라디안 각도
 */
export function yawToward(from, to) {
  return Math.atan2(to.x - from.x, to.z - from.z);
}

/**
 * 목표 점을 향해 최대 maxDist만큼 움직인다.
 * @param {FloorPoint} pos 지금 위치
 * @param {FloorPoint} target 목표 위치
 * @param {number} maxDist 이번에 갈 수 있는 거리 (0 이상)
 * @returns {{x:number, z:number, arrived:boolean}} 새 위치와 도착 여부
 */
export function stepToward(pos, target, maxDist) {
  const dx = target.x - pos.x;
  const dz = target.z - pos.z;
  const d = Math.hypot(dx, dz);
  if (d <= maxDist) return { x: target.x, z: target.z, arrived: true };
  return { x: pos.x + (dx / d) * maxDist, z: pos.z + (dz / d) * maxDist, arrived: false };
}

/**
 * 두 각도 사이를 가까운 쪽으로 돌아가며 보간한다. (-π~π 경계를 넘어도 짧은 쪽으로 돈다)
 * @param {number} a 지금 각도 (라디안)
 * @param {number} b 목표 각도 (라디안)
 * @param {number} t 0~1 비율
 * @returns {number} 보간한 각도
 */
export function lerpAngle(a, b, t) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

/**
 * 앉은 자세의 몸 표면 점들에서 가구를 맞출 치수를 뽑는다. 좌표는 캐릭터 기준(정면 +z, 위 +y)이다.
 * - seatY: 엉덩이 아래면 (좌석 윗면 높이)
 * - backZ: 등 뒤쪽 끝 (등받이 앞면 위치, 보통 음수)
 * - kneeZ: 무릎 앞쪽 끝
 * - lapY: 허벅지 윗면 (책상 아래가 이보다 높아야 한다)
 * @param {{x:number,y:number,z:number}[]} pts 몸 표면 점
 * @param {{x:number,y:number,z:number}} hips 엉덩이 뼈 위치
 * @returns {{seatY:number, backZ:number, kneeZ:number, lapY:number}} 치수
 */
export function seatedExtents(pts, hips) {
  let seatY = Infinity;
  for (const p of pts) {
    if (Math.abs(p.x - hips.x) < 0.45 && p.z > hips.z - 0.45 && p.z < hips.z + 0.35 && p.y < hips.y && p.y > 0.1) {
      seatY = Math.min(seatY, p.y);
    }
  }
  if (!Number.isFinite(seatY)) seatY = hips.y - 0.3;
  let backZ = Infinity, kneeZ = -Infinity, lapY = -Infinity;
  for (const p of pts) {
    if (p.y > seatY + 0.3 && p.y < seatY + 1.4) backZ = Math.min(backZ, p.z);
    if (p.y > seatY && p.y < seatY + 0.6) kneeZ = Math.max(kneeZ, p.z);
    if (p.z > hips.z + 0.15 && p.y < hips.y + 0.45) lapY = Math.max(lapY, p.y);
  }
  return {
    seatY,
    backZ: Number.isFinite(backZ) ? backZ : hips.z - 0.4,
    kneeZ: Number.isFinite(kneeZ) ? kneeZ : hips.z + 0.6,
    lapY: Number.isFinite(lapY) ? lapY : seatY + 0.25,
  };
}

/**
 * 선 자세의 몸 표면 점에서 등 두께를 잰다. 누웠을 때 매트리스에서 몸 중심까지 높이로 쓴다.
 * 꼬리처럼 엉덩이보다 낮은 점은 빼고 몸통·머리만 본다.
 * @param {{x:number,y:number,z:number}[]} pts 몸 표면 점
 * @param {number} hipsY 엉덩이 뼈 높이
 * @returns {number} 등 쪽 두께 (0 이상)
 */
export function backDepth(pts, hipsY) {
  let minZ = 0;
  for (const p of pts) if (p.y > hipsY) minZ = Math.min(minZ, p.z);
  return minZ < 0 ? -minZ : 0;
}

/* ------------------------------------------------------- 휠로 창 넘기기 */

/**
 * 휠 한 번에 어디로 갈지 정한다. 창(구간) 안에 아직 못 본 내용이 화면 1/4 이상 남았으면 null을 돌려줘서 평소처럼 스크롤하게 한다.
 * - 아래로: 지금 창의 끝까지 봤으면 다음 창의 시작으로
 * - 위로: 지금 창의 시작에 있으면 이전 창으로 (이전 창이 화면보다 길면 그 끝이 보이는 위치로)
 * @param {number[]} stops 각 창이 화면 맨 위에 오는 스크롤 위치
 * @param {number} y 지금 스크롤 위치
 * @param {number} view 한 화면에 보이는 높이
 * @param {number} dir 아래면 양수, 위면 음수
 * @param {number} maxY 최대 스크롤 위치
 * @returns {number|null} 갈 스크롤 위치, 또는 평소대로 스크롤하면 null
 */
export function wheelTarget(stops, y, view, dir, maxY) {
  const EPS = 4;
  const s = [...new Set(stops.map((v) => Math.round(Math.min(Math.max(0, v), maxY))))].sort((a, b) => a - b);
  if (!s.length || !dir) return null;
  let i = 0;
  for (let k = 0; k < s.length; k++) if (s[k] <= y + EPS) i = k;
  const end = (k) => (k + 1 < s.length ? Math.max(s[k], s[k + 1] - view) : maxY);
  // 남은 내용이 화면의 1/4보다 적으면 다 본 것으로 친다 (제목 줄 때문에 조금 긴 창도 한 번에 넘어가게)
  const slack = Math.max(EPS, view * 0.25);
  if (dir > 0) {
    if (end(i) - y >= slack) return null;
    return i + 1 < s.length ? s[i + 1] : null;
  }
  if (y - s[i] >= slack) return null;
  if (i === 0) return null;
  // 이전 창이 화면보다 조금만(1/4 미만) 길면 끝이 아니라 처음으로 간다 (첫 화면 + 제목 줄이 잘려 보이지 않게)
  if (s[i] - s[i - 1] - view < slack) return s[i - 1];
  return end(i - 1);
}

/**
 * 휠로 넘기는 한 창(여러 섹션 묶음)이 화면보다 짧으면, 마지막 섹션에 줄 최소 높이를 구한다.
 * 이렇게 채워야 짧은 창 아래로 다음 창의 제목이 삐져나와 보이지 않는다.
 * @param {number[]} heights 묶음 안 섹션들의 원래 높이(px), 차례대로
 * @param {number} view 메뉴 막대를 뺀 화면 높이(px)
 * @returns {number} 마지막 섹션의 최소 높이(px). 이미 화면보다 길면 0
 */
export function fillLastHeight(heights, view) {
  if (!heights.length) return 0;
  const total = heights.reduce((a, b) => a + b, 0);
  if (total >= view) return 0;
  return Math.ceil(view - (total - heights[heights.length - 1]));
}

/**
 * 휠 이벤트가 마우스 휠 한 칸인지 (트랙패드의 연속 스크롤이 아닌지) 어림한다.
 * 마우스 휠은 한 번에 크게(보통 100px 안팎) 띄엄띄엄 오고, 트랙패드는 작은 값이 16ms 간격으로 이어진다.
 * @param {{deltaMode:number, deltaY:number}} e 휠 이벤트
 * @param {number} gap 바로 앞 휠 이벤트와의 간격(ms)
 * @returns {boolean} 마우스 휠 한 칸이면 true
 */
export function isNotchWheel(e, gap) {
  if (e.deltaMode !== 0) return true; // 줄·페이지 단위는 마우스 휠
  return Math.abs(e.deltaY) >= 50 && gap >= 50;
}

/* ------------------------------------------------------------ 폰 홈 화면 */

/**
 * 폰 상태 막대에 표시할 시각 문자열을 만든다. 아이폰처럼 12시간제이고 오전·오후는 붙이지 않는다.
 * @param {{hour:number, minute:number}} parts getZonedParts 결과
 * @returns {string} 예: "2:57"
 */
export function formatStatusTime(parts) {
  const h12 = parts.hour % 12 || 12;
  return `${h12}:${String(parts.minute).padStart(2, '0')}`;
}

/**
 * 가로로 넘기는 페이지 묶음의 스크롤 위치로 지금 페이지 번호를 구한다.
 * 반 페이지 넘게 넘어가면 다음 페이지로 친다.
 * @param {number} scrollLeft 가로 스크롤 위치(px)
 * @param {number} width 페이지 한 장의 폭(px)
 * @param {number} count 페이지 수
 * @returns {number} 0 ~ count-1
 */
export function pageIndex(scrollLeft, width, count) {
  if (!(width > 0) || count < 1) return 0;
  const i = Math.round(scrollLeft / width);
  return Math.min(count - 1, Math.max(0, i));
}

/**
 * FLIP 계산: 도착 사각형(to)을 시작 사각형(from) 자리·크기로 옮기는 transform 값을 구한다.
 * transform-origin은 왼쪽 위(0 0) 기준이다.
 * @param {{left:number, top:number, width:number, height:number}} from 시작 사각형 (아이콘·카드)
 * @param {{left:number, top:number, width:number, height:number}} to 도착 사각형 (보통 화면 전체)
 * @returns {{x:number, y:number, sx:number, sy:number}} translate(x, y) scale(sx, sy)
 */
export function flipTransform(from, to) {
  return {
    x: from.left - to.left,
    y: from.top - to.top,
    sx: to.width ? from.width / to.width : 1,
    sy: to.height ? from.height / to.height : 1,
  };
}

/**
 * 비율을 지키며 퍼지는 FLIP 시작 상태를 구한다. 도착 화면을 시작 사각형의 폭에 맞춰 같은 비율로 줄이고,
 * 줄인 화면의 위쪽만 시작 사각형 높이만큼 보이도록 아래를 잘라 낸다(clip-path inset).
 * 그래서 글자가 찌그러지지 않고, 아이콘·카드 자리에 화면 윗부분이 담긴 채로 커진다.
 * @param {{left:number, top:number, width:number, height:number}} from 시작 사각형
 * @param {{left:number, top:number, width:number, height:number}} to 도착 사각형
 * @param {number} radius 시작 사각형의 둥글기(px, 화면 기준)
 * @returns {{x:number, y:number, scale:number, clipBottom:number, radius:number}}
 *   translate(x, y) scale(scale) 과 inset(0 0 clipBottom 0 round radius). clipBottom·radius는 줄이기 전 좌표
 */
export function flipFrame(from, to, radius) {
  const { x, y, sx } = flipTransform(from, to);
  const scale = sx > 0 ? sx : 1;
  const visibleH = Math.min(to.height, from.height / scale);
  return { x, y, scale, clipBottom: Math.max(0, to.height - visibleH), radius: radius / scale };
}

/**
 * 이미지가 실제로 채워진 항목만 남긴다. 비어 있는 칸은 채울 때까지 화면에 내지 않는다.
 * @template {{src?: string|null}} T
 * @param {T[]} items 이미지 항목들
 * @returns {T[]} src가 있는 항목
 */
export function filledMedia(items) {
  return (items ?? []).filter((it) => Boolean(it && it.src));
}

/**
 * @typedef {{x:number, y:number, z:number}} Vec3
 * @typedef {{min: Vec3, max: Vec3}} Box3Like 축에 나란한 상자
 */

/**
 * 점들을 감싸는 축 정렬 상자를 구하고 사방으로 pad만큼 넓힌다.
 * 3D 방에서 캐릭터 뼈 위치로 클릭 판정 상자를 만들 때 쓴다 (뼈는 몸 안쪽에 있으므로 pad로 살을 붙인다).
 * @param {Vec3[]} points 점 목록
 * @param {number} [pad=0] 넓힐 거리
 * @returns {Box3Like|null} 상자, 점이 없으면 null
 */
export function boundsOf(points, pad = 0) {
  if (!points || points.length === 0) return null;
  const min = { x: Infinity, y: Infinity, z: Infinity };
  const max = { x: -Infinity, y: -Infinity, z: -Infinity };
  for (const p of points) {
    for (const k of ['x', 'y', 'z']) {
      if (p[k] < min[k]) min[k] = p[k];
      if (p[k] > max[k]) max[k] = p[k];
    }
  }
  for (const k of ['x', 'y', 'z']) {
    min[k] -= pad;
    max[k] += pad;
  }
  return { min, max };
}

/**
 * 광선이 축 정렬 상자에 맞는지 판정한다 (slab 방식).
 * @param {Vec3} origin 광선 시작점
 * @param {Vec3} dir 광선 방향 (길이는 상관없음, 0 벡터는 안 됨)
 * @param {Box3Like|null} box 상자
 * @returns {number|null} 맞으면 시작점에서 처음 닿는 곳까지의 매개변수 t(≥ 0, dir 길이 단위), 안 맞으면 null.
 *   시작점이 상자 안이면 0
 */
export function rayHitsBox(origin, dir, box) {
  if (!box) return null;
  let tMin = 0;
  let tMax = Infinity;
  for (const k of ['x', 'y', 'z']) {
    const o = origin[k];
    const d = dir[k];
    const lo = box.min[k];
    const hi = box.max[k];
    if (Math.abs(d) < 1e-12) {
      if (o < lo || o > hi) return null; // 이 축과 나란한데 범위 밖
      continue;
    }
    let t1 = (lo - o) / d;
    let t2 = (hi - o) / d;
    if (t1 > t2) [t1, t2] = [t2, t1];
    if (t1 > tMin) tMin = t1;
    if (t2 < tMax) tMax = t2;
    if (tMin > tMax) return null;
  }
  return tMin;
}

/* ------------------------------------------------------------ 수상 카드 */

/**
 * 수상 결과 문구에서 상 이름과 순위 숫자를 뽑는다. 수상 카드에서 순위를 큰 숫자로 보여 줄 때 쓴다.
 * 예: '최우수상 (2위)' → { name: '최우수상', rank: '2', unit: '위' }
 * @param {string|null|undefined} result data.js awards의 result 문구
 * @returns {{name:string, rank:string, unit:string}|null} 순위를 찾지 못하면 null
 */
export function parseRank(result) {
  const text = String(result ?? '').trim();
  const m = text.match(/^(.*?)\s*\(\s*(\d+)\s*(위|등)\s*\)\s*$/);
  if (!m) return null;
  return { name: m[1].trim(), rank: m[2], unit: m[3] };
}

/* ------------------------------------------------------------ 시간대 (밤 모드) */

/** 시간대 이름. 낮 6~17시, 저녁 17~19시, 밤 19~6시 (서울 시간) */
export const TIME_PHASES = Object.freeze(['day', 'evening', 'night']);

/**
 * 시(0~23)로 시간대를 정한다. 낮 6시 이상 17시 미만, 저녁 17시 이상 19시 미만, 나머지는 밤.
 * @param {number} hour 0~23 (getZonedParts의 hour)
 * @returns {'day'|'evening'|'night'} 시간대
 */
export function timeOfDayAt(hour) {
  const h = ((Math.floor(Number(hour)) % 24) + 24) % 24;
  if (h >= 6 && h < 17) return 'day';
  if (h >= 17 && h < 19) return 'evening';
  return 'night';
}

/**
 * 사용자가 고른 값(또는 URL 강제값)과 지금 시각으로 실제 적용할 시간대를 정한다.
 * 'auto'이거나 알 수 없는 값이면 시각으로 정한다.
 * @param {string|null|undefined} choice 'auto' | 'day' | 'evening' | 'night'
 * @param {number} hour 서울 기준 시 (0~23)
 * @returns {'day'|'evening'|'night'} 적용할 시간대
 */
export function resolveTimeOfDay(choice, hour) {
  return TIME_PHASES.includes(/** @type {any} */ (choice)) ? /** @type {any} */ (choice) : timeOfDayAt(hour);
}

/* ------------------------------------------------------------ 색 대비 */

/**
 * '#rgb' 또는 '#rrggbb' 색의 상대 휘도(WCAG 2.x)를 구한다.
 * @param {string} hex 색
 * @returns {number} 0(검정)~1(흰색)
 */
export function relativeLuminance(hex) {
  let h = String(hex).trim().replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  if (!/^[0-9a-f]{6}$/i.test(h)) throw new Error(`색 형식이 아님: ${hex}`);
  const [r, g, b] = [0, 2, 4].map((i) => {
    const c = parseInt(h.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * 두 색의 대비율(WCAG)을 구한다. 본문 글자는 4.5 이상, 큰 글자는 3 이상이면 AA.
 * @param {string} a 색 1
 * @param {string} b 색 2
 * @returns {number} 1~21
 */
export function contrastRatio(a, b) {
  const [hi, lo] = [relativeLuminance(a), relativeLuminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/* ------------------------------------------------------------ 짧은 탭 */

/** 탭으로 보는 최대 이동 거리(px, 미만)와 최대 누른 시간(ms, 미만). 가로 넘기기와 구분하려고 쓴다. */
export const TAP_LIMIT = Object.freeze({ move: 10, ms: 300 });

/**
 * 손가락을 댔다 뗀 동작이 짧은 탭인지 판정한다. 이동이 TAP_LIMIT.move px 미만이고
 * 누른 시간이 TAP_LIMIT.ms 미만이어야 한다. 페이지를 넘기는 스와이프나 길게 누르기는 탭이 아니다.
 * @param {number} dx 가로 이동(px)
 * @param {number} dy 세로 이동(px)
 * @param {number} ms 누르고 있던 시간(ms)
 * @returns {boolean} 짧은 탭이면 true
 */
export function isTap(dx, dy, ms) {
  if (![dx, dy, ms].every(Number.isFinite) || ms < 0) return false;
  return Math.hypot(dx, dy) < TAP_LIMIT.move && ms < TAP_LIMIT.ms;
}
