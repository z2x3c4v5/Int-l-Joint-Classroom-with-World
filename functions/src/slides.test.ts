import { test } from 'node:test';
import assert from 'node:assert/strict';
import { showsFile } from './slides';

const name = 'presentations/A-1/stage-u1-p0/1700000000000.jpg';
const url = (n: string, host = 'https://firebasestorage.googleapis.com') =>
  `${host}/v0/b/demo.appspot.com/o/${encodeURIComponent(n)}?alt=media&token=x`;

test('a check result only counts for the file that was checked', () => {
  assert.equal(showsFile(url(name), 'demo.appspot.com', name), true);
  assert.equal(showsFile(url(name.replace('1700', '1800')), 'demo.appspot.com', name), false);
  assert.equal(showsFile(url(name, 'https://evil.example'), 'demo.appspot.com', name), false);
  assert.equal(showsFile(url(name), 'other.appspot.com', name), false);
  for (const bad of [undefined, null, '', 'nonsense']) assert.equal(showsFile(bad, 'demo.appspot.com', name), false);
});
