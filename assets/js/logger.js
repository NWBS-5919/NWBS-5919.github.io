/**
 * console.log 대신 쓰는 작은 로거.
 * 기본 레벨은 warn이며, 브라우저에서 localStorage.setItem('logLevel', 'debug')로 낮출 수 있다.
 * @module logger
 */

const LEVELS = { debug: 10, info: 20, warn: 30, error: 40, silent: 99 };

/**
 * 저장된 로그 레벨을 읽는다. 저장소를 쓸 수 없는 환경이면 기본값을 돌려준다.
 * @returns {keyof LEVELS} 로그 레벨 이름
 */
function readLevel() {
  try {
    const saved = globalThis.localStorage?.getItem('logLevel');
    if (saved && saved in LEVELS) return /** @type {keyof LEVELS} */ (saved);
  } catch {
    /* 비공개 창 등에서 저장소 접근이 막힌 경우 */
  }
  return 'warn';
}

/**
 * 범위 이름이 붙은 로거를 만든다.
 * @param {string} scope 로그 앞에 붙일 범위 이름 (예: "desktop")
 * @returns {{debug:Function, info:Function, warn:Function, error:Function}} 레벨별 로그 함수
 */
export function createLogger(scope) {
  const threshold = LEVELS[readLevel()];
  /**
   * 레벨별 출력 함수를 만든다.
   * @param {'debug'|'info'|'warn'|'error'} level 레벨
   * @returns {(...args:unknown[]) => void} 출력 함수
   */
  const make = (level) => (...args) => {
    if (LEVELS[level] < threshold) return;
    const out = globalThis.console?.[level === 'debug' ? 'debug' : level];
    out?.(`[${scope}]`, ...args);
  };
  return { debug: make('debug'), info: make('info'), warn: make('warn'), error: make('error') };
}
