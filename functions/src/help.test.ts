import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HINTS_PER_ROUND, VOICE_MS, VOICES_PER_ROUND, parseHint, takeHint, takeVoice, targetFor, type RoomHelp } from './help';
import { cardNow, TOPICS } from './topics';

test('one hint per question, and only a few per round', () => {
  let h: RoomHelp | null = null;
  for (let card = 0; card < HINTS_PER_ROUND; card++) {
    h = takeHint(h, card) as RoomHelp;
    assert.equal(typeof h, 'object');
    assert.equal(takeHint(h, card), 'busy');
  }
  assert.equal(takeHint(h, 9), 'used');
});

test('interpreting is 20 seconds, one at a time, and runs out', () => {
  let h: RoomHelp | null = null;
  let now = 1_000_000;
  for (let i = 0; i < VOICES_PER_ROUND; i++) {
    h = takeVoice(h, 'a', now) as RoomHelp;
    assert.equal(h.voiceUntil - h.voiceFrom, VOICE_MS);
    assert.equal(takeVoice(h, 'b', now + 5000), 'busy');
    now = h.voiceUntil + 1;
  }
  assert.equal(takeVoice(h, 'a', now), 'used');
});

test('each voice goes into the other school\'s language', () => {
  assert.equal(targetFor('a', { a: 'KR', b: 'INTL' }), 'en');
  assert.equal(targetFor('b', { a: 'KR', b: 'INTL' }), 'ko');
  assert.equal(targetFor('a', { a: 'KR', b: 'KR' }), null);
  assert.equal(targetFor('x', { a: 'KR', b: 'INTL' }), null);
});

test('AI hints are cut to size; nonsense is dropped', () => {
  assert.equal(parseHint('{"lines":[{"en":"I like it.","ko":"좋아"},{"ko":"x"},{"en":"And you?"},{"en":"no"}]}').length, 2);
  assert.deepEqual(parseHint('sorry'), []);
});

test('the server knows which card a room is on', () => {
  const s = { topicId: 'food', custom: null, startedAt: 0, plannedMs: 300_000, pictures: [{ cards: [] }] };
  assert.equal(cardNow(s, null, 61_000).card, TOPICS.find((t) => t.id === 'food')!.cards[1]);
  assert.equal(cardNow(s, 0, 125_000).i, 2);
});
