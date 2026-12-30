/** Two drawings used as a pretend classmate's slides in the demo. */
const svg = (body: string) =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 500">${body}</svg>`)}`;

const child = (x: number, y: number, shirt: string, hair: string, skin = '#f2c79c') =>
  `<g transform="translate(${x} ${y})"><path d="M-26 92h18V60h16v32h18V30h-52z" fill="#3a4a63"/><rect x="-32" y="0" width="64" height="56" rx="16" fill="${shirt}"/><circle cy="-28" r="32" fill="${skin}"/><path d="M-34-26a34 34 0 0 1 68 0q-34-22-68 0z" fill="${hair}"/><circle cx="-11" cy="-22" r="4" fill="#21302b"/><circle cx="11" cy="-22" r="4" fill="#21302b"/><path d="M-9-10q9 9 18 0" stroke="#21302b" stroke-width="3" fill="none" stroke-linecap="round"/></g>`;
const lantern = (x: number, y: number, c: string) =>
  `<g transform="translate(${x} ${y})"><path d="M0-46v14" stroke="#fff3c9" stroke-width="3"/><ellipse rx="30" ry="34" fill="${c}"/><path d="M-12-32q-10 32 0 64M12-32q10 32 0 64" stroke="#fff3c9" stroke-width="2" fill="none" opacity=".7"/><rect x="-13" y="-37" width="26" height="7" fill="#fff3c9"/><rect x="-13" y="30" width="26" height="7" fill="#fff3c9"/></g>`;


export const DEMO_ART = {
  beach: svg(
    `<rect width="800" height="500" fill="#a9def3"/><circle cx="120" cy="90" r="46" fill="#ffcb3d"/><rect y="210" width="800" height="150" fill="#3aa0cf"/><path d="M0 250q40-16 80 0t80 0 80 0 80 0 80 0 80 0 80 0 80 0 80 0 80 0" stroke="#fff" stroke-width="5" fill="none" opacity=".7"/><path d="M0 340q200-40 420-6t380-14v180H0z" fill="#f3dba4"/><path d="M560 240h130l-24 34h-86z" fill="#d8392b"/><path d="M622 236V130l58 90h-50z" fill="#fff"/><g transform="translate(200 350)"><path d="M0-130v190" stroke="#8a5a32" stroke-width="9"/><path d="M-120-100a120 90 0 0 1 240 0z" fill="#e5603c"/><path d="M-60-100Q-50-170 0-190q50 20 60 90z" fill="#fff"/></g>${child(340, 340, '#ffcb3d', '#2b2430')}${child(690, 350, '#2f9d72', '#2b2430', '#a86f45')}<path d="M440 450l16-70h20v-18h20v18h36v-18h20v18h20l16 70z" fill="#dcb46a"/><path d="M500 450v-26a14 14 0 0 1 28 0v26z" fill="#a87c3c"/><path d="M513 362v-34l28 12-28 10" fill="#d8392b" stroke="#5a3518" stroke-width="3"/><path d="M110 455l12-20 12 20 22 3-16 16 4 22-22-10-22 10 4-22-16-16z" fill="#e5603c"/>`,
  ),
  night: svg(
    `<rect width="800" height="500" fill="#1f2a55"/><circle cx="650" cy="90" r="48" fill="#fff3c9"/><g fill="#fff"><circle cx="90" cy="70" r="4"/><circle cx="220" cy="40" r="3"/><circle cx="380" cy="80" r="4"/><circle cx="520" cy="46" r="3"/><circle cx="740" cy="190" r="3"/></g><g stroke-width="6" stroke-linecap="round"><path d="M430 150v-44M430 170v44M410 160h-44M450 160h44M416 146l-30-30M444 146l30-30M416 174l-30 30M444 174l30 30" stroke="#ff8f6b"/></g><path d="M0 170q200 60 400 30t400-10" stroke="#fff3c9" stroke-width="3" fill="none"/>${lantern(110, 250, '#d8392b')}${lantern(250, 266, '#ffb81f')}${lantern(560, 246, '#d8392b')}${lantern(700, 240, '#2f9d72')}<rect y="410" width="800" height="90" fill="#4a3a5e"/><rect x="60" y="330" width="200" height="110" fill="#8a5a32"/><path d="M45 330h230l-24-44H69z" fill="#e5603c"/><path d="M107 286l-8 44M160 286v44M213 286l8 44" stroke="#fff" stroke-width="12"/><g fill="#ffcb3d"><circle cx="110" cy="366" r="13"/><circle cx="150" cy="366" r="13"/><circle cx="190" cy="366" r="13"/></g>${child(380, 380, '#e07bb0', '#2b2430')}${child(500, 380, '#2c68d8', '#2b2430', '#c98d5e')}${child(620, 380, '#ffcb3d', '#5a3518')}`,
  ),
};
