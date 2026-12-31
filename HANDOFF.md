# HANDOFF — Global Classroom (Int'l Joint Classroom with World)

이 문서는 **새 Claude Code 세션 첫 메시지에 통째로 붙여넣어** 작업을 이어가기
위한 인계 문서입니다. 핵심 정보 + 다음에 할 일이 한 화면에 정리되어 있습니다.

---

## 1. 프로젝트 한 줄 설명

초등 영어 국제교류용 ZEP 대안 웹앱. **자유 이동 + 프라이빗 영역 음성/영상**
(4-룸 ZEP 모드) **+ AI가 한국·해외 학생을 자동 1:1 매칭하고 진행자 역할**
(AI Match 모드) 두 가지 수업 모드를 한 앱에서 운영. Firebase + LiveKit Cloud +
OpenAI 또는 Gemini 조합으로 동시 70명까지 안정. 월 비용 약 5만 원.

## 2. 기술 스택

- **프론트**: Vite + React 19 + TypeScript + Tailwind v4
- **인증**: Firebase Anonymous Auth (닉네임만)
- **DB**: Firestore(세션/오브젝트/큐/페어), Realtime DB(위치 동기화)
- **Storage**: Firebase Storage (학생 업로드 이미지)
- **미디어**: LiveKit Cloud (PA 룸 + 페어 룸 동일 토큰 발급)
- **Functions** (Node 20, v2 onCall/onObjectFinalized/onDocumentCreated):
  - `mintLiveKitToken` — 세션×PA 검증 후 토큰 발급
  - `moderateUploadedImage` — Vision SafeSearch
  - `matchPlayers` — KR↔INTL 자동 페어링 (트랜잭션)
  - `facilitatorTurn` — AI(`functions/src/ai.ts`)로 진행자 응답 생성 (Match 모드 페어, 호출자가 페어 멤버인지 확인)
  - `roomFacilitatorTurn` — ZEP 모드 프라이빗 룸에 정확히 2명일 때 AI 진행자
    (RTDB 위치로 서버가 인원 확인, 룸별 테마, 8초 스로틀)
  - `endPair` — 페어 종료 + 옵션으로 재큐
  - `createSession` / `setSessionActive` / `moderateObject` — 선생님 액션

## 3. 폴더 구조

```
.
├── README.md                 # 설치/배포 가이드
├── HANDOFF.md                # (이 파일)
├── firebase.json             # Hosting/Functions/Rules 설정
├── firestore.rules           # 세션/오브젝트/큐/페어 보안 규칙
├── storage.rules             # 8MB 이미지만, 활성 세션만
├── database.rules.json       # rooms/{code}/players
├── .env.example              # 9개 VITE_ 환경변수
├── package.json              # vite/react19/tailwind v4/livekit/firebase
├── tsconfig.json
├── index.html
├── src/
│   ├── main.tsx              # /, /teacher, /preview 라우팅
│   ├── App.tsx               # mode === 'match' ? MatchModeFlow : Classroom
│   ├── styles.css            # @import "tailwindcss"
│   ├── vite-env.d.ts
│   ├── lib/
│   │   ├── firebase.ts       # init + signInWithNickname
│   │   ├── session.ts        # SessionMode, fetchSession
│   │   ├── matchmaking.ts    # enqueueForMatch / dequeue
│   │   ├── mapConfig.ts      # 4-룸 + 좌석 + 보드 좌표
│   │   └── uploadImage.ts    # 다운스케일 + Firestore set
│   ├── hooks/
│   │   ├── usePresence.ts          # RTDB 위치 동기화
│   │   ├── useKeyboardMovement.ts  # 키보드 + 조이스틱
│   │   ├── useLiveKitForPA.ts      # PA/페어 룸 자동 join/leave
│   │   ├── usePresentationObjects.ts
│   │   ├── useMatchQueue.ts        # 큐 상태 구독 → paired면 페어 룸으로
│   │   └── useFacilitator.ts       # 진행자 메시지 구독 + 트리거
│   ├── components/
│   │   ├── NicknameEntry.tsx       # 코드 + 이름 + (match면) 국가/주제
│   │   ├── ClassroomBackdrop.tsx   # 4-룸 시각 레이어
│   │   ├── Avatar.tsx
│   │   ├── PresentationSlot.tsx    # 이미지/Slides 업로드 UI
│   │   ├── LocalVideoTile.tsx
│   │   ├── VideoTile.tsx
│   │   ├── ScreenShareTile.tsx
│   │   ├── TouchJoystick.tsx       # 모바일 조이스틱
│   │   ├── WaitingRoom.tsx         # 매칭 대기 화면
│   │   ├── PairRoom.tsx            # 1:1 + AI 코치 패널
│   │   └── FacilitatorPanel.tsx    # 코치 메시지 + 버튼
│   └── pages/
│       ├── TeacherPanel.tsx        # 세션 생성/모드선택/모더레이션
│       └── Preview.tsx             # Firebase 없이 보이는 데모 라우트
└── functions/
    ├── package.json
    ├── tsconfig.json
    └── src/index.ts          # 위 7개 Function
```

### ZEP 스타일 월드 (src/game/)
- `map.ts` — 타일맵을 코드로 생성(44×32, 1타일=48px), 충돌, 방 4개(PA id 고정: pa-polite/leading/useful/smart), 칠판 위치, 픽셀아트 사전 렌더
- `sprites.ts` — 절차적 치비 캐릭터(4방향×걷기 3프레임), look 문자열 "피부-머리-머리색-상의-하의"
- `GameWorld.tsx` — 캔버스 1장 + rAF 루프(이동/카메라/충돌/클릭 이동/점프/이모지/말하는 사람 표시). 좌표는 **발 중심**
- `pages/Classroom.tsx` — ZEP식 UI(상단 카메라 줄, 하단 툴바, 우측 AI 튜터), `/preview` 는 Firebase 없이 봇이 돌아다니는 데모
- 이동 키는 `e.code` 기준(한글 IME에서도 WASD 동작)
- **공간 구조**: 교실 4개(zone: pa-polite/leading/useful/smart) 안에 1:1 책상 구역 4개씩(프라이빗: pa-polite-1…4, 총 16개)
  - 복도·교실의 빈 공간 = 거리 기반 대화(LiveKit 룸 `pa-hall` 또는 교실 id, 벽 너머는 안 들림)
  - 책상 구역 = 그 책상 전용 LiveKit 룸, 정확히 2명이면 그 책상의 AI 튜터(부엉이)가 진행
- **AI 튜터 발표 듣기**: 튜터 창 "🎤 발표하기" → 브라우저 음성인식(Web Speech, en-US) → `feedback` 액션으로 칭찬/교정/후속질문. 음성인식 미지원 브라우저는 입력창으로 대체
- **AI 수업 도우미**: `teacherAi`(선생님 비밀번호 필수, 인원수와 방 번호만 전송, 이름 없음) → `functions/src/copilot.ts`가 응답을 검사해 허용된 단계만 통과. 자동 진행은 선생님 탭의 `AiPanel.tsx`에서 돌므로 탭을 닫으면 멈춤
- **언어 자동 선택**: `country` 함수가 내장 IP 표(`functions/src/kr-ranges.json`, 갱신은 `functions/scripts/build-kr-ranges.mjs`)로 판단. 한국이면 한국어, 그 외 영어. 응답이 없으면 기기 시간대. `한|EN`을 직접 누르면 그 선택(`gc.lang.choice`)이 우선. npm의 `@ip-location-db/*`는 제작자가 오류를 공지한 자료라 쓰지 말 것
- 튜터는 영어로 말하고, 한국어 모드면 help/feedback에 💡 한국어 한 줄 추가

### 수업 진행 모드 (mode: 'class', 기본값)
- 흐름: 대기실(waiting) → 모이기(lobby) → 1:1 짝꿍 톡(`show` 발표하고 대화 = 기본, `pairs` 질문 카드로 대화). 학생에게는 둘 다 "1:1 짝꿍 톡"으로 보임. **무대 발표와 2:2는 선생님 요청으로 없앰, 다시 넣지 말 것.** 인원이 홀수거나 나라별 수가 다를 때만 셋이 됨(`makeGroups`). 세션 문서의 `class` 맵 하나를 모두가 구독해 동시에 이동
- 상태 변경은 `classControl` Function만 가능 (선생님 비밀번호 확인)
- `functions/src/grouping.ts` — 짝 편성 순수 함수(데모도 같은 코드 사용), `cd functions && npm test`
- `src/lib/classMode.ts` — 주제·질문 카드, 시계 계산. 질문 카드는 서버 시각으로 계산해 메시지 없이 양쪽이 같음
- `src/components/class/ClassView.tsx` — 화면 전체(Firebase 없음). `pages/ClassMode.tsx`가 실제 연결, `pages/ClassDemo.tsx`가 체험판(`/preview/class`)
- LiveKit 룸: `stage-main`(전체), `grp-*`(짝). `mintLiveKitToken`이 모드·짝으로 입장/발언 권한을 결정(학생은 자기 짝 방에서만 말할 수 있음)
- RTDB `rooms/{code}/members/{uid}`: { name, country, look, hand, emo, emoTs } — 위치 전송 없음
- 발표자료: 한 장 = `objects/stage-{uid}-p0…p9` 문서 하나(본인만 쓰기·삭제, 장마다 따로 검수). 여러 장 묶기와 PDF 변환은 `src/lib/deck.ts`(pdfjs는 PDF를 고를 때만 내려받음). 지금 몇 장째인지는 발표자의 `members/{uid}/page`를 모두가 따라감
- 이미지 검수 결과는 검사한 파일을 보여 주는 문서에만 기록(`functions/src/slides.ts`)
- 화면 규칙: 볼 것(발표자료·그림)이 가장 크게, 얼굴은 항상 그 오른쪽(세로 휴대폰은 아래), 버튼은 맨 아래. 배치는 `styles.css`의 `gc-split`/`gc-zone`/`gc-talk`, 발표자료 칸은 `Stage.tsx`의 `SlideView`, 얼굴 칸은 `People.tsx`
- 로컬 전체 테스트: `VITE_FB_EMULATOR=1` + `firebase emulators:start` + `livekit-server --dev`

- **대기실**: `class.waiting`(기본 true)이고 `phase === 'lobby'`일 때 학생은 `WaitingRoom.tsx`를 봄. 선생님의 `lobby`(모두 입장시키기 버튼)·`round`·`show` 중 무엇이든 실행되면 false가 되고 다시 돌아가지 않음. 대기 중 학생은 LiveKit에 접속하지 않음(출석은 RTDB). AI는 쓰지 않음
- **친구 우표**: 수업 진행 모드에는 꾸미는 캐릭터가 없음. 카메라가 없을 때와 친구 목록에는 동물 우표(`Friend.tsx`의 `Face`)가 보이고, 동물은 이름으로 정해져 어느 화면에서나 같음. 바탕색이 한국(파랑)·해외(주황). 개·돼지·원숭이는 종교나 놀림 문제가 있을 수 있어 일부러 뺌
- **오늘의 주제** (`class.lesson`): 수업을 만들 때 `createSession`의 `topic`/`topicEn`, 수업 중에는 `classControl`의 `lesson`. 기본 질문이 바로 들어가고, 선생님 화면이 `teacherAi` `kind: 'lesson'`을 한 번 불러 번역·질문 5개·스몰톡 3개로 바꿈(실패해도 기본 질문으로 진행). 1:1 대화는 `topicId: 'lesson'`, 자료 질문을 만들 때도 주제를 함께 보냄
- **수업 내용은 학생 자료에서만 나옴**: 단원·학년별로 미리 정한 질문은 두지 않음. 자료를 올리면 AI가 한 번 읽어 `cards/{uid}`에 저장(`deckCards`): 할 말 `say`(`p`는 장 번호. 보통 한 장이라 한 장에 4~6문장), 듣는 학생용 요약 `sum`과 낱말 `words`, 질문 5개 `cards`, 스몰톡 2개 `small`. `key`가 지금 자료와 같을 때만 씀. 자료가 없거나 AI가 실패하면 `BASIC_ASKS`·`basicSay`. 질문 카드 활동은 자료가 없는 날에만 쓰는 버튼
- **넘어가는 규칙** (`show.ts`, 서버가 검사): 발표는 발표자가 끝냄 → 서로 다른 질문 `MIN_ASKS`(2)개 뒤에 다음 발표자가 "이제 내 발표 시작하기" → 마지막 질문 시간은 대답하는 학생이 끝냄. 시간이 다 되면 `graceMs`(최대 30초, 스몰톡 시간에서 뺌) 동안 "이제 마무리해요", 그 뒤 저절로 넘어감
- **방이 스스로 이끌기** (`src/hooks/useQuiet.ts`, `Lead.tsx`): `media[].speaking`이 12초(`LEAD_MS`) 동안 없으면 지금 할 말을 노란색으로 띄우고 한국어 화면에서는 기기 음성으로 한 번 읽어 줌. 질문을 못 고른 학생에게는 준비된 질문이 저절로 정해지고, 스몰톡은 모두 대답한 뒤 24초 조용하면 다음 질문으로 넘어감. 서버 비용 없음
- **선생님 대기실·모이기 화면** (`ReadyBoard.tsx`): 학생별 발표자료·인사말 준비 표시
- **스몰톡** (`functions/src/smalltalk.ts`, `SmallTalk.tsx`): 모든 1:1은 스몰톡으로 저절로 끝남. 시간의 1/4(`CHAT_SHARE`)을 남겨 두고, 발표는 모두 스티커를 주거나 15초가 지나면(`chatting`), 질문 카드는 `chatFrom`부터. 넘어가는 버튼은 없음. 질문 위치와 고른 대답은 각자 `members/{uid}`의 `small`(라운드×1000+번호)·`pick`에 쓰고, 방은 가장 앞선 번호를 따라가므로 서버 함수가 필요 없음. "급할 때 한마디"는 `say`(문장 번호)·`sayTs`. 번호만 오가고 자유 글은 없음
  - 시간이 끝나도 방은 닫히지 않음: `livePhase`가 `endsAt + OVERTIME_MS`(15분)까지 방을 유지하고, 선생님이 "다음 친구 만나기"(같은 활동을 새 짝으로)나 "마치고 모이기"를 누를 때까지 스몰톡. AI 수업안 자동 진행은 `endsAt`에 다음 단계로 감
  - **인사말 연습** (`src/lib/drill.ts`, `Drill.tsx`): 문장 6개를 세 번씩. 마이크 소리 크기만 기기 안에서 보고(발음 판정·녹음 없음), 마이크가 없으면 버튼. 진도는 `members/{uid}/drill`, 탭의 `sessionStorage`에 저장. 문장은 `DRILL`에서 고침
  - **영어 화면** (해외 학생): 한글 이름은 `romanize`로 바꿔 보여 줌(민수 → Minsu, 김민수 → Kim Minsu, 성은 흔한 표기). 바꾸는 곳은 `ClassView` 한 군데이고 저장된 이름은 그대로. 짝이 한국 학생이면 천천히 말해 달라는 안내가 나옴. 발표자료가 없는 학생의 발표는 스몰톡과 같은 큰 얼굴 배치
  - 한 질문은 세 박자: ① 한 명이 읽어서 묻기 → ② 모두 대답을 누르고 말하기 → ③ 다 고르면 저절로 이어 묻기(`more`). `right`/`fact`가 있으면 퀴즈라 다 고른 뒤 정답이 나옴. 세 명도 같음.
  - 질문 순서(`smallCards`): 발표 소감 → 이 방 발표자료로 만든 질문(`cards/{uid}/small`, 자료 분석 때 함께 만들어 추가 호출 없음) → 주제 / 일상(보류를 풀면 날씨·시각도)을 번갈아.
  - **보류 중(`WORLD_TALK = false`)** 날씨·시각(`functions/src/world.ts`, `class.world`): 선생님이 도시 두 곳을 고름(`places`). **선생님 브라우저**가 읽어서 `classControl`의 `weather`로 넘김(30분 안에는 다시 읽지 않음). 무료 한도가 접속 주소별이라, 주소를 여럿이 나눠 쓰는 클라우드 서버에서 부르면 남의 사용량 때문에 막힐 수 있음(작업 환경에서 실제로 429). Open-Meteo, 키 없음, 비상업용 하루 1만 회 미만, 출처 표시 필요. 실패하면 날씨 질문만 빠짐. 실제 응답으로는 아직 확인 못 함.
- **진행 도우미**: 첫 발표자는 `startOrder`(먼저 한 횟수 적은 사람 → 질문 준비된 사람 → 추첨), 만남 화면 7초(`MEET_MS`)와 '발표를 시작하세요!'(`CUE_MS`)는 `ShowRoom.tsx`+`Meet.tsx`. AI 호출이 아니라 비용 없음.
- **체험판 AI** (`src/lib/demoAi.ts`): claude.ai 아티팩트로 열면 `sample` 기능으로 올린 사진의 질문을 실제로 만듦. 실제 수업은 이 코드를 쓰지 않고 서버의 GPT를 씀.
- **영어로 듣기** (`Speak.tsx`): 기기에 든 음성(speechSynthesis)이라 무료. 없는 기기에서는 버튼이 안 보임. 아이패드는 통화 중 소리가 작을 수 있어 실제 기기 확인 필요
- **1:1 발표** (`phase: 'show'`): 규칙은 모두 `functions/src/show.ts`(시험 `show.test.ts`)이고 서버·앱·체험판이 함께 씀. 화면은 `ShowRoom.tsx`(학생)·`ShowTeacher.tsx`(선생님 "발표" 탭)·`useShow.ts`
  - 한 사람마다 발표 40% → 질문 시간 60%(목록에서 골라 여러 번 질문, 기록은 `asks/{단계}-{번호}`), 그다음 스티커 15초와 스몰톡. 단계는 시계로 저절로 넘어가고, 학생이 버튼을 누르면 빨리 넘어감(`showTalk`: `next`/`ask`/`stickers`, 자유 글 없음)
  - RTDB `rooms/{code}/`: `talks/{방}`(진행 상태와 기록), `cards/{uid}`(승인한 질문만), `notes/{uid}`(자료 요약·선생님 체크, 학생은 못 읽음), `reports/{uid}`(보낸 총평, 본인만 읽음), `said/{uid}`(말한 시간 초, 본인만 쓰기). 서버 시작마다 지우지 않고 쌓이므로 학기 말에 수업 데이터를 지울 것
  - `said`는 학생 브라우저가 세는 참고용 숫자라 성적 근거로 쓰지 말 것
  - **발표자료 분석은 자동**: 학생 자료가 모두 자동 검사를 통과하면 학생 화면이 `readMyDeck`을 부름 → 질문이 바로 `cards/{uid}`에 저장. 자료가 바뀔 때마다 한 번, 학생당 8번·반당 600번까지(`decks/{uid}`, `deckReads`). 실패하면 기본 질문. 선생님은 고치고 싶을 때만 `teacherAi` `kind: 'deck'`로 다시 만들거나 직접 고침
  - 총평 초안(`'reviews'`, 번호와 횟수만)은 발표가 끝나고 총평 창을 열면 저절로 써짐. 보내기는 선생님이 함(모두 보내기). `'report'`는 AI 없이 기록만 돌려줌. 이름·uid·목소리는 보내지 않음. **자료 그림은 선생님이 보기 전에 AI로 감** (선생님 요청): 얼굴·이름이 든 자료를 올리지 않게 미리 안내할 것
  - 이름은 들어올 때마다 직접 씀. 같은 기기에서 다른 이름으로 들어오면 새 사람으로 봄(앞 학생 자료·총평이 안 보임). 같은 이름이면 자기 자료가 그대로 있음
- **막힌 짝 돕기** (초등학생이라 기본값 꺼짐, 선생님이 켬): `talkHelp`(학생용, 글을 받지 않음) 하나로 힌트·통역 처리. 횟수 규칙은 `functions/src/help.ts`, 기록은 RTDB `rooms/{code}/help/{방}`(서버만 쓰기, 새 활동 때 초기화). 질문 카드는 서버가 직접 계산(`functions/src/topics.ts`를 앱과 공유)
- **20초 통역 (비용 때문에 현재 꺼 둠)**: `functions/src/help.ts`의 `VOICE_ENABLED`를 `true`로 바꾸고 다시 배포하면 버튼·스위치·서버가 함께 켜짐. `src/hooks/useTalkHelp.ts`. 각자의 브라우저가 자기 마이크만 OpenAI `gpt-realtime-translate`에 WebRTC로 보내고, 번역 글은 LiveKit 데이터로, 번역 음성은 `interpreter` 트랙으로 짝에게 전달. 진짜 키 대신 30초짜리 임시 키만 내려감. OpenAI 전용(`AI_PROVIDER=gemini`면 통역 불가), 모델 교체는 `AI_VOICE_MODEL`
- 20초 뒤 끊는 것은 브라우저가 함. 임시 키로 연 연결은 서버가 강제로 끊지 못하므로, OpenAI 쪽 월 사용 한도를 꼭 설정할 것
- 실제 OpenAI 키로는 아직 시험하지 못함. 연결 주소 `/v1/realtime/translations/calls`는 공식 SDK에 없어 공개 글로 확인한 값이니 첫 배포 때 확인
- 선생님 화면은 `src/components/class/Teacher.tsx` (진행 / 학생 / 발표 / AI 탭). AI 탭은 숨겨도 계속 켜져 있어야 자동 진행이 돌아감

### 알려진 버그 (Match 모드)

- **학생 별명이 AI로 전송됨**: 예전 AI Match 모드의 진행자는 짝의 별명을 프롬프트에 넣음. 초등학생 수업에서는 수업 진행 모드를 쓸 것
- "새 짝꿍"을 누르면 둘 다 대기 화면에 멈춤: `endPair`는 기존 큐 문서를 갱신하는데 `matchPlayers`는 `onDocumentCreated`라 실행되지 않음
- `matchPlayers` 쿼리에 필요한 복합 색인(country, status, joinedAt)이 저장소에 없음(`firestore.indexes.json`)
- `endPair`가 호출자가 그 짝의 멤버인지 확인하지 않음

## 4. 데이터 모델 (Firestore)

```
sessions/{code}
  title, active, mode: 'class'|'free'|'match', createdAt, createdBy

sessions/{code}/objects/{objectId}
  type: 'image'|'slides', imageUrl|slidesUrl, ownerUid, ownerName,
  status: 'pending'|'approved'|'rejected', updatedAt, safeSearch{...}

sessions/{code}/queue/{uid}              ← match 모드 전용
  name, country: 'KR'|'INTL', topic, status: 'waiting'|'paired',
  pairId?, pairRoomId?, joinedAt

sessions/{code}/pairs/{pairId}            ← matchPlayers가 생성
  roomId: 'pair-XXXX', members: [{uid,name,country,topic}, ...],
  topic, status: 'active'|'ended', createdAt, endedAt

sessions/{code}/pairs/{pairId}/facilitatorMessages/{msgId}
  role: 'facilitator', text, action: 'start'|'next'|'help', ts

sessions/{code}/rooms/{paId}                ← ZEP 모드 AI 진행자 상태 (클라 접근 불가)
  pairKey, lastTurnAt

sessions/{code}/rooms/{paId}/facilitatorMessages/{msgId}
  role, text, action, pairKey(두 uid 정렬 후 '_' 연결), ts
```

### Realtime DB
```
rooms/{code}/players/{uid}: { name, look, x, y, paId, dir, mv, emo, emoTs, ts }  (x,y = 발 중심)
```

### Storage
```
presentations/{code}/{objectId}/{filename}.jpg
```

## 5. 보안 모델 요점

- **LiveKit 토큰**: 룸 이름 = `{sessionCode}__{paId}` 형태이고 정규식
  (`^[A-Z0-9-]{3,16}$`, `^(pa|pair|grp|stage)-[a-z0-9-]+$`) 양쪽 검증. 토큰 발급 전
  세션 active 확인.
- **Firestore 클라 쓰기**: 본인 큐 입력만 가능, 상태 `waiting` 강제,
  세션 active일 때만. `paired`로 바꾸는 건 Function만.
- **선생님 액션**: 모든 Callable에서 `TEACHER_PASSCODE` secret 비교.
- **Storage**: 8MB image/*, 경로의 `sessionCode`가 active이어야 업로드 허용.
- **Vision SafeSearch**: adult/violence/racy ≥ LIKELY면 자동 reject, 통과는
  자동 approve. 선생님은 패널에서 임의로 override.

## 6. 외부 의존성 (선생님이 한 번 셋업)

1. **Firebase 프로젝트** (Blaze 플랜) — Auth/Firestore/RTDB/Storage 활성화, Vision API 활성화
2. **LiveKit Cloud** 프로젝트 — WS URL/API Key/Secret 발급
3. **OpenAI 계정** — API Key 발급
4. **Firebase Hosting** — 배포 (Vercel은 쓰지 않기로 함)

Functions Secrets (한 번씩):
```bash
firebase functions:secrets:set LIVEKIT_API_KEY
firebase functions:secrets:set LIVEKIT_API_SECRET
firebase functions:secrets:set TEACHER_PASSCODE
firebase functions:secrets:set OPENAI_API_KEY
firebase deploy --only firestore:rules,storage:rules,database,functions
```

프론트 `.env`는 `.env.example` 참고. `npm run build && firebase deploy --only hosting`.

## 7. 다음에 할 일 후보 (우선순위 순)

1. **출석/참여 로그 CSV** — 세션 종료 후 누가 언제 들어와서 어떤 발표를 했는지
   선생님이 다운로드. 학교 평가에 직접 활용.
2. ~~번들 코드 스플릿~~ — 완료. 모드별 lazy load, LiveKit은 입장 후 로드.
3. **AI 코치 음성 인식** — 학생 발화를 Whisper로 듣고 코치가 정정/칭찬.
   비용은 분당 약 $0.006.
4. **모드 동적 전환** — 한 세션에서 Free ↔ Match 토글. 지금은 세션 생성 시 고정.
5. **세션 자동 종료 + 정리** — 시간 끝나면 RTDB players 일괄 삭제, objects
   아카이브.
6. **픽셀 아트 룩** — Kenney.nl 무료 학교 타일셋으로 진짜 ZEP스러운 비주얼.

## 8. 알려진 함정

- **모바일 Safari**: 카메라/마이크는 첫 사용자 제스처 후에만 가능. Join /
  Find-partner 버튼이 그 제스처 역할. 자동 입장 금지.
- **AI 코치는 듣지 않음**: 음성 인식 없음. 대신 호스트 클라(uid 작은 쪽)가 45초마다
  자동으로 다음 질문을 요청함 (Match 페어룸 / ZEP 2인 룸 공통).
- **ZEP 룸 AI는 정확히 2명일 때만**: 3명 이상이면 대기 안내만 표시.
- **복도 근접 A/V**: 복도는 LiveKit 룸 `pa-hall` 하나를 공유하고 `autoSubscribe:false`.
  `SUBSCRIBE_RADIUS`(360px) 안의 사람만 구독, `NEAR_RADIUS`(110)~`HEAR_RADIUS`(300)
  사이에서 영상 흐림·볼륨(거리² 감쇠) 적용. 볼륨은 `webAudioMix` + `participant.setVolume`
  (iOS Safari는 element.volume 무시). 값은 `mapConfig.ts`에서 조정.
- **A/V 시작**: 첫 키 입력/탭 또는 "Turn on camera & mic" 버튼 뒤에만 연결 (브라우저 제스처 정책).
- **PPT 직접 임베드 불가**: Google Slides 링크 또는 PDF 변환 필요.

- **서버 위치**: functions는 싱가포르(`asia-southeast1`). `.env`의 `VITE_FB_REGION`과
  `functions/src/index.ts`의 `REGION`이 같아야 함. 예전 `.env`에 `us-central1`이 있으면 고칠 것.
  Realtime Database는 만들 때 싱가포르로 고르면 됨 (나중에 못 바꿈).
- **첫 화면을 가볍게**: `App.tsx`·`NicknameEntry.tsx`에서 Firebase를 직접 import하지 않기
  (`import()`로만). 어기면 첫 화면이 다시 2배 느려짐. 수치는 README "Light and steady".
- **글꼴**: `public/fonts/ui.woff2`에는 앱에 쓰는 글자만 있음. 한국어 문구를 많이 추가하면
  `scripts/font.py` 다시 실행 (안 해도 기기 글꼴로 보일 뿐 깨지지 않음).

## 9. 작업 시 체크리스트

- 코드 변경 후 항상 `npx tsc --noEmit -p .` 양쪽(client/functions) 통과 확인
- `npm run build`로 프로덕션 빌드 사전 확인
- LiveKit 룸 이름 규칙 (`pa-*` / `pair-*`) 깨지 않게
- Firestore 보안 규칙 변경 시 deploy 잊지 않기
- AI 호출은 `ai.ts` 한 곳. timeout 45s, max_completion_tokens 4000(생각하는 토큰 포함)

## 10. 작업 시 행동 지침

- 한국어로 응답, 짧고 직접적으로
- 새 기능 추가 전에 보안 규칙·LiveKit 토큰·Firestore 트랜잭션 영향 먼저 검토
- 사용자 명시 요청 없이 외부 호출/배포 금지
- 기본 모델은 작은 모델만 쓸 것(비용). gpt-4o-mini는 2027-01-14 종료 예정이라 gpt-6-luna로 바꿈. 모델 교체는 `functions/.env`의 `AI_MODEL`
