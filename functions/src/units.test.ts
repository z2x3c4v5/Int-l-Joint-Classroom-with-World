import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readKeys, UNITS } from './units';
import { newLesson, parseLesson, smallCards } from './smalltalk';

test('every unit can carry a 1:1 without AI', () => {
  for (const u of UNITS) {
    const l = newLesson('', '', { unit: u.id })!;
    assert.equal(l.ko, u.ko);
    assert.equal(l.cards.length, 5, u.id);
    assert.ok(l.cards.every((c) => c.q.endsWith('?') && c.starter && c.ko), u.id);
    assert.equal(l.asks!.length, 3);
    assert.ok(l.say!.length >= 4 && u.small.picks.length >= 5 && u.small.picks.every((p) => p.e && p.en && p.ko), u.id);
    assert.equal(u.keys.length, u.kos.length);
    const talk = smallCards('room', { lesson: l });
    assert.equal(talk[1].q, u.small.q, 'the unit comes right after "how do you feel"');
    assert.ok(talk.length > 8 && !talk.some((c) => l.cards.some((x) => x.q === c.q)), 'nothing is asked twice');
    assert.equal(new Set(talk.map((c) => c.q)).size, talk.length);
    assert.ok(!JSON.stringify(l).includes('undefined'));
  }
  assert.equal(new Set(UNITS.map((u) => u.id)).size, UNITS.length);
});

test("the teacher's own expressions come first", () => {
  const l = newLesson('', '', { unit: 'job', keys: 'What would you like to be? I would like to be ___.\nI can do it.' })!;
  assert.equal(l.cards[0].q, 'What would you like to be?');
  assert.equal(l.cards[0].starter, 'I would like to be ___.');
  assert.equal(l.asks![0].begin, 'What would you …');
  assert.deepEqual(l.say!.slice(0, 2), ['I would like to be ___.', 'I can do it.']);
  const own = newLesson('공룡', 'Dinosaurs', { keys: 'What does it eat? It eats ___.' })!;
  assert.equal(own.cards[0].q, 'What does it eat?');
  const ai = parseLesson(JSON.stringify({ cards: [1, 2, 3].map((n) => ({ q: `Q${n}?`, starter: 'A', ko: 'k' })), small: [] }), own);
  assert.deepEqual(ai.cards.map((c) => c.q), ['What does it eat?', 'Q1?', 'Q2?', 'Q3?']);
  assert.equal(ai.keys, own.keys);
  assert.deepEqual(readKeys('\n\n').cards, []);
});
