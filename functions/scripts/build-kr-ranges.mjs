// Rebuilds src/kr-ranges.json (once a year is plenty). Source: the IPFire
// Location database as shipped in Debian/Ubuntu's tor-geoipdb package,
// https://location.ipfire.org (CC BY-SA 4.0).
//   apt-get download tor-geoipdb && dpkg-deb -x tor-geoipdb_*.deb x
//   node scripts/build-kr-ranges.mjs x/usr/share/tor
import { readFileSync, writeFileSync } from 'node:fs';

const dir = process.argv[2];
const read = (file, parse) =>
  readFileSync(`${dir}/${file}`, 'utf8')
    .split('\n')
    .filter((l) => l.endsWith(',KR'))
    .map((l) => l.split(',').slice(0, 2).map(parse))
    .sort((a, b) => (a[0] < b[0] ? -1 : 1));

/** First 64 bits, as in src/country.ts. */
function v6(ip) {
  const [head, tail] = ip.split('::');
  const h = head ? head.split(':') : [];
  const t = tail ? tail.split(':') : [];
  const parts = tail === undefined ? h : [...h, ...Array(8 - h.length - t.length).fill('0'), ...t];
  return parts.slice(0, 4).reduce((n, p) => (n << 16n) + BigInt(`0x${p}`), 0n);
}

function merge(list) {
  const out = [];
  for (const [a, b] of list) {
    const last = out[out.length - 1];
    if (last && a <= last[1] + 1n) last[1] = b > last[1] ? b : last[1];
    else out.push([a, b]);
  }
  return out;
}

const four = merge(read('geoip', BigInt)).map((r) => r.map(Number));
const six = merge(read('geoip6', v6)).map((r) => r.map((n) => n.toString(16)));
writeFileSync(new URL('../src/kr-ranges.json', import.meta.url), JSON.stringify({ v4: four, v6: six }));
console.log(`${four.length} IPv4 and ${six.length} IPv6 ranges`);
