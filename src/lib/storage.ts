import { connectStorageEmulator, getDownloadURL, getStorage, ref, uploadBytes } from 'firebase/storage';
import { app } from './firebase';

// Import this file lazily only: most pupils never upload during the class.
const storage = getStorage(app);
if (import.meta.env.VITE_FB_EMULATOR === '1') connectStorageEmulator(storage, '127.0.0.1', 9199);

export async function store(path: string, blob: Blob): Promise<string> {
  const file = ref(storage, path);
  await uploadBytes(file, blob, {
    contentType: 'image/jpeg',
    // The address changes with every upload, so a slide seen once never loads again.
    cacheControl: 'private, max-age=604800, immutable',
  });
  return getDownloadURL(file);
}
