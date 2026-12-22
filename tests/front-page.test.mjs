import test from 'node:test';
import assert from 'node:assert/strict';
import { frontPage } from '../src/lib/front-page.js';
import { firstUnitHtml } from '../src/lib/link-units.js';

// Items arrive newest first, as saved in headlines.json.
const s = (title, more = {}) => ({ id: title, title, url: `https://example.org/${encodeURIComponent(title)}`, source: 'OpenAI', date: '2026-12-22T10:00:00.000Z', snippet: '', ...more });

test('most points lead, newest headlines follow, nothing shows twice', () => {
  const items = [...Array.from({ length: 12 }, (_, i) => s(`new ${i}`)), ...[10, 50, 30, 20, 40, 5].map((points) => s(`hn ${points}`, { source: 'Hacker News', points }))];
  const { lead, latest } = frontPage(items);
  assert.deepEqual(lead.map((i) => i.points), [50, 40, 30, 20, 10]);
  assert.deepEqual(latest.map((i) => i.title), Array.from({ length: 10 }, (_, i) => `new ${i}`));
});

test('a publisher story that is widely discussed leads and is not repeated under Latest', () => {
  const { lead, latest } = frontPage([s('launch', { points: 500 }), s('other')]);
  assert.deepEqual(lead.map((i) => i.title), ['launch', 'other']);
  assert.deepEqual(latest, []);
});

test('newest headlines fill in when Hacker News is quiet', () => {
  const { lead, latest } = frontPage([s('a'), s('b'), s('c'), s('d'), s('e'), s('f'), s('hn', { source: 'Hacker News', points: 9 })]);
  assert.deepEqual(lead.map((i) => i.title), ['hn', 'a', 'b', 'c', 'd']);
  assert.deepEqual(latest.map((i) => i.title), ['e', 'f']);
});

test('a brief leads, and its stories are not repeated under Latest', () => {
  const [a, b, c, d] = ['a', 'b', 'c', 'd'].map((title) => s(title));
  const { lead, latest } = frontPage([a, b, c, d, s('hn', { source: 'Hacker News', points: 900 })], { stories: [b, c, a] });
  assert.deepEqual([lead, latest], [[b, c, a], [d]]);
});

test('no headlines at all is not a crash', () => assert.deepEqual(frontPage([]), { lead: [], latest: [] }));

test('placeholder tools are skipped', () => {
  const unit = (url) => ({ slug: 'x', type: 'card', label: 'Tool', note: '', url });
  assert.match(firstUnitHtml([unit('https://example.com/REPLACE_ME'), unit('https://real.tool/')]), /real\.tool/);
  assert.equal(firstUnitHtml([unit('https://example.com/REPLACE_ME')]), '');
  assert.equal(firstUnitHtml([]), '');
});
