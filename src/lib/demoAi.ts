/**
 * The demo page has no server. Where it is opened as a claude.ai artifact it
 * may ask Claude instead, so that one's own pictures get real questions. The
 * live class never uses this: it asks the AI from the server.
 */
interface Sample {
  (input: string, opts?: { images?: Blob[]; cache?: boolean }): Promise<{ text: string }>;
  limits(): Promise<{ images?: unknown }>;
}
declare global {
  interface Window {
    claude?: { use?: (name: string) => Promise<unknown> };
  }
}

export async function demoAi(prompt: string, pictures: string[] = []): Promise<string | null> {
  const sample = (await window.claude?.use?.('sample')) as Sample | null | undefined;
  if (!sample || (pictures.length && !(await sample.limits()).images)) return null;
  const images = await Promise.all(pictures.map(small));
  return (await sample(prompt, images.length ? { images } : {})).text;
}

/** Any picture as a JPEG of at most 1024 px. */
async function small(url: string): Promise<Blob> {
  const img = new Image();
  img.src = url;
  await img.decode();
  const w = img.naturalWidth || 1024;
  const h = img.naturalHeight || 576;
  const k = Math.min(1, 1024 / Math.max(w, h));
  const c = document.createElement('canvas');
  c.width = Math.round(w * k);
  c.height = Math.round(h * k);
  const g = c.getContext('2d')!;
  g.fillStyle = '#fff';
  g.fillRect(0, 0, c.width, c.height);
  g.drawImage(img, 0, 0, c.width, c.height);
  return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('picture'))), 'image/jpeg', 0.85));
}
