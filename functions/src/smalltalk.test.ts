import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RESCUE, SMALL_TALK, newLesson, parseLesson, pickKey, pickOf, smallAt, smallCards, smallNumber } from './smalltalk';
import { basicPlan } from './copilot';
import { AWAY_CITIES, HOME_CITIES, newWorld, parseWeather, weatherUrl, withWeather, worldCards } from './world';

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
  const a = smallCards('grp-1', { lesson });
  assert.deepEqual(a, smallCards('grp-1', { lesson }));
  assert.equal(a.length, SMALL_TALK.length + 2);
  assert.equal(new Set(a.map((c) => c.q)).size, a.length);
  assert.deepEqual([a[1].q, a[3].q], ['T1', 'T2']);
  const slides = [[{ q: 'S1', ko: '', picks: [] }], [], [{ q: 'S3', ko: '', picks: [] }]];
  const world = { ...newWorld('busan', 'kualalumpur')!, w: parseWeather([{ current: { temperature_2m: 1.6, weather_code: 0 } }, { current: { temperature_2m: 31.2, weather_code: 80 } }]) };
  const b = smallCards('grp-1', { lesson, slides, world, at: Date.UTC(2026, 11, 30, 3) });
  assert.deepEqual(b.slice(1, 5).map((c) => c.q), ['S1', 'S3', 'Which city is hotter now?', 'T1']);
  assert.equal(new Set(b.map((c) => c.q)).size, b.length);
});

test('both tap next at once: one question on; earlier rounds do not count', () => {
  const i = smallAt(3, [smallNumber(3, 2), undefined, smallNumber(2, 9)]);
  assert.equal(i, 2);
  assert.equal(smallAt(3, [smallNumber(3, i + 1), smallNumber(3, i + 1)]), 3);
  assert.equal(pickOf(pickKey(3, 2, 4), 3, 2), 4);
  assert.equal(pickOf(pickKey(3, 1, 4), 3, 2), null);
  assert.equal(pickOf('junk', 3, 2), null);
});

test('every question goes on: a follow-up with a way to begin the answer', () => {
  for (const c of SMALL_TALK) assert.ok(c.more?.q.endsWith('?') && c.more.ko.endsWith('?') && c.more.a, c.q);
});

test('weather and time become quizzes with the right answer', () => {
  const at = Date.UTC(2026, 11, 30, 3); // noon in Korea
  const w = newWorld('busan', 'kualalumpur')!;
  assert.match(weatherUrl(w), /latitude=35.18,3.14&longitude=129.08,101.69&current=temperature_2m,weather_code$/);
  const [time, ...none] = worldCards(w, at);
  assert.equal(none.length, 0);
  assert.deepEqual([time.right, time.fact!.en, time.picks[1].ko], [1, '🕐 Busan 12:00 PM · Kuala Lumpur 11:00 AM', '부산이 더 빨라']);
  assert.equal(worldCards(newWorld('jeju', 'tokyo')!, at)[0].right, 0);
  assert.equal(worldCards(newWorld('jeju', 'sydney')!, at)[0].right, 2);
  const cards = worldCards({ ...w, at, w: [{ t: 2, sky: 'sunny' }, { t: 31, sky: 'rainy' }] }, at);
  assert.deepEqual([cards[0].right, cards[0].fact!.ko], [1, '☀️ 부산 2°C, 맑음 · 🌧️ 쿠알라룸푸르 31°C, 비']);
  assert.deepEqual(cards.map((c) => c.q).slice(1, 3), ['What do you do on a hot day?', 'What do you do on a cold day?']);
  assert.deepEqual([newWorld('busan', 'mars'), parseWeather({ error: true }), parseWeather([{}, {}]), worldCards(null, at)], [null, null, null, []]);
  const good = [{ t: 3.4, sky: 'sunny' }, { t: 31, sky: 'rainy' }];
  assert.deepEqual(withWeather(w, { home: 'busan', away: 'kualalumpur', w: good }, 9), { ...w, at: 9, w: [{ t: 3, sky: 'sunny' }, good[1]] });
  for (const bad of [{ home: 'seoul', away: 'kualalumpur', w: good }, { home: 'busan', away: 'kualalumpur', w: [good[0], { t: 999, sky: 'x' }] }, {}]) assert.equal(withWeather(w, bad, 9), w);
  for (const c of [...HOME_CITIES, ...AWAY_CITIES]) new Intl.DateTimeFormat('en-US', { timeZone: c.tz });
});

test('basic plan is built around the topic', () => {
  assert.ok(basicPlan(40, true).some((s) => s.type === 'pairs' && s.topicId === 'lesson'));
  assert.ok(basicPlan(40).some((s) => s.type === 'show'));
});
