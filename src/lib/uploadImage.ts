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
    ownerUid: uid,
    ownerName,
    order,
    status: 'pending',
    updatedAt: serverTimestamp(),
  });
}

/** Takes one of my own pages out of my deck. */
export const removePresentationImage = (sessionCode: string, objectId: string) =>
  deleteDoc(doc(db, 'sessions', sessionCode, 'objects', objectId));
