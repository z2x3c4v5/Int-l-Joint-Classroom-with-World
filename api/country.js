// Vercel Edge Function: which country is this visitor's IP in?
// Only the two-letter code goes back; the IP itself is never stored or returned.
export const config = { runtime: 'edge' };

export default function handler(req) {
  return Response.json(
    { country: req.headers.get('x-vercel-ip-country') ?? '' },
    { headers: { 'cache-control': 'private, no-store' } },
  );
}
