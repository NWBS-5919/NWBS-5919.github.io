/**
 * 사이트에 들어가는 모든 내용.
 * 문구를 바꾸거나 항목을 추가할 때는 이 파일만 고치면 된다.
 *
 * 규칙
 *  - 값이 null인 링크는 "링크 입력 필요"로 표시된다.
 *  - 이미지의 src가 null이면 "이미지 첨부 필요" 자리가 표시된다.
 *    hint에 적힌 경로에 파일을 넣고 src를 같은 경로로 바꾸면 된다.
 *  - placeholder: true인 항목은 점선 상자로 표시된다. 내용을 채운 뒤 지우면 된다.
 *  - 기간·결과처럼 모르는 값은 null로 두면 "입력 필요"로 표시된다.
 *  - 프로젝트에 featured: true를 주면 대표작 배치(사진 크게 + 핵심 수치 stats)로 보인다.
 *    stats의 값은 그 프로젝트 facts에 이미 있는 수치만 쓴다.
 *  - 수상 result는 '상 이름 (N위)' 형식이면 카드에 순위 숫자가 크게 나온다.
 * @module data
 */

export default {
  profile: {
    name: '최용환',
    nameEn: 'Yonghwan Choi',
    initials: 'YC',
    role: '경희대학교',
    school: '경희대학교',
    tagline: 'Not wind, but sunlight.',
    photo: { src: 'assets/images/profile.jpg', hint: 'assets/images/profile.jpg', caption: '붕어빵을 들고 거울 셀카를 찍는 벌꿀오소리' },
  },

  // 바탕화면 가운데 3D 방. 벌꿀오소리가 돌아다니며 하는 일과 그때 보이는 상태 문구
  room: {
    label: '벌꿀오소리가 방을 돌아다니며 노트북으로 코딩하고, 소파에서 TV를 보고, 침대에 누워 휴대폰을 보는 3D 장면',
    fallback: 'assets/images/home-ratel.jpg', // 3D를 띄울 수 없을 때 보여줄 그림
    status: {
      desk: '노트북으로 코딩하는 중',
      tv: '소파에서 TV 보는 중',
      bed: '누워서 폰 보는 중',
      window: '창밖 구경하는 중',
      walk: '어슬렁어슬렁 이동 중',
      hello: '안녕하세요! 반가워요', // 캐릭터를 클릭(탭)하면 잠깐 보이는 인사
    },
  },

  // 바탕화면 "지금 하는 것" 위젯
  // 비워 두면 위젯이 표시되지 않는다. 예: { title: '...', desc: '...', target: 'p-1' }
  now: [],

  links: {
    email: 'notwindbutsunlight@gmail.com',
    github: 'https://github.com/NWBS-5919',
    linkedin: 'https://www.linkedin.com/in/%EC%9A%A9%ED%99%98-%EC%B5%9C-791b0141b/',
    resume: null,
  },

  // 바탕화면 오른쪽 아래 도구 위젯
  stack: [
    { short: 'Py', name: 'Python', tone: '#3d6fa3' },
    { short: 'Pd', name: 'pandas', tone: '#150458' },
    { short: 'Sm', name: 'statsmodels', tone: '#5b7fa6' },
    { short: 'Pt', name: 'PyTorch', tone: '#e2553c' },
    { short: 'Y8', name: 'YOLOv8', tone: '#0f1115' },
    { short: 'Cv', name: 'OpenCV', tone: '#4a8f3c' },
    { short: 'Fa', name: 'FastAPI', tone: '#05998b' },
    { short: 'Re', name: 'React', tone: '#2a8fb8' },
    { short: 'Sb', name: 'Superb AI', tone: '#2a9d8f' },
    { short: 'Gt', name: 'Git · GitHub', tone: '#2b2d31' },
  ],

  // 독 오른쪽 "tools" 묶음. slug는 assets/icons/<slug>.svg (Simple Icons, CC0).
  // href를 넣으면 클릭 시 해당 주소로 이동한다.
  dockTools: [
    { name: 'claude', slug: 'claude', bg: '#d97757', fg: '#ffffff', href: null },
    { name: 'notion', slug: 'notion', bg: '#ffffff', fg: '#111111', href: null },
    { name: 'figma', slug: 'figma', bg: '#1e1e1e', fg: '#ffffff', href: null },
    { name: 'github', slug: 'github', bg: '#181717', fg: '#ffffff', href: 'https://github.com/NWBS-5919' },
    { name: 'python', slug: 'python', bg: '#3776ab', fg: '#ffd43b', href: null },
    { name: 'pytorch', slug: 'pytorch', bg: '#ffffff', fg: '#ee4c2c', href: null },
  ],

  // 섹션 제목. 문구를 바꾸고 싶으면 여기서 고치면 된다. 제목 앞 아이콘은 main.js의 SECTION_ICONS가 붙인다.
  sections: {
    projects: { title: 'Projects', sub: '직접 만든 것들' },
    awards: { title: 'Awards & Competitions', sub: '수상과 대회' },
    leadership: { title: 'Leadership & Community Activities', sub: '리더십과 커뮤니티 활동' },
    education: { title: 'Education', sub: '학력' },
  },

  projects: [
    {
      id: 'p-1',
      tab: 'SAIV',
      title: '산업 현장의 위험을 CCTV가 먼저 알아채게.',
      summary:
        'SAIV(SafeAIVision)는 안전모·안전조끼 미착용과 화재·연기를 탐지해 관제 대시보드에 띄우는 시스템이에요. 제1회 Superb AI × BDAI Vision AI Hackathon에 개인으로 참가해 데이터 수집과 라벨링, 모델 실험, 웹 배포까지 직접 했고 최우수상(2위)을 받았어요.',
      facts: [
        { title: '최우수상 (2위)', desc: '제1회 Superb AI × BDAI Vision AI Hackathon · 2026.08 · 개인 참가' },
        { title: 'mAP@50 0.837', desc: '안전장비 탐지 모델 6차 실험 결과 (RF-DETR Large)' },
        { title: '학습 데이터 29,005장', desc: '96,888장 풀에서 출처별로 균등 샘플링' },
        { title: '기획부터 배포까지 혼자', desc: '라벨링, 실험 10라운드, 대시보드 웹 배포' },
      ],
      actions: [
        { label: '발표자료', href: 'https://github.com/NWBS-5919/LastSight/blob/main/docs/2026_SuperbAI_BDAI_%EB%B0%9C%ED%91%9C%EC%9E%90%EB%A3%8C_%EB%85%B8%EA%B3%A4%EB%85%B8%EA%B3%A4.pdf' },
        { label: '라이브 데모', href: 'https://lastsight-ai.onrender.com' },
      ],
      media: { type: 'image', src: 'assets/images/saiv-dashboard.webp', hint: 'assets/images/saiv-dashboard.webp', caption: '관제 대시보드 화면' },
      // 대표작: 사진을 크게, 오른쪽 좁은 칸에 핵심 수치 3개. 수치는 위 facts에 있는 값만 쓴다.
      featured: true,
      stats: [
        { value: '2위', label: '최우수상' },
        { value: '0.837', label: 'mAP@50' },
        { value: '29,005장', label: '학습 데이터' },
      ],
    },
    {
      id: 'p-6',
      tab: 'Prompt Cost',
      title: '엉성하게 물으면 AI는 얼마나 손해일까?',
      summary:
        '사람들이 AI에 엉성하게 물어서 치르는 대가를 재고, 질문의 결함을 보고 언제 다듬고 어느 모델을 쓸지 정하는 연구예요. 학부 2인 팀으로 대한산업공학회 2026 추계학술대회에서 포스터로 발표했어요.',
      facts: [
        { title: '심한 오타만 대가가 있다', desc: '한글 글자 20%에 오타를 넣으면 6개 모델 중 5개에서 정답률 −8~−19%p (p ≤ 0.022)' },
        { title: '고치는 비용이 더 크다', desc: '질문 재작성은 비용을 +60~90% 늘리지만 정답률 이득은 유의하지 않음' },
        { title: '실제 사람의 엉성함은 손해 없음', desc: '평소 말투 질문 60개의 오타율은 0~0.4%, 어느 모델에서도 유의한 손해 없음' },
        { title: '설계', desc: 'GSM-Symbolic 한국어판, 변형 9개 × 행동 6개, McNemar + Holm 보정' },
      ],
      actions: [{ label: 'GitHub', href: 'https://github.com/NWBS-5919/llm-prompt-cost' }],
      media: {
        type: 'image',
        src: 'assets/images/llm-typo.webp',
        hint: 'assets/images/llm-typo.webp',
        caption: '심한 오타(20%)가 모델별 정답률에 주는 영향',
        fit: 'contain',
      },
      featured: true,
      stats: [
        { value: '−8~−19%p', label: '심한 오타의 정답률 손해' },
        { value: '+60~90%', label: '질문 재작성 비용' },
        { value: '0~0.4%', label: '평소 질문의 오타율' },
      ],
    },
    {
      id: 'p-5',
      tab: 'AI Office',
      title: 'AI 직원 9명이 회의하고 실제로 일하는 사무실.',
      summary:
        '사장이 안건을 내면 필요한 부서만 회의실에 모여 의견을 내고, PM이 일을 나눠요. 승인하면 각 직원(Claude Code)이 격리된 작업 공간에서 실제로 일하고, QA를 통과한 결과만 사장에게 올라와요. 3D 사무실에서 직원들이 일하는 모습을 볼 수 있어요.',
      facts: [
        { title: '회의는 Claude API, 일은 Claude Code', desc: '부서 9개, 회의는 필요한 부서만 최대 5개' },
        { title: '직원 격리', desc: '코드 직원은 작업마다 저장소 복사본과 샌드박스에서 일하고, 사장이 받기·빠꾸로 결정' },
        { title: 'QA 게이트', desc: '결과물마다 QA 검토, 두 번 불합격하면 사장에게 질문으로 올라감' },
        { title: '스킬 직접 제작', desc: '한국 광고법 점검(kr-marketing), 매체별 디자인 검증, 릴스 제작 스킬' },
      ],
      actions: [{ label: 'GitHub', href: 'https://github.com/NWBS-5919/ai-office' }],
      media: { type: 'image', src: 'assets/images/ai-office.webp', hint: 'assets/images/ai-office.webp', caption: '3D 사무실 전경' },
    },
    {
      id: 'p-2',
      tab: 'Cafe Seats',
      title: '카페 좌석의 장시간 점유를 자동으로 알려줍니다.',
      summary:
        'KHUDA 9기 Computer Vision 트랙의 3인 팀 프로젝트예요. CCTV 영상을 실시간으로 분석해 장시간 점유와 자리비움을 감지하고, 직원이 같은 기준으로 응대할 수 있게 도와줘요. 저는 좌석 상태·알림 판정 로직과 대시보드 화면을 맡았어요.',
      facts: [
        { title: '알림 우선순위 재설계', desc: '시간초과 > 시간임박 > 장기 자리비움 > 짐만 남음 순으로 판정' },
        { title: '가려져도 찾는 감지', desc: 'YOLOv8 pose의 팔꿈치·손목 keypoint를 보조 기준점으로 추가' },
        { title: '알림 기록 정확도', desc: '중복 기록과 확인(ACK) 누락 문제 수정' },
        { title: '대시보드 UX', desc: '시간초과·장기 부재를 별도 창으로 강조 (React)' },
      ],
      actions: [{ label: 'GitHub', href: 'https://github.com/NWBS-5919/khuda-cv-seat-monitoring' }],
      // 이미지 대신 좌석 상태 시뮬레이션을 보여준다.
      media: { type: 'seat-demo', caption: '좌석 모니터 데모 · 실제 영상이 아닌 시뮬레이션' },
    },
    {
      id: 'p-4',
      tab: 'Ratel Bot',
      title: '텔레그램 하나로 하루를 챙기는 AI 비서.',
      summary:
        '일정·이동·메일·주식·공모전을 텔레그램 대화 하나로 묻고, 필요할 때 먼저 알림을 받는 개인 AI 비서예요. Claude API 위에 직접 설계했고, 2026년 11월부터 집 윈도우 PC에서 24시간 돌리며 매일 쓰고 있어요.',
      facts: [
        { title: '라우터로 분야 먼저 고르기', desc: '싼 모델(Haiku)이 분야를 고르고, 본 모델에는 그 분야의 지시문과 도구만 실음 (도구 28개)' },
        { title: '판정은 코드가', desc: 'LLM은 조건별 충족·불충족·모름만 추출하고, 공모전 지원 자격의 최종 판정은 코드가 함' },
        { title: '되돌릴 수 없는 일은 버튼으로', desc: '일정 삭제·수정은 사용자가 승인 버튼을 눌러야 실행, 한 번만 실행되고 60분 뒤 만료' },
        { title: '테스트 196개', desc: '가짜 Claude 클라이언트로 도구 호출·라우팅·승인·경로 필터를 네트워크 없이 검증' },
      ],
      actions: [{ label: 'GitHub', href: 'https://github.com/NWBS-5919/Ratel_bot' }],
      media: { type: 'image', src: null, hint: 'assets/images/ratel-bot.png', caption: '텔레그램 대화 화면' },
    },
    {
      id: 'p-3',
      tab: 'Housing',
      title: '수도권 집값 기대는 합리적인가?',
      summary:
        'KHUDA 9기 토이 프로젝트 3팀에서 수도권 주택시장의 기대 형성 방식과 금리 인하의 전달 경로를 계량모형으로 분석했어요. 저는 산업생산지수 수집·전처리와 성장 대리변수 설계를 맡았고, 결과만 남아 있던 제출본을 누구나 다시 돌려볼 수 있는 분석 코드로 재구성했어요.',
      facts: [
        { title: '기대는 동태적으로 과잉반응', desc: '예측오차 평균은 0과 다르지 않지만(p = 0.57), AR(1) ≈ 0.98로 한 방향으로 오래 지속' },
        { title: '금리 인하는 집값에 먼저', desc: '기준금리 0.25%p 인하 시 집값 12개월 누적 +3.13%p, 산업생산 −0.41%p' },
        { title: 'OLS · Local Projection', desc: '2013~2026년 월별 KB·한국은행·통계청 데이터, Newey-West 표준오차' },
        { title: '정책 함의', desc: '금리 인하기에는 LTV·DSR 같은 거시건전성 정책을 함께 써야 함' },
      ],
      actions: [{ label: 'GitHub', href: 'https://github.com/NWBS-5919/khuda-9th-Toy_Project' }],
      media: {
        type: 'image',
        src: 'assets/images/housing-transmission.webp',
        hint: 'assets/images/housing-transmission.webp',
        caption: '기준금리 0.25%p 인하에 대한 집값과 산업생산의 반응',
        fit: 'contain', // 그래프라서 잘리지 않게 전체를 보여준다
      },
    },
  ],

  awards: [
    {
      title: '제1회 Superb AI × BDAI Vision AI Hackathon',
      result: '최우수상 (2위)',
      date: '2026.08',
      desc: 'SAIV, 산업 현장 안전 탐지 시스템 · 개인 참가',
      icon: 'trophy',
      tone: 'yellow',
      // 결과물 사진. 없으면 tone 색 면이 나온다.
      image: { src: 'assets/images/saiv-dashboard.webp', caption: 'SAIV 관제 대시보드 화면' },
    },
    {
      title: '창원 빅데이터 공모전',
      result: '대상 (1위)',
      date: '2023',
      desc: 'Graph 기반 농수산물류 플랫폼',
      icon: 'trophy',
      tone: 'red',
    },
  ],

  leadership: [
    {
      title: 'KHUDA 9기',
      role: 'YB · Computer Vision 트랙 수강',
      period: '2026',
      desc: '경희대학교 빅데이터 학회. CV 트랙 팀 프로젝트(카페 좌석 모니터링)와 토이 프로젝트 3팀(수도권 집값 분석)에 참여했어요.',
      icon: 'people',
      tone: 'blue',
    },
    {
      title: '대한산업공학회 2026 추계학술대회',
      role: '포스터 발표',
      period: '2026.12',
      desc: '엉성한 프롬프트의 대가를 측정한 연구를 학부 2인 팀으로 발표했어요.',
      icon: 'book',
      tone: 'purple',
    },
  ],

  education: [
    {
      school: '경희대학교',
      major: '산업경영공학과',
      period: '2023.03 ~',
      status: '재학 중',
      desc: null, // 예: 주요 수강 과목, 학점 등
    },
    { school: '학력 추가', major: null, period: null, status: null, desc: '고등학교, 교환학생, 부트캠프 등', placeholder: true },
  ],

  playground: {
    sub: '공부 밖에서 찍고 만든 것들.',
    items: [
      { src: null, hint: 'assets/images/playground-1.jpg', caption: '사진 1' },
      { src: null, hint: 'assets/images/playground-2.jpg', caption: '사진 2' },
      { src: null, hint: 'assets/images/playground-3.jpg', caption: '사진 3' },
      { src: null, hint: 'assets/images/playground-4.jpg', caption: '사진 4' },
    ],
  },

  about: {
    then: '2023년 경희대학교 산업경영공학과에 입학했어요. 빅데이터 학회 KHUDA에서 9기 YB로 Computer Vision 트랙을 들으며 3인 팀으로 카페 좌석 모니터링 시스템을 만들었어요.',
    now: '혼자 나간 Vision AI 해커톤에서는 기획부터 배포까지 끝까지 해서 최우수상을 받았어요. 요즘은 텔레그램 AI 비서와 AI 직원들이 일하는 가상 사무실처럼, LLM 에이전트를 실제로 매일 쓰는 도구로 만들고 있어요.',
    next: null, // 앞으로 하고 싶은 일. 채우면 "NEXT +"를 눌렀을 때 보인다.
  },
};
