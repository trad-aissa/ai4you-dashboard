import test from 'node:test';
import assert from 'node:assert/strict';
import { briefIsDue, pickCandidates, recentPosts, storyProblem, writeBrief } from '../scripts/brief.mjs';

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
  ['a character that breaks the RSS feed', { title: 'LFM3 is faster\u0000' }, /control character/],
  ['the same at the end, where trimming would hide it', { title: 'LFM3 is faster\f' }, /control character/],
]) test(name, () => { const got = storyProblem({ ...good, ...change }, source); problem ? assert.match(got, problem) : assert.equal(got, null); });

const reply = (answer, more = {}) => ({ model: 'claude-opus-5-6', stop_reason: 'end_turn', content: [{ type: 'thinking', thinking: '' }, { type: 'text', text: JSON.stringify(answer) }],
  usage: { input_tokens: 10_000, output_tokens: 1_000, iterations: null }, ...more }); // costs $0.06
const claude = (...replies) => {
  const requests = [];
  const finalMessage = async () => { const next = replies.shift(); if (next instanceof Error) throw next; return next; };
  return { requests, beta: { messages: { stream: (request, { signal }) => { requests.push({ ...request, signal }); return { finalMessage }; } } } };
};
const draft = (...numbers) => reply({ stories: numbers.map((post) => ({ post, title: `Title ${'abcdefgh'[post - 1]}`, summary: 'OpenAI says so.', why: 'It helps.' })) });
const verdicts = (...list) => reply({ checks: list.map(([post, verdict]) => ({ post, verdict, reason: verdict === 'ok' ? '' : 'Not in the post.' })) });
const posts = Array.from({ length: 8 }, () => post('OpenAI'));
const { signal } = new AbortController();
const run = async (...replies) => { const client = claude(...replies); return { ...await writeBrief({ posts, covered: ['Old news'], now: NOW, client, signal }), requests: client.requests }; };

const ok = (...numbers) => numbers.map((number) => [number, 'ok']);
const urls = ({ brief }) => brief.stories.map((story) => story.url);

test('links, sources and dates are ours', async () => {
  const { brief, attempt } = await run(draft(2, 1, 3), verdicts(...ok(1, 2, 3)));
  const { url, source, date } = posts[1];
  assert.deepEqual(brief.stories[0], { title: 'Title b', summary: 'OpenAI says so.', why: 'It helps.', source, url, date });
  assert.deepEqual([brief.day, brief.written, brief.stories.length], ['2026-12-22', '2026-12-22T05:17:00.000Z', 3]);
  assert.deepEqual(attempt, { day: '2026-12-22', at: '2026-12-22T05:17:00.000Z', result: 'written', stories: 3, dropped: [], model: 'claude-opus-5-6', read: 20_000, written: 2_000, usd: 0.12 });
});

test('what is sent', async () => {
  const { requests } = await run(draft(2, 1, 3), verdicts(...ok(1, 2, 3)));
  const isStrict = (part) => {
    if (part.type === 'object') assert.deepEqual([part.additionalProperties, part.required], [false, Object.keys(part.properties)]);
    for (const inner of Object.values(part)) if (inner && typeof inner === 'object') isStrict(inner);
  };
  assert.equal(requests.length, 2);
  for (const { system, messages, output_config: { effort, format }, signal: limit, ...rest } of requests) {
    // Nothing else is sent, so no tools and no thinking.
    assert.deepEqual(rest, { model: 'claude-opus-5-6', max_tokens: 16_000, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' });
    assert.deepEqual([effort, format.type, limit], ['medium', 'json_schema', signal]);
    isStrict(format.schema);
  }
  const [writer, checker] = requests.map((request) => JSON.parse(request.messages[0].content));
  // No dates: a story that names one fails the number check, unless the post's text prints it.
  assert.deepEqual(writer, { already_covered: ['Old news'], posts: posts.map(({ source, title, text }, i) => ({ post: i + 1, source, title, text })) });
  assert.deepEqual(checker.map((item) => [item.post, item.source_title, item.source_text, item.title]),
    [[2, posts[1].title, posts[1].text, 'Title b'], [1, posts[0].title, posts[0].text, 'Title a'], [3, posts[2].title, posts[2].text, 'Title c']]);
});

test('a story without an ok is dropped, and 2 stories are no brief', async () => {
  const { brief, attempt } = await run(draft(1, 2, 3, 4), verdicts(...ok(1, 2), [3, 'unsupported']));
  assert.deepEqual([brief, attempt.result, attempt.stories], [null, 'too few stories', 0]);
  assert.deepEqual(attempt.dropped, [{ url: posts[2].url, reason: 'Not in the post.' }, { url: posts[3].url, reason: 'not checked' }]);
});

test('with fewer than 3 usable stories, no second call is paid for', async () => {
  const { attempt, requests } = await run(draft(1, 2));
  assert.deepEqual([attempt.result, attempt.usd, requests.length], ['too few stories', 0.06, 1]);
});

test('a story that our checks drop is not sent to the second call', async () => {
  const four = draft(1, 2, 3, 4);
  four.content[1].text = four.content[1].text.replace('Title d', 'Title 99');
  const result = await run(four, verdicts(...ok(1, 2, 3)));
  assert.deepEqual(urls(result), posts.slice(0, 3).map((p) => p.url));
  assert.deepEqual(JSON.parse(result.requests[1].messages[0].content).map((item) => item.post), [1, 2, 3]);
  assert.match(result.attempt.dropped[0].reason, /number.*99/);
});

test('the same post twice, a post that does not exist and too many stories', async () => {
  const result = await run(draft(1, 1, 99, 2, 3, 4, 5, 6), verdicts(...ok(1, 2, 3, 4, 5, 6)));
  assert.deepEqual(urls(result), posts.slice(0, 5).map((p) => p.url));
});

test('one bad verdict outweighs an ok for the same story', async () => {
  const result = await run(draft(1, 2, 3, 4), verdicts(...ok(1, 2, 3, 4), [4, 'unsupported']));
  assert.deepEqual(urls(result), posts.slice(0, 3).map((p) => p.url));
});

for (const stop_reason of ['refusal', 'max_tokens', 'schema_enforcement_failed']) test(`nothing is published after ${stop_reason}`, async () => {
  const first = await run({ ...draft(1, 2, 3), stop_reason });
  assert.deepEqual([first.brief, first.attempt.result, first.attempt.usd, first.requests.length], [null, stop_reason, 0.06, 1]);
  const second = await run(draft(1, 2, 3), { ...verdicts(...ok(1, 2, 3)), stop_reason });
  assert.deepEqual([second.brief, second.attempt.result, second.attempt.usd], [null, stop_reason, 0.12]);
});

test('an error costs the brief, and the public log never shows the API\'s own message', async () => {
  for (const [more, result] of [
    [{ status: 529, type: 'overloaded_error' }, 'error: 529 overloaded_error'],
    [{ status: undefined, type: null, name: 'APIUserAbortError' }, 'error: APIUserAbortError'],
    [{}, 'error: Failed for organization 1234'],
  ]) {
    const { brief, attempt } = await run(draft(1, 2, 3), Object.assign(new Error('Failed for organization 1234'), more));
    assert.deepEqual([brief, attempt.result, attempt.usd], [null, result, 0.06]);
  }
});

test('an answer from a fallback model costs both attempts', async () => {
  const written = draft(1, 2, 3);
  written.usage.iterations = [{ type: 'message', model: 'claude-opus-5-6', input_tokens: 10_000, output_tokens: 0 },
    { type: 'fallback_message', model: 'claude-opus-4-8', input_tokens: 10_000, output_tokens: 1_000 }];
  const { attempt } = await run(written, new Error('stop'));
  assert.deepEqual([attempt.usd, attempt.read, attempt.written], [0.115, 20_000, 1_000]);
});
