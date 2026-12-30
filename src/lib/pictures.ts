import type { Picture } from './classMode';

/** Drawings that ship with the app, so picture tables work before any upload. */
const svg = (body: string) =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 500">${body}</svg>`)}`;

const child = (x: number, y: number, shirt: string, hair: string, skin = '#f2c79c') =>
  `<g transform="translate(${x} ${y})"><path d="M-26 92h18V60h16v32h18V30h-52z" fill="#3a4a63"/><rect x="-32" y="0" width="64" height="56" rx="16" fill="${shirt}"/><circle cy="-28" r="32" fill="${skin}"/><path d="M-34-26a34 34 0 0 1 68 0q-34-22-68 0z" fill="${hair}"/><circle cx="-11" cy="-22" r="4" fill="#21302b"/><circle cx="11" cy="-22" r="4" fill="#21302b"/><path d="M-9-10q9 9 18 0" stroke="#21302b" stroke-width="3" fill="none" stroke-linecap="round"/></g>`;
const tree = (x: number, y: number) =>
  `<g transform="translate(${x} ${y})"><rect x="-12" y="0" width="24" height="90" fill="#8a5a32"/><circle cy="-30" r="62" fill="#4d9a5a"/><circle cx="-38" cy="4" r="36" fill="#4d9a5a"/><circle cx="38" cy="4" r="36" fill="#4d9a5a"/></g>`;
const lantern = (x: number, y: number, c: string) =>
  `<g transform="translate(${x} ${y})"><path d="M0-46v14" stroke="#fff3c9" stroke-width="3"/><ellipse rx="30" ry="34" fill="${c}"/><path d="M-12-32q-10 32 0 64M12-32q10 32 0 64" stroke="#fff3c9" stroke-width="2" fill="none" opacity=".7"/><rect x="-13" y="-37" width="26" height="7" fill="#fff3c9"/><rect x="-13" y="30" width="26" height="7" fill="#fff3c9"/></g>`;

const ART: Record<string, string> = {
  park: svg(
    `<rect width="800" height="500" fill="#bfe5f5"/><circle cx="690" cy="80" r="44" fill="#ffcb3d"/><path d="M0 270q220-70 430 0t370-10v240H0z" fill="#8fcb74"/><path d="M0 390q300-50 800 0v110H0z" fill="#74b85c"/>${tree(110, 210)}${tree(640, 190)}<path d="M250 420l60-60h220l60 60z" fill="#fff"/><path d="M265 405h310M290 380h260M330 360l-24 60M400 360v60M470 360l24 60" stroke="#e5603c" stroke-width="7"/><path d="M376 372h48v24h-48z" fill="#a8692f"/><circle cx="450" cy="386" r="11" fill="#d8392b"/><circle cx="352" cy="388" r="11" fill="#f08a24"/>${child(230, 340, '#e5603c', '#2b2430')}<path d="M480 170q24 60 10 120t104 92" stroke="#21302b" stroke-width="3" fill="none"/>${child(620, 340, '#2c68d8', '#7a4a22', '#c98d5e')}<path d="M480 90l34 40-34 40-34-40z" fill="#d8392b"/><g transform="translate(330 300)"><ellipse rx="34" ry="19" fill="#c98d4a"/><circle cx="36" cy="-14" r="16" fill="#c98d4a"/><path d="M28-26l-4-14 13 6z" fill="#8a5a32"/><path d="M-20 14v18M18 14v18M-34-6l-18-16" stroke="#c98d4a" stroke-width="8" stroke-linecap="round"/><circle cx="41" cy="-17" r="3" fill="#21302b"/></g>`,
  ),
  lunch: svg(
    `<rect width="800" height="500" fill="#fbeecd"/><rect x="60" y="40" width="190" height="130" rx="8" fill="#bfe5f5" stroke="#fff" stroke-width="12"/><path d="M155 40v130M60 105h190" stroke="#fff" stroke-width="8"/><rect x="560" y="40" width="180" height="120" rx="8" fill="#1d4b40" stroke="#b9824a" stroke-width="10"/><text x="650" y="112" font-family="sans-serif" font-size="34" font-weight="700" text-anchor="middle" fill="#fff">LUNCH</text>${child(270, 220, '#2f9d72', '#2b2430')}${child(530, 220, '#8a5ad0', '#5a3518', '#c98d5e')}<rect y="290" width="800" height="210" fill="#c98d4a"/><rect y="290" width="800" height="14" fill="#a8692f"/><rect x="190" y="320" width="420" height="160" rx="22" fill="#dfe6ea"/><circle cx="275" cy="432" r="38" fill="#fff"/><path d="M240 424q35-44 70 0z" fill="#fffdf4" stroke="#e8e2cf" stroke-width="3"/><circle cx="395" cy="432" r="38" fill="#fff"/><circle cx="395" cy="432" r="30" fill="#e08a3a"/><path d="M380 426l30 12M384 442l20-20" stroke="#5f9e44" stroke-width="7" stroke-linecap="round"/><rect x="222" y="338" width="106" height="44" rx="10" fill="#fff"/><path d="M236 366q12-22 24 0t24 0 24 0" stroke="#d8392b" stroke-width="10" fill="none"/><rect x="342" y="338" width="106" height="44" rx="10" fill="#fff"/><path d="M356 360h78" stroke="#5f9e44" stroke-width="14" stroke-linecap="round" stroke-dasharray="4 20"/><circle cx="505" cy="362" r="25" fill="#d8392b"/><path d="M505 338q2-14 14-16" stroke="#5a3518" stroke-width="5" fill="none"/><rect x="535" y="396" width="52" height="66" rx="6" fill="#fff" stroke="#2c68d8" stroke-width="6"/><text x="561" y="436" font-family="sans-serif" font-size="16" font-weight="700" text-anchor="middle" fill="#2c68d8">MILK</text>`,
  ),
  beach: svg(
    `<rect width="800" height="500" fill="#a9def3"/><circle cx="120" cy="90" r="46" fill="#ffcb3d"/><rect y="210" width="800" height="150" fill="#3aa0cf"/><path d="M0 250q40-16 80 0t80 0 80 0 80 0 80 0 80 0 80 0 80 0 80 0 80 0" stroke="#fff" stroke-width="5" fill="none" opacity=".7"/><path d="M0 340q200-40 420-6t380-14v180H0z" fill="#f3dba4"/><path d="M560 240h130l-24 34h-86z" fill="#d8392b"/><path d="M622 236V130l58 90h-50z" fill="#fff"/><g transform="translate(200 350)"><path d="M0-130v190" stroke="#8a5a32" stroke-width="9"/><path d="M-120-100a120 90 0 0 1 240 0z" fill="#e5603c"/><path d="M-60-100Q-50-170 0-190q50 20 60 90z" fill="#fff"/></g>${child(340, 340, '#ffcb3d', '#2b2430')}${child(690, 350, '#2f9d72', '#2b2430', '#a86f45')}<path d="M440 450l16-70h20v-18h20v18h36v-18h20v18h20l16 70z" fill="#dcb46a"/><path d="M500 450v-26a14 14 0 0 1 28 0v26z" fill="#a87c3c"/><path d="M513 362v-34l28 12-28 10" fill="#d8392b" stroke="#5a3518" stroke-width="3"/><path d="M110 455l12-20 12 20 22 3-16 16 4 22-22-10-22 10 4-22-16-16z" fill="#e5603c"/>`,
  ),
  night: svg(
    `<rect width="800" height="500" fill="#1f2a55"/><circle cx="650" cy="90" r="48" fill="#fff3c9"/><g fill="#fff"><circle cx="90" cy="70" r="4"/><circle cx="220" cy="40" r="3"/><circle cx="380" cy="80" r="4"/><circle cx="520" cy="46" r="3"/><circle cx="740" cy="190" r="3"/></g><g stroke-width="6" stroke-linecap="round"><path d="M430 150v-44M430 170v44M410 160h-44M450 160h44M416 146l-30-30M444 146l30-30M416 174l-30 30M444 174l30 30" stroke="#ff8f6b"/></g><path d="M0 170q200 60 400 30t400-10" stroke="#fff3c9" stroke-width="3" fill="none"/>${lantern(110, 250, '#d8392b')}${lantern(250, 266, '#ffb81f')}${lantern(560, 246, '#d8392b')}${lantern(700, 240, '#2f9d72')}<rect y="410" width="800" height="90" fill="#4a3a5e"/><rect x="60" y="330" width="200" height="110" fill="#8a5a32"/><path d="M45 330h230l-24-44H69z" fill="#e5603c"/><path d="M107 286l-8 44M160 286v44M213 286l8 44" stroke="#fff" stroke-width="12"/><g fill="#ffcb3d"><circle cx="110" cy="366" r="13"/><circle cx="150" cy="366" r="13"/><circle cx="190" cy="366" r="13"/></g>${child(380, 380, '#e07bb0', '#2b2430')}${child(500, 380, '#2c68d8', '#2b2430', '#c98d5e')}${child(620, 380, '#ffcb3d', '#5a3518')}`,
  ),
};

export const BUILTIN_PICTURES: Picture[] = [
  {
    id: 'park', title: 'A picnic in the park', url: 'builtin:park',
    cards: [
      { q: 'What do you see in the picture?', starter: 'I see ___.', ko: '그림에 보이는 것을 말해요' },
      { q: 'What are the children doing?', starter: 'They are ___.', ko: '아이들이 하는 일을 말해요' },
      { q: 'What food do you bring to a picnic?', starter: 'I bring ___.', ko: '소풍에 가져가는 음식을 말해요' },
      { q: 'Do you have a pet, or do you want one?', starter: 'I have ___. / I want ___.', ko: '반려동물에 대해 말해요' },
      { q: 'Where do you go with your family on weekends?', starter: 'We go to ___.', ko: '주말에 가족과 가는 곳을 말해요' },
    ],
  },
  {
    id: 'lunch', title: 'School lunch', url: 'builtin:lunch',
    cards: [
      { q: 'What food is on the tray?', starter: 'There is ___ on the tray.', ko: '급식판에 있는 음식을 말해요' },
      { q: 'What did you eat for lunch today?', starter: 'I ate ___.', ko: '오늘 점심에 먹은 것을 말해요' },
      { q: "What is the best lunch at your school?", starter: 'The best lunch is ___.', ko: '우리 학교 최고의 급식을 말해요' },
      { q: "Is there any food you don't like?", starter: "I don't like ___.", ko: '싫어하는 음식을 말해요' },
      { q: 'Who do you eat lunch with?', starter: 'I eat with ___.', ko: '누구와 점심을 먹는지 말해요' },
    ],
  },
  {
    id: 'beach', title: 'At the beach', url: 'builtin:beach',
    cards: [
      { q: 'What is on the sand?', starter: 'There is ___ on the sand.', ko: '모래 위에 있는 것을 말해요' },
      { q: 'How is the weather in the picture?', starter: "It's ___.", ko: '그림 속 날씨를 말해요' },
      { q: 'Can you swim?', starter: "Yes, I can. / No, I can't.", ko: '수영할 수 있는지 말해요' },
      { q: 'Is there a beach near your home?', starter: "Yes, it's called ___. / No, there isn't.", ko: '집 근처 바다에 대해 말해요' },
      { q: 'What do you want to do at the beach together?', starter: "Let's ___!", ko: '함께 바다에서 할 일을 말해요' },
    ],
  },
  {
    id: 'night', title: 'A night festival', url: 'builtin:night',
    cards: [
      { q: 'What colors can you see?', starter: 'I can see ___ and ___.', ko: '보이는 색을 말해요' },
      { q: 'What are they celebrating? Guess!', starter: 'Maybe it is ___.', ko: '무엇을 축하하는지 상상해요' },
      { q: 'What festival do you like best?', starter: 'I like ___ best.', ko: '가장 좋아하는 축제를 말해요' },
      { q: 'What do you eat at festivals?', starter: 'We eat ___.', ko: '축제 때 먹는 음식을 말해요' },
      { q: 'What do people wear on that day?', starter: 'They wear ___.', ko: '그날 입는 옷을 말해요' },
    ],
  },
];

export const pictureSrc = (url: string) => (url.startsWith('builtin:') ? ART[url.slice(8)] ?? '' : url);
