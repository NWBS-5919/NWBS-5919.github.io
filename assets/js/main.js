/**
 * data.js의 내용을 화면에 그리고, 바탕화면 위젯·독·좌석 데모 같은 상호작용을 붙인다.
 * @module main
 */

import data from './data.js';
import { createLogger } from './logger.js';
import {
  escapeHtml as esc,
  getZonedParts,
  formatMenuDate,
  weekdayNameKo,
  buildCalendar,
  clockAngles,
  stepSeat,
  seatStatus,
  formatDuration,
  createInitialSeats,
  dockScale,
  wheelTarget,
  fillLastHeight,
  isNotchWheel,
  formatStatusTime,
  pageIndex,
  flipFrame,
  filledMedia,
  parseRank,
  resolveTimeOfDay,
  isTap,
} from './lib.js';

const log = createLogger('main');
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = (sel, root = document) => root.querySelector(sel);
/** 폰 화면(아이폰 홈 화면처럼 보이는 배치)을 쓰는 폭. CSS의 @media (max-width: 600px)와 같아야 한다. */
const phoneMQ = matchMedia('(max-width: 600px)');

/* ------------------------------------------------------------------ 아이콘 */

/** 흰색 선으로 그리는 아이콘 경로 (24×24 기준) */
const GLYPHS = {
  trophy: '<path d="M8 4h8v5a4 4 0 0 1-8 0V4Z"/><path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M9 20h6M10 17h4"/>',
  target: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/>',
  people: '<circle cx="9" cy="9" r="3"/><circle cx="17" cy="10" r="2.4"/><path d="M3.5 19a5.5 5.5 0 0 1 11 0M14.5 19a4 4 0 0 1 6.5-3"/>',
  book: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H12v16H6.5A2.5 2.5 0 0 0 4 21.5v-16ZM20 5.5A2.5 2.5 0 0 0 17.5 3H12v16h5.5a2.5 2.5 0 0 1 2.5 2.5v-16Z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z"/>',
  sparkle: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3ZM18.5 15l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8.8-2.2Z"/>',
  heart: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z"/>',
  contact: '<rect x="5" y="3" width="14" height="18" rx="2"/><circle cx="12" cy="10" r="2.6"/><path d="M8 17a4 4 0 0 1 8 0M19 7h2M19 11h2"/>',
  image: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="1.8"/><path d="M4 18l5-5 4 4 3-3 4 4"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  cap: '<path d="M2 9l10-5 10 5-10 5L2 9Z"/><path d="M6 11v5c0 1.5 2.7 3 6 3s6-1.5 6-3v-5M22 9v6"/>',
};

/**
 * 선 아이콘 SVG 문자열을 만든다.
 * @param {keyof GLYPHS} name 아이콘 이름
 * @param {string} [cls=''] 추가 클래스
 * @returns {string} SVG 마크업
 */
function glyph(name, cls = '') {
  return `<svg class="glyph ${cls}" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${GLYPHS[name]}</svg>`;
}

/**
 * macOS 폴더 모양 아이콘을 만든다.
 * @returns {string} SVG 마크업
 */
function folderIcon() {
  return `<svg class="mac-folder" viewBox="0 0 64 52" aria-hidden="true">
    <path d="M4 8a4 4 0 0 1 4-4h14l5 5h29a4 4 0 0 1 4 4v3H4V8Z" fill="var(--folder-tab)"/>
    <rect x="2" y="13" width="60" height="37" rx="5" fill="var(--folder-body)"/>
    <rect x="2" y="13" width="60" height="5" rx="2.5" fill="#fff" opacity=".35"/>
  </svg>`;
}

/**
 * 텍스트 파일 모양 아이콘을 만든다.
 * @returns {string} SVG 마크업
 */
function textFileIcon() {
  return `<svg class="mac-file" viewBox="0 0 48 60" aria-hidden="true">
    <path d="M4 4a3 3 0 0 1 3-3h24l13 13v42a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V4Z" fill="#fff" stroke="#d9dade"/>
    <path d="M31 1v10a3 3 0 0 0 3 3h10" fill="#eef0f3" stroke="#d9dade"/>
    <path d="M11 24h22M11 30h26M11 36h20M11 42h24" stroke="#b7bac2" stroke-width="2" stroke-linecap="round"/>
  </svg>`;
}

/* ------------------------------------------------------------- 공통 조각 */

/**
 * 이미지가 있으면 img를, 없으면 "이미지 첨부 필요" 자리를 만든다.
 * @param {{src:string|null, hint?:string, caption?:string}} media 이미지 정보
 * @param {string} [cls=''] 추가 클래스
 * @returns {string} 마크업
 */
function imageOrAttach(media, cls = '') {
  if (media.src) {
    const fit = media.fit === 'contain' ? ' is-contain' : '';
    return `<img class="${cls}${fit}" src="${esc(media.src)}" alt="${esc(media.caption ?? '')}" loading="lazy">`;
  }
  return `<div class="attach ${cls}" role="img" aria-label="이미지 첨부 필요: ${esc(media.caption ?? '')}">
    ${glyph('image')}
    <strong>이미지 첨부 필요</strong>
    ${media.caption ? `<span>${esc(media.caption)}</span>` : ''}
    ${media.hint ? `<code>${esc(media.hint)}</code>` : ''}
  </div>`;
}

/**
 * 링크가 있으면 버튼형 링크를 만든다. 링크가 비어 있으면 아무것도 내지 않는다.
 * @param {{label:string, href:string|null}} action 링크 정보
 * @returns {string} 마크업
 */
function actionLink(action) {
  if (!action.href) return ''; // 링크를 채울 때까지 숨긴다
  return `<a class="pill" href="${esc(action.href)}" target="_blank" rel="noopener">${esc(action.label)} <span aria-hidden="true">→</span></a>`;
}

/* ----------------------------------------------------------- 메뉴 막대 */

/**
 * 메뉴 막대 점으로 고르는 시간대. 기본은 자동(서울 시간)이고, 고르면 그 값으로 고정해 저장한다.
 * 예전에는 바탕화면 색을 고르는 점이었지만, 첫 화면을 3D 방이 덮어 색이 거의 보이지 않아 시간대 선택으로 바꿨다.
 */
const TIME_CHOICES = [
  { id: 'auto', label: '자동 (서울 시간)' },
  { id: 'day', label: '낮' },
  { id: 'evening', label: '저녁' },
  { id: 'night', label: '밤' },
];
const TIME_KEY = 'timeOfDay';
/** 1분마다 시간대를 다시 확인한다 */
const TIME_CHECK_MS = 60 * 1000;

const timeState = {
  /** @type {string} 사용자가 고른 값 ('auto' | 'day' | 'evening' | 'night') */
  choice: 'auto',
  /** @type {string|null} 지금 적용된 시간대 */
  phase: null,
  /** @type {null | {setTimeOfDay: (phase:string, opts?:{instant?:boolean}) => void}} 3D 방 조작 */
  room: null,
};

/**
 * 저장된 선택과 URL의 ?time= 강제값을 읽는다. URL 값이 있으면 그것이 우선하고 저장하지 않는다.
 * @returns {string} 'auto' | 'day' | 'evening' | 'night'
 */
function readTimeChoice() {
  const valid = (v) => TIME_CHOICES.some((c) => c.id === v);
  const forced = new URLSearchParams(location.search).get('time');
  if (valid(forced)) return forced;
  try {
    const saved = localStorage.getItem(TIME_KEY);
    if (valid(saved)) return saved;
  } catch {
    /* 저장소를 쓸 수 없으면 자동 */
  }
  return 'auto';
}

/**
 * 지금 선택과 서울 시각으로 시간대를 정해 사이트(html[data-time])와 3D 방에 적용한다. 바뀐 것이 없으면 아무것도 하지 않는다.
 * @param {{instant?: boolean}} [opts] instant: 방 조명을 보간 없이 바로 바꾼다
 * @returns {void}
 */
function applyTimeOfDay({ instant = false } = {}) {
  const phase = resolveTimeOfDay(timeState.choice, getZonedParts(new Date()).hour);
  document.querySelectorAll('.wall-dot').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.time === timeState.choice)));
  if (phase === timeState.phase) return;
  timeState.phase = phase;
  document.documentElement.dataset.time = phase;
  timeState.room?.setTimeOfDay(phase, { instant });
  log.debug('시간대', phase, `(선택: ${timeState.choice})`);
}

/**
 * 메뉴 막대의 점으로 시간대를 고른다. 자동을 고르면 저장값을 지운다.
 * @param {string} id 'auto' | 'day' | 'evening' | 'night'
 * @returns {void}
 */
function chooseTimeOfDay(id) {
  timeState.choice = id;
  try {
    if (id === 'auto') localStorage.removeItem(TIME_KEY);
    else localStorage.setItem(TIME_KEY, id);
  } catch {
    /* 이번 방문에만 적용 */
  }
  applyTimeOfDay();
}

/**
 * 메뉴 막대의 이름, 시간대 선택 점, 시계를 채운다.
 * @returns {void}
 */
function renderMenubar() {
  $('#mbMark').textContent = data.profile.initials;
  $('#mbName').textContent = data.profile.name;
  $('#mbRole').textContent = data.profile.role;
  $('#walls').setAttribute('aria-label', '시간대 바꾸기');
  $('#walls').innerHTML = TIME_CHOICES.map(
    (c) => `<button type="button" class="wall-dot" role="radio" data-time="${c.id}" aria-label="${c.label}" title="${c.label}"></button>`,
  ).join('');
  $('#walls').addEventListener('click', (e) => {
    const btn = e.target.closest('.wall-dot');
    if (btn) chooseTimeOfDay(btn.dataset.time);
  });
  timeState.choice = readTimeChoice();
  applyTimeOfDay({ instant: true });
  setInterval(applyTimeOfDay, TIME_CHECK_MS);
}

/* ------------------------------------------------------------ 바탕화면 */

/**
 * 달력 위젯 마크업을 만든다.
 * @param {ReturnType<typeof getZonedParts>} p 오늘 날짜
 * @returns {string} 마크업
 */
function calendarWidget(p) {
  const weeks = buildCalendar(p.year, p.month);
  const head = ['일', '월', '화', '수', '목', '금', '토'].map((d) => `<span>${d}</span>`).join('');
  const body = weeks
    .flat()
    .map((d) => (d === null ? '<span></span>' : `<span class="${d === p.day ? 'today' : ''}">${d}</span>`))
    .join('');
  return `<div class="widget w-cal" aria-label="${p.month}월 달력">
    <div class="cal-wd">${weekdayNameKo(p.weekday)}</div>
    <div class="cal-day">${p.day}</div>
    <div class="cal-grid">${head}${body}</div>
  </div>`;
}

/**
 * 아날로그 시계 위젯 마크업을 만든다. 바늘은 tickClock이 돌린다.
 * @param {string} [prefix=''] 바늘 id 앞에 붙일 글자 (폰 화면의 두 번째 시계는 'm-')
 * @returns {string} 마크업
 */
function clockWidget(prefix = '') {
  const ticks = Array.from({ length: 12 }, (_, i) => {
    const a = (i * 30 * Math.PI) / 180;
    const r1 = i % 3 === 0 ? 34 : 37;
    return `<line x1="${50 + Math.sin(a) * r1}" y1="${50 - Math.cos(a) * r1}" x2="${50 + Math.sin(a) * 41}" y2="${50 - Math.cos(a) * 41}"/>`;
  }).join('');
  return `<div class="widget w-clock" aria-label="서울 현재 시각">
    <svg viewBox="0 0 100 100" aria-hidden="true">
      <circle cx="50" cy="50" r="46" class="face"/>
      <g class="ticks">${ticks}</g>
      <text x="50" y="72" text-anchor="middle" class="city">SEOUL</text>
      <line id="${prefix}hHand" x1="50" y1="50" x2="50" y2="27" class="hand-h"/>
      <line id="${prefix}mHand" x1="50" y1="50" x2="50" y2="15" class="hand-m"/>
      <line id="${prefix}sHand" x1="50" y1="56" x2="50" y2="13" class="hand-s"/>
      <circle cx="50" cy="50" r="2.2" class="pin"/>
    </svg>
  </div>`;
}

/**
 * 바탕화면(첫 화면) 전체를 그린다.
 * @returns {void}
 */
function renderDesktop() {
  const p = getZonedParts(new Date());
  const { room, profile } = data;

  const icons = [
    { label: 'Projects', target: 'projects-top', kind: 'folder' },
    { label: 'Awards', target: 'awards', kind: 'folder' },
    { label: 'Activities', target: 'leadership', kind: 'folder' },
    { label: 'Education', target: 'education', kind: 'folder' },
    { label: 'about-me.txt', target: 'about', kind: 'file' },
  ];

  $('#desktop').innerHTML = `
    <div class="desk-room">
      <div class="room-stage" id="roomStage" role="img" aria-label="${esc(room.label)}">
        <span class="room-loading" aria-hidden="true">방 불러오는 중…</span>
      </div>
      <p class="room-status" aria-hidden="true"><span class="live">지금</span><span id="roomStatus">${esc(room.status.desk)}</span></p>
    </div>

    <div class="desk-widgets">
      ${clockWidget()}
      ${calendarWidget(p)}
      ${data.now.length ? `<div class="widget w-now">
        <div class="now-head"><span>지금 하는 것</span><span class="live">진행 중</span></div>
        <ul class="now-list">
          ${data.now
            .map((n) => `<li><a href="#${esc(n.target)}"><strong>${esc(n.title)}</strong><span>${esc(n.desc)}</span></a></li>`)
            .join('')}
        </ul>
      </div>` : ''}
      <div class="widget w-photo">${imageOrAttach(profile.photo, 'photo')}</div>
    </div>

    <ul class="desk-icons" aria-label="바탕화면 폴더">
      ${icons
        .map(
          (ic) => `<li><a class="desk-icon" href="#${ic.target}">
            ${ic.kind === 'folder' ? folderIcon() : textFileIcon()}
            <span>${esc(ic.label)}</span></a></li>`,
        )
        .join('')}
    </ul>

    <div class="widget w-stack" aria-label="사용 기술">
      ${data.stack
        .map((s) => `<span class="app" style="--tone:${esc(s.tone)}" tabindex="0" aria-label="${esc(s.name)}">${esc(s.short)}<em>${esc(s.name)}</em></span>`)
        .join('')}
    </div>`;
}

/**
 * 바탕화면 가운데에 3D 방을 띄운다. three.js나 모델을 못 불러오면 그림으로 대신한다.
 * @returns {void}
 */
function startRoom() {
  const stage = $('#roomStage');
  const status = $('#roomStatus');
  if (!stage) return;
  const fallback = (err) => {
    log.warn('3D 방을 띄우지 못해 그림으로 대신합니다', err);
    stage.classList.add('is-fallback');
    stage.innerHTML = `<img src="${esc(data.room.fallback)}" alt="">`;
    status.parentElement.hidden = true;
    const mPill = $('#mRoomStatus')?.parentElement;
    if (mPill) mPill.hidden = true;
  };
  import('./room.js')
    .then(({ mountRoom }) =>
      mountRoom(stage, {
        labels: data.room.status,
        still: reduceMotion,
        timeOfDay: timeState.phase ?? 'day',
        sidePanels: () => {
          if (!matchMedia('(min-width: 1281px)').matches) return { left: 0, right: 0 };
          const left = $('.desk-widgets')?.getBoundingClientRect().right ?? 0;
          const right = innerWidth - ($('.desk-icons')?.getBoundingClientRect().left ?? innerWidth);
          return { left, right };
        },
        // 폰에서는 방이 화면 전체 배경화면이라, 캐릭터가 위젯과 아이콘 사이에 오도록 장면을 아래로 민다
        viewShiftY: () => (phoneMQ.matches ? PHONE_VIEW_SHIFT : 0),
        compactView: () => phoneMQ.matches,
        onStatus: (text) => {
          status.textContent = text;
          const m = $('#mRoomStatus');
          if (m) m.textContent = text;
        },
      }),
    )
    .then((api) => {
      timeState.room = api ?? null;
      // 불러오는 동안 시간대가 바뀌었으면 맞춘다
      if (timeState.phase) timeState.room?.setTimeOfDay(timeState.phase, { instant: true });
    })
    .catch(fallback);
}

/**
 * 시계 바늘과 메뉴 막대 시각을 갱신한다.
 * @returns {void}
 */
function tickClock() {
  const p = getZonedParts(new Date());
  const a = clockAngles(p);
  const set = (id, deg) => $(id)?.setAttribute('transform', `rotate(${deg} 50 50)`);
  for (const pre of ['', 'm-']) {
    set(`#${pre}hHand`, a.hour);
    set(`#${pre}mHand`, a.minute);
    set(`#${pre}sHand`, a.second);
  }
  $('#mbTime').textContent = formatMenuDate(p);
  const mTime = $('#mTime');
  if (mTime) mTime.textContent = formatStatusTime(p);
}

/* ------------------------------------------------- 수상·활동·학력 */

/**
 * 섹션 제목 앞에 붙는 작은 앱 아이콘. 독·바탕화면·학력 행에서 쓰는 아이콘과 같은 모양·색이다.
 * @type {Record<string, {glyph: keyof GLYPHS, tone: string}>}
 */
const SECTION_ICONS = {
  'projects-title': { glyph: 'folder', tone: 'blue' },
  'awards-title': { glyph: 'trophy', tone: 'yellow' },
  'leadership-title': { glyph: 'people', tone: 'purple' },
  'education-title': { glyph: 'cap', tone: 'blue' },
};

/**
 * 섹션 제목 줄을 만든다. SECTION_ICONS에 있는 섹션이면 제목 앞에 앱 아이콘을 붙인다.
 * @param {{title:string, sub:string}} sec data.sections의 항목
 * @param {string} id 제목 요소 id
 * @returns {string} 마크업
 */
function sectionHead(sec, id) {
  const icon = SECTION_ICONS[id];
  const title = icon
    ? `<h2 class="sec-title has-icon" id="${id}"><span class="app-icon sec-icon tone-${icon.tone}" aria-hidden="true">${glyph(icon.glyph)}</span><span>${esc(sec.title)}</span></h2>`
    : `<h2 class="sec-title" id="${id}">${esc(sec.title)}</h2>`;
  return `<div class="sec-head reveal">${title}<p class="sec-sub">${esc(sec.sub)}</p></div>`;
}

/**
 * 값을 이스케이프해 돌려준다. 비어 있으면 채울 때까지 아무것도 내지 않는다.
 * @param {string|null|undefined} value 값
 * @param {string} _label 무엇이 비었는지 (코드를 읽는 사람용 표시)
 * @returns {string} 마크업
 */
function orMissing(value, _label) {
  return value ? esc(value) : '';
}

/**
 * Awards & Competitions 섹션을 그린다.
 * 카드 위쪽은 결과물 사진(잘리지 않게) 또는 트로피 색 면, 그 아래 큰 순위 숫자와 상 이름·대회 이름.
 * @returns {void}
 */
function renderAwards() {
  $('#awards').innerHTML = `<div class="wrap">
    ${sectionHead(data.sections.awards, 'awards-title')}
    <ul class="ach-grid">
      ${data.awards
        .map((a) => {
          const rank = parseRank(a.result);
          const visual = a.image?.src
            ? `<div class="ach-visual has-img"><img class="ach-img" src="${esc(a.image.src)}" alt="${esc(a.image.caption ?? '')}" loading="lazy"></div>`
            : `<div class="ach-visual tone-${esc(a.tone)}"><span class="ach-glyph" aria-hidden="true">${glyph(a.icon)}</span></div>`;
          const head = rank
            ? `<div class="ach-rank tone-ink-${esc(a.tone)}">
                <p class="ach-num" aria-label="${esc(rank.rank)}${esc(rank.unit)}">${esc(rank.rank)}<span>${esc(rank.unit)}</span></p>
                <div class="ach-name"><strong>${esc(rank.name)}</strong><h3>${esc(a.title)}</h3></div>
              </div>`
            : `<div class="ach-rank"><div class="ach-name">${a.result ? `<strong>${esc(a.result)}</strong>` : ''}<h3>${esc(a.title)}</h3></div></div>`;
          return `<li class="ach reveal ${a.placeholder ? 'is-placeholder' : ''}">
            ${visual}
            ${head}
            <p class="ach-desc">${a.placeholder ? esc(a.desc) : orMissing(a.desc, '내용')}</p>
            ${a.placeholder ? '' : `<p class="ach-date">${orMissing(a.date, '날짜')}</p>`}
          </li>`;
        })
        .join('')}
    </ul></div>`;
}

/**
 * Leadership & Community Activities 섹션을 그린다.
 * @returns {void}
 */
function renderLeadership() {
  $('#leadership').innerHTML = `<div class="wrap">
    ${sectionHead(data.sections.leadership, 'leadership-title')}
    <ul class="rows">
      ${data.leadership
        .map(
          (l) => `<li class="row reveal ${l.placeholder ? 'is-placeholder' : ''}">
            <span class="app-icon sm tone-${esc(l.tone)}">${glyph(l.icon)}</span>
            <div class="row-main"><strong>${esc(l.title)}</strong>${l.role ? `<em>${esc(l.role)}</em>` : ''}</div>
            <p class="row-desc">${esc(l.desc)}</p>
            <span class="row-period">${l.placeholder ? '' : orMissing(l.period, '기간')}</span>
          </li>`,
        )
        .join('')}
    </ul></div>`;
}

/**
 * Education 섹션을 그린다.
 * @returns {void}
 */
function renderEducation() {
  $('#education').innerHTML = `<div class="wrap">
    ${sectionHead(data.sections.education, 'education-title')}
    <ul class="rows">
      ${data.education
        .map(
          (e) => `<li class="row edu reveal ${e.placeholder ? 'is-placeholder' : ''}">
            <span class="app-icon sm ${e.placeholder ? 'tone-ghost' : 'tone-blue'}">${glyph(e.placeholder ? 'plus' : 'cap')}</span>
            <div class="row-main"><strong>${esc(e.school)}</strong>${e.placeholder ? '' : `<em>${orMissing(e.major, '전공')}</em>`}</div>
            <p class="row-desc">${e.placeholder ? esc(e.desc) : orMissing(e.desc, '수강 과목·학점 등')}</p>
            <span class="row-period">${e.placeholder ? '' : `${esc(e.period)}<br>${esc(e.status ?? '')}`}</span>
          </li>`,
        )
        .join('')}
    </ul></div>`;
}

/* ------------------------------------------------------------ 프로젝트 */

/**
 * 프로젝트 메모(노란 메모지) 마크업을 만든다.
 * @param {{title:string, desc:string}[]} facts 메모 항목
 * @param {string} [cls=''] 추가 클래스 (is-compact: 두 칸으로 촘촘하게)
 * @returns {string} 마크업
 */
function noteCard(facts, cls = '') {
  return `<div class="note ${cls}">
    <div class="note-head" aria-hidden="true"></div>
    <ul class="note-body">
      ${facts.map((f) => `<li><strong>${esc(f.title)}</strong><span>${esc(f.desc)}</span></li>`).join('')}
    </ul>
  </div>`;
}

/**
 * 프로젝트 사진(또는 좌석 데모) 마크업을 만든다. 사진은 원래 비율 그대로 보여 준다(자르지 않는다).
 * @param {object} pr data.projects 항목
 * @returns {string} 마크업, 보여 줄 것이 없으면 빈 문자열
 */
function projectMedia(pr) {
  if (pr.media.type !== 'seat-demo' && !pr.media.src) return '';
  const body = pr.media.type === 'seat-demo'
    ? `<div class="window demo-win"><div class="win-bar"><i></i><i></i><i></i><span>seat-monitor.app</span></div><canvas id="seatCanvas" aria-label="좌석 6개의 이용 상태를 보여주는 시뮬레이션"></canvas></div>`
    : imageOrAttach(pr.media, 'media-img');
  return `<figure class="media">${body}<figcaption>${esc(pr.media.caption)}</figcaption></figure>`;
}

/**
 * 폴더 안 글 부분(번호·제목·소개·버튼)을 만든다. 대표작이면 핵심 수치도 넣는다.
 * @param {object} pr data.projects 항목
 * @param {number} i 순서 (0부터)
 * @returns {string} 마크업
 */
function projectText(pr, i) {
  const stats = pr.featured && pr.stats?.length
    ? `<dl class="stats">${pr.stats
      .map((st) => `<div><dt>${esc(st.label)}</dt><dd>${esc(st.value)}</dd></div>`)
      .join('')}</dl>`
    : '';
  return `<div class="folder-text">
    <p class="eyebrow">Project Nº${i + 1}</p>
    <h2 id="${esc(pr.id)}-title">${esc(pr.title)}</h2>
    <p class="folder-sum">${esc(pr.summary)}</p>
    ${stats}
    <div class="pills">${pr.actions.map(actionLink).join('')}</div>
  </div>`;
}

/**
 * 프로젝트 폴더 묶음을 그린다. 화면에서는 스크롤할 때 폴더가 차례로 겹쳐 쌓인다.
 * 배치는 세 가지다.
 *  - 대표작(featured): 사진을 크게 왼쪽에, 오른쪽 좁은 칸에 글과 핵심 수치. 메모는 사진 아래에 두 칸으로.
 *  - 사진이 있는 프로젝트: 사진 왼쪽, 글과 메모 오른쪽.
 *  - 사진이 없는 프로젝트: 글 왼쪽, 메모 오른쪽.
 * 앞 폴더 앵커마다 스크롤 타임라인 이름(--stack-N)을 붙여, 뒤로 가는 폴더가 CSS만으로 작아지고 어두워지게 한다.
 * @returns {void}
 */
function renderProjects() {
  const head = `<span class="anchor" id="projects-top"></span><div class="wrap folders-head">${sectionHead(data.sections.projects, 'projects-title')}</div>`;
  const n = data.projects.length;
  $('#projects').style.setProperty('timeline-scope', data.projects.map((_, i) => `--stack-${i}`).join(', '));
  $('#projects').innerHTML = head + data.projects
    .map((pr, i) => {
      const media = projectMedia(pr);
      const layout = pr.featured && media ? 'is-featured' : media ? 'is-media' : 'is-plain';
      // 이 폴더를 덮는 다음 폴더 두 장의 앵커 타임라인. 없으면 효과 없음
      const t1 = i + 1 < n ? `--stack-${i + 1}` : 'none';
      const t2 = i + 2 < n ? `--stack-${i + 2}` : 'none';
      let inner;
      if (layout === 'is-featured') {
        inner = `<div class="folder-main">${media}${noteCard(pr.facts, 'is-compact')}</div>${projectText(pr, i)}`;
      } else if (layout === 'is-media') {
        inner = `${media}<div class="folder-side">${projectText(pr, i)}${noteCard(pr.facts, 'is-compact')}</div>`;
      } else {
        inner = `${projectText(pr, i)}<div class="folder-side">${noteCard(pr.facts)}</div>`;
      }
      return `<span class="anchor" id="${esc(pr.id)}" style="view-timeline-name: --stack-${i}"></span>
    <article class="folder ${layout}" style="--i:${i}; --t1:${t1}; --t2:${t2}" aria-labelledby="${esc(pr.id)}-title">
      <div class="folder-tab"><span>${esc(pr.tab)}</span></div>
      <div class="folder-sheet">
        <div class="folder-inner">${inner}</div>
      </div>
    </article>`;
    })
    .join('');
}

/* ----------------------------------------------------- 플레이그라운드 */

/**
 * 플레이그라운드(개인 갤러리) 섹션을 그린다.
 * @returns {void}
 */
function renderPlayground() {
  const { playground } = data;
  const items = filledMedia(playground.items);
  const section = $('#playground');
  section.hidden = items.length === 0; // 사진을 채울 때까지 숨긴다
  if (section.hidden) {
    section.innerHTML = '';
    return;
  }
  section.innerHTML = `<div class="wrap">
    <h2 class="pg-title reveal" id="playground-title">
      <span>The</span>
      <span class="pg-folder" aria-hidden="true">
        <span class="pg-paper p1"></span><span class="pg-paper p2"></span><span class="pg-paper p3"></span>
        <span class="pg-front"></span>
      </span>
      <span>Playground</span>
    </h2>
    <p class="pg-sub reveal">${esc(playground.sub)}</p>
    <ul class="pg-grid">
      ${items.map((it, i) => `<li class="polaroid reveal" style="--r:${[-3, 2, -1.5, 3][i % 4]}deg">${imageOrAttach(it, 'pg-img')}</li>`).join('')}
    </ul></div>`;
}

/* ---------------------------------------------------------- 자기소개 */

/**
 * about-me.txt 창 형태의 자기소개를 그린다.
 * @returns {void}
 */
function renderAbout() {
  const { about } = data;
  const next = about.next ? `<p>${esc(about.next)}</p>` : ''; // 비어 있으면 Next 버튼째 숨긴다
  $('#about').innerHTML = `<div class="wrap">
    <div class="window about-win reveal">
      <div class="win-bar"><i></i><i></i><i></i><span>about-me.txt</span></div>
      <div class="about-body">
        <div><p class="eyebrow">Then</p><p>${esc(about.then)}</p></div>
        <div><p class="eyebrow">Now</p><p>${esc(about.now)}</p>
          ${next ? `<button type="button" class="next-toggle" aria-expanded="false" aria-controls="aboutNext">Next <span aria-hidden="true">+</span></button>
          <div id="aboutNext" class="about-next" hidden>${next}</div>` : ''}
        </div>
      </div>
    </div></div>`;
  $('.next-toggle')?.addEventListener('click', (e) => {
    const btn = e.currentTarget;
    const open = btn.getAttribute('aria-expanded') !== 'true';
    btn.setAttribute('aria-expanded', String(open));
    btn.querySelector('span').textContent = open ? '−' : '+';
    $('#aboutNext').hidden = !open;
  });
}

/* ------------------------------------------------------------- 푸터 */

/**
 * 연락처가 담긴 푸터를 그린다.
 * @returns {void}
 */
function renderFooter() {
  const { profile, links } = data;
  const linkRows = [
    { label: 'Email', href: links.email ? `mailto:${links.email}` : null },
    { label: 'GitHub', href: links.github },
    { label: 'LinkedIn', href: links.linkedin },
    { label: '이력서', href: links.resume },
  ]
    .filter((l) => l.href) // 링크를 채울 때까지 숨긴다
    .map((l) => `<li><a href="${esc(l.href)}" target="_blank" rel="noopener">${esc(l.label)} <span aria-hidden="true">→</span></a></li>`)
    .join('');
  $('#contact').innerHTML = `<div class="wrap foot">
    <div class="foot-id">
      <span class="app-icon tone-white">${esc(profile.initials)}</span>
      <div><strong>${esc(profile.name)}.</strong><span>${esc(profile.tagline)}</span></div>
    </div>
    <div class="foot-mail">
      <span class="eyebrow">메일</span>
      <button type="button" class="copy" id="copyMail"><code>${esc(links.email)}</code><span>복사</span></button>
    </div>
    <ul class="foot-links">${linkRows}</ul>
    <p class="foot-copy">${esc(profile.school)} · Seoul<br>© 2026 ${esc(profile.nameEn)}</p>
  </div>`;
  $('#copyMail').addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    const label = btn.querySelector('span');
    try {
      await navigator.clipboard.writeText(links.email);
      label.textContent = '복사했어요';
      setTimeout(() => (label.textContent = '복사'), 1600);
    } catch (err) {
      log.warn('클립보드 복사 실패, 텍스트 선택으로 대체', err);
      const range = document.createRange();
      range.selectNodeContents(btn.querySelector('code'));
      getSelection()?.removeAllRanges();
      getSelection()?.addRange(range);
    }
  });
}

/* --------------------------------------------------------------- 독 */

/**
 * 화면 아래에 고정되는 독을 그린다. 왼쪽은 페이지 바로가기, 오른쪽은 자주 쓰는 도구다.
 * @returns {void}
 */
function renderDock() {
  const p = getZonedParts(new Date());
  const nav = [
    { label: '홈', href: '#top', html: `<span class="app-icon tone-white mark">${esc(data.profile.initials)}</span>` },
    { label: '프로젝트', href: '#projects-top', html: `<span class="app-icon tone-blue">${glyph('folder')}</span>` },
    { label: '수상·대회', href: '#awards', html: `<span class="app-icon tone-yellow">${glyph('trophy')}</span>` },
    { label: '활동', href: '#leadership', html: `<span class="app-icon tone-purple">${glyph('people')}</span>` },
    { label: '학력', href: '#education', html: `<span class="app-icon tone-white dock-cal"><b>${['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'][p.weekday]}</b>${p.day}</span>` },
    ...(filledMedia(data.playground.items).length ? [{ label: '플레이그라운드', href: '#playground', html: `<span class="app-icon tone-red">${glyph('heart')}</span>` }] : []),
    { label: '연락처', href: '#contact', html: `<span class="app-icon tone-green">${glyph('contact')}</span>` },
  ];

  /**
   * 독 아이템 하나의 마크업을 만든다. href가 없으면 링크가 아닌 표시용 아이콘이 된다.
   * @param {{label:string, href:string|null, html:string, external?:boolean}} it 아이템
   * @returns {string} 마크업
   */
  const item = (it) => {
    const inner = `${it.html}<em class="dock-label">${esc(it.label)}</em>`;
    if (!it.href) return `<span class="dock-item" tabindex="0" role="img" aria-label="${esc(it.label)}">${inner}</span>`;
    const ext = it.external ? ' target="_blank" rel="noopener"' : '';
    return `<a class="dock-item" href="${esc(it.href)}"${ext} aria-label="${esc(it.label)}">${inner}</a>`;
  };

  const tools = data.dockTools.map((t) => ({
    label: t.name,
    href: t.href,
    external: true,
    html: `<span class="app-icon tool" style="background:${esc(t.bg)}"><i style="background:${esc(t.fg)};-webkit-mask-image:url(assets/icons/${esc(t.slug)}.svg);mask-image:url(assets/icons/${esc(t.slug)}.svg)"></i></span>`,
  }));

  $('#dock').innerHTML = `
    <div class="dock-group">${nav.map(item).join('')}</div>
    <span class="dock-sep" aria-hidden="true"></span>
    <div class="dock-group dock-tools"><span class="dock-caption">tools</span>${tools.map(item).join('')}</div>`;

  setupDockMotion();
}

/**
 * 독 확대·튀어오름 효과를 붙인다.
 * 마우스와 가까운 아이콘일수록 커지면서 위로 떠오르고, 바로가기를 누르면 한 번 통통 튄다.
 * @returns {void}
 */
function setupDockMotion() {
  const dock = $('#dock');
  const els = [...dock.querySelectorAll('.dock-item')];

  dock.addEventListener('click', (e) => {
    const el = e.target.closest('.dock-item');
    if (!el || reduceMotion) return;
    el.classList.remove('is-bouncing');
    void el.offsetWidth; // 애니메이션을 다시 시작하기 위한 리플로우
    el.classList.add('is-bouncing');
  });
  dock.addEventListener('animationend', (e) => e.target.closest('.dock-item')?.classList.remove('is-bouncing'));

  if (reduceMotion || !matchMedia('(hover: hover)').matches) return;
  let raf = 0;
  let x = 0;
  const apply = () => {
    raf = 0;
    for (const el of els) {
      const r = el.getBoundingClientRect();
      el.style.setProperty('--s', dockScale(x - (r.left + r.width / 2)).toFixed(3));
    }
  };
  dock.addEventListener('pointermove', (e) => {
    x = e.clientX;
    if (!raf) raf = requestAnimationFrame(apply);
  });
  dock.addEventListener('pointerleave', () => {
    cancelAnimationFrame(raf);
    raf = 0;
    els.forEach((el) => el.style.setProperty('--s', '1'));
  });
}

/* ------------------------------------------------------- 좌석 데모 */

const STATUS_STYLE = {
  seated: { label: '이용중', color: '#2fb36b' },
  over: { label: '이용시간 초과', color: '#ef4b3f' },
  away: { label: '자리비움', color: '#f2a516' },
  'away-warn': { label: '자리비움 임박', color: '#f2a516' },
  empty: { label: '빈 좌석', color: '#b9bcc4' },
  lost: { label: '분실물', color: '#b9bcc4' },
};

/** 좌석 데모를 그릴 캔버스들. 프로젝트 폴더의 캔버스와, 폰 상세 화면이 열려 있으면 그 캔버스도 들어간다. */
const seatCanvases = new Set();
/** 좌석 데모를 지금 상태로 다시 그린다. startSeatDemo가 채운다. */
let redrawSeats = () => {};

/**
 * 좌석 시뮬레이션을 시작한다. 1초마다 데모 시간 2분이 흐른다.
 * @returns {void}
 */
function startSeatDemo() {
  let seats = createInitialSeats();
  const first = $('#seatCanvas');
  if (first) seatCanvases.add(first);

  /**
   * 캔버스 하나에 위에서 내려다본 좌석 배치를 그린다.
   * @param {HTMLCanvasElement} canvas 그릴 캔버스
   * @returns {void}
   */
  const drawCanvas = (canvas) => {
    const ctx = canvas.getContext('2d');
    if (!ctx || !canvas.clientWidth) return;
    const dpr = devicePixelRatio || 1;
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (canvas.width !== Math.round(w * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#20232a';
    ctx.fillRect(0, 0, w, h);
    // 바닥 격자
    ctx.strokeStyle = 'rgba(255,255,255,.04)';
    ctx.lineWidth = 1;
    for (let x = 0; x < w; x += 22) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
    for (let y = 0; y < h; y += 22) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }

    const cols = 3;
    const cw = w / cols;
    const ch = h / 2;
    seats.forEach((s, i) => {
      const cx = cw * (i % cols) + cw / 2;
      const cy = ch * Math.floor(i / cols) + ch / 2;
      const st = seatStatus(s);
      const color = STATUS_STYLE[st].color;
      // 테이블과 의자
      ctx.fillStyle = '#3a3e47';
      ctx.beginPath(); ctx.roundRect(cx - cw * 0.28, cy - 10, cw * 0.56, 20, 5); ctx.fill();
      ctx.fillStyle = '#2c3038';
      ctx.beginPath(); ctx.roundRect(cx - 13, cy + 16, 26, 16, 4); ctx.fill();
      // 사람
      if (s.state === 'SEATED') {
        ctx.fillStyle = '#d9dce3';
        ctx.beginPath(); ctx.arc(cx, cy + 24, 9, 0, Math.PI * 2); ctx.fill();
      }
      // 짐 (자리비움, 분실물)
      const bag = s.state === 'AWAY' || st === 'lost' || (s.state === 'SEATED' && s.hasBag);
      if (bag) {
        ctx.fillStyle = '#8b7355';
        ctx.beginPath(); ctx.roundRect(cx + cw * 0.12, cy - 6, 14, 11, 2); ctx.fill();
      }
      // 탐지 박스
      if (st !== 'empty') {
        const bx = st === 'lost' ? cx + cw * 0.12 - 5 : cx - cw * 0.34;
        const by = st === 'lost' ? cy - 11 : cy - 18;
        const bw = st === 'lost' ? 24 : cw * 0.68;
        const bh = st === 'lost' ? 21 : 58;
        ctx.strokeStyle = st === 'lost' ? '#f2a516' : color;
        ctx.lineWidth = 1.6;
        ctx.strokeRect(bx, by, bw, bh);
        const tag = st === 'lost' ? 'lost item' : `${s.id} ${formatDuration(s.occupied)}`;
        ctx.font = '500 10px "JetBrains Mono", monospace';
        const tw = ctx.measureText(tag).width + 8;
        const tx = Math.min(bx, w - tw - 2); // 오른쪽 끝에서 라벨이 잘리지 않게
        ctx.fillStyle = st === 'lost' ? '#f2a516' : color;
        ctx.fillRect(tx, by - 14, tw, 14);
        ctx.fillStyle = '#111';
        ctx.fillText(tag, tx + 4, by - 3.5);
      }
      // 상태 라벨
      ctx.font = '500 11px "Noto Sans KR", sans-serif';
      ctx.fillStyle = 'rgba(255,255,255,.62)';
      ctx.textAlign = 'center';
      const sub = s.state === 'AWAY' ? `${STATUS_STYLE[st].label} ${formatDuration(s.away)}` : STATUS_STYLE[st].label;
      ctx.fillText(sub, cx, cy + 50);
      ctx.textAlign = 'left';
    });
  };

  const draw = () => seatCanvases.forEach(drawCanvas);
  if (!first?.getContext('2d')) return;
  redrawSeats = draw;
  draw();
  addEventListener('resize', draw);
  setInterval(() => {
    seats = seats.map((s) => stepSeat(s, 2, Math.random()));
    draw();
  }, 1000);
}

/* -------------------------------------------------------- 스크롤 효과 */

/**
 * 화면 아래쪽에서 들어오는 요소를 흐릿하게 두었다가 보일 때 선명하게 만든다.
 * 첫 화면 안의 요소는 처음부터 선명하게 둔다.
 * @returns {void}
 */
function setupReveal() {
  if (reduceMotion || !('IntersectionObserver' in window)) return;
  const els = [...document.querySelectorAll('.reveal')];
  els.forEach((el) => {
    if (el.getBoundingClientRect().top > innerHeight * 0.9) el.classList.add('is-waiting');
  });
  const io = new IntersectionObserver(
    (entries) => {
      for (const en of entries) {
        if (!en.isIntersecting) continue;
        en.target.classList.remove('is-waiting');
        io.unobserve(en.target);
      }
    },
    { rootMargin: '0px 0px -10% 0px' },
  );
  els.forEach((el) => io.observe(el));
}

/* -------------------------------------------------------- 내부 링크 */

/**
 * 페이지 안 링크(#...)를 직접 스크롤로 처리한다.
 * 해시가 이미 같거나 대상이 sticky 상태일 때 브라우저 기본 동작이 움직이지 않는 문제를 막는다.
 * @returns {void}
 */
function setupInPageLinks() {
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href^="#"]');
    if (!a) return;
    const id = a.getAttribute('href').slice(1);
    const target = id === 'top' ? document.body : document.getElementById(id);
    if (!target) return;
    e.preventDefault();
    const y = id === 'top' ? 0 : target.getBoundingClientRect().top + scrollY - 30;
    scrollTo({ top: y, behavior: reduceMotion ? 'auto' : 'smooth' });
    history.replaceState(null, '', `#${id}`);
  });
}

/* -------------------------------------------------------- 폴더 쌓기 */

/**
 * 폴더가 화면보다 길면 끝까지 스크롤된 뒤에 멈추도록 sticky 기준 위치를 정한다.
 * 이렇게 해야 다음 폴더가 덮기 전에 버튼과 이미지가 모두 보인다.
 * @returns {void}
 */
function setupFolderStack() {
  const MENUBAR = 30;
  const folders = [...document.querySelectorAll('.folder')];
  const fit = () => {
    for (const f of folders) {
      if (getComputedStyle(f).position !== 'sticky') {
        f.style.top = '';
        continue;
      }
      f.style.top = `${Math.min(MENUBAR, innerHeight - f.offsetHeight)}px`;
    }
  };
  fit();
  addEventListener('resize', fit);
  document.fonts?.ready.then(fit);
}

/* ---------------------------------------------------- 휠로 창 넘기기 */

const MENUBAR_H = 30;

/**
 * 휠로 넘길 창들의 시작 위치를 모은다: 첫 화면, 프로젝트 폴더 하나하나, 그 아래 섹션들.
 * @returns {number[]} 스크롤 위치 목록
 */
function wheelStops() {
  const els = [
    ...document.querySelectorAll('.folders > .anchor:not(#projects-top)'),
    ...WHEEL_WINDOWS.map((ids) => ids.map((id) => document.getElementById(id)).find((el) => el && !el.hidden)),
  ].filter((el) => el && !el.hidden);
  return [0, ...els.map((el) => el.getBoundingClientRect().top + scrollY - MENUBAR_H)];
}

/** 휠 한 번에 한 화면씩 보이는 창들. 짧은 섹션은 묶어서 한 화면에 같이 보인다 */
const WHEEL_WINDOWS = [['awards'], ['leadership', 'education'], ['playground'], ['about', 'contact']];

/**
 * 화면보다 짧은 창은 마지막 섹션을 늘려 한 화면을 채운다 (아래로 다음 창이 삐져나오지 않게).
 * 휠 넘기기를 쓰는 큰 화면에서만 적용하고, 폰·좁은 화면에서는 원래 높이로 되돌린다.
 * @returns {void}
 */
function fitWheelWindows() {
  const on = !phoneMQ.matches && matchMedia('(min-width: 961px)').matches;
  for (const ids of WHEEL_WINDOWS) {
    const els = ids.map((id) => document.getElementById(id)).filter((el) => el && !el.hidden);
    if (!els.length) continue;
    const last = els[els.length - 1];
    last.style.minHeight = '';
    if (!on || last.id === 'contact') continue; // 맨 끝 창은 페이지 끝이라 채울 필요가 없다
    const need = fillLastHeight(els.map((el) => el.getBoundingClientRect().height), innerHeight - MENUBAR_H);
    if (need) last.style.minHeight = `${need}px`;
  }
}

/**
 * 마우스 휠을 한 번 굴리면 다음(또는 이전) 창이 화면에 딱 맞게 올라오게 한다.
 * 창 안에 아직 못 본 내용이 있으면 평소처럼 스크롤한다.
 * 마우스 휠은 한 칸마다 바로 반응하고(넘기는 중에 또 굴리면 이어서 다음 창으로), 트랙패드는 한 번 쓸면 한 창만 넘긴다.
 * @returns {void}
 */
function setupWheelPaging() {
  const DURATION = 520;
  /** @type {null | {from:number, to:number, start:number}} 진행 중인 넘김 */
  let anim = null;
  let lastEvent = 0;
  let needPause = false; // 트랙패드로 넘긴 뒤에는 스크롤이 한 번 멈춰야 다음 넘김을 받는다 (관성 무시)
  let acc = 0;
  const ease = (t) => 1 - Math.pow(1 - t, 3);

  /**
   * 넘김 애니메이션 한 프레임.
   * @param {number} now 지금 시각
   * @returns {void}
   */
  const tick = (now) => {
    if (!anim) return;
    const t = Math.min(1, (now - anim.start) / DURATION);
    scrollTo({ top: anim.from + (anim.to - anim.from) * ease(t), behavior: 'instant' });
    if (t < 1) requestAnimationFrame(tick);
    else anim = null;
  };

  /**
   * y 위치까지 부드럽게 스크롤한다. 넘기는 중에 부르면 지금 위치에서 새 목표로 이어 간다.
   * @param {number} y 목표 위치
   * @returns {void}
   */
  const glide = (y) => {
    if (reduceMotion) {
      scrollTo({ top: y, behavior: 'instant' });
      return;
    }
    const running = anim !== null;
    anim = { from: scrollY, to: y, start: performance.now() };
    if (!running) requestAnimationFrame(tick);
  };

  /**
   * base 위치에서 dir 방향으로 갈 곳.
   * @param {number} base 기준 스크롤 위치
   * @param {number} dir 방향
   * @returns {number|null} 갈 위치, 평소대로 스크롤하면 null
   */
  const targetFrom = (base, dir) =>
    wheelTarget(wheelStops(), base, innerHeight - MENUBAR_H, dir, document.documentElement.scrollHeight - innerHeight);

  addEventListener(
    'wheel',
    (e) => {
      if (phoneMQ.matches) return; // 폰 화면은 손가락으로 넘기므로 휠 넘기기를 쓰지 않는다
      if (e.ctrlKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      const now = performance.now();
      const gap = now - lastEvent;
      lastEvent = now;
      const dir = Math.sign(e.deltaY);
      if (!dir) return;

      // 마우스 휠: 한 칸마다 바로 반응. 넘기는 중이면 그 목표에서 한 칸 더 간다
      if (isNotchWheel(e, gap)) {
        needPause = false;
        const sameWay = anim && Math.sign(anim.to - anim.from) === dir;
        const base = sameWay ? anim.to : scrollY;
        const target = targetFrom(base, dir);
        if (target === null) {
          if (anim) e.preventDefault(); // 넘기는 중엔 평소 스크롤과 섞지 않는다
          return;
        }
        e.preventDefault();
        glide(target);
        return;
      }

      // 트랙패드: 한 번 쓸면 한 창. 관성으로 이어지는 이벤트는 무시
      if (gap > 250) needPause = false;
      if (anim || needPause) {
        e.preventDefault();
        return;
      }
      const target = targetFrom(scrollY, dir);
      if (target === null) return;
      e.preventDefault();
      if (gap > 400) acc = 0;
      acc += Math.abs(e.deltaY);
      if (acc < 15) return;
      acc = 0;
      needPause = true;
      glide(target);
    },
    { passive: false },
  );
}

/* ------------------------------------------------------- 폰 홈 화면 */

/** 폰에서 3D 장면을 아래로 미는 정도(화면 높이 비율). 캐릭터가 화면 세로 30~65% 사이에 오게 맞춘 값 */
const PHONE_VIEW_SHIFT = 0;
/** 퍼지는 동작의 속도 곡선 (빠르게 시작해서 부드럽게 멈춤) */
const FLIP_EASE = 'cubic-bezier(0.2, 0.9, 0.1, 1)';
const FLIP_OPEN_MS = 420;
const FLIP_CLOSE_MS = 360;
/** 프로젝트 카드 왼쪽 색 띠 (차례대로) */
const PROJECT_TONES = ['#5aa9ee', '#f2b33a', '#9a74f0', '#3fbf74', '#ef5d5d', '#35b3c4'];
/** 첫 화면 앱 아이콘 = 넘기는 페이지 [1]~[4] */
const PHONE_APPS = [
  { key: 'projects', label: 'Projects', a: '#5aa9ee', b: '#2f7fd8' },
  { key: 'awards', label: 'Awards', a: '#ffd25e', b: '#f2a51a' },
  { key: 'leadership', label: 'Activities', a: '#b08cff', b: '#7a52e6' },
  { key: 'education', label: 'Education', a: '#5fd08a', b: '#2ea35f' },
];

/** 폰 화면의 상태 */
const phone = {
  /** @type {HTMLElement|null} */ root: null,
  /** @type {HTMLElement|null} */ pager: null,
  /** @type {HTMLElement|null} */ detail: null,
  /** 열린 프로젝트 상세의 번호, 닫혀 있으면 null @type {number|null} */
  open: null,
  /** 지금 페이지 번호 */
  page: 0,
  /** 퍼지는 동작이 진행 중이면 true */
  busy: false,
  /** 폰 화면으로 옮겨 온 기존 요소와 원래 자리 표시 @type {{node: Element, marker: Comment}[]} */
  moved: [],
};

/**
 * 앱 아이콘 안의 흰 폴더 그림을 만든다.
 * @returns {string} SVG 마크업
 */
function whiteFolder() {
  return `<svg viewBox="0 0 32 26" aria-hidden="true"><path d="M2 5a3 3 0 0 1 3-3h7l3 3h12a3 3 0 0 1 3 3v13a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3V5Z" fill="#fff"/><path d="M2 9h28" stroke="rgba(0,0,0,.12)" stroke-width="1.4"/></svg>`;
}

/**
 * 오른쪽(›) 또는 왼쪽(‹) 꺾쇠 그림. 글꼴마다 모양이 달라 SVG로 그린다.
 * @param {'right'|'left'} [dir='right'] 방향
 * @returns {string} SVG 마크업
 */
function chevron(dir = 'right') {
  const d = dir === 'left' ? 'M8 2 2 9l6 7' : 'M2 2l6 7-6 7';
  return `<svg class="m-chev-svg" viewBox="0 0 10 18" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}

/**
 * 프로젝트 카드의 회색 한 줄. data.js에 stack이 있으면 그것을, 없으면 노트 카드 제목들을 이어 쓴다.
 * @param {{stack?: string[], facts: {title:string}[]}} pr 프로젝트
 * @returns {string} 한 줄 문구
 */
function projectSubline(pr) {
  if (Array.isArray(pr.stack) && pr.stack.length) return pr.stack.join(' · ');
  return pr.facts.map((f) => f.title).join(' · ');
}

/**
 * 폰 Awards 페이지의 수상 카드 하나. 큰 화면처럼 순위를 큰 숫자로("2"+"위") 보여 주고,
 * 결과물 사진이 있으면 카드 위에 잘리지 않게 넣는다. 순위가 없는 결과 문구는 글자 그대로 쓴다.
 * @param {object} a data.awards 항목
 * @returns {string} 마크업
 */
function phoneAward(a) {
  const rank = parseRank(a.result);
  const visual = a.image?.src
    ? `<div class="m-award-img"><img src="${esc(a.image.src)}" alt="${esc(a.image.caption ?? '')}" loading="lazy"></div>`
    : '';
  const head = rank
    ? `<div class="ach-rank m-rank tone-ink-${esc(a.tone)}">
        <p class="m-rank-num" aria-label="${esc(rank.rank)}${esc(rank.unit)}">${esc(rank.rank)}<span>${esc(rank.unit)}</span></p>
        <div class="ach-name"><strong>${esc(rank.name)}</strong><h3>${esc(a.title)}</h3></div>
      </div>`
    : `<div class="ach-rank m-rank"><div class="ach-name">${a.result ? `<strong>${esc(a.result)}</strong>` : ''}<h3>${esc(a.title)}</h3></div></div>`;
  return `<li class="m-card m-award ${visual ? 'has-img' : ''} ${a.placeholder ? 'is-placeholder' : ''}">
    ${visual}
    ${head}
    <p class="m-desc">${a.placeholder ? esc(a.desc) : orMissing(a.desc, '내용')}</p>
    ${a.placeholder ? '' : `<p class="m-date">${orMissing(a.date, '날짜')}</p>`}
  </li>`;
}

/**
 * 넘기는 페이지 [1]~[4] 중 하나의 마크업을 만든다.
 * @param {number} n 페이지 번호 (1~4)
 * @param {string} title 큰 제목
 * @param {string} sub 부제
 * @param {string} body 내용 마크업
 * @returns {string} 마크업
 */
function phonePage(n, title, sub, body) {
  return `<section class="m-page m-app" data-page="${n}" aria-labelledby="m-title-${n}">
    <div class="m-scroll">
      <header class="m-head"><h2 id="m-title-${n}">${esc(title)}</h2><p>${esc(sub)}</p></header>
      ${body}
    </div>
  </section>`;
}

/**
 * 폰 전용 화면(상태 막대, 넘기는 5페이지, 독, 프로젝트 상세)을 그린다. CSS로 600px 이하에서만 보인다.
 * @returns {void}
 */
function renderPhone() {
  const { profile, sections } = data;
  const n = data.projects.length;

  const home = `<section class="m-page m-home" data-page="0" aria-label="홈">
    <div class="m-widgets">
      <figure class="m-widget">${clockWidget('m-')}<figcaption>시계</figcaption></figure>
      <figure class="m-widget"><div class="widget w-photo">${imageOrAttach(profile.photo, 'photo')}</div><figcaption>사진</figcaption></figure>
    </div>
    <div class="m-home-bottom">
      <p class="m-pill" aria-hidden="true"><span class="live">지금</span><span id="mRoomStatus">${esc(data.room.status.desk)}</span></p>
      <ul class="m-icons" aria-label="앱">
        ${PHONE_APPS.map(
          (a, i) => `<li><button type="button" class="m-icon" data-go="${i + 1}" style="--a:${a.a};--b:${a.b}">
            <span class="m-icon-tile">${whiteFolder()}</span><span class="m-icon-label">${esc(a.label)}</span></button></li>`,
        ).join('')}
      </ul>
    </div>
  </section>`;

  const projects = phonePage(1, 'Projects', `${sections.projects.sub} · ${n}개`, `<ul class="m-list">
    ${data.projects
      .map(
        (pr, i) => `<li><button type="button" class="m-card m-proj" data-proj="${i}" style="--tone:${PROJECT_TONES[i % PROJECT_TONES.length]}">
          <span class="m-proj-no">Nº${i + 1} · ${esc(pr.tab)}</span>
          <strong>${esc(pr.title)}</strong>
          <span class="m-proj-sub">${esc(projectSubline(pr))}</span>
          <span class="m-chev" aria-hidden="true">${chevron()}</span>
        </button></li>`,
      )
      .join('')}
  </ul>`);

  const awards = phonePage(2, 'Awards', sections.awards.sub, `<ul class="m-list">
    ${data.awards.map(phoneAward).join('')}
  </ul>`);

  const activities = phonePage(3, 'Activities', sections.leadership.sub, `<ul class="m-list">
    ${data.leadership
      .map(
        (l) => `<li class="m-card m-row ${l.placeholder ? 'is-placeholder' : ''}">
          <span class="app-icon tone-${esc(l.tone)}">${glyph(l.icon)}</span>
          <div><strong>${esc(l.title)}</strong>${l.role ? `<em>${esc(l.role)}</em>` : ''}</div>
          <p class="m-desc">${esc(l.desc)}</p>
          ${l.placeholder ? '' : `<p class="m-date">${orMissing(l.period, '기간')}</p>`}
        </li>`,
      )
      .join('')}
  </ul>`);

  const education = phonePage(4, 'Education', sections.education.sub, `<ul class="m-list">
    ${data.education
      .map((e) =>
        e.placeholder
          ? `<li class="m-card m-ghost"><strong>+ ${esc(e.school)}</strong><span>${esc(e.desc)}</span></li>`
          : `<li class="m-card m-row">
          <span class="app-icon tone-green">${glyph('cap')}</span>
          <div><strong>${esc(e.school)}</strong><em>${orMissing(e.major, '전공')}</em></div>
          ${e.desc ? `<p class="m-desc">${esc(e.desc)}</p>` : ''}
          <p class="m-date">${esc(e.period)}${e.status ? ` · ${esc(e.status)}` : ''}</p>
        </li>`,
      )
      .join('')}
  </ul>
  <div class="m-more" id="mMore"></div>`);

  const tool = (slug) => data.dockTools.find((t) => t.slug === slug);
  const toolIcon = (t) =>
    `<span class="m-dock-icon" style="background:${esc(t.bg)}"><i style="background:${esc(t.fg)};-webkit-mask-image:url(assets/icons/${esc(t.slug)}.svg);mask-image:url(assets/icons/${esc(t.slug)}.svg)"></i></span>`;
  const dockItems = [
    `<button type="button" class="m-dock-item" data-act="home" aria-label="첫 화면으로"><span class="m-dock-icon m-yc">${esc(profile.initials)}</span></button>`,
    ...['claude', 'python', 'notion'].map(tool).filter(Boolean).map(
      (t) => `<button type="button" class="m-dock-item" data-act="label" aria-label="${esc(t.name)}">${toolIcon(t)}<em class="m-dock-label">${esc(t.name)}</em></button>`,
    ),
  ];
  const gh = tool('github');
  if (gh) {
    const href = data.links.github || gh.href;
    dockItems.push(
      href
        ? `<a class="m-dock-item" href="${esc(href)}" target="_blank" rel="noopener" aria-label="GitHub">${toolIcon(gh)}</a>`
        : `<span class="m-dock-item" role="img" aria-label="GitHub">${toolIcon(gh)}</span>`,
    );
  }

  const root = document.createElement('div');
  root.id = 'phone';
  root.className = 'phone m-only';
  root.innerHTML = `
    <div class="m-pager" id="mPager">${home}${projects}${awards}${activities}${education}</div>
    <div class="m-dim" aria-hidden="true"></div>
    <div class="m-flip" aria-hidden="true"></div>
    <div class="m-dots" aria-hidden="true">${'<span></span>'.repeat(5)}</div>
    <nav class="m-dock" aria-label="독">${dockItems.join('')}</nav>
    <div class="m-detail" id="mDetail" role="dialog" aria-modal="true" aria-labelledby="mDetailTitle" hidden>
      <div class="m-detail-strip" aria-hidden="true"></div>
      <div class="m-detail-scroll">
        <div class="m-detail-bar">
          <button type="button" class="m-back">${chevron('left')} Projects</button>
          <span class="m-detail-name" aria-hidden="true"></span>
          <span class="m-count"></span>
        </div>
        <div class="m-detail-body"></div>
      </div>
    </div>
    <div class="m-status" aria-hidden="true"><time id="mTime"></time><span>${esc(profile.name)}</span></div>
    <div class="m-homebar" aria-hidden="true"></div>`;
  document.body.appendChild(root);
  phone.root = root;
  phone.pager = $('#mPager');
  phone.detail = $('#mDetail');
}

/**
 * 프로젝트 상세 화면의 내용을 i번 프로젝트로 채운다. 내용은 renderProjects가 그리는 것과 같다.
 * @param {number} i 프로젝트 번호
 * @returns {void}
 */
function fillDetail(i) {
  const pr = data.projects[i];
  const n = data.projects.length;
  const next = data.projects[(i + 1) % n];
  const d = phone.detail;
  d.style.setProperty('--tone', PROJECT_TONES[i % PROJECT_TONES.length]);
  $('.m-detail-name', d).textContent = pr.tab;
  $('.m-count', d).textContent = `${i + 1} / ${n}`;
  seatCanvases.forEach((c) => c.classList.contains('m-seat') && seatCanvases.delete(c));
  const media =
    pr.media.type === 'seat-demo'
      ? `<div class="window demo-win"><div class="win-bar"><i></i><i></i><i></i><span>seat-monitor.app</span></div><canvas class="m-seat" aria-label="좌석 6개의 이용 상태를 보여주는 시뮬레이션"></canvas></div>`
      : imageOrAttach(pr.media, 'media-img');
  $('.m-detail-body', d).innerHTML = `
    <p class="m-eyebrow">Project Nº${i + 1} · ${esc(pr.tab)}</p>
    <h2 id="mDetailTitle">${esc(pr.title)}</h2>
    <p class="m-sum">${esc(pr.summary)}</p>
    ${pr.featured && pr.stats?.length ? `<dl class="m-stats">${pr.stats.map((st) => `<div><dt>${esc(st.label)}</dt><dd>${esc(st.value)}</dd></div>`).join('')}</dl>` : ''}
    <div class="pills">${pr.actions.map(actionLink).join('')}</div>
    ${pr.media.type === 'seat-demo' || pr.media.src ? `<figure class="media m-media">${media}<figcaption>${esc(pr.media.caption)}</figcaption></figure>` : ''}
    <div class="note">
      <div class="note-head" aria-hidden="true"></div>
      <ul class="note-body">${pr.facts.map((f) => `<li><strong>${esc(f.title)}</strong><span>${esc(f.desc)}</span></li>`).join('')}</ul>
    </div>
    ${Array.isArray(pr.stack) && pr.stack.length ? `<p class="m-tags-title">스택</p><ul class="m-tags">${pr.stack.map((s) => `<li>${esc(s)}</li>`).join('')}</ul>` : ''}
    <button type="button" class="m-card m-next" data-next="${(i + 1) % n}">
      <span>다음 프로젝트</span><strong>${esc(next.title)}</strong><span class="m-chev" aria-hidden="true">${chevron()}</span>
    </button>`;
  const seat = $('.m-seat', d);
  if (seat) {
    seatCanvases.add(seat);
    requestAnimationFrame(() => redrawSeats());
  }
  $('.m-detail-scroll', d).scrollTop = 0;
  $('.m-detail-bar', d).classList.remove('is-scrolled');
}

/**
 * 화면 전체 사각형(폰 화면 기준).
 * @returns {{left:number, top:number, width:number, height:number}} 사각형
 */
function screenRect() {
  return { left: 0, top: 0, width: phone.root.clientWidth, height: phone.root.clientHeight };
}

/**
 * el을 시작 사각형(from)에서 화면 전체로 키우거나(open), 반대로 줄인다(close). FLIP + clip-path.
 * @param {HTMLElement} el 움직일 요소 (화면 전체 크기, transform-origin 0 0)
 * @param {DOMRect|{left:number, top:number, width:number, height:number}} from 아이콘·카드의 사각형
 * @param {number} radius 시작 사각형의 둥글기(px)
 * @param {'open'|'close'} dir 방향
 * @returns {Animation} 애니메이션
 */
function flipAnimate(el, from, radius, dir) {
  const f = flipFrame(from, screenRect(), radius);
  const small = { transform: `translate(${f.x}px, ${f.y}px) scale(${f.scale})`, clipPath: `inset(0px 0px ${f.clipBottom}px 0px round ${f.radius}px)` };
  const big = { transform: 'translate(0px, 0px) scale(1)', clipPath: 'inset(0px 0px 0px 0px round 0px)' };
  const open = dir === 'open';
  return el.animate(open ? [small, big] : [big, small], {
    duration: open ? FLIP_OPEN_MS : FLIP_CLOSE_MS,
    easing: FLIP_EASE,
    fill: 'both',
  });
}

/**
 * 뒤의 배경화면을 살짝 어둡게 하고 0.95배로 물러나게 하거나 되돌린다.
 * @param {boolean} on 물러나게 하면 true
 * @returns {void}
 */
function recede(on) {
  document.documentElement.classList.toggle('m-receded', on);
}

/**
 * 페이지 묶음을 n번 페이지로 순간 이동한다.
 * @param {number} n 페이지 번호
 * @returns {void}
 */
function jumpToPage(n) {
  phone.pager.scrollTo({ left: n * phone.pager.clientWidth, behavior: 'auto' }); // 페이지 묶음에는 smooth를 걸지 않았으므로 순간 이동
  updateDots();
}

/**
 * 페이지 점과 지금 페이지 번호를 스크롤 위치에 맞춘다.
 * @returns {void}
 */
function updateDots() {
  const { pager } = phone;
  phone.page = pageIndex(pager.scrollLeft, pager.clientWidth, pager.children.length);
  phone.root.querySelectorAll('.m-dots span').forEach((s, i) => s.classList.toggle('is-on', i === phone.page));
  phone.root.classList.toggle('on-home', phone.page === 0);
}

/**
 * 페이지 하나를 복제해 퍼지는 동작용 층에 올린다. 진짜 페이지는 그대로 둔다.
 * @param {number} n 페이지 번호
 * @param {string} tint 처음에 덮을 아이콘 색(그라데이션)
 * @returns {{clone: HTMLElement, cover: HTMLElement}} 복제본과 그 위의 아이콘 색 막
 */
function clonePage(n, tint) {
  const page = phone.pager.children[n];
  const clone = /** @type {HTMLElement} */ (page.cloneNode(true));
  clone.querySelectorAll('[id]').forEach((e) => e.removeAttribute('id'));
  clone.removeAttribute('aria-labelledby');
  const cover = document.createElement('div');
  cover.className = 'm-flip-tint';
  cover.style.background = tint;
  clone.appendChild(cover);
  $('.m-flip', phone.root).appendChild(clone);
  const src = $('.m-scroll', page);
  const dst = $('.m-scroll', clone);
  if (src && dst) dst.scrollTop = src.scrollTop;
  return { clone, cover };
}

/**
 * 첫 화면의 앱 아이콘을 누르면 그 아이콘 자리에서 해당 페이지가 퍼져 열린다.
 * @param {number} n 페이지 번호 (1~4)
 * @param {HTMLElement} icon 누른 아이콘 버튼
 * @returns {void}
 */
function openPageFromIcon(n, icon) {
  if (phone.busy) return;
  if (reduceMotion) return jumpToPage(n);
  const tile = $('.m-icon-tile', icon);
  const app = PHONE_APPS[n - 1];
  const { clone, cover } = clonePage(n, `linear-gradient(180deg, ${app.a}, ${app.b})`);
  phone.busy = true;
  recede(true);
  const anim = flipAnimate(clone, tile.getBoundingClientRect(), 14, 'open');
  cover.animate([{ opacity: 1 }, { opacity: 0, offset: 0.45 }, { opacity: 0 }], { duration: FLIP_OPEN_MS, fill: 'both' });
  anim.finished
    .catch(() => {})
    .then(() => {
      jumpToPage(n);
      recede(false);
      clone.remove();
      phone.busy = false;
    });
}

/**
 * 첫 화면으로 돌아간다. 1~4번 페이지에 있었다면 그 페이지가 아이콘 자리로 줄어든다.
 * @returns {void}
 */
function goHome() {
  if (phone.busy || phone.page === 0) return;
  const n = phone.page;
  if (reduceMotion) return jumpToPage(0);
  const app = PHONE_APPS[n - 1];
  const { clone, cover } = clonePage(n, `linear-gradient(180deg, ${app.a}, ${app.b})`);
  phone.busy = true;
  jumpToPage(0);
  const tile = phone.pager.querySelector(`.m-icon[data-go="${n}"] .m-icon-tile`);
  const anim = flipAnimate(clone, tile.getBoundingClientRect(), 14, 'close');
  cover.animate([{ opacity: 0 }, { opacity: 0, offset: 0.5 }, { opacity: 1 }], { duration: FLIP_CLOSE_MS, fill: 'both' });
  anim.finished
    .catch(() => {})
    .then(() => {
      clone.remove();
      phone.busy = false;
    });
}

/**
 * 프로젝트 상세를 연다. 누른 카드 자리에서 화면 전체로 퍼진다.
 * @param {number} i 프로젝트 번호
 * @param {HTMLElement} [card] 누른 카드
 * @returns {void}
 */
function openDetail(i, card) {
  if (phone.busy || phone.open !== null) return;
  const d = phone.detail;
  phone.open = i;
  fillDetail(i);
  d.hidden = false;
  phone.root.classList.add('is-detail');
  history.pushState({ mDetail: i }, '');
  const done = () => {
    phone.root.classList.add('is-covered');
    $('.m-back', d).focus({ preventScroll: true });
  };
  if (reduceMotion || !card) return done();
  phone.busy = true;
  recede(true);
  const anim = flipAnimate(d, card.getBoundingClientRect(), 22, 'open');
  anim.finished
    .catch(() => {})
    .then(() => {
      anim.cancel();
      recede(false);
      phone.busy = false;
      done();
    });
}

/**
 * 프로젝트 상세를 닫는다. 그 프로젝트의 카드 자리로 줄어든다.
 * @param {boolean} [instant=false] true면 움직임 없이 바로 닫는다
 * @returns {void}
 */
function closeDetail(instant = false) {
  if (phone.open === null) return;
  const i = phone.open;
  const d = phone.detail;
  phone.open = null;
  phone.root.classList.remove('is-covered');
  const card = /** @type {HTMLElement|null} */ (phone.pager.querySelector(`.m-proj[data-proj="${i}"]`));
  const finish = () => {
    d.hidden = true;
    phone.root.classList.remove('is-detail');
    recede(false);
    seatCanvases.forEach((c) => c.classList.contains('m-seat') && seatCanvases.delete(c));
    phone.busy = false;
    if (!instant) card?.focus({ preventScroll: true });
  };
  if (instant || reduceMotion || !card || phone.page !== 1) return finish();
  // 카드가 목록 밖으로 스크롤돼 있으면 보이는 곳으로 먼저 옮긴다
  card.scrollIntoView({ block: 'nearest', behavior: 'auto' });
  phone.busy = true;
  recede(true);
  const anim = flipAnimate(d, card.getBoundingClientRect(), 22, 'close');
  anim.finished
    .catch(() => {})
    .then(() => {
      finish();
      anim.cancel();
    });
}

/**
 * "‹ Projects"·Esc로 닫기를 요청한다. 열 때 넣은 방문 기록이 있으면 뒤로 가기로 닫는다(popstate가 처리).
 * @returns {void}
 */
function requestCloseDetail() {
  if (phone.open === null || phone.busy) return;
  if (history.state && history.state.mDetail !== undefined) history.back();
  else closeDetail();
}

/**
 * 폰 화면으로 들어온다: 기존 Playground·about·연락처를 Education 페이지 아래로 옮긴다.
 * @returns {void}
 */
function enterPhone() {
  const more = $('#mMore');
  for (const id of ['playground', 'about', 'contact']) {
    const node = document.getElementById(id);
    if (!node || phone.moved.some((m) => m.node === node)) continue;
    const marker = document.createComment(`phone:${id}`);
    node.before(marker);
    phone.moved.push({ node, marker });
    more.appendChild(node);
  }
  updateDots();
}

/**
 * 폰 화면에서 나간다(601px 이상이 됨): 상세를 닫고 옮겼던 요소를 원래 자리로 돌려놓는다.
 * @returns {void}
 */
function leavePhone() {
  if (phone.open !== null) {
    closeDetail(true);
    if (history.state && history.state.mDetail !== undefined) history.replaceState(null, '');
  }
  phone.moved.splice(0).forEach(({ node, marker }) => marker.replaceWith(node));
  recede(false);
}

/** 첫 화면에서 탭해도 캐릭터 판정으로 넘기지 않는 요소 (위젯·알약·아이콘) */
const HOME_TAP_SKIP = '.m-widget, .m-pill, .m-icon, a, button';

/**
 * 첫 화면 빈 곳을 짧게 탭하면 그 좌표를 3D 방의 캐릭터 판정으로 넘긴다.
 * 폰에서는 #phone이 캔버스를 덮어 캔버스 click이 오지 않기 때문이다.
 * 가로로 넘기거나 길게 누른 것은 isTap이 걸러 낸다.
 * @param {HTMLElement} pager 페이지 묶음
 * @returns {void}
 */
function setupHomeTap(pager) {
  /** @type {{id:number, x:number, y:number, t:number}|null} */
  let down = null;
  pager.addEventListener('pointerdown', (e) => {
    const onHome = phone.page === 0 && e.target.closest('.m-home') && !e.target.closest(HOME_TAP_SKIP);
    down = onHome && e.isPrimary ? { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp } : null;
  }, { passive: true });
  pager.addEventListener('pointercancel', () => { down = null; }, { passive: true });
  pager.addEventListener('pointerup', (e) => {
    const d = down;
    down = null;
    if (!d || d.id !== e.pointerId || phone.busy || phone.open !== null) return;
    if (!isTap(e.clientX - d.x, e.clientY - d.y, e.timeStamp - d.t)) return;
    timeState.room?.greetAt?.(e.clientX, e.clientY);
  }, { passive: true });
}

/**
 * 폰 화면의 상호작용을 붙인다: 페이지 점, 아이콘·카드·독 누르기, 상세 닫기(버튼·뒤로 가기·Esc).
 * @returns {void}
 */
function setupPhone() {
  const { root, pager, detail } = phone;
  if (!root) return;

  let raf = 0;
  pager.addEventListener(
    'scroll',
    () => {
      if (!raf) raf = requestAnimationFrame(() => ((raf = 0), updateDots()));
    },
    { passive: true },
  );

  setupHomeTap(pager);

  pager.addEventListener('click', (e) => {
    const icon = e.target.closest('.m-icon');
    if (icon) return openPageFromIcon(Number(icon.dataset.go), icon);
    const card = e.target.closest('.m-proj');
    if (card) openDetail(Number(card.dataset.proj), card);
  });

  $('.m-dock', root).addEventListener('click', (e) => {
    const item = e.target.closest('.m-dock-item');
    if (!item) return;
    if (item.dataset.act === 'home') goHome();
    else if (item.dataset.act === 'label') {
      root.querySelectorAll('.m-dock-item.is-label').forEach((x) => x !== item && x.classList.remove('is-label'));
      item.classList.add('is-label');
      clearTimeout(item._labelTimer);
      item._labelTimer = setTimeout(() => item.classList.remove('is-label'), 1400);
    }
  });

  $('.m-back', detail).addEventListener('click', requestCloseDetail);
  detail.addEventListener('click', (e) => {
    const next = e.target.closest('.m-next');
    if (!next || phone.open === null) return;
    const i = Number(next.dataset.next);
    phone.open = i;
    fillDetail(i);
    history.replaceState({ mDetail: i }, '');
    if (!reduceMotion) $('.m-detail-body', detail).animate([{ opacity: 0, transform: 'translateY(16px)' }, { opacity: 1, transform: 'none' }], { duration: 280, easing: FLIP_EASE });
  });
  const scroller = $('.m-detail-scroll', detail);
  scroller.addEventListener(
    'scroll',
    () => $('.m-detail-bar', detail).classList.toggle('is-scrolled', scroller.scrollTop > 24),
    { passive: true },
  );

  addEventListener('popstate', () => {
    if (phone.open !== null && !(history.state && history.state.mDetail !== undefined)) closeDetail();
  });
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && phone.open !== null) requestCloseDetail();
  });
  addEventListener('resize', () => phoneMQ.matches && phone.open === null && jumpToPage(phone.page));

  phoneMQ.addEventListener('change', (e) => (e.matches ? enterPhone() : leavePhone()));
  if (phoneMQ.matches) enterPhone();
}

/* -------------------------------------------------------------- 시작 */

/**
 * 모든 섹션을 그리고 타이머를 시작한다.
 * @returns {void}
 */
function init() {
  try {
    renderMenubar();
    renderDesktop();
    startRoom();
    renderProjects();
    renderAwards();
    renderLeadership();
    renderEducation();
    renderPlayground();
    renderAbout();
    renderFooter();
    renderDock();
    renderPhone();
    tickClock();
    setInterval(tickClock, 1000);
    startSeatDemo();
    setupFolderStack();
    setupInPageLinks();
    setupWheelPaging();
    fitWheelWindows();
    addEventListener('resize', fitWheelWindows);
    addEventListener('load', fitWheelWindows);
    setupReveal();
    setupPhone();
    log.debug('렌더링 완료');
  } catch (err) {
    log.error('초기화 실패', err);
  }
}

init();
