# 최용환 포트폴리오

macOS 바탕화면을 본뜬 개인 포트폴리오 사이트입니다. 빌드 없이 GitHub Pages에 그대로 올라가는 정적 사이트예요.

## 내용 고치기

- 모든 문구·링크·항목은 `assets/js/data.js` 한 파일에 있습니다.
- `href: null`인 링크는 "링크 입력 필요", `src: null`인 이미지는 "이미지 첨부 필요"로 표시됩니다.
- `placeholder: true` 항목은 점선 상자로 보입니다. 채운 뒤 지우면 됩니다.
- 넣어야 할 이미지 목록은 `assets/images/README.md`에 있습니다.

## 로컬에서 보기

```bash
npm run dev      # http://localhost:4173
npm test         # 날짜·달력·좌석 시뮬레이션·data.js 검증
```

ES 모듈을 쓰기 때문에 `index.html`을 파일로 직접 열면 동작하지 않습니다. 반드시 로컬 서버로 여세요.

## GitHub Pages 배포

1. GitHub에 `NWBS-5919.github.io` 이름으로 새 저장소를 만듭니다.
2. 이 폴더에서:
   ```bash
   git init && git add . && git commit -m "포트폴리오 첫 배포"
   git branch -M main
   git remote add origin https://github.com/NWBS-5919/NWBS-5919.github.io.git
   git push -u origin main
   ```
3. 저장소 Settings → Pages → Source를 `main` 브랜치 `/ (root)`로 둡니다.
4. 몇 분 뒤 https://nwbs-5919.github.io 에서 확인합니다.

## 구조

```
index.html              뼈대 (메뉴 막대, 섹션 자리, 독)
assets/css/style.css    전체 스타일
assets/js/data.js       내용
assets/js/main.js       렌더링·상호작용
assets/js/lib.js        순수 함수 (날짜, 달력, 시계, 좌석 시뮬레이션)
assets/js/logger.js     로거
tests/lib.test.js       node:test 단위 테스트
scripts/build-preview.js  claude.ai 아티팩트 미리보기용 변환
```
