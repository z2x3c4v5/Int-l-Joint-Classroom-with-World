import { deleteDoc, doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db, auth } from './firebase';

/** One slide with small writing must stay readable when enlarged, and for the AI. */
const MAX_DIM = 1600;
const JPEG_QUALITY = 0.8;

async function downscale(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const ratio = Math.min(1, MAX_DIM / Math.max(bitmap.width, bitmap.height));
  const w = Math.round(bitmap.width * ratio);
  const h = Math.round(bitmap.height * ratio);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(bitmap, 0, 0, w, h);
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('Encode failed'))),
      'image/jpeg',
      JPEG_QUALITY,
    );
  });
}

/** Shrinks and stores an image; returns its address. */
export async function uploadImageFile(sessionCode: string, objectId: string, file: File) {
  const path = `presentations/${sessionCode}/${objectId}/${Date.now()}.jpg`;
  const [{ store }, blob] = await Promise.all([import('./storage'), downscale(file)]);
  return { path, url: await store(path, blob) };
}

export async function uploadPresentationImage(
  sessionCode: string,
  objectId: string,
  file: File,
  ownerName: string,
  order = 0,
) {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Not signed in');
  const { path, url: imageUrl } = await uploadImageFile(sessionCode, objectId, file);
  await setDoc(doc(db, 'sessions', sessionCode, 'objects', objectId), {
    type: 'image',
    imageUrl,
    storagePath: path,
    slidesUrl: null,
    ownerUid: uid,
    ownerName,
    order,
    status: 'pending',
    updatedAt: serverTimestamp(),
  });
}

export function normaliseSlidesUrl(input: string): string | null {
  const url = input.trim();
  const m = url.match(/docs\.google\.com\/presentation\/d\/([a-zA-Z0-9_-]+)/);
  if (!m) return null;
  return `https://docs.google.com/presentation/d/${m[1]}/embed?start=false&loop=false&delayms=5000`;
}

export async function attachSlidesUrl(
  sessionCode: string,
  objectId: string,
  rawUrl: string,
  ownerName: string,
) {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Not signed in');
  const slidesUrl = normaliseSlidesUrl(rawUrl);
  if (!slidesUrl) throw new Error('Paste a Google Slides share link.');
  await setDoc(doc(db, 'sessions', sessionCode, 'objects', objectId), {
    type: 'slides',
    slidesUrl,
    imageUrl: null,
    storagePath: null,
    ownerUid: uid,
    ownerName,
    status: 'pending',
    updatedAt: serverTimestamp(),
  });
}

/** Takes one of my own pages out of my deck. */
export const removePresentationImage = (sessionCode: string, objectId: string) =>
  deleteDoc(doc(db, 'sessions', sessionCode, 'objects', objectId));
