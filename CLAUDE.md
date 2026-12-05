# Project: 최용환 포트폴리오 (NWBS-5919.github.io)

## Overview
macOS 바탕화면 콘셉트의 개인 포트폴리오 정적 사이트. GitHub Pages(사용자 사이트)로 배포한다.
디자인 참고: elenagonci.com(위젯·폴더 탭 섹션·앱 아이콘 하이라이트), parinazkassemi.com(바탕화면·창·독).

## Tech Stack
- Language: HTML, CSS, JavaScript (ES 모듈, 빌드 없음)
- Framework: 없음
- Database: 없음 (내용은 assets/js/data.js)
- Test: node:test (Node 20+)

## Project Structure
```
index.html              뼈대
assets/css/style.css    스타일 (토큰은 :root)
assets/js/data.js       모든 문구·링크·이미지 경로
assets/js/main.js       렌더링·상호작용
assets/js/room.js       첫 화면 3D 방 (three.js, importmap으로 CDN에서 불러옴)
assets/models/ratel.glb 벌꿀오소리 모델 (흰 맨투맨, 동작 7개, Draco 압축)
assets/js/lib.js        DOM 없는 순수 함수
assets/js/logger.js     로거
assets/images/          이미지 (README에 필요 목록)
tests/                  단위 테스트
scripts/                미리보기 변환 스크립트
```

## Code Style Rules
- [x] 커밋 메시지는 한글로 작성
- [x] 모든 함수에 JSDoc 주석 추가
- [x] console.log 대신 logger 사용 (assets/js/logger.js)
- [x] 테스트 코드 필수 작성 (계산 로직은 lib.js에 두고 tests/에서 검증)

## Commands
- `npm run dev` - 로컬 서버 실행 (http://localhost:4173)
- `npm test` - 테스트 실행
- `npm run preview -- <출력경로>` - 아티팩트 미리보기용 HTML 생성

## Important Notes
- 내용 수정은 data.js만 고친다. 모르는 링크는 null, 모르는 이미지는 src: null로 둔다. 비어 있는 사진·링크는 채울 때까지 화면에 나오지 않는다 (Playground는 사진이 하나도 없으면 섹션째 숨김). 단 "학력 추가" 빈 칸은 일부러 보여준다.
- 확인되지 않은 수치·수상 결과를 지어내지 않는다. SAIV 수치는 1차 제출 보고서 기준(PPE 6차 mAP@50 0.837 등).
- 한글 줄바꿈은 body의 word-break: keep-all에 의존한다.
- 첫 화면 3D 방의 가구 높이는 모델의 앉은 자세·타이핑 자세를 재서 room.js가 자동으로 맞춘다. 모델을 바꾸면 자리(SPOTS)만 확인하면 된다. 3D를 못 띄우면 data.room.fallback 그림이 나온다.
- 폰(≤600px)은 별도 DOM(#phone, main.js 폰 블록 + style.css 끝의 600px 미디어쿼리)으로 아이폰 홈 화면처럼 보인다: 3D 방 배경화면, 옆으로 넘기는 5페이지, 카드·아이콘에서 퍼지는 상세. 601px 이상 화면은 이 블록의 영향을 받지 않아야 한다. 휠 넘기기는 폰에서 꺼진다.
- 프로젝트 폴더는 sticky로 겹쳐 쌓이므로, 페이지 안 링크는 main.js의 setupInPageLinks가 처리하고 폴더 앞의 .anchor가 실제 목적지다.
- 시간대(낮 6~17시·저녁 17~19시·밤 19~6시, 서울 기준)는 main.js가 1분마다 확인해 html[data-time]과 room.js의 setTimeOfDay에 적용한다. 메뉴 막대 점은 자동·낮·저녁·밤 선택(localStorage 'timeOfDay'), URL ?time=night로 강제할 수 있다. 밤 색은 style.css의 :root[data-time="night"] 토큰(601px 이상만)에서 바꾼다.
- 프로젝트에 featured: true와 stats를 주면 대표작 배치가 된다. stats 값은 그 프로젝트 facts에 있는 수치만 쓴다(테스트가 확인).
