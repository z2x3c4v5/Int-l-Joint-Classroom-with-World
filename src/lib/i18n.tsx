import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

export type Lang = 'ko' | 'en';

/**
 * Every UI string in both languages. The AI tutor itself always speaks
 * English (it's an English class); the UI around it follows this setting.
 */
const STRINGS = {
  // common
  'app.title': { ko: '글로벌 영어 교실', en: 'Global Classroom' },
  'lang.toggle': { ko: 'English', en: '한국어' },
  'common.you': { ko: '나', en: 'you' },
  'common.cancel': { ko: '취소', en: 'Cancel' },
  'common.close': { ko: '닫기', en: 'Close' },

  // entry
  'entry.title': { ko: '세계 친구를 만나러 가요!', en: 'Meet friends around the world!' },
  'entry.sub': { ko: '반 코드와 이름을 입력하고 입장하세요.', en: 'Type your class code and name, then walk in.' },
  'entry.dress': { ko: '캐릭터 꾸미기', en: 'Change my look' },
  'entry.code': { ko: '반 코드', en: 'Class code' },
  'entry.name': { ko: '내 이름을 써 주세요', en: 'Type your name' },
  'entry.namePh': { ko: '민수, Mary, Hiroshi…', en: 'Mary, Hiroshi, 민수…' },
  'entry.foundMap': { ko: '🗺 학교 맵 수업을 찾았어요 ✓', en: '🗺 School map class found ✓' },
  'entry.foundMatch': { ko: '🤝 AI 1:1 매칭 수업을 찾았어요 ✓', en: '🤝 AI 1:1 match class found ✓' },
  'entry.from': { ko: '어디에서 왔나요?', en: "I'm from…" },
  'entry.korea': { ko: '🇰🇷 한국', en: '🇰🇷 Korea' },
  'entry.overseas': { ko: '🌐 해외', en: '🌐 Overseas' },
  'entry.topic': { ko: '이야기하고 싶은 주제 (선택)', en: 'Topic (optional)' },
  'entry.topicPh': { ko: '음식, 스포츠, K-pop, 학교…', en: 'food, sports, K-pop, school…' },
  'entry.enter': { ko: '학교 입장하기', en: 'Enter the school' },
  'entry.findPartner': { ko: '짝꿍 찾기', en: 'Find my partner' },
  'entry.joining': { ko: '입장 중…', en: 'Joining…' },
  'entry.note': {
    ko: '카메라·마이크는 입장한 뒤에 켜져요. 가까이 있는 친구(또는 같은 책상)만 보고 들을 수 있어요.',
    en: 'Camera & mic turn on after you enter. Only people near you (or at the same desk) can see and hear you.',
  },
  'entry.errCode': { ko: '반 코드가 올바르지 않아요. 영문·숫자·- 3~16자로 입력하세요.', en: 'Class code looks wrong. Use 3–16 letters, numbers or dashes.' },
  'entry.errName': { ko: '이름은 2~16자로 입력하세요.', en: 'Please enter a 2–16 character name.' },
  'entry.errNoClass': { ko: '없는 반 코드예요. 선생님께 확인하세요.', en: 'That class code does not exist. Ask your teacher.' },
  'entry.errClosed': { ko: '아직 수업이 열리지 않았어요. 선생님께 말씀드리세요.', en: 'Class is not open yet. Ask your teacher to start it.' },
  'avatar.skin': { ko: '피부', en: 'Skin' },
  'avatar.hair': { ko: '머리', en: 'Hair' },
  'avatar.color': { ko: '머리색', en: 'Color' },
  'avatar.top': { ko: '상의', en: 'Top' },
  'avatar.pants': { ko: '하의', en: 'Pants' },
  'avatar.random': { ko: '랜덤으로 바꾸기', en: 'Surprise me' },
  'hair.0': { ko: '짧은', en: 'Short' },
  'hair.1': { ko: '긴', en: 'Long' },
  'hair.2': { ko: '삐죽', en: 'Spiky' },
  'hair.3': { ko: '양갈래', en: 'Buns' },

  // places
  'room.pa-polite': { ko: '예절 교실', en: 'Polite Room' },
  'room.pa-leading': { ko: '리더 교실', en: 'Leading Room' },
  'room.pa-useful': { ko: '생활 교실', en: 'Useful Room' },
  'room.pa-smart': { ko: '생각 교실', en: 'Smart Room' },
  'desk.name': { ko: '{room} {n}번 책상', en: '{room} · Desk {n}' },

  // classroom HUD
  'hud.hallway': { ko: '🚶 복도', en: '🚶 Hallway' },
  'hud.inRoom': { ko: '{room} · 자유롭게 이동', en: '{room} · walk around' },
  'hud.inDesk': { ko: '🔒 {desk} (프라이빗)', en: '🔒 {desk} (private)' },
  'hud.connecting': { ko: '연결 중', en: 'connecting' },
  'hud.help1': { ko: '이동', en: 'move' },
  'hud.help2': { ko: '클릭: 그곳으로 걷기 · Space: 점프', en: 'Click: walk there · Space: jump' },
  'hud.help3': { ko: '책상 구역에 들어가면 둘만의 대화 + AI 튜터', en: 'Step onto a desk zone for a private talk + AI tutor' },
  'hud.camOn': { ko: '🎥 카메라·마이크 켜기', en: '🎥 Camera & mic on' },
  'hud.mute': { ko: '마이크 끄기', en: 'Mute' },
  'hud.unmute': { ko: '마이크 켜기', en: 'Unmute' },
  'hud.camOff': { ko: '카메라 끄기', en: 'Camera off' },
  'hud.camOnBtn': { ko: '카메라 켜기', en: 'Camera on' },
  'hud.share': { ko: '화면 공유', en: 'Share screen' },
  'hud.emoji': { ko: '이모지', en: 'Emoji' },
  'hud.online': { ko: '접속 중', en: 'Online' },
  'hud.leave': { ko: '나가기', en: 'Leave' },
  'hud.tapAudio': { ko: '🔊 눌러서 소리 듣기', en: '🔊 Tap to hear others' },
  'hud.map': { ko: '지도', en: 'Map' },
  'hud.deskWait': { ko: '🦉 친구 한 명이 이 책상에 오면 AI 튜터가 시작해요.', en: '🦉 The AI tutor starts when one more student joins this desk.' },
  'hud.deskFull': { ko: '🦉 AI 튜터는 책상에 딱 2명일 때 진행해요.', en: '🦉 The AI tutor leads when exactly 2 students are at the desk.' },
  'hud.openTutor': { ko: '🦉 AI 튜터 열기', en: '🦉 Open AI Tutor' },
  'hud.nearby': { ko: '가까이 {n}명', en: '{n} nearby' },
  'hud.screenSharing': { ko: '🖥 화면 공유 중 — {name}', en: '🖥 Screen sharing — {name}' },
  'hud.stopShare': { ko: '공유 중지', en: 'Stop sharing' },

  // tutor
  'tutor.title': { ko: 'AI 튜터', en: 'AI Tutor' },
  'tutor.auto': { ko: '● 자동 진행', en: '● Auto-leading' },
  'tutor.manual': { ko: '○ 수동', en: '○ Manual' },
  'tutor.autoTip': { ko: '켜 두면 튜터가 알아서 대화를 이어가요.', en: 'When on, the tutor leads the conversation on its own.' },
  'tutor.ready': { ko: '튜터가 인사를 준비하고 있어요…', en: 'The tutor is getting ready to say hello…' },
  'tutor.thinking': { ko: '튜터가 생각 중…', en: 'Tutor is thinking…' },
  'tutor.next': { ko: '💬 새 질문', en: '💬 New question' },
  'tutor.help': { ko: '🆘 도와줘요', en: '🆘 Help me' },
  'tutor.talk': { ko: '🎤 발표하기', en: '🎤 My talk' },
  'tutor.stop': { ko: '⏹ 끝! 피드백 받기', en: '⏹ Done! Get feedback' },
  'tutor.listening': { ko: '듣고 있어요… 영어로 말해 보세요', en: 'Listening… speak in English' },
  'tutor.noSpeech': { ko: '이 브라우저는 음성 인식을 지원하지 않아요. 할 말을 입력하세요.', en: "This browser can't listen. Type what you said instead." },
  'tutor.typePh': { ko: '내가 말한 내용 (영어)', en: 'What I said (in English)' },
  'tutor.send': { ko: '피드백 받기', en: 'Get feedback' },
  'tutor.heard': { ko: '들은 내용', en: 'I heard' },
  'tutor.tag.help': { ko: '🆘 도움', en: '🆘 Help' },
  'tutor.tag.start': { ko: '👋 인사', en: '👋 Welcome' },
  'tutor.tag.next': { ko: '💬 질문', en: '💬 Question' },
  'tutor.tag.feedback': { ko: '⭐ 발표 피드백', en: '⭐ Talk feedback' },
  'tutor.readAloud': { ko: '소리 내어 읽기', en: 'Read aloud' },

  // boards
  'board.add': { ko: '＋ 올리기', en: '＋ Add' },
  'board.replace': { ko: '↻ 바꾸기', en: '↻ Replace' },
  'board.upload': { ko: '🖼 이미지 올리기', en: '🖼 Upload image' },
  'board.slidesPh': { ko: '구글 슬라이드 주소 붙여넣기', en: 'Paste Google Slides URL' },
  'board.go': { ko: '확인', en: 'Go' },
  'board.pending': { ko: '📊 선생님 승인을 기다리는 중', en: '📊 Waiting for teacher approval' },
  'board.removed': { ko: '⚠️ 검토 후 삭제됨', en: '⚠️ Removed by moderation' },
  'board.by': { ko: '{name} 올림', en: 'by {name}' },
  'board.errImage': { ko: '이미지 파일만 올릴 수 있어요.', en: 'Image files only.' },
  'board.errSize': { ko: '최대 8MB까지 올릴 수 있어요.', en: 'Max 8MB.' },
  'board.errSlides': { ko: '구글 슬라이드 공유 링크(docs.google.com/presentation/...)를 붙여넣으세요.', en: 'Paste a Google Slides share link (docs.google.com/presentation/...).' },
  'board.welcome1': { ko: '🌐 글로벌 영어 교실', en: '🌐 GLOBAL ENGLISH CLASSROOM' },
  'board.welcome2': { ko: '한국 · 말레이시아 · 대만 · 태국', en: 'Korea · Malaysia · Taiwan · Thailand' },

  // match mode
  'wait.title': { ko: '짝꿍을 찾고 있어요…', en: 'Looking for your partner…' },
  'wait.kr': { ko: 'AI가 해외 친구를 찾고 있어요.', en: 'The AI is finding a friend from overseas for you.' },
  'wait.intl': { ko: 'AI가 한국 친구를 찾고 있어요.', en: 'The AI is finding a Korean friend for you.' },
  'wait.topic': { ko: '주제: {topic}', en: 'Topic: {topic}' },
  'wait.cancel': { ko: '취소하고 돌아가기', en: 'Cancel and go back' },
  'wait.note': { ko: '짝꿍이 준비되면 카메라와 마이크가 자동으로 켜져요. 둘만 서로 보고 들을 수 있어요.', en: 'Camera and mic turn on automatically when your partner is ready. Only the two of you see and hear each other.' },
  'pair.title': { ko: '🤝 1:1 영어 대화방', en: '🤝 1:1 English Room' },
  'pair.new': { ko: '🔄 새 짝꿍', en: '🔄 New partner' },
  'pair.leave': { ko: '나가기', en: 'Leave' },
  'pair.connecting': { ko: '카메라 연결 중…', en: 'Connecting your camera…' },
  'pair.ready': { ko: '준비 중…', en: 'Getting ready…' },
  'pair.waitPartner': { ko: '짝꿍이 연결되기를 기다리는 중…', en: 'Waiting for your partner to connect…' },
  'pair.tapAudio': { ko: '🔊 눌러서 짝꿍 소리 듣기', en: '🔊 Tap to hear your partner' },
  'pair.shareStop': { ko: '🛑 공유 중지', en: '🛑 Stop sharing' },
  'pair.share': { ko: '🖥 내 화면 공유', en: '🖥 Share my screen' },

  // camera check
  'check.start': { ko: '카메라·마이크 확인하기', en: 'Check camera & mic' },
  'check.why': { ko: '미리 확인해 두세요. 나만 보여요.', en: 'Try it now. Only you can see this.' },
  'check.failed': { ko: '카메라나 마이크를 켤 수 없어요. 브라우저 주소창에서 허용해 주세요.', en: "We can't open your camera or mic. Allow them in the address bar." },
  'check.say': { ko: '“Hello!” 하고 말해 보세요', en: 'Say “Hello!”' },
  'check.good': { ko: '잘 보이고 잘 들려요!', en: 'You look and sound great!' },
  'check.stop': { ko: '카메라 끄기', en: 'Turn off' },

  // class mode
  'class.partnerIs': { ko: '나의 짝은', en: 'Your partner is' },
  'class.joinAt': { ko: '학생은 이 코드로 들어와요', en: 'Students join with this code' },
  'class.phase.lobby': { ko: '모이기', en: 'Gather' },
  'class.phase.pairs': { ko: '1:1 대화', en: '1:1 talk' },
  'class.phase.present': { ko: '무대 발표', en: 'Show time' },
  'class.found': { ko: '선생님과 함께하는 수업을 찾았어요 ✓', en: 'Teacher-led class found ✓' },
  'class.note': { ko: '카메라와 마이크는 테이블에 앉거나 짝과 대화할 때, 발표할 때만 켜져요.', en: 'Your camera and mic turn on only at your table, with your partner or on stage.' },
  'class.join': { ko: '수업 들어가기', en: 'Join the class' },
  'class.country.KR': { ko: '한국', en: 'Korea' },
  'class.country.INTL': { ko: '해외', en: 'Overseas' },
  'class.me': { ko: '나', en: 'me' },
  'class.teacher': { ko: '선생님', en: 'Teacher' },
  'lounge.title': { ko: '대기실', en: 'Waiting room' },
  'lounge.hello': { ko: '어서 와요, {name}!', en: 'Welcome, {name}!' },
  'lounge.sub': { ko: '선생님이 수업을 시작하면 저절로 들어가요.', en: 'You go in by yourself when your teacher starts the class.' },
  'lounge.count': { ko: '{n}명', en: '{n} here' },
  'lounge.nobody': { ko: '아직 아무도 없어요', en: 'Nobody yet' },
  'lounge.todo': { ko: '기다리는 동안 해 봐요', en: 'While you wait' },
  'lounge.check': { ko: '카메라와 마이크', en: 'Camera and mic' },
  'lounge.deck': { ko: '내 발표자료', en: 'My slides' },
  'lounge.deckSub': { ko: '발표할 사람만 올려요.', en: 'Only if you will present.' },
  'lounge.say': { ko: '인사말 연습', en: 'Practise a greeting in Korean' },
  'lounge.nextSay': { ko: '다음 인사말', en: 'Next greeting' },
  'lounge.done': { ko: '준비됨', en: 'Ready' },
  'lounge.t.title': { ko: '대기실에 {n}명 왔어요', en: '{n} in the waiting room' },
  'lounge.t.sub': { ko: '아직 학생들에게 선생님이 보이거나 들리지 않아요.', en: "Pupils can't see or hear you yet." },
  'lounge.t.open': { ko: '수업 시작하고 모두 모이기', en: 'Start class and gather everyone' },
  'class.phase.show': { ko: '짝 발표', en: 'Pair talks' },
  'ai.step.show': { ko: '짝 발표', en: 'Pair talks' },
  'tc.tabShow': { ko: '발표', en: 'Talks' },
  'tc.sub.show': { ko: '짝에게 발표하고, 중간에 두 번 질문해요', en: 'Present to a partner, with two question stops' },
  'show.wait': { ko: '발표를 준비하고 있어요…', en: 'Getting your talk ready…' },
  'show.whose': { ko: '{name}의 발표', en: '{name}\'s talk' },
  'show.asking': { ko: '{name}의 질문 시간', en: '{name}\'s question' },
  'show.you': { ko: '내가 발표할 차례예요!', en: 'Your turn to present!' },
  'show.youAgain': { ko: '이어서 발표해요', en: 'Go on with your talk' },
  'show.toAsk': { ko: '질문 받기', en: 'Take a question' },
  'show.listen': { ko: '{name}의 발표를 들어 봐요', en: 'Listen to {name}\'s talk' },
  'show.soonYou': { ko: '곧 내가 질문할 차례예요. 궁금한 걸 하나 생각해 두세요.', en: 'You ask next. Think of one thing you want to know.' },
  'show.soon': { ko: '발표가 멈추면 친구가 질문해요.', en: 'Your friend asks when the talk stops.' },
  'show.choose': { ko: '질문할 시간이에요! 어떻게 할까요?', en: 'Time to ask! How do you want to do it?' },
  'show.own': { ko: '내가 직접 질문할래요', en: 'I will ask my own question' },
  'show.read': { ko: '준비된 질문 읽을래요', en: 'I will read a question' },
  'show.ownNow': { ko: '내 말로 질문해 봐요!', en: 'Ask in your own words!' },
  'show.begin': { ko: '이렇게 시작할 수 있어요', en: 'You can start like this' },
  'show.helpMe': { ko: '준비된 질문 보기', en: 'Show me one' },
  'show.asked': { ko: '질문 끝났어요', en: 'Done' },
  'show.readNow': { ko: '소리 내어 읽어 봐요', en: 'Read it out loud' },
  'show.other': { ko: '다른 질문', en: 'Another one' },
  'show.answer': { ko: '{name}의 질문에 대답해요', en: 'Answer {name}\'s question' },
  'show.answerSay': { ko: '이렇게 대답할 수 있어요', en: 'You can answer like this' },
  'show.answered': { ko: '대답 끝났어요', en: 'I have answered' },
  'show.done': { ko: '발표 끝! 수고했어요', en: 'All done. Well done!' },
  'show.giveSticker': { ko: '친구에게 스티커를 주세요.', en: 'Give your friend some stickers.' },
  'show.toFriend': { ko: '{name}에게', en: 'To {name}' },
  'show.st': { ko: '스티커 주는 중', en: 'Giving stickers' },
  'show.st.clear': { ko: '잘 들렸어요', en: 'I heard you well' },
  'show.st.fun': { ko: '재미있었어요', en: 'It was fun' },
  'show.st.new': { ko: '새로 알았어요', en: 'I learned something' },
  'show.progress': { ko: '발표 {total}단계 중 {n}단계', en: 'Step {n} of {total}' },
  'show.report': { ko: '선생님의 한마디', en: 'From your teacher' },
  'sh.start': { ko: '짝 정하고 발표 시작', en: 'Match and start talks' },
  'sh.readyN': { ko: '질문 준비된 학생 {n} / {total}명. 없으면 기본 질문이 나와요.', en: 'Questions ready for {n} of {total}. Others get basic questions.' },
  'sh.asks': { ko: '발표 질문', en: 'Questions for the talks' },
  'sh.asksSub': { ko: '학생이 자료를 올리면 AI가 알아서 질문을 만들어요. 바꾸고 싶을 때만 눌러 보세요.', en: 'When a pupil adds slides, the AI writes questions by itself. Open one only to change it.' },
  'sh.noDecks': { ko: '아직 올라온 발표자료가 없어요.', en: 'No slides yet.' },
  'sh.without': { ko: '자료가 없는 학생 {n}명은 기본 질문을 써요.', en: '{n} without slides will use basic questions.' },
  'sh.s.check': { ko: '자료 확인', en: 'Check slides' },
  'sh.unchecked': { ko: '자료를 확인할 학생 {n}명', en: '{n} pupils have slides to check' },
  'sh.s.todo': { ko: 'AI 준비 중', en: 'AI at work' },
  'sh.s.ready': { ko: '준비됨', en: 'Ready' },
  'sh.s.basic': { ko: '기본 질문', en: 'Basic questions' },
  'sh.safeOk': { ko: '이 자료 써도 돼요', en: 'These slides are fine' },
  'sh.autoReady': { ko: '질문이 준비됐어요. 그대로 두어도 돼요.', en: 'The questions are ready. You can leave them as they are.' },
  'sh.autoWait': { ko: 'AI가 자료를 읽고 있어요. 기다리면 저절로 준비돼요.', en: 'The AI is reading the slides. This finishes by itself.' },
  'sh.autoFailed': { ko: 'AI가 질문을 만들지 못했어요. 그대로 두면 기본 질문이 나와요.', en: 'The AI could not write questions. Basic questions will be used.' },
  'sh.sendAll': { ko: '모두 보내기 ({n}명)', en: 'Send to all ({n})' },
  'deck.ai.reading': { ko: 'AI가 자료를 읽고 짝이 할 질문을 만들고 있어요. 창을 닫아도 돼요.', en: 'The AI is reading your slides and writing questions for your partner. You can close this.' },
  'deck.ai.ready': { ko: '짝이 할 질문도 준비됐어요!', en: 'Questions for your partner are ready too!' },
  'deck.ai.basic': { ko: '이번에는 기본 질문으로 발표해요.', en: 'Your partner will use basic questions this time.' },
  'deck.ai.demo': { ko: '체험판이라 AI가 연결되어 있지 않아요. 실제 수업에서는 여기서 AI가 저절로 질문을 만들어요.', en: 'No AI in this demo. In a real class the AI writes questions here by itself.' },
  'sh.asksOf': { ko: '{name} 발표 질문', en: 'Questions for {name}\'s talk' },
  'sh.safe': { ko: '자동 검사를 통과하지 않은 자료예요. 이름, 얼굴, 학교 이름, 연락처가 없으면 써도 좋다고 눌러 주세요.', en: 'These slides have not passed the automatic check. Allow them if they show no names, faces, school names or contact details.' },
  'sh.analyze': { ko: 'AI로 지금 만들기', en: 'Write with AI now' },
  'sh.again': { ko: 'AI로 다시 만들기', en: 'Write again with AI' },
  'sh.analyzing': { ko: '분석하는 중…', en: 'Analysing…' },
  'sh.takes': { ko: '자료를 읽고 질문을 만들고 있어요.', en: 'Reading the slides and writing questions.' },
  'sh.byHand': { ko: 'AI 없이 직접 쓰기', en: 'Write without AI' },
  'sh.q1': { ko: '첫 번째 질문', en: 'First question' },
  'sh.q2': { ko: '두 번째 질문', en: 'Second question' },
  'sh.q3': { ko: '예비 질문 (“다른 질문”을 누르면)', en: 'Spare question (for “Another one”)' },
  'sh.fq': { ko: '질문 {n}', en: 'Question {n}' },
  'sh.fko': { ko: '질문 {n} 한국어 뜻', en: 'Korean meaning of question {n}' },
  'sh.fkoPh': { ko: '한국어 뜻', en: 'Korean meaning' },
  'sh.fbegin': { ko: '직접 질문할 때 첫마디', en: 'First words, for asking on their own' },
  'sh.fanswer': { ko: '대답 첫마디', en: 'How an answer can start' },
  'sh.approve': { ko: '저장하기', en: 'Save' },
  'sh.approveNext': { ko: '저장하고 다음 학생', en: 'Save, next pupil' },
  'sh.checkTitle': { ko: '이 방 살펴보기', en: 'Notes on this pair' },
  'sh.c.voice': { ko: '목소리', en: 'Voice' },
  'sh.c.content': { ko: '내용', en: 'Content' },
  'sh.c.attitude': { ko: '태도', en: 'Attitude' },
  'sh.v1': { ko: '연습', en: 'Practise' },
  'sh.v2': { ko: '좋음', en: 'Good' },
  'sh.v3': { ko: '최고', en: 'Great' },
  'sh.reports': { ko: '총평', en: 'Feedback' },
  'sh.reportsSub': { ko: '발표가 끝나면 기록을 보고 한마디를 보내요.', en: 'After the talks, look at the records and send a few words.' },
  'sh.openReports': { ko: '기록 보고 총평 쓰기', en: 'See records and write' },
  'sh.noRows': { ko: '아직 짝 발표 기록이 없어요.', en: 'No pair talks yet.' },
  'sh.write': { ko: '빈칸 AI로 채우기', en: 'Fill the gaps with AI' },
  'sh.writing': { ko: '쓰는 중…', en: 'Writing…' },
  'sh.reload': { ko: '기록 새로 고침', en: 'Reload' },
  'sh.limits': { ko: 'AI는 말을 듣지 않고 횟수와 체크만 봐요. 이름은 보내지 않아요.', en: 'The AI hears nothing. It sees counts and your checks, never names.' },
  'sh.someBasic': { ko: '일부는 AI 대신 기본 문장으로 채웠어요.', en: 'Some were filled with basic sentences instead of AI.' },
  'sh.said': { ko: '말한 시간 {t}', en: 'Spoke {t}' },
  'sh.askedN': { ko: '직접 질문 {own} · 읽은 질문 {read}', en: 'Own questions {own} · read {read}' },
  'sh.textOf': { ko: '{name} 총평', en: 'Feedback for {name}' },
  'sh.textPh': { ko: '여기에 쓰면 학생에게 보낼 수 있어요.', en: 'Write here, then send it to the pupil.' },
  'sh.send': { ko: '학생에게 보내기', en: 'Send to pupil' },
  'sh.sent': { ko: '보냈어요', en: 'Sent' },
  'sh.size': { ko: '몇 명씩 할까요?', en: 'Group size' },
  'sh.size1': { ko: '둘이 서로 발표해요', en: 'Two pupils, one to one' },
  'sh.size2': { ko: '같은 나라 둘이 한 팀으로 발표해요', en: 'Two from one country present as a team' },
  'sh.startTeam': { ko: '팀 정하고 발표 시작', en: 'Make teams and start' },
  'sh.need4': { ko: '2:2 발표는 4명부터 할 수 있어요.', en: 'Teams need at least 4 pupils.' },
  'show.mate': { ko: '우리 팀 {name}의 발표 차례예요', en: '{name} is presenting for your team' },
  'show.mateNext': { ko: '질문이 끝나면 내가 이어서 발표해요.', en: 'After the question, you go on.' },
  'show.mateDone': { ko: '곧 질문이 와요. 둘이 함께 대답해요.', en: 'A question comes next. Answer together.' },
  'show.answerTeam': { ko: '{name}의 질문에 둘이 함께 대답해요', en: 'Answer {name}\'s question together' },
  'show.helpAsk': { ko: '같은 팀이 막히면 도와주세요.', en: 'Help your teammate if they get stuck.' },
  'class.lobbyTitle': { ko: '곧 시작해요!', en: 'We start soon!' },
  'class.lobbySub': { ko: '선생님이 짝을 정해 주면 화면이 저절로 바뀌어요.', en: 'Your teacher will match you. The screen changes by itself.' },
  'class.roundDone': { ko: '{n}번째 대화 끝! 잘했어요', en: 'Talk {n} is done. Great job!' },
  'class.lateTitle': { ko: '친구들은 대화 중이에요', en: 'Your classmates are talking' },
  'class.lateSub': { ko: '잠깐 기다리면 선생님이 짝을 찾아 줘요.', en: 'Hold on. Your teacher will find you a partner.' },
  'class.inClass': { ko: '함께하는 친구 {n}명', en: '{n} students here' },
  'class.first': { ko: '{name} 먼저!', en: '{name} goes first!' },
  'class.youFirst': { ko: '내가 먼저 말해요!', en: 'You go first!' },
  'class.thenAsk': { ko: '다 말하면 “How about you?”라고 물어보세요.', en: 'Then ask, “How about you?”' },
  'class.sayIt': { ko: '이렇게 말해요', en: 'Say it like this' },
  'class.question': { ko: '질문 {n} / {total}', en: 'Question {n} of {total}' },
  'class.next': { ko: '다음 질문까지 {t}', en: 'Next question in {t}' },
  'class.last': { ko: '마지막 질문', en: 'Last question' },
  'class.timeLeft': { ko: '남은 시간', en: 'Time left' },
  'class.callTeacher': { ko: '선생님 부르기', en: 'Call teacher' },
  'class.called': { ko: '선생님을 불렀어요', en: 'Teacher called' },
  'class.hand': { ko: '손 들기', en: 'Raise hand' },
  'class.handDown': { ko: '손 내리기', en: 'Lower hand' },
  'class.saver': { ko: '느린 인터넷', en: 'Slow internet' },
  'class.saverOn': { ko: '소리만 받는 중', en: 'Sound only' },
  'class.posterWait': { ko: '그림을 확인하고 있어요', en: 'Checking your picture' },
  'class.posterNo': { ko: '이 그림은 쓸 수 없어요', en: 'This picture cannot be used' },
  'class.uploading': { ko: '올리는 중…', en: 'Uploading…' },
  'class.mic': { ko: '마이크', en: 'Mic' },
  'class.cam': { ko: '카메라', en: 'Camera' },
  'class.onStage': { ko: '지금 무대에 있어요. 모두가 보고 있어요!', en: 'You are on stage. Everyone can see you!' },
  'class.nextUp': { ko: '다음 발표자를 기다리고 있어요', en: 'Waiting for the next presenter' },
  'class.wantStage': { ko: '발표하고 싶으면 손을 들어요.', en: 'Raise your hand if you want to present.' },
  'class.weak': { ko: '인터넷이 느려서 소리만 이어 가고 있어요.', en: 'Slow connection: keeping the sound only.' },
  'class.weakBack': { ko: '얼굴 다시 보기', en: 'Show faces again' },
  'class.offline': { ko: '인터넷이 끊겼어요. 다시 연결하고 있어요…', en: 'Connection lost. Reconnecting…' },
  'class.away': { ko: '자리 비움', en: 'Away' },
  'class.closedTitle': { ko: '수업이 끝났어요', en: 'Class is over' },
  'class.closedSub': { ko: '오늘도 멋졌어요. 다음에 또 만나요!', en: 'You did great today. See you next time!' },
  'class.goHome': { ko: '처음으로', en: 'Back to start' },
  'class.t.lobbySub': { ko: '주제와 시간을 고르고 대화를 시작하세요.', en: 'Pick a topic and a time, then start the talk.' },
  'class.t.topic': { ko: '대화 주제', en: 'Topic' },
  'class.t.minutes': { ko: '대화 시간', en: 'Talk time' },
  'class.t.min': { ko: '{n}분', en: '{n} min' },
  'class.t.start': { ko: '짝 정하고 대화 시작', en: 'Match and start talking' },
  'class.t.startNext': { ko: '새 짝으로 {n}번째 대화 시작', en: 'New partners, start talk {n}' },
  'class.t.need2': { ko: '학생이 2명 이상 들어오면 시작할 수 있어요.', en: 'You need at least 2 students to start.' },
  'class.t.extend': { ko: '1분 더', en: '+1 min' },
  'class.t.stop': { ko: '대화 마치기', en: 'End talk' },
  'class.t.toStage': { ko: '발표 시간으로', en: 'Go to show time' },
  'class.t.toLobby': { ko: '모이기로 돌아가기', en: 'Back to gather' },
  'class.t.repair': { ko: '짝 없는 학생 {n}명 연결', en: 'Match {n} without a partner' },
  'class.t.rooms': { ko: '대화방 {n}개', en: '{n} talk rooms' },
  'class.t.visit': { ko: '들어가 보기', en: 'Visit' },
  'class.t.leaveRoom': { ko: '방 목록으로', en: 'Back to rooms' },
  'class.t.needsHelp': { ko: '도움 요청', en: 'Needs help' },
  'class.t.pick': { ko: '발표할 학생을 누르세요 (최대 4명)', en: 'Tap who presents (up to 4)' },
  'class.t.clearStage': { ko: '무대 비우기', en: 'Clear stage' },
  'class.t.notice': { ko: '모두에게 보낼 한마디', en: 'Message to everyone' },
  'class.t.send': { ko: '보내기', en: 'Send' },
  'class.t.clear': { ko: '지우기', en: 'Clear' },
  'class.t.roster': { ko: '출석 {n}명 · 한국 {kr} · 해외 {intl}', en: '{n} here · Korea {kr} · Overseas {intl}' },
  'class.t.run': { ko: '수업 진행하기', en: 'Run class' },

  // presentation
  'deck.title': { ko: '내 발표자료', en: 'My slides' },
  'deck.private': { ko: '이름, 얼굴, 학교 이름, 연락처는 넣지 마세요. 자료는 AI도 읽어요.', en: 'No names, faces, school names or contact details, please. An AI reads the slides too.' },
  'deck.how': { ko: '사진이나 PDF를 올리세요. 최대 10장이에요. PPT는 PDF로 저장해서 올려요.', en: 'Add pictures or a PDF, up to 10 pages. Save a PowerPoint as PDF first.' },
  'deck.note': { ko: '발표할 때 화살표를 누르면 모두의 화면이 함께 넘어가요.', en: 'When you present, your arrows turn the page for everyone.' },
  'deck.add': { ko: '사진 · PDF 올리기', en: 'Add pictures or PDF' },
  'deck.button': { ko: '발표자료', en: 'My slides' },
  'deck.remove': { ko: '{n}번 장 빼기', en: 'Remove page {n}' },
  'deck.page': { ko: '발표자료 {n} / {total}', en: 'Slide {n} of {total}' },
  'deck.prev': { ko: '이전 장', en: 'Previous page' },
  'deck.next': { ko: '다음 장', en: 'Next page' },
  'deck.big': { ko: '발표자료 크게 보기', en: 'Make slides bigger' },
  'deck.small': { ko: '친구들도 함께 보기', en: 'Show classmates too' },
  'deck.errType': { ko: '사진이나 PDF만 올릴 수 있어요.', en: 'Only pictures or PDF files work.' },
  'deck.errUpload': { ko: '올리지 못했어요. 다시 해 보세요.', en: "That didn't upload. Please try again." },
  'deck.approve': { ko: '{name} 발표자료 {n}장 승인', en: "Approve {n} of {name}'s slides" },

  'deck.stepPdf': { ko: 'PDF를 한 장씩 그림으로 바꾸는 중 ({n}/{total})', en: 'Turning the PDF into pages ({n}/{total})' },
  'deck.stepUpload': { ko: '올리는 중 ({n}/{total})', en: 'Uploading ({n}/{total})' },
  'deck.stepCheck': { ko: '안전한 그림인지 확인하는 중 ({n}장 남음)', en: 'Checking that pages are safe ({n} left)' },
  'deck.wait': { ko: '확인 중', en: 'Checking' },
  'deck.no': { ko: '쓸 수 없음', en: "Can't use" },
  'deck.ready': { ko: '발표 준비 끝! {n}장이 순서대로 나와요.', en: 'Ready to present! {n} pages, in this order.' },
  'deck.refused': { ko: '쓸 수 없는 그림이 {n}장 있어요. 빼고 다른 그림을 올려 주세요.', en: "{n} pages can't be used. Remove them and add others." },
  'deck.preview': { ko: '{n}번 장 미리보기', en: 'Preview of page {n}' },
  'deck.seePrev': { ko: '앞 장 보기', en: 'See previous' },
  'deck.seeNext': { ko: '뒷장 보기', en: 'See next' },
  'deck.seen': { ko: '친구들 화면에 이렇게 크게 나와요.', en: 'Your classmates see it this big.' },
  'deck.go1': { ko: '사진이나 PDF를 골라요.', en: 'Pick pictures or a PDF.' },
  'deck.go2': { ko: 'PDF는 한 장씩 저절로 나뉘어요.', en: 'A PDF is split into pages for you.' },
  'deck.go3': { ko: '발표할 때 화살표로 넘겨요.', en: 'Turn pages with the arrows when you present.' },

  // AI help while talking
  'help.hint': { ko: '힌트', en: 'Hint' },
  'help.voice': { ko: '통역 20초', en: 'Interpret 20s' },
  'help.left': { ko: '{n}번', en: '×{n}' },
  'help.connecting': { ko: '통역 연결 중…', en: 'Connecting…' },
  'help.try': { ko: 'AI 힌트: 이렇게 말해 봐요', en: 'AI hint: try saying' },
  'help.thinking': { ko: 'AI가 힌트를 쓰는 중…', en: 'AI is writing a hint…' },
  'help.used': { ko: '이번 활동에서 쓸 수 있는 도움을 다 썼어요.', en: 'You have used all the help for this activity.' },
  'help.off': { ko: '선생님이 이 도움을 꺼 두었어요.', en: 'Your teacher has turned this help off.' },
  'help.fail': { ko: '지금은 연결이 안 돼요. 천천히 한 번 더 말해 봐요.', en: "That isn't working now. Try saying it once more, slowly." },
  'voice.on': { ko: '통역 중! 편한 말로 하세요', en: 'Interpreting! Speak your own language' },
  'voice.over': { ko: '통역이 끝났어요', en: 'Interpreting is over' },
  'voice.says': { ko: '{name}의 말', en: '{name} says' },
  'voice.me': { ko: '내 말은 친구에게 이렇게 들려요', en: 'Your friend hears you like this' },
  'voice.repeat': { ko: '이 문장을 직접 따라 말해 봐요!', en: 'Now try saying it yourself!' },
  'voice.muted': { ko: '마이크가 꺼져 있어요. 켜고 말하세요.', en: 'Your mic is off. Turn it on to speak.' },
  'voice.note': { ko: '통역하는 동안에만 두 사람의 목소리가 AI로 전달돼요.', en: 'Your voices go to the AI only while it is interpreting.' },

  // teacher
  'tc.tabRun': { ko: '진행', en: 'Run' },
  'tc.tabPupils': { ko: '학생', en: 'Pupils' },
  'tc.tabAi': { ko: 'AI', en: 'AI' },
  'tc.aiHelp': { ko: '막힌 짝에게 AI 도움', en: 'AI help for stuck pairs' },
  'tc.aiHint': { ko: '힌트', en: 'Hints' },
  'tc.aiHintSub': { ko: '학생에게 AI 문장을 보여 줘요. 20초 조용하면 저절로, 활동마다 {n}번', en: 'Shows pupils AI sentences. After 20s of silence, {n} per activity' },
  'tc.aiVoice': { ko: '20초 통역', en: '20s interpreter' },
  'tc.aiVoiceSub': { ko: '학생이 누를 때만, 활동마다 {n}번', en: 'Only when pupils ask, {n} per activity' },
  'tc.sum': { ko: '도움 요청 {help} · 조용한 방 {quiet} · 통역 중 {voice}', en: '{help} need help · {quiet} quiet · {voice} interpreting' },
  'tc.room': { ko: '{n}번 방', en: 'Room {n}' },
  'tc.ok': { ko: '대화 중', en: 'Talking' },
  'tc.voice': { ko: '통역 중', en: 'Interpreting' },
  'tc.usedHints': { ko: '힌트 {h}/{hm}', en: 'Hints {h}/{hm}' },
  'tc.sumHints': { ko: '도움 요청 {help} · 조용한 방 {quiet}', en: '{help} need help · {quiet} quiet' },
  'tc.used': { ko: '힌트 {h}/{hm} · 통역 {v}/{vm}', en: 'Hints {h}/{hm} · Interpreter {v}/{vm}' },
  'tc.away': { ko: '자리 없음', en: 'No room yet' },
  'tc.here': { ko: '함께 듣는 중', en: 'With the class' },
  'tc.stage': { ko: '발표 중', en: 'On stage' },
  'tc.pages': { ko: '자료 {n}장', en: '{n} pages' },
  'tc.noPages': { ko: '자료 없음', en: 'No slides' },
  'tc.waiting': { ko: '검수 대기 {n}장', en: '{n} waiting for approval' },
  'tc.sub.pairs': { ko: '짝을 정해 둘씩 대화', en: 'Matched, two by two' },
  'tc.sub.zones': { ko: '그림을 골라 앉아 대화', en: 'Pick a picture and talk' },
  'tc.code': { ko: '학생 입장 코드', en: 'Class code for pupils' },
  'tc.copy': { ko: '초대 문구 복사', en: 'Copy invitation' },
  'tc.copied': { ko: '복사했어요', en: 'Copied' },
  'tc.nobody': { ko: '아직 들어온 학생이 없어요.', en: 'No pupils yet.' },

  // picture tables
  'class.phase.zones': { ko: '그림 테이블', en: 'Picture tables' },
  'zone.title': { ko: '마음에 드는 그림에 앉아요!', en: 'Pick a picture and sit down!' },
  'zone.sub': { ko: '앉으면 그림이 커지고, 그 자리 친구하고만 이야기해요.', en: 'The picture opens, and you talk only with friends at that table.' },
  'zone.locked': { ko: '선생님이 자리를 정했어요. 지금은 옮길 수 없어요.', en: 'Your teacher locked the seats for now.' },
  'zone.table': { ko: '{n}번 테이블', en: 'Table {n}' },
  'zone.full': { ko: '꽉 찼어요', en: 'Full' },
  'zone.sit': { ko: '앉기', en: 'Sit here' },
  'zone.standing': { ko: '자리를 고르는 친구 {n}명', en: '{n} choosing a table' },
  'zone.leave': { ko: '다른 그림 보기', en: 'Other pictures' },
  'zone.alone': { ko: '친구를 기다리는 중! 먼저 그림을 살펴봐요.', en: 'Waiting for a friend. Look at the picture first.' },
  'zone.errFull': { ko: '방금 꽉 찼어요. 다른 그림을 골라요.', en: 'That table just filled up. Pick another one.' },
  'zone.errMove': { ko: '자리를 옮기지 못했어요. 다시 눌러 주세요.', en: "Couldn't move. Please tap again." },
  'zone.private': { ko: '이 테이블만 보고 들어요', en: 'Only this table can see and hear' },
  'zone.t.activity': { ko: '활동 고르기', en: 'Activity' },
  'zone.t.pairs': { ko: '1:1 짝 대화', en: '1:1 talk' },
  'zone.t.pictures': { ko: '테이블에 놓을 그림', en: 'Pictures on the tables' },
  'zone.t.add': { ko: '그림 추가', en: 'Add picture' },
  'zone.t.remove': { ko: '{title} 빼기', en: 'Remove {title}' },
  'zone.t.adding': { ko: 'AI가 질문을 만드는 중…', en: 'AI is writing questions…' },
  'zone.t.noAi': { ko: '그림은 올렸지만 AI 질문을 못 만들어 기본 질문을 써요.', en: 'Picture added. AI questions failed, so basic ones are used.' },
  'zone.t.reset': { ko: '기본 그림으로', en: 'Use built-in pictures' },
  'zone.t.cap': { ko: '테이블 인원', en: 'Seats per table' },
  'zone.t.people': { ko: '{n}명', en: '{n}' },
  'zone.t.start': { ko: '그림 테이블 열기', en: 'Open picture tables' },
  'zone.t.auto': { ko: '모두 자동으로 앉히기', en: 'Seat everyone for me' },
  'zone.t.lock': { ko: '자리 고정', en: 'Lock seats' },
  'zone.t.unlock': { ko: '자리 이동 허용', en: 'Let them move' },
  'zone.t.repair': { ko: '혼자인 학생 {n}명 연결', en: 'Seat {n} without a partner' },
  'zone.t.stop': { ko: '활동 마치기', en: 'End activity' },
  'class.t.quiet': { ko: '1분째 조용해요', en: 'Quiet for a minute' },

  // AI assistant (teacher only)
  'ai.title': { ko: 'AI 수업 도우미', en: 'AI class assistant' },
  'ai.ph': { ko: '예: 공룡으로 40분', en: 'e.g. 40 min, dinosaurs' },
  'ai.ask': { ko: '물어보기', en: 'Ask' },
  'ai.thinking': { ko: '생각하는 중…', en: 'Thinking…' },
  'ai.chipPlan': { ko: '40분 수업 짜 줘', en: 'Plan 40 minutes' },
  'ai.chipStatus': { ko: '지금 도움이 필요한 방은?', en: 'Who needs help now?' },
  'ai.basic': { ko: 'AI 없이 기본 수업안', en: 'Basic plan without AI' },
  'ai.run': { ko: '실행', en: 'Run' },
  'ai.start': { ko: '첫 단계부터 시작', en: 'Start with step 1' },
  'ai.next': { ko: '다음 단계로', en: 'Next step' },
  'ai.done': { ko: '수업안을 모두 마쳤어요.', en: 'The plan is finished.' },
  'ai.auto': { ko: '시간이 되면 자동으로 넘기고, 혼자 남은 학생도 연결', en: 'Move on when time is up and match pupils left alone' },
  'ai.clear': { ko: '수업안 지우기', en: 'Clear plan' },
  'ai.cards': { ko: '질문 카드 보기', en: 'See question cards' },
  'ai.failed': { ko: 'AI가 답하지 못했어요. 잠시 뒤 다시 해 보세요.', en: "The AI couldn't answer. Try again soon." },
  'ai.min': { ko: '{n}분', en: '{n} min' },
  'ai.step.lobby': { ko: '모이기', en: 'Gather' },
  'ai.step.zones': { ko: '그림 테이블', en: 'Picture tables' },
  'ai.step.present': { ko: '발표', en: 'Show time' },
  'ai.step.repair': { ko: '혼자인 학생 연결', en: 'Match pupils left alone' },
  'ai.step.extend': { ko: '1분 더 주기', en: 'Add one minute' },
  'ai.step.lock': { ko: '자리 고정', en: 'Lock seats' },
  'ai.step.unlock': { ko: '자리 이동 허용', en: 'Unlock seats' },

  // teacher
  'teacher.modeClass': { ko: '수업 진행', en: 'Led class' },
  'teacher.title': { ko: '선생님 화면', en: 'Teacher' },
  'teacher.passcode': { ko: '선생님 비밀번호', en: 'Teacher passcode' },
  'teacher.unlock': { ko: '열기', en: 'Unlock' },
  'teacher.new': { ko: '새 수업 만들기', en: 'New class' },
  'teacher.modeClassSub': { ko: '1:1 대화, 그림 테이블, 발표를 선생님이 진행', en: 'You lead 1:1 talks, picture tables and presentations' },
  'teacher.modeFreeSub': { ko: '캐릭터로 돌아다니는 자유 활동', en: 'Students walk around freely' },
  'teacher.modeMatchSub': { ko: 'AI가 짝을 찾아 대화를 도와요', en: 'AI finds partners and coaches them' },
  'teacher.shareCode': { ko: '학생에게 알려 줄 반 코드', en: 'Class code for students' },
  'teacher.sessions': { ko: '수업 목록', en: 'My classes' },
  'teacher.codePh': { ko: '반 코드 (비우면 자동)', en: 'Code (blank = automatic)' },
  'teacher.titlePh': { ko: '수업 이름 (선택)', en: 'Title (optional)' },
  'teacher.modeFree': { ko: '학교 맵', en: 'School map' },
  'teacher.modeMatch': { ko: 'AI 1:1 매칭', en: 'AI 1:1 match' },
  'teacher.create': { ko: '수업 만들기', en: 'Create class' },
  'teacher.errCode': { ko: '반 코드: 영문 대문자·숫자·- 3~16자', en: 'Code: 3–16 of A–Z 0–9 -' },
  'teacher.live': { ko: '진행 중', en: 'Open' },
  'teacher.closed': { ko: '닫힘', en: 'Closed' },
  'teacher.none': { ko: '아직 수업이 없어요. 새 수업을 만들어 보세요.', en: 'No classes yet. Create your first one.' },
  'teacher.closeSession': { ko: '수업 닫기', en: 'Close session' },
  'teacher.openSession': { ko: '수업 열기', en: 'Open session' },
  'teacher.copy': { ko: '학생 주소 복사', en: 'Copy student URL' },
  'teacher.copied': { ko: '복사됨 ✓', en: 'Copied ✓' },
  'teacher.queue': { ko: '학생이 올린 자료', en: 'Student uploads' },
  'teacher.approve': { ko: '승인', en: 'Approve' },
  'teacher.reject': { ko: '거절', en: 'Reject' },
  'teacher.noUploads': { ko: '아직 올린 자료가 없어요.', en: 'No uploads yet in this session.' },
  'teacher.st.pending': { ko: '확인 중', en: 'Waiting' },
  'teacher.st.approved': { ko: '승인됨', en: 'Approved' },
  'teacher.st.rejected': { ko: '거절됨', en: 'Rejected' },
  'teacher.empty': { ko: '비어 있음', en: 'empty' },
} as const;

export type StringKey = keyof typeof STRINGS;

interface Ctx {
  lang: Lang;
  setLang: (l: Lang) => void;
  /** Where the visitor is connecting from: Korean IP or not. */
  inKorea: boolean;
  t: (key: StringKey, vars?: Record<string, string | number>) => string;
}

const LangContext = createContext<Ctx | null>(null);
// Only a language the visitor picked by hand is stored, never the automatic one.
const KEY = 'gc.lang.choice';

function savedChoice(): Lang | null {
  try {
    const s = localStorage.getItem(KEY);
    return s === 'ko' || s === 'en' ? s : null;
  } catch {
    return null; // storage blocked
  }
}

/** First guess, shown until the IP lookup answers (and if it never does). */
function inKoreaByClock(): boolean {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone === 'Asia/Seoul';
  } catch {
    return false;
  }
}

/**
 * Country of the visitor's IP, from our own `country` function, so it works
 * on any host. Null = couldn't tell (demo without a backend, offline).
 */
async function countryByIp(): Promise<string | null> {
  const project = import.meta.env.VITE_FB_PROJECT_ID;
  if (!project) return null;
  const region = import.meta.env.VITE_FB_REGION ?? 'asia-southeast1';
  const url =
    import.meta.env.VITE_FB_EMULATOR === '1'
      ? `http://127.0.0.1:5001/${project}/${region}/country`
      : `https://${region}-${project}.cloudfunctions.net/country`;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(6000) });
    const code = ((await res.json()) as { country?: unknown }).country;
    return code === 'KR' || code === 'OTHER' ? code : null;
  } catch {
    return null;
  }
}

export function LangProvider({ children }: { children: ReactNode }) {
  const [inKorea, setInKorea] = useState(inKoreaByClock);
  const [choice, setChoice] = useState<Lang | null>(savedChoice);
  // Korean IP → Korean, anywhere else → English, unless they pressed 한|EN.
  const lang: Lang = choice ?? (inKorea ? 'ko' : 'en');

  useEffect(() => {
    void countryByIp().then((c) => c && setInKorea(c === 'KR'));
  }, []);
  useEffect(() => {
    document.documentElement.lang = lang;
    document.title = STRINGS['app.title'][lang];
  }, [lang]);

  function setLang(l: Lang) {
    setChoice(l);
    try {
      localStorage.setItem(KEY, l);
    } catch {
      /* storage blocked */
    }
  }
  const t = (key: StringKey, vars?: Record<string, string | number>) => {
    let s: string = STRINGS[key]?.[lang] ?? key;
    if (vars) for (const [k, v] of Object.entries(vars)) s = s.replace(`{${k}}`, String(v));
    return s;
  };
  return <LangContext.Provider value={{ lang, setLang, inKorea, t }}>{children}</LangContext.Provider>;
}

export function useI18n(): Ctx {
  const c = useContext(LangContext);
  if (!c) throw new Error('useI18n outside LangProvider');
  return c;
}

/** 🇰🇷 / 🇺🇸 pill that flips the whole UI. */
export function LangToggle({ className = '' }: { className?: string }) {
  const { lang, setLang } = useI18n();
  return (
    <button
      type="button"
      data-ui
      onClick={() => setLang(lang === 'ko' ? 'en' : 'ko')}
      className={`inline-flex items-center gap-1 rounded-full bg-white/95 text-slate-700 shadow-lg px-3 py-1.5 text-xs font-bold hover:bg-white transition ${className}`}
      title="한국어 / English"
    >
      <span className={lang === 'ko' ? 'opacity-100' : 'opacity-40'}>한</span>
      <span className="opacity-30">|</span>
      <span className={lang === 'en' ? 'opacity-100' : 'opacity-40'}>EN</span>
    </button>
  );
}
