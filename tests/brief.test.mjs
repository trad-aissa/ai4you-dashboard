import test from 'node:test';
import assert from 'node:assert/strict';
import { briefIsDue, pickCandidates, recentPosts, storyProblem } from '../scripts/brief.mjs';

const at = (time) => Date.parse(`2026-12-22T${time}Z`);
const NOW = at('05:17:00');
let n = 0;
const post = (source, hoursAgo = 1, text = 'word '.repeat(100)) =>
  ({ title: `Post ${++n}`, url: `https://example.org/${n}`, source, date: new Date(NOW - hoursAgo * 3_600_000).toISOString(), text });

test('one brief a day, after 05:00 UTC, with 3 tries at most', () => {
  const due = (now, days = [], tries = 0, day = '2026-12-22') => briefIsDue({ now, days, log: Array(tries).fill({ day }) });
  assert.deepEqual([due(at('04:59:59')), due(at('05:00:00')), due(NOW, ['2026-12-22'])], [false, true, false]);
  assert.deepEqual([due(NOW, ['2026-12-21'], 2), due(NOW, [], 3), due(NOW, [], 3, '2026-12-21')], [true, false, true]);
});
test('offers recent posts from the open sources that no recent brief used', () => {
  const used = post('OpenAI');
  const open = ['OpenAI', 'Anthropic', 'Google DeepMind', 'Google AI', 'Hugging Face', 'Simon Willison', 'MIT Technology Review'].map((source) => post(source, 35.9));
  const closed = ['The Verge', 'Ars Technica', 'TechCrunch', 'Hacker News'].map((source) => post(source));
  assert.deepEqual(recentPosts([...open, ...closed, used, post('OpenAI', 36.1)], new Set([used.url]), NOW), open);
});
test('4 per source, the newest 20 in all, long posts are cut and short ones take no place', () => {
  const five = (source, text) => Array.from({ length: 5 }, () => post(source, 2, text));
  const sources = ['OpenAI', 'Anthropic', 'Google AI', 'Google DeepMind', 'Hugging Face'];
  const picked = pickCandidates([post('OpenAI', 1, 'x'.repeat(399)), ...sources.flatMap((source) => five(source, 'x'.repeat(20_000))), ...five('Simon Willison')]);
  assert.deepEqual(picked.map((p) => [p.source, p.text.length]), sources.flatMap((source) => Array(4).fill([source, 12_000])));
});

const source = { title: 'Up to 4.5x faster LFM3', text: 'LFM3 makes 1,353 tokens per second with GPT‑6.3 in five steps, 40% fewer. We train our models to behave safely, follow user instructions, collaborate well with humans, and be honest.' };
const good = { title: 'Liquid AI speeds up LFM3 4.5x', summary: 'Liquid AI says LFM3 makes 1353 tokens per second with GPT-6.3 in 5 steps, 40% fewer.', why: 'Small models run on phones.' };
for (const [name, change, problem] of [
  ['a true story passes, whatever style its numbers have', {}, null],
  ['6 is not 6.3', { summary: 'It takes 6 steps.' }, /number.*\b6\b/],
  ['45 is not 4.5', { title: 'LFM3 is 45x faster' }, /number.*45/],
  ['11 copied words pass', { summary: 'It can “train our models to behave safely, follow user instructions, collaborate well”.' }, null],
  ['12 copied words do not, whatever the quotes and case', { summary: '“WE train our models to behave safely – follow user instructions – collaborate well”' }, /copies/],
  ['a web address', { why: 'Try it on claude.ai today.' }, /web address/],
  ['a long title', { title: 'x'.repeat(91) }, /90 characters/],
  ['a long summary', { summary: 'word '.repeat(46) }, /45 words/],
  ['a long reason', { why: 'word '.repeat(31) }, /30 words/],
  ['an empty field', { why: ' ' }, /empty/],
]) test(name, () => { const got = storyProblem({ ...good, ...change }, source); problem ? assert.match(got, problem) : assert.equal(got, null); });
