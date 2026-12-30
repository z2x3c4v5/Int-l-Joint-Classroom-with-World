import { HAIR_COLORS, SHIRTS, SKINS, type Look } from '../game/sprites';

/** Drawn stand-ins for live cameras, so the demo shows where faces appear. */
export function demoFace(look: Look, seed: number, teacher = false): HTMLImageElement {
  const skin = SKINS[look.skin % SKINS.length];
  const hair = teacher ? '#3a2a22' : HAIR_COLORS[look.hairColor % 4];
  const top = teacher ? '#d63a22' : SHIRTS[look.shirt % SHIRTS.length];
  const wall = ['#f3dfc1', '#cfe5d6', '#e3d5ee', '#d5e3f2', '#f4d6cd'][seed % 5];
  const long = teacher || look.hair === 1 || look.hair === 3;
  const things = [
    `<rect x="40" y="50" width="190" height="150" rx="6" fill="#bfe3fa" stroke="#fff" stroke-width="12"/><path d="M135 50v150M40 125h190" stroke="#fff" stroke-width="8"/>`,
    `<path d="M430 170h190" stroke="#a8743f" stroke-width="14"/><path d="M445 90h24v74h-24z" fill="#d63a22"/><path d="M473 74h20v90h-20z" fill="#1f4fd8"/><path d="M497 96h28v68h-28z" fill="#ffcb3d"/><path d="M560 164v-40" stroke="#4d9a5a" stroke-width="8"/><circle cx="560" cy="112" r="24" fill="#4d9a5a"/>`,
    `<rect x="455" y="50" width="150" height="110" fill="#fff" stroke="#a8743f" stroke-width="10"/><path d="M470 145l40-50 28 30 20-18 32 38z" fill="#6bbf7a"/><circle cx="570" cy="82" r="12" fill="#ffcb3d"/>`,
  ];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 480" preserveAspectRatio="xMidYMid slice"><rect width="640" height="480" fill="${wall}"/>${things[seed % 3]}${things[(seed + 1) % 3]}
<g transform="translate(320 290)">${long ? `<path d="M-108-60q-14-120 108-124t108 124l14 150h-244z" fill="${hair}"/>` : ''}
<path d="M-170 200q4-104 100-116h140q96 12 100 116z" fill="${top}"/><path d="M-34 40h68v52q-34 34-68 0z" fill="${skin}"/><path d="M-34 62q34 30 68 0v14q-34 28-68 0z" fill="#000" opacity=".12"/>
<ellipse cy="-40" rx="88" ry="104" fill="${skin}"/><ellipse cx="-88" cy="-32" rx="14" ry="22" fill="${skin}"/><ellipse cx="88" cy="-32" rx="14" ry="22" fill="${skin}"/>
<path d="M-94-50q-10-104 94-108t94 108q-20-46-62-56-60 26-126 56z" fill="${hair}"/>
<g fill="#2a1f1c"><ellipse cx="-34" cy="-34" rx="9" ry="11"/><ellipse cx="34" cy="-34" rx="9" ry="11"/></g><g fill="#fff"><circle cx="-31" cy="-38" r="3"/><circle cx="37" cy="-38" r="3"/></g>
<path d="M-48-58q14-9 28 0M20-58q14-9 28 0" stroke="${hair}" stroke-width="6" fill="none" stroke-linecap="round"/><path d="M-4-14q6 6 10 0" stroke="#000" opacity=".3" stroke-width="4" fill="none" stroke-linecap="round"/>
<path d="M-28 14q28 34 56 0z" fill="#8c2f2a"/><path d="M-22 16h44l-6 7h-32z" fill="#fff"/><g fill="#e8604c" opacity=".28"><circle cx="-56" cy="2" r="15"/><circle cx="56" cy="2" r="15"/></g>
${teacher ? '<g fill="none" stroke="#2a1f1c" stroke-width="5"><circle cx="-34" cy="-34" r="25"/><circle cx="34" cy="-34" r="25"/><path d="M-9-36h18"/></g>' : ''}</g></svg>`;
  const img = document.createElement('img');
  img.alt = '';
  img.src = `data:image/svg+xml,${encodeURIComponent(svg)}`;
  return img;
}
