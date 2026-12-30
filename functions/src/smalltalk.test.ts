import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RESCUE, SMALL_TALK, newLesson, parseLesson, pickKey, pickOf, smallAt, smallCards, smallNumber } from './smalltalk';
import { basicPlan } from './copilot';

test('every small-talk answer is a sentence with a meaning, and easy to tell apart', () => {
  for (const c of SMALL_TALK) {
    assert.ok(c.q.endsWith('?') && c.ko.endsWith('?') && c.picks.length >= 4, c.q);
    assert.equal(new Set(c.picks.map((p) => p.en)).size, c.picks.length);
    for (const p of [...c.picks, ...RESCUE]) assert.ok(p.e && /[.!?]$/.test(p.en) && /[가-힣]/.test(p.ko) && p.en.length <= 34, p.en);
  }
});

test('a topic works at once, in one language or two', () => {
  const l = newLesson('  부산의 주요 관광지 ', '')!;
  assert.deepEqual([l.ko, l.en, l.cards.length, l.small.length], ['부산의 주요 관광지', '부산의 주요 관광지', 5, 0]);
  assert.equal(newLesson('부산', 'Busan')!.en, 'Busan');
  assert.equal(newLesson(' ', undefined), null);
});

test('AI topic: translates, keeps the teacher\'s words, drops nonsense', () => {
  const picks = [1, 2, 3].map((n) => ({ e: '🏖️', en: `I like ${n}.`, ko: '바다' }));
  const raw = JSON.stringify({ ko: '딴말', en: 'Famous places', cards: [1, 2, 3].map((n) => ({ q: `Q${n}?`, starter: 's', ko: 'k' })), small: [{ q: 'Sea?', ko: '바다?', picks }, { q: 'x', picks: [] }, null] });
  const one = parseLesson(raw, newLesson('부산 관광지', '')!);
  assert.deepEqual([one.en, one.cards.length, one.small.length], ['Famous places', 3, 1]);
  const two = parseLesson(raw, newLesson('부산 관광지', 'Busan')!);
  assert.deepEqual([two.ko, two.en], ['부산 관광지', 'Busan']);
  assert.equal(parseLesson('sorry', two).cards.length, 5);
});

test('a room shares one order; the topic comes early', () => {
  const lesson = { ...newLesson('부산', 'Busan')!, small: [{ q: 'T1', ko: '', picks: [] }, { q: 'T2', ko: '', picks: [] }] };
  const a = smallCards('grp-1', lesson);
  assert.deepEqual(a, smallCards('grp-1', lesson));
  assert.equal(a.length, SMALL_TALK.length + 2);
  assert.equal(new Set(a.map((c) => c.q)).size, a.length);
  assert.deepEqual([a[1].q, a[3].q], ['T1', 'T2']);
});

test('both tap next at once: one question on; earlier rounds do not count', () => {
  const i = smallAt(3, [smallNumber(3, 2), undefined, smallNumber(2, 9)]);
  assert.equal(i, 2);
  assert.equal(smallAt(3, [smallNumber(3, i + 1), smallNumber(3, i + 1)]), 3);
  assert.equal(pickOf(pickKey(3, 2, 4), 3, 2), 4);
  assert.equal(pickOf(pickKey(3, 1, 4), 3, 2), null);
  assert.equal(pickOf('junk', 3, 2), null);
});

test('basic plan is built around the topic', () => {
  assert.ok(basicPlan(40, true).some((s) => s.type === 'pairs' && s.topicId === 'lesson'));
  assert.ok(basicPlan(40).some((s) => s.type === 'show'));
});
