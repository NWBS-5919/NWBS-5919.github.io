/**
 * claude.ai 아티팩트 미리보기용 페이지를 만든다.
 * 아티팩트는 문서 골격(doctype/html/head/body)을 자동으로 씌우므로 index.html에서 그 태그만 걷어낸다.
 * 사용법: node scripts/build-preview.js <출력 경로>
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/**
 * 전체 HTML 문서에서 골격 태그와 중복 메타 태그를 제거한다.
 * @param {string} html index.html 내용
 * @returns {string} 아티팩트에 넣을 본문
 */
export function stripSkeleton(html) {
  return html
    .replace(/<!doctype html>\s*/i, '')
    .replace(/<\/?html[^>]*>\s*/gi, '')
    .replace(/<\/?head>\s*/gi, '')
    .replace(/<\/?body>\s*/gi, '')
    .replace(/<meta charset[^>]*>\s*/i, '')
    .replace(/<meta name="viewport"[^>]*>\s*/i, '');
}

const out = process.argv[2];
if (out) {
  writeFileSync(out, stripSkeleton(readFileSync(resolve(root, 'index.html'), 'utf8')));
}
