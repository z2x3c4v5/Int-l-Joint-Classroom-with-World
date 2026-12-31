import { defineSecret } from 'firebase-functions/params';
import { HttpsError } from 'firebase-functions/v2/https';

/**
 * One small client for either AI company. Both speak the same
 * chat-completions format, so switching is configuration, not code:
 *   AI_PROVIDER = openai | gemini     (functions/.env)
 *   AI_MODEL    = optional override   (models get retired; no code change)
 * The secret keeps its old name but holds whichever company's key is used.
 */
export const OPENAI_API_KEY = defineSecret('OPENAI_API_KEY');
// Plain env vars, so a deploy never stops to ask about them.
const provider = () => process.env.AI_PROVIDER?.trim() || 'openai';
const modelOverride = () => process.env.AI_MODEL?.trim();

const PROVIDERS: Record<string, { url: string; model: string }> = {
  openai: { url: 'https://api.openai.com/v1', model: 'gpt-6-luna' },
  gemini: { url: 'https://generativelanguage.googleapis.com/v1beta/openai', model: 'gemini-3.5-flash-lite' },
};

export async function aiChat(system: string, user: string, images: string[] = []): Promise<string> {
  const key = OPENAI_API_KEY.value();
  if (!key) throw new HttpsError('failed-precondition', 'AI key not set.');
  const p = PROVIDERS[provider()] ?? PROVIDERS.openai;
  // Only the local emulator may point at a stand-in server.
  const base = (process.env.FUNCTIONS_EMULATOR === 'true' && process.env.AI_TEST_URL) || p.url;
  const res = await fetch(`${base}/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
    signal: AbortSignal.timeout(45_000),
    body: JSON.stringify({
      model: modelOverride() || p.model,
      // Newer models spend part of this on thinking before they answer.
      max_completion_tokens: 6000,
      messages: [
        { role: 'system', content: system },
        {
          role: 'user',
          content: images.length
            ? [{ type: 'text', text: user }, ...images.map((url) => ({ type: 'image_url', image_url: { url } }))]
            : user,
        },
      ],
    }),
  });
  if (!res.ok) {
    console.error('AI call failed', res.status, (await res.text()).slice(0, 500));
    throw new HttpsError('internal', `AI is not available (${res.status}).`);
  }
  const json = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
  return json.choices?.[0]?.message?.content?.trim() ?? '';
}

const VOICE_MODEL = 'gpt-realtime-translate';

/**
 * A short-lived key for one live interpreting connection, so the browser
 * talks to the AI directly (fast) and never sees the real key. OpenAI only.
 */
export async function voiceSecret(language: 'ko' | 'en'): Promise<{ secret: string; url: string }> {
  const key = OPENAI_API_KEY.value();
  if (!key) throw new HttpsError('failed-precondition', 'AI key not set.');
  if (provider() !== 'openai') throw new HttpsError('failed-precondition', 'Interpreting needs AI_PROVIDER=openai.');
  const base = (process.env.FUNCTIONS_EMULATOR === 'true' && process.env.AI_TEST_URL) || PROVIDERS.openai.url;
  const res = await fetch(`${base}/realtime/translations/client_secrets`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
    signal: AbortSignal.timeout(8_000),
    body: JSON.stringify({
      session: {
        model: process.env.AI_VOICE_MODEL?.trim() || VOICE_MODEL,
        audio: { input: { noise_reduction: { type: 'far_field' } }, output: { language } },
      },
      expires_after: { anchor: 'created_at', seconds: 30 },
    }),
  });
  if (!res.ok) {
    console.error('Interpreting refused', res.status, (await res.text()).slice(0, 500));
    throw new HttpsError('internal', `Interpreting is not available (${res.status}).`);
  }
  const { value } = (await res.json()) as { value: string };
  return { secret: value, url: `${base}/realtime/translations/calls` };
}
