# 넣어야 할 이미지

아래 파일을 이 폴더에 넣은 뒤, `assets/js/data.js`에서 해당 항목의 `src: null`을 같은 경로로 바꾸면 "이미지 첨부 필요" 자리가 사진으로 바뀝니다.

| 파일 | 쓰이는 곳 | data.js 위치 | 권장 크기 |
| --- | --- | --- | --- |
| `profile.jpg` | 바탕화면 왼쪽 사진 위젯 | `profile.photo` | 정사각형, 600×600 이상 |
| `saiv-dashboard.webp` | Project Nº1 SAIV | `projects[0].media` | 가로형 16:7, 1600px 이상 |
| `playground-1.jpg` ~ `playground-4.jpg` | The Playground 폴라로이드 | `playground.items` | 정사각형, 800×800 이상 |

예시:

```js
photo: { src: 'assets/images/profile.jpg', hint: 'assets/images/profile.jpg', caption: '프로필 사진' },
```

`home-ratel.jpg`는 첫 화면 3D 방을 띄울 수 없을 때(WebGL 없음 등) 대신 보여주는 그림입니다.

Project Nº2(카페 좌석)는 이미지 대신 좌석 상태 시뮬레이션이 그려지고, Project Nº3(수도권 집값)은 저장소의 결과 그래프 `housing-transmission.webp`를 이미 넣어 두었습니다.
