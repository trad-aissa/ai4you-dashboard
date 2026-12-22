import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanHits, hnLine, hnUrl } from '../src/lib/hn.js';

// A search result as hn.algolia.com returns it.
const hit = (title, more = {}) => ({ title, url: 'https://example.org/a', points: 50, num_comments: 3, created_at: '2026-12-21T10:00:00Z', ...more });
const kept = (...hits) => cleanHits(hits).map((s) => s.title);

test('keeps stories about AI or a big AI name', () => {
  const titles = ['Goodbye, Anthropic', 'OpenAI Voyager', "Everyone's Gemini chat titles", 'FAA pushes for A.I. in towers', 'Open-source LLM research'];
  assert.deepEqual(kept(...titles.map((t) => hit(t))), titles);
});

test('drops other topics, text posts, unsafe links and swearing', () => {
  assert.deepEqual(kept(hit('Rust 2.0 released'), hit('Paid maid service'), hit('Ask HN: Future of AI?', { url: undefined }),
    hit('AI news', { url: 'javascript:alert(1)' }), hit('The whole AI shitshow')), []);
});

test('returns the fields the site uses', () => {
  assert.deepEqual(cleanHits([hit('OpenAI Voyager')]),
    [{ title: 'OpenAI Voyager', url: 'https://example.org/a', date: '2026-12-21T10:00:00.000Z', points: 50, comments: 3 }]);
});

test('points and comments are numbers, whatever Hacker News sends', () => {
  const [story] = cleanHits([hit('OpenAI Voyager', { points: '<img src=x onerror=alert(1)>', num_comments: '<b>9</b>' })]);
  assert.deepEqual([story.points, story.comments], [0, 0]);
});

test('works in browsers without URL.canParse, such as Safari 16', (t) => {
  const { canParse } = URL;
  t.after(() => { URL.canParse = canParse; });
  delete URL.canParse;
  assert.deepEqual(kept(hit('OpenAI Voyager')), ['OpenAI Voyager']);
});

test('asks for recent, popular stories by title', () => {
  const url = new URL(hnUrl({ since: 1_797_700_000_000, newestFirst: true }));
  assert.equal(url.origin + url.pathname, 'https://hn.algolia.com/api/v1/search_by_date');
  // Both word lists are needed: an empty query returns stories about anything.
  assert.deepEqual(Object.fromEntries(url.searchParams), {
    query: 'AI LLM OpenAI Anthropic Claude ChatGPT Gemini GPT', optionalWords: 'AI,LLM,OpenAI,Anthropic,Claude,ChatGPT,Gemini,GPT',
    tags: 'story', hitsPerPage: '100', typoTolerance: 'false', restrictSearchableAttributes: 'title',
    numericFilters: 'created_at_i>1797700000,points>=20',
  });
  assert.equal(new URL(hnUrl({ since: 0 })).pathname, '/api/v1/search');
});

test('writes points and comments in words', () => {
  assert.equal(hnLine({ points: 1706, comments: 894 }), '1,706 points · 894 comments');
  assert.equal(hnLine({ points: 20, comments: 1 }), '20 points · 1 comment');
  assert.equal(hnLine({}), '');
});
