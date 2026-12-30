import { isIP } from 'node:net';
import ranges from './kr-ranges.json';

/**
 * Is this IP address in Korea? Looked up in a bundled table, so no visitor's
 * IP is ever sent to an outside service. Rebuild the table with
 * scripts/build-kr-ranges.mjs (once a year is plenty). Data: IPFire Location
 * database, https://location.ipfire.org, CC BY-SA 4.0.
 */
function ipv4(ip: string): number {
  return ip.split('.').reduce((n, part) => n * 256 + Number(part), 0);
}

/** First 64 bits; networks are never handed out in smaller pieces than that. */
function ipv6(ip: string): bigint {
  const [head, tail] = ip.split('%')[0].split('::');
  const h = head ? head.split(':') : [];
  const t = tail ? tail.split(':') : [];
  const parts = tail === undefined ? h : [...h, ...Array(Math.max(0, 8 - h.length - t.length)).fill('0'), ...t];
  return parts.slice(0, 4).reduce((n, p) => (n << 16n) + BigInt(`0x${p || '0'}`), 0n);
}

function inside<T extends number | bigint>(value: T, table: [T, T][]): boolean {
  let lo = 0;
  let hi = table.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (value < table[mid][0]) hi = mid - 1;
    else if (value > table[mid][1]) lo = mid + 1;
    else return true;
  }
  return false;
}

const V4 = ranges.v4 as [number, number][];
const V6 = (ranges.v6 as [string, string][]).map(([a, b]) => [BigInt(`0x${a}`), BigInt(`0x${b}`)] as [bigint, bigint]);

/** 'KR', 'OTHER', or '' when the address says nothing (local or malformed). */
export function countryOf(raw: string | undefined): 'KR' | 'OTHER' | '' {
  const ip = (raw ?? '').trim().replace(/^::ffff:(?=\d+\.)/i, '');
  const kind = isIP(ip);
  if (kind === 4) {
    if (/^(10\.|127\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.)/.test(ip)) return '';
    return inside(ipv4(ip), V4) ? 'KR' : 'OTHER';
  }
  if (kind === 6) {
    if (/^(::1?$|f[cd]|fe[89ab])/i.test(ip)) return '';
    return inside(ipv6(ip), V6) ? 'KR' : 'OTHER';
  }
  return '';
}
