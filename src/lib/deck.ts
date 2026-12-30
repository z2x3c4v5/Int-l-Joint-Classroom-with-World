import type { SlotState } from '../hooks/usePresentationObjects';

export const MAX_PAGES = 10;

export interface DeckPage {
  /** Firestore object id. */
  id: string;
  url: string;
  status: 'pending' | 'approved' | 'rejected';
  order: number;
}

/** A student's pages are objects named stage-{uid}-p0…p9 (older ones: stage-{uid}). */
export function decksFrom(slots: Record<string, SlotState>): Record<string, DeckPage[]> {
  const decks: Record<string, DeckPage[]> = {};
  for (const [id, s] of Object.entries(slots)) {
    const m = /^stage-([^-]+)(?:-p\d)?$/.exec(id);
    if (!m || !s.imageUrl || s.status === 'empty') continue;
    (decks[m[1]] ??= []).push({ id, url: s.imageUrl, status: s.status, order: s.order });
  }
  for (const d of Object.values(decks)) d.sort((a, b) => a.order - b.order);
  return decks;
}

/** Everyone counts pages the same way: only pages the whole class may see. */
export const visiblePages = (deck?: DeckPage[]) => (deck ?? []).filter((p) => p.status === 'approved');

/** Changes whenever a page is added, removed or swapped. */
export function deckKey(pages: DeckPage[]): string {
  let h = 5381;
  for (const c of pages.map((p) => p.url).join('|')) h = ((h * 33) ^ c.charCodeAt(0)) >>> 0;
  return `${pages.length}-${h.toString(36)}`;
}

/** What is happening to the picked files, for the pupil waiting. */
export interface DeckStep {
  kind: 'pdf' | 'upload';
  n: number;
  total: number;
}

/** Turns the picked files into page images. A PDF becomes one image per page. */
export async function filesToPages(files: File[], room: number, onStep?: (s: DeckStep) => void): Promise<File[]> {
  const out: File[] = [];
  for (const f of files) {
    if (out.length >= room) break;
    if (f.type === 'application/pdf' || /\.pdf$/i.test(f.name)) out.push(...(await pdfPages(f, room - out.length, onStep)));
    else if (f.type.startsWith('image/')) out.push(f);
    else throw new Error('type');
  }
  return out;
}

async function pdfPages(file: File, max: number, onStep?: (s: DeckStep) => void): Promise<File[]> {
  // Heavy, and most students upload photos: fetched only for a PDF.
  const [pdfjs, worker] = await Promise.all([
    import('pdfjs-dist/legacy/build/pdf.min.mjs'),
    import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'),
  ]);
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  const task = pdfjs.getDocument({ data: await file.arrayBuffer() });
  const pdf = await task.promise;
  const pages: File[] = [];
  try {
    const total = Math.min(pdf.numPages, max);
    for (let n = 1; n <= total; n++) {
      onStep?.({ kind: 'pdf', n, total });
      const page = await pdf.getPage(n);
      const size = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: 1280 / Math.max(size.width, size.height) });
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      await page.render({ canvasContext: canvas.getContext('2d')!, viewport }).promise;
      const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', 0.88));
      if (blob) pages.push(new File([blob], `page-${n}.jpg`, { type: 'image/jpeg' }));
    }
  } finally {
    await task.destroy();
  }
  return pages;
}
