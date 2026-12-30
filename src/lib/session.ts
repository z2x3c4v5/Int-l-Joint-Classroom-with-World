export type SessionMode = 'class' | 'free' | 'match';

export interface SessionDoc {
  code: string;
  title: string;
  active: boolean;
  mode: SessionMode;
  createdAt: number | null;
}

const CODE_RE = /^[A-Z0-9-]{3,16}$/;

export function isValidSessionCode(code: string): boolean {
  return CODE_RE.test(code);
}

export function normaliseSessionCode(input: string): string {
  return input.trim().toUpperCase().replace(/\s+/g, '-');
}
