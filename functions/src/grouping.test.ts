import test from 'node:test';
import assert from 'node:assert/strict';
import { findLonely, makeGroups, metKey, repairGroups, type GroupMember } from './grouping';

const cls = (kr: number, intl: number): GroupMember[] => [
  ...Array.from({ length: kr }, (_, i) => ({ uid: `k${i}`, country: 'KR' as const })),
  ...Array.from({ length: intl }, (_, i) => ({ uid: `i${i}`, country: 'INTL' as const })),
];
const mixed = (g: string[]) => g.some((u) => u[0] === 'k') && g.some((u) => u[0] === 'i');

test('every class size: everyone placed once, nobody alone, never more than 3', () => {
  for (let kr = 0; kr <= 13; kr++)
    for (let intl = 0; intl <= 13; intl++) {
      const m = cls(kr, intl);
      const g = makeGroups(m, new Set());
      if (m.length < 2) {
        assert.deepEqual(g, []);
        continue;
      }
      assert.deepEqual(g.flat().sort(), m.map((x) => x.uid).sort(), `${kr}+${intl}`);
      assert.ok(g.every((x) => x.length === 2 || x.length === 3), `${kr}+${intl}: ${JSON.stringify(g)}`);
    }
});

test('equal sides are all 1:1 across countries', () => {
  const g = makeGroups(cls(35, 35), new Set());
  assert.equal(g.length, 35);
  assert.ok(g.every((x) => x.length === 2 && mixed(x)));
});

test('a surplus still meets someone from abroad', () => {
  assert.ok(makeGroups(cls(40, 30), new Set()).every(mixed));
});

test('no repeated partner over 6 rounds of 15+15', () => {
  const m = cls(15, 15);
  const met = new Set<string>();
  for (let r = 0; r < 6; r++)
    for (const [a, b] of makeGroups(m, met)) {
      assert.ok(!met.has(metKey(a, b)));
      met.add(metKey(a, b));
    }
});

test('repair keeps running talks and seats lonely students', () => {
  const groups = [
    { id: 'a', uids: ['k0', 'i0'] },
    { id: 'b', uids: ['k1', 'gone'] },
  ];
  const online = [...cls(2, 1), { uid: 'late', country: 'INTL' as const }];
  assert.deepEqual(findLonely(groups, new Set(online.map((m) => m.uid))).sort(), ['k1', 'late']);
  const fixed = repairGroups(groups, online, new Set(), () => 'new');
  assert.deepEqual(fixed[0], groups[0]);
  assert.deepEqual([...fixed[1].uids].sort(), ['k1', 'late']);
  // A single leftover joins an existing pair.
  const one = repairGroups([groups[0]], cls(2, 1), new Set(), () => 'new');
  assert.equal(one.length, 1);
  assert.equal(one[0].uids.length, 3);
});
