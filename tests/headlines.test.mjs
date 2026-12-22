import test from 'node:test';
import assert from 'node:assert/strict';
import { cutSnippet, mixHeadlines, parseAnthropicNews, printsDay } from '../scripts/headlines.mjs';

const NOW = Date.parse('2026-12-22T12:00:00Z');
let n = 0;
const item = (source, hoursAgo, more = {}) => {
  n++;
  return { id: `id${n}`, title: `Story ${n}`, url: `https://example.org/${n}`, source, date: new Date(NOW - hoursAgo * 3_600_000).toISOString(), snippet: '', ...more };
};

test('snippets end at a whole word', () => {
  assert.equal(cutSnippet('Short text.'), 'Short text.');
  assert.equal(cutSnippet('alpha beta, gamma', 12), 'alpha beta…');
  assert.ok(cutSnippet('word '.repeat(80)).length <= 221);
});

test('a busy source cannot push out a quiet one', () => {
  const busy = Array.from({ length: 100 }, (_, i) => item('TechCrunch', i / 10));
  const quiet = Array.from({ length: 6 }, (_, i) => item('Google DeepMind', 150 + i));
  const mix = mixHeadlines([...busy, ...quiet], [], NOW);
  assert.equal(mix.length, 80);
  assert.equal(mix.filter((i) => i.source === 'Google DeepMind').length, 5);
  assert.deepEqual(mix, mix.toSorted((a, b) => b.date.localeCompare(a.date)));
});

test('Hacker News gives its 10 most discussed stories of the last 48 hours', () => {
  const hn = Array.from({ length: 15 }, (_, i) => item('Hacker News', 1 + i, { points: 100 + i }));
  const savedBeforeThisChange = item('Hacker News', 1); // no points field
  const mix = mixHeadlines([...hn, item('Hacker News', 49, { points: 9999 })], [savedBeforeThisChange], NOW);
  assert.deepEqual(mix.map((i) => i.points).sort((a, b) => a - b), [105, 106, 107, 108, 109, 110, 111, 112, 113, 114]);
});

test('a story in a feed and on Hacker News shows once, with its points', () => {
  const mix = mixHeadlines([item('OpenAI', 5, { url: 'https://openai.com/index/voyager' }),
    item('Hacker News', 4, { url: 'https://www.openai.com/index/voyager/?utm_source=hn', points: 527, comments: 390 })], [], NOW);
  assert.equal(mix.length, 1);
  assert.deepEqual([mix[0].source, mix[0].points, mix[0].comments], ['OpenAI', 527, 390]);
});

test('a saved story keeps its publisher and gets fresh points', () => {
  const url = 'https://www.anthropic.com/claude-opus-5-6';
  const mix = mixHeadlines([item('Hacker News', 1, { url, points: 900, comments: 80 })], [item('Anthropic', 3, { url, points: 500, comments: 40 })], NOW);
  assert.deepEqual(mix.map((i) => [i.source, i.points, i.comments]), [['Anthropic', 900, 80]]);
});

test('points expire after 48 hours', () => {
  assert.equal(mixHeadlines([], [item('OpenAI', 50, { points: 900 })], NOW)[0].points, undefined);
});

test('saved stories stay when every feed fails', () => {
  assert.equal(mixHeadlines([], [item('OpenAI', 3), item('The Verge', 5)], NOW).length, 2);
});

test('a broken address is dropped instead of stopping the job', () => {
  assert.deepEqual(mixHeadlines([item('OpenAI', 1, { url: 'https://' })], [item('OpenAI', 2, { title: 'Good' })], NOW).map((i) => i.title), ['Good']);
});

test('skips stories over 14 days old, and future ones until their time comes', () => {
  assert.deepEqual(mixHeadlines([item('OpenAI', 15 * 24), item('OpenAI', -3)], [], NOW), []);
});

test('reads posts and launches from the Anthropic news page once each, without topic links', () => {
  const html = `<a href="/science">Science</a><time>Dec 17, 2026</time><a href="/conjectures"><img></a><a href="/conjectures">Claude Conjectures</a>
    <time>Dec 18, 2026</time><a href="/news/policy">Policy</a><a href="/news/speed-limit">Speed limit</a>
    <time>Dec 17, 2026</time><a href="/science">Science</a><a href="/conjectures">Claude Conjectures</a>`;
  assert.deepEqual(parseAnthropicNews(html), [{ path: '/conjectures', day: '2026-12-17' }, { path: '/news/speed-limit', day: '2026-12-18' }]);
  assert.deepEqual(parseAnthropicNews('<h1>Something went wrong</h1>'), []);
});

test('an Anthropic page is a post only if it prints the day the news page lists for it', () => {
  assert.ok(printsDay('<p>Dec 9, 2026</p>', '2026-12-09'));
  assert.ok(printsDay('<p>December 9, 2026</p>', '2026-12-09'));
  assert.ok(!printsDay('<h1>Careers</h1><p>Dec 19, 2026</p><script>"Dec 9, 2026"</script>', '2026-12-09'));
});
