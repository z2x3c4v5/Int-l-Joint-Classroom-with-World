import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeTeams } from './grouping';
import { addMinute, chooseAsk, deckOwner, joinShow, newShow, startPage, collect, eachMs, giveStickers, lastStep, liveStep, nextStep, parseAsks, parseDeck, parseReviews, reviewInput, turnOf, type ShowRecord, deckKey, DECK_READS, startRead } from './show';

const rec = (order: string[]): ShowRecord => ({
  order, people: Object.fromEntries(order.map((u, i) => [u, { name: `Name${u}`, country: i ? 'INTL' : 'KR' }])), each: 100_000, step: 0, from: 0,
});

test('talk, question, talk, question, then the other pupil', () => {
  const r = rec(['a', 'b']);
  const seen = Array.from({ length: lastStep(r) }, (_, i) => turnOf(r, i)).map((t) => (t.kind === 'stickers' ? '' : `${t.kind}:${t.presenter}<${t.asker}`));
  assert.deepEqual(seen, ['talk:a<b', 'ask:a<b', 'talk:a<b', 'ask:a<b', 'talk:b<a', 'ask:b<a', 'talk:b<a', 'ask:b<a']);
  assert.equal(turnOf(r, 8).kind, 'stickers');
});

test('in a trio both listeners get a question', () => {
  const t = [1, 3].map((s) => turnOf(rec(['a', 'b', 'c']), s));
  assert.deepEqual(t.map((x) => x.kind === 'ask' && x.asker), ['b', 'c']);
});

test('the clock moves on by itself and "next" shortens a step', () => {
  const r = rec(['a', 'b']);
  assert.equal(liveStep(r, 34_999).step, 0);
  assert.equal(liveStep(r, 35_000).step, 1);
  assert.equal(liveStep(r, 100_000).step, 4);
  assert.equal(liveStep(r, 999_999).step, 8);
  const n = nextStep(r, 0, 10_000)!;
  assert.equal(liveStep(n, 10_000).step, 1);
  // Both pupils tap at once: the second tap must not skip a step.
  assert.equal(nextStep(n, 0, 10_001), null);
  assert.equal(liveStep(addMinute(r, 36_000), 109_999).step, 1);
});

test('only the asker chooses, only at that stop', () => {
  const r = rec(['a', 'b']);
  assert.equal(chooseAsk(r, 'a', 1, 'own', 0, 36_000), null);
  assert.equal(chooseAsk(r, 'b', 1, 'own', 0, 1000), null);
  assert.equal(chooseAsk(r, 'b', 1, 'read', 9, 36_000)!.asks!.s1.k, 2);
});

test('stickers go to partners only, known kinds only', () => {
  const r = rec(['a', 'b']);
  assert.equal(giveStickers(r, 'a', 'a', ['fun']), null);
  assert.equal(giveStickers(r, 'x', 'a', ['fun']), null);
  assert.deepEqual(giveStickers(r, 'b', 'a', ['fun', 'bad'])!.stickers!.a.b, ['fun']);
});

test('time is shared between the presenters', () => {
  assert.equal(eachMs(12 * 60_000, 2), 330_000);
  assert.equal(eachMs(60_000, 3), 60_000);
});

test('AI answers are cut to size; nonsense is dropped', () => {
  const d = parseDeck('ok {"about":"A beach","asks":[{"q":"What can you see here?"},{"q":""},{"q":"b"},{"q":"c"},{"q":"d"}]}');
  assert.equal(d.asks.length, 3);
  assert.equal(d.asks[0].begin, 'What can you …');
  assert.deepEqual(parseDeck('sorry').asks, []);
  assert.deepEqual(parseAsks('x'), []);
});

test('the report counts, and the AI sees no names', () => {
  let r = rec(['a', 'b']);
  r = chooseAsk(r, 'b', 1, 'own', 0, 36_000)!;
  r = giveStickers(r, 'a', 'b', ['fun', 'new'])!;
  const rows = collect({ g: r }, { b: 42 }, { b: { about: 'A beach', checks: { voice: 3 } } });
  const b = rows.find((x) => x.uid === 'b')!;
  assert.deepEqual([b.own, b.said, b.stickers.fun, b.checks.voice], [1, 42, 1, 3]);
  assert.ok(!/Namea|Nameb|"uid"/.test(reviewInput(rows)));
  assert.deepEqual(parseReviews('{"reviews":[{"n":1,"text":"Good!"},{"n":7,"text":"x"}]}', rows), { b: 'Good!' });
});

const four = () => newShow(['k1', 'k2', 'i1', 'i2'], {}, 12 * 60_000, 0);

test('two against two: everyone speaks once and asks once', () => {
  const r = four();
  assert.equal(lastStep(r), 8);
  assert.equal(r.each, 330_000);
  const turns = Array.from({ length: 8 }, (_, i) => turnOf(r, i)).filter((t) => t.kind !== 'stickers');
  assert.deepEqual(turns.filter((t) => t.kind === 'talk').map((t) => t.kind === 'talk' && t.presenter), ['k1', 'k2', 'i1', 'i2']);
  assert.deepEqual(turns.filter((t) => t.kind === 'ask').map((t) => t.kind === 'ask' && t.asker).sort(), ['i1', 'i2', 'k1', 'k2']);
});

test('a team shares slides: the second speaker goes on where the first stopped', () => {
  const r = four();
  const t = turnOf(r, 2);
  const one = (u: string) => u === 'k1';
  assert.ok(t.kind === 'talk' && deckOwner(t, one) === 'k1' && deckOwner(t, () => true) === 'k2');
  assert.equal(startPage(r, 2, one, () => 3), 3);
  assert.equal(startPage(r, 2, () => true, () => 3), 0);
  assert.equal(startPage(r, 0, one, () => 3), 0);
  assert.equal(startPage(rec(['a', 'b']), 2, () => true, () => 3), null);
});

test('stickers go to the other team, together', () => {
  assert.equal(giveStickers(four(), 'k1', 'k2', ['fun']), null);
  const s = giveStickers(four(), 'k1', 'i2', ['fun'])!.stickers!;
  assert.deepEqual([s.i1.k1, s.i2.k1], [['fun'], ['fun']]);
});

test('a latecomer joins the smaller team', () => {
  const r = joinShow(joinShow(four(), ['x'], {}), ['y'], {});
  assert.deepEqual(r.teams, [['k1', 'k2', 'x'], ['i1', 'i2', 'y']]);
  assert.equal(r.order.length, 6);
});

test('teams are two pupils of one country against two of the other; nobody is left out', () => {
  const kr = (u: string) => u.startsWith('k');
  for (let n = 2; n <= 9; n++) for (let m = 1; m <= 9; m++) {
    const all = [...Array.from({ length: n }, (_, i) => `k${i}`), ...Array.from({ length: m }, (_, i) => `i${i}`)];
    const groups = makeTeams(all.map((uid) => ({ uid, country: kr(uid) ? 'KR' : 'INTL' })), new Set());
    assert.deepEqual(groups.flat().sort(), [...all].sort());
    assert.ok(groups.every((g) => g.length >= 2 && g.length <= 4));
    if (n === m) for (const g of groups.filter((x) => x.length === 4)) assert.ok(kr(g[0]) === kr(g[1]) && kr(g[2]) === kr(g[3]) && kr(g[0]) !== kr(g[2]));
  }
});

test('slides are read once per version, with a limit', () => {
  const a = startRead(null, 'k1', 1000);
  assert.ok(typeof a !== 'string' && a.runs === 1 && a.state === 'reading');
  assert.equal(startRead(a, 'k1', 5000), 'busy');
  assert.equal(startRead({ ...a, state: 'done' }, 'k1', 5000), 'done');
  // Failed, stuck or changed: read again.
  for (const next of [startRead({ ...a, state: 'failed' }, 'k1', 5000), startRead(a, 'k1', 200_000), startRead({ ...a, state: 'done' }, 'k2', 5000)]) {
    assert.ok(typeof next !== 'string' && next.runs === 2);
  }
  assert.equal(startRead({ ...a, runs: DECK_READS, state: 'done' }, 'k2', 5000), 'limit');
  assert.notEqual(deckKey(['a', 'b']), deckKey(['b', 'a']));
});
