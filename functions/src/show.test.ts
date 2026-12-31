import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sayOn, askedAt, ASKS_MAX, deckCards, addMinute, chooseAsk, joinShow, newShow, collect, eachMs, giveStickers, lastStep, liveStep, nextStep, parseAsks, parseDeck, parseReviews, reviewInput, turnOf, type ShowRecord, deckKey, DECK_READS, startOrder, startRead, chatting, STICKER_MS } from './show';

const rec = (order: string[]): ShowRecord => ({
  order, people: Object.fromEntries(order.map((u, i) => [u, { name: `Name${u}`, country: i ? 'INTL' : 'KR' }])), each: 100_000, step: 0, from: 0,
});

test('the whole talk, then questions, then the other pupil', () => {
  const r = rec(['a', 'b']);
  const seen = Array.from({ length: lastStep(r) }, (_, i) => turnOf(r, i)).map((t) => (t.kind === 'stickers' ? '' : `${t.kind}:${t.presenter}<${t.listeners}`));
  assert.deepEqual(seen, ['talk:a<b', 'ask:a<b', 'talk:b<a', 'ask:b<a']);
  assert.equal(turnOf(r, 4).kind, 'stickers');
});

test('the clock moves on by itself and "next" shortens a step', () => {
  const r = rec(['a', 'b']);
  assert.equal(liveStep(r, 39_999).step, 0);
  assert.equal(liveStep(r, 40_000).step, 1);
  assert.equal(liveStep(r, 100_000).step, 2);
  assert.equal(liveStep(r, 999_999).step, 4);
  const n = nextStep(r, 0, 10_000)!;
  assert.equal(liveStep(n, 10_000).step, 1);
  // Both pupils tap at once: the second tap must not skip a step.
  assert.equal(nextStep(n, 0, 10_001), null);
  assert.equal(liveStep(addMinute(r, 41_000), 159_999).step, 1);
});

test('listeners ask as many questions as they like, only in question time', () => {
  let r = rec(['a', 'b', 'c']);
  assert.equal(chooseAsk(r, 'a', 1, 'own', 0, 51_000), null);
  assert.equal(chooseAsk(r, 'b', 1, 'own', 0, 1000), null);
  r = chooseAsk(r, 'b', 1, 'read', 9, 51_000)!;
  r = chooseAsk(r, 'c', 1, 'own', 0, 52_000)!;
  assert.deepEqual(askedAt(r, 1).map((x) => [x.uid, x.how, x.k]), [['b', 'read', 4], ['c', 'own', 0]]);
  assert.deepEqual(askedAt(r, 3), []);
  for (let i = 0; i < 40; i++) r = chooseAsk(r, 'b', 1, 'read', 0, 53_000) ?? r;
  assert.equal(askedAt(r, 1).length, 20);
  assert.deepEqual(askedAt(r, 1)[1].uid, 'c');
});

test('stickers go to partners only, known kinds only', () => {
  const r = rec(['a', 'b']);
  assert.equal(giveStickers(r, 'a', 'a', ['fun']), null);
  assert.equal(giveStickers(r, 'x', 'a', ['fun']), null);
  assert.deepEqual(giveStickers(r, 'b', 'a', ['fun', 'bad'])!.stickers!.a.b, ['fun']);
});

test('time is shared between the presenters', () => {
  assert.equal(eachMs(12 * 60_000, 2), 262_500);
  assert.equal(eachMs(60_000, 3), 60_000);
});

test('AI answers are cut to size; nonsense is dropped; lines stay with their slide', () => {
  const d = parseDeck(JSON.stringify({ about: 'A beach', sum: { en: 'A beach.', ko: '바닷가' }, words: [{ en: 'sea', ko: '바다' }, { ko: 'x' }, null],
    say: [{ slide: 1, en: 'Hello!', ko: '안녕' }, null, { slide: 1, en: 'Look.' }, { slide: 9, en: 'Bye.' }, { en: 'x' }], asks: [{ q: 'What can you see here?' }, { q: '' }, ...'bcdefg'.split('').map((q) => ({ q }))] }));
  assert.equal(d.asks.length, ASKS_MAX);
  assert.deepEqual(d.words, [{ en: 'sea', ko: '바다' }]);
  assert.deepEqual(d.say.map((x) => x.p), [0, 0, 8, 0]);
  // One slide carries the whole talk; a wrong number lands on the last slide.
  assert.deepEqual(sayOn(d.say, 0, 1).map((x) => x.en), ['Hello!', 'Look.', 'Bye.', 'x']);
  assert.deepEqual(sayOn(d.say, 1, 2).map((x) => x.en), ['Bye.']);
  assert.equal(sayOn(undefined, 0, 1).length, 4);
  assert.ok(sayOn(undefined, 1, 3).length === 1);
  assert.equal(d.sum!.ko, '바닷가');
  assert.ok(!('about' in deckCards(d, 'k')) && !JSON.stringify(deckCards(parseDeck('{"asks":[{"q":"a"}]}'), 'k')).includes('undefined'));
  assert.deepEqual([parseDeck('sorry').asks, parseDeck('sorry').sum], [[], null]);
  assert.deepEqual(parseAsks('x'), []);
});

test('the report counts, and the AI sees no names', () => {
  let r = rec(['a', 'b']);
  r = chooseAsk(r, 'b', 1, 'own', 0, 51_000)!;
  r = giveStickers(r, 'a', 'b', ['fun', 'new'])!;
  const rows = collect({ g: r }, { b: 42 }, { b: { about: 'A beach', checks: { voice: 3 } } });
  const b = rows.find((x) => x.uid === 'b')!;
  assert.deepEqual([b.own, b.said, b.stickers.fun, b.checks.voice], [1, 42, 1, 3]);
  assert.ok(!/Namea|Nameb|"uid"/.test(reviewInput(rows)));
  assert.deepEqual(parseReviews('{"reviews":[{"n":1,"text":"Good!"},{"n":7,"text":"x"}]}', rows), { b: 'Good!' });
});

test('small talk begins for the whole room at once: all stickers given, or a moment later', () => {
  const r = { ...rec(['a', 'b']), step: 4, from: 1000 };
  assert.equal(chatting({ ...r, step: 3 }, 1000), false);
  assert.equal(chatting(r, 1000), false);
  assert.equal(chatting({ ...r, stickers: { b: { a: ['fun'] } } }, 1000), false);
  assert.equal(chatting({ ...r, stickers: { b: { a: ['fun'] }, a: { b: ['new'] } } }, 1000), true);
  assert.equal(chatting(r, 1000 + STICKER_MS), true);
  // Even a pair that uses all its time gets a quarter of the round for it.
  const full = newShow(['a', 'b'], {}, 12 * 60_000, 0);
  assert.ok(12 * 60_000 - (full.from + full.each * 2 + STICKER_MS) >= 175_000);
});

test('who starts: whoever started least, then whoever is ready, then by lot; all three in a trio', () => {
  const led = { g1: rec(['a', 'b']) };
  assert.deepEqual(startOrder(['a', 'b'], led, () => true, () => 0), ['b', 'a']);
  assert.deepEqual(startOrder(['a', 'b', 'c'], led, (u) => u === 'c', () => 0), ['c', 'b', 'a']);
  const firsts = new Set(Array.from({ length: 60 }, () => startOrder(['x', 'y'], {}, () => false)[0]));
  assert.equal(firsts.size, 2);
  const r = newShow(['a', 'b', 'c'], {}, 12 * 60_000, 0);
  assert.equal(lastStep(r), 6);
  assert.ok(r.from > 0 && liveStep(r, 0).step === 0 && r.each * 3 + r.from <= 11 * 60_000);
});

test('a latecomer presents after the others', () => {
  const r = joinShow(newShow(['a', 'b'], {}, 12 * 60_000, 0), ['c'], {});
  const t = turnOf(r, 4);
  assert.ok(t.kind === 'talk' && t.presenter === 'c' && lastStep(r) === 6);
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
