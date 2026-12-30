/**
 * Who talks with whom in class mode. Pure functions (no Firebase) so the
 * offline demo can use the very same logic as the server.
 *
 * Goals, in order: nobody is left alone → every group mixes Korea and
 * overseas where the numbers allow → 1:1 wherever possible (a trio only
 * absorbs a surplus) → don't repeat a partner from an earlier round.
 */
export interface GroupMember {
  uid: string;
  country: 'KR' | 'INTL';
}

export const metKey = (a: string, b: string) => (a < b ? `${a}_${b}` : `${b}_${a}`);

function shuffle<T>(list: T[], rand: () => number): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Take the first person this group hasn't met yet, else simply the next one. */
function takeFor(group: string[], pool: string[], met: Set<string>): string {
  const i = pool.findIndex((p) => group.every((g) => !met.has(metKey(g, p))));
  return pool.splice(Math.max(0, i), 1)[0];
}

function repeats(groups: string[][], met: Set<string>): number {
  let n = 0;
  for (const g of groups)
    for (let i = 0; i < g.length; i++) for (let j = i + 1; j < g.length; j++) if (met.has(metKey(g[i], g[j]))) n++;
  return n;
}

function attempt(members: GroupMember[], met: Set<string>, rand: () => number): string[][] {
  const kr = shuffle(members.filter((m) => m.country === 'KR').map((m) => m.uid), rand);
  const intl = shuffle(members.filter((m) => m.country === 'INTL').map((m) => m.uid), rand);
  const [small, big] = kr.length <= intl.length ? [kr, intl] : [intl, kr];

  const groups = small.map((s) => [s]);
  for (const g of groups) g.push(takeFor(g, big, met));
  // Surplus from the bigger side joins as a third, so they still meet someone from abroad.
  for (const g of groups) if (big.length) g.push(takeFor(g, big, met));
  // Still more left: they pair up among themselves. Never leave exactly one.
  if (big.length === 1 && groups.length) big.push(groups[groups.length - 1].pop()!);
  while (big.length >= 2) {
    const g = [big.shift()!];
    g.push(takeFor(g, big, met));
    if (big.length === 1) g.push(big.pop()!);
    groups.push(g);
  }
  return groups;
}

export function makeGroups(members: GroupMember[], met: Set<string>, rand: () => number = Math.random): string[][] {
  if (members.length < 2) return [];
  let best: string[][] = [];
  let bestScore = Infinity;
  for (let i = 0; i < 40 && bestScore > 0; i++) {
    const g = attempt(members, met, rand);
    const score = repeats(g, met);
    if (score < bestScore) [best, bestScore] = [g, score];
  }
  return best;
}

/**
 * Two against two for team presentations: two 1:1 pairs share a room, and the
 * pupils of one country present together. The first two uids are one team, the
 * last two the other. Whoever is left over presents 1:1 (or as a trio).
 */
export function makeTeams(members: GroupMember[], met: Set<string>, rand: () => number = Math.random): string[][] {
  const country = new Map(members.map((m) => [m.uid, m.country]));
  const mixed = (g: string[]) => country.get(g[0]) !== country.get(g[1]);
  const groups = makeGroups(members, met, rand);
  const pairs = groups.filter((g) => g.length === 2).sort((a, b) => Number(mixed(b)) - Number(mixed(a)));
  const out = groups.filter((g) => g.length !== 2);
  while (pairs.length >= 2) {
    const [a, b] = pairs.splice(0, 2);
    // Same country side by side, where both pairs have one pupil from each.
    if (mixed(a) && mixed(b) && country.get(a[0]) !== country.get(b[0])) b.reverse();
    const teams = [[a[0], b[0]], [a[1], b[1]]];
    if (rand() < 0.5) teams.reverse();
    out.push(teams.flat());
  }
  return [...out, ...pairs];
}

export interface Group {
  id: string;
  uids: string[];
}

/** Online students without a partner: latecomers, or someone whose partner dropped out. */
export function findLonely(groups: Group[], online: Set<string>): string[] {
  const settled = new Set<string>();
  for (const g of groups) {
    const here = g.uids.filter((u) => online.has(u));
    if (here.length >= 2) here.forEach((u) => settled.add(u));
  }
  return [...online].filter((u) => !settled.has(u));
}

/** Mid-round fix: leaves running conversations alone and seats only lonely students. */
export function repairGroups(
  groups: Group[],
  members: GroupMember[],
  met: Set<string>,
  newId: () => string,
  rand: () => number = Math.random,
): Group[] {
  const lonely = new Set(findLonely(groups, new Set(members.map((m) => m.uid))));
  const kept = groups
    .filter((g) => g.uids.filter((u) => members.some((m) => m.uid === u)).length >= 2)
    .map((g) => ({ ...g, uids: [...g.uids] }));
  if (lonely.size === 1 && kept.length) {
    const smallest = kept.reduce((a, b) => (b.uids.length < a.uids.length ? b : a));
    smallest.uids.push([...lonely][0]);
    return kept;
  }
  const fresh = makeGroups(members.filter((m) => lonely.has(m.uid)), met, rand);
  return [...kept, ...fresh.map((uids) => ({ id: newId(), uids }))];
}
