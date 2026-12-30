import test from 'node:test';
import assert from 'node:assert/strict';
import { basicPlan, parseReply } from './copilot';
import { countryOf } from './country';

test('AI reply: fenced JSON, bad steps dropped, numbers clamped', () => {
  const r = parseReply(
    '```json\n{"say":"좋아요","steps":[{"type":"pairs","minutes":999,"topicId":"food"},{"type":"delete_all"},{"type":"pairs","minutes":5,"topicId":"dinosaurs"},{"type":"notice","text":""},null,{"type":"extend"}]}\n```',
  );
  assert.equal(r.say, '좋아요');
  assert.deepEqual(r.steps, [
    { type: 'pairs', minutes: 30, topicId: 'food' },
    { type: 'pairs', minutes: 5, topicId: 'hello' },
    { type: 'extend' },
  ]);
});

test('AI reply: own topic needs real cards', () => {
  const cards = [1, 2, 3].map((n) => ({ q: `Q${n}?`, starter: 'I ___.', ko: '설명' }));
  const [good] = parseReply(JSON.stringify({ say: '', steps: [{ type: 'pairs', minutes: 5, custom: { ko: '공룡', en: 'Dinosaurs', cards } }] })).steps;
  assert.ok(good.type === 'pairs' && good.topicId === 'custom' && good.custom?.cards.length === 3);
  const [bad] = parseReply(JSON.stringify({ steps: [{ type: 'pairs', custom: { cards: 'x' } }] })).steps;
  assert.ok(bad.type === 'pairs' && bad.topicId === 'hello');
});

test('AI reply: plain text is shown, never run', () => {
  assert.deepEqual(parseReply('Sorry, no.'), { say: 'Sorry, no.', steps: [] });
});

test('basic plan stays within the lesson', () => {
  for (const n of [15, 30, 40, 60, 90]) {
    const sum = basicPlan(n).reduce((a, s) => a + ('minutes' in s ? s.minutes : 0), 0);
    assert.ok(sum <= n && sum >= n * 0.75, `${n}: ${sum}`);
  }
});

test('country by IP', () => {
  assert.equal(countryOf('168.126.63.1'), 'KR'); // KT DNS
  assert.equal(countryOf('211.36.128.1'), 'KR');
  assert.equal(countryOf('::ffff:168.126.63.1'), 'KR');
  assert.equal(countryOf('2001:e60::1'), 'KR'); // KT
  assert.equal(countryOf('2001:2d8::1'), 'KR'); // SKT
  assert.equal(countryOf('8.8.8.8'), 'OTHER');
  assert.equal(countryOf('202.188.0.133'), 'OTHER'); // Malaysia
  assert.equal(countryOf('2001:4860:4860::8888'), 'OTHER');
  for (const x of ['127.0.0.1', '192.168.0.4', '::1', 'fe80::1', '', 'junk', undefined]) assert.equal(countryOf(x), '');
});
