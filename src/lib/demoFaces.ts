/** A plain "camera goes here" picture. In a real class this is live video. */
export function demoFace(seed: number): HTMLImageElement {
  const [wall, person] = [['#dfe5ee', '#8e9bb0'], ['#e6e3dc', '#a09a8c'], ['#dce7e4', '#87a09a'], ['#e7dfe6', '#a08e9d']][seed % 4];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 480" preserveAspectRatio="xMidYMid slice"><rect width="640" height="480" fill="${wall}"/><g fill="${person}"><circle cx="320" cy="205" r="82"/><path d="M150 480q6-160 170-160t170 160z"/></g></svg>`;
  const img = document.createElement('img');
  img.alt = '';
  img.src = `data:image/svg+xml,${encodeURIComponent(svg)}`;
  return img;
}
