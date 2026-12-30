/** Is this page's picture exactly the stored file that was checked? */
export function showsFile(imageUrl: unknown, bucket: string, name: string): boolean {
  if (typeof imageUrl !== 'string' || !URL.canParse(imageUrl)) return false;
  const url = new URL(imageUrl);
  return (
    url.origin === 'https://firebasestorage.googleapis.com' &&
    url.pathname === `/v0/b/${bucket}/o/${encodeURIComponent(name)}`
  );
}
