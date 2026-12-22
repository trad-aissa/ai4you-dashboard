import test from 'node:test';
import assert from 'node:assert/strict';
import { arabicEdition, briefIsDue, pickCandidates, recentPosts, storyProblem, writeBrief } from '../scripts/brief.mjs';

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

test('a percentage tied to a reasoning effort must keep that condition', () => {
  const post = { title: 'Test results', text: 'At maximum reasoning effort, 90% of designs passed. A different test scored 30%.' };
  const check = (summary) => storyProblem({ title: 'Test results', summary, why: 'Other settings may differ.' }, post);
  assert.match(check('OpenAI says 90% of designs passed.'), /maximum.*effort/);
  assert.match(check('OpenAI says 90 percent passed at low effort.'), /maximum.*effort/);
  assert.equal(check('OpenAI says 90% passed at maximum effort.'), null);
  assert.equal(check('Another test scored 30%.'), null);
});

const reply = (answer, more = {}) => ({ model: 'claude-opus-5-6', stop_reason: 'end_turn', content: [{ type: 'thinking', thinking: '' }, { type: 'text', text: JSON.stringify(answer) }],
  usage: { input_tokens: 10_000, output_tokens: 1_000, iterations: [{ type: 'message', model: null, input_tokens: 10_000, output_tokens: 1_000 }] }, ...more }); // costs $0.06
const claude = (...replies) => {
  const requests = [];
  const finalMessage = async () => { const next = replies.shift(); if (next instanceof Error) throw next; return next; };
  return { requests, beta: { messages: { stream: (request, { signal }) => { requests.push({ ...request, signal }); return { finalMessage }; } } } };
};
const draft = (...numbers) => reply({ stories: numbers.map((post) => ({ post, companies: [], title: `Title ${'abcdefgh'[post - 1]}`, summary: 'OpenAI says so.', why: 'It helps.' })) });
const verdicts = (...list) => reply({ checks: list.map(([post, verdict]) => ({ post, verdict, reason: verdict === 'ok' ? '' : 'Not in the post.' })) });
const rewrites = (...list) => reply({ stories: list.map(([post, title]) => ({ post, title, summary: 'OpenAI says so.', why: 'It helps.' })) });
const posts = ['OpenAI', 'Anthropic', 'Hugging Face', 'OpenAI', 'Anthropic', 'Hugging Face', 'Google AI', 'Google AI'].map((source) => post(source));
const { signal } = new AbortController();
const runOn = (posts) => async (...replies) => { const client = claude(...replies); return { ...await writeBrief({ posts, covered: ['Old news'], now: NOW, client, signal }), requests: client.requests }; };
const run = runOn(posts);

const ok = (...numbers) => numbers.map((number) => [number, 'ok']);
const urls = ({ brief }) => brief.stories.map((story) => story.url);
const titles = ({ brief }) => brief.stories.map((story) => story.title);
const sentTo = ({ requests }, call) => JSON.parse(requests[call - 1].messages[0].content);

test('links, sources and dates are ours', async () => {
  const { brief, attempt } = await run(draft(2, 1, 3), verdicts(...ok(1, 2, 3)));
  const { url, source, date } = posts[1];
  assert.deepEqual(brief.stories[0], { title: 'Title b', summary: 'OpenAI says so.', why: 'It helps.', source, url, date });
  assert.deepEqual([brief.day, brief.written, brief.stories.length], ['2026-12-22', '2026-12-22T05:17:00.000Z', 3]);
  assert.deepEqual(attempt.calls, Array(2).fill({ model: 'claude-opus-5-6', read: 10_000, written: 1_000, usd: 0.06 }));
  assert.deepEqual(attempt, { calls: attempt.calls, day: '2026-12-22', at: '2026-12-22T05:17:00.000Z', result: 'written', stories: 3, dropped: [], rewritten: [], model: 'claude-opus-5-6', read: 20_000, written: 2_000, usd: 0.12 });
});

test('what is sent', async () => {
  const { requests } = await run(draft(2, 1, 3), verdicts(...ok(1, 2), [3, 'unsupported']), rewrites([3, 'New c']), verdicts(...ok(3)));
  const isStrict = (part) => {
    if (part.type === 'object') assert.deepEqual([part.additionalProperties, part.required], [false, Object.keys(part.properties)]);
    for (const inner of Object.values(part)) if (inner && typeof inner === 'object') isStrict(inner);
  };
  assert.deepEqual(requests.map(({ system }) => system.split(' ', 2)[1]), ['write', 'check', 'correct', 'check']);
  assert.ok(requests[0].output_config.format.schema.properties.stories.items.required.includes('companies'));
  assert.match(requests[2].system, /title.*attribute/i);
  assert.match(requests[2].system, /one short sentence/i);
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

test('a story without an ok is not published, and 2 stories are no brief', async () => {
  const { brief, attempt } = await run(draft(1, 2, 3, 4), verdicts(...ok(1, 2), [3, 'unsupported']), rewrites());
  assert.deepEqual([brief, attempt.result, attempt.stories], [null, 'too few stories', 0]);
  assert.deepEqual(attempt.dropped, [{ url: posts[2].url, reason: 'Not in the post.' }, { url: posts[3].url, reason: 'not checked' }]);
});

test('with fewer than 3 usable stories, no second call is paid for', async () => {
  const { attempt, requests } = await run(draft(1, 2));
  assert.deepEqual([attempt.result, attempt.usd, requests.length], ['too few stories', 0.06, 1]);
});

test('at most two stories from one company, and Google has two blogs', async () => {
  const posts = ['Anthropic', 'Google AI', 'Anthropic', 'Google DeepMind', 'Anthropic', 'Google AI', 'OpenAI'].map((source) => post(source));
  const result = await runOn(posts)(draft(1, 2, 3, 4, 5, 6, 7), verdicts(...ok(1, 2, 3, 4, 5, 6, 7)));
  assert.deepEqual(urls(result), [1, 2, 3, 4, 7].map((number) => posts[number - 1].url));
  assert.deepEqual(result.attempt.dropped, [5, 6].map((number) => ({ url: posts[number - 1].url, reason: 'third story from one company' })));
  assert.deepEqual(sentTo(result, 2).map((item) => item.post), [1, 2, 3, 4, 7]);
});

test('count companies across publications, including joint stories and product names', async () => {
  const sources = ['Anthropic', 'Google AI', 'Simon Willison', 'MIT Technology Review', 'Hugging Face'];
  const stories = [
    ['New model', ['Anthropic']], ['Google model', ['Google DeepMind']],
    ['Joint launch', ['anthropic', 'Google']], ["Biologists debate Anthropic's offer", []],
    ['New Gemini features', ['Google AI']],
  ].map(([title, companies], i) => ({ post: i + 1, title, companies, summary: 'News.', why: 'Useful.' }));
  const result = await runOn(sources.map((s) => post(s)))(reply({ stories }), verdicts(...ok(1, 2, 3, 4, 5)));
  assert.deepEqual(titles(result), ['New model', 'Google model', 'Joint launch']);
  assert.equal(result.attempt.dropped.length, 2);
  assert.ok(sentTo(result, 2).every((item) => !('companies' in item)));
});

test('an independent publisher can cover three different companies', async () => {
  const stories = ['A', 'B', 'C'].map((name, i) => ({ post: i + 1, title: name, companies: [name], summary: 'News.', why: 'Useful.' }));
  const result = await runOn(stories.map(() => post('MIT Technology Review')))(reply({ stories }), verdicts(...ok(1, 2, 3)));
  assert.deepEqual(titles(result), ['A', 'B', 'C']);
});

test('a correction cannot introduce a third story about the same company', async () => {
  const sources = ['Anthropic', 'Anthropic', 'OpenAI', 'MIT Technology Review'];
  const result = await runOn(sources.map((s) => post(s)))(draft(1, 2, 3, 4),
    verdicts(...ok(1, 2, 3), [4, 'unsupported']), rewrites([4, 'Claude comes to schools']), verdicts(...ok(4)));
  assert.deepEqual(titles(result), ['Title a', 'Title b', 'Title c']);
  assert.equal(result.attempt.dropped[0].reason, 'third story from one company');
});

test('a story that fails a check is rewritten once, checked again, and keeps its place', async () => {
  const four = draft(1, 2, 3, 4);
  four.content[1].text = four.content[1].text.replace('Title d', 'Title 99'); // our own check stops this one
  const result = await run(four, verdicts(...ok(1, 3), [2, 'unsupported']), rewrites([4, 'New d'], [2, 'New b']), verdicts(...ok(2, 4)));
  assert.deepEqual(titles(result), ['Title a', 'New b', 'Title c', 'New d']);
  const failed = [[2, 'Title b', 'Not in the post.'], [4, 'Title 99', "title has a number that isn't in the post: 99"]];
  assert.deepEqual(result.attempt.rewritten, failed.map(([number, , reason]) => ({ url: posts[number - 1].url, reason })));
  assert.deepEqual([result.attempt.dropped, result.attempt.usd], [[], 0.24]);
  assert.deepEqual(sentTo(result, 2).map((item) => item.post), [1, 2, 3]);
  assert.deepEqual(sentTo(result, 3).map((item) => [item.post, item.title, item.problem, item.source_text]), failed.map((f) => [...f, posts[f[0] - 1].text]));
  assert.deepEqual(sentTo(result, 4).map((item) => [item.post, item.title]).sort(), [[2, 'New b'], [4, 'New d']]);
});

test('a rewrite that fails again is dropped, without a third chance', async () => {
  const again = reply({ checks: [{ post: 4, verdict: 'claim_as_fact', reason: 'A claim.' }] });
  const result = await run(draft(1, 2, 3, 4), verdicts(...ok(1, 2, 3), [4, 'unsupported']), rewrites([4, 'New d']), again, rewrites([4, 'Newer d']), verdicts(...ok(4)));
  assert.deepEqual([titles(result), result.requests.length], [['Title a', 'Title b', 'Title c'], 4]);
  assert.deepEqual(result.attempt.dropped, [{ url: posts[3].url, reason: 'A claim.' }]);
});

test('our own checks read a rewrite too', async () => {
  const result = await run(draft(1, 2, 3, 4), verdicts(...ok(1, 2, 3), [4, 'unsupported']), rewrites([4, 'New 99']), verdicts(...ok(4)));
  assert.deepEqual([titles(result), result.requests.length], [['Title a', 'Title b', 'Title c'], 3]);
  assert.match(result.attempt.dropped[0].reason, /number.*99/);
});

test('a rewrite can leave a story out, but can\'t bring or change another one', async () => {
  const result = await run(draft(1, 2, 3, 4), verdicts(...ok(1, 2, 3), [4, 'unsupported']), rewrites([1, 'Changed'], [5, 'Smuggled'], [99, 'Nowhere']), verdicts(...ok(1, 5)));
  assert.deepEqual([titles(result), result.requests.length], [['Title a', 'Title b', 'Title c'], 3]);
  assert.deepEqual(result.attempt.dropped, [{ url: posts[3].url, reason: 'Not in the post.' }]);
});

test('a failed rewrite costs no brief that is good without it', async () => {
  const overloaded = () => Object.assign(new Error('Failed for organization 1234'), { status: 529, type: 'overloaded_error' });
  for (const [broken, reason] of [
    [[overloaded()], 'Not in the post. Rewrite: 529 overloaded_error'],
    [[{ ...rewrites([4, 'New d']), stop_reason: 'refusal' }], 'Not in the post. Rewrite: refusal'],
    [[rewrites([4, 'New d']), overloaded()], 'Not in the post. Rewrite: 529 overloaded_error'],
  ]) {
    const result = await run(draft(1, 2, 3, 4), verdicts(...ok(1, 2, 3), [4, 'unsupported']), ...broken);
    assert.deepEqual([result.attempt.result, titles(result), result.attempt.dropped], ['written', ['Title a', 'Title b', 'Title c'], [{ url: posts[3].url, reason }]]);
  }
  const { brief, attempt } = await run(draft(1, 2, 3), verdicts(...ok(1, 2), [3, 'unsupported']), overloaded());
  assert.deepEqual([brief, attempt.result], [null, 'error: 529 overloaded_error']);
});

test('the same post twice, a post that does not exist and too many stories', async () => {
  const result = await run(draft(1, 1, 99, 2, 3, 4, 5, 6), verdicts(...ok(1, 2, 3, 4, 5, 6)));
  assert.deepEqual(urls(result), posts.slice(0, 5).map((p) => p.url));
});

test('one bad verdict outweighs an ok for the same story', async () => {
  const result = await run(draft(1, 2, 3, 4), verdicts(...ok(1, 2, 3, 4), [4, 'unsupported']), rewrites());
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
    [{}, 'error: request failed'],
  ]) {
    const { brief, attempt } = await run(draft(1, 2, 3), Object.assign(new Error('Failed for organization 1234'), more));
    assert.deepEqual([brief, attempt.result, attempt.usd], [null, result, 0.06]);
  }
});

test('what an answer costs, also when a fallback model gave it', async () => {
  const cost = async (iterations) => {
    const answer = draft(1, 2); // too few stories, so nothing else is asked
    answer.usage.iterations = iterations;
    const { attempt } = await run(answer);
    return [attempt.usd, attempt.read, attempt.written];
  };
  assert.deepEqual(await cost(null), [0.06, 10_000, 1_000]);
  assert.deepEqual(await cost([{ type: 'message', model: null, input_tokens: 10_000, output_tokens: 1_000 }]), [0.06, 10_000, 1_000]);
  assert.deepEqual(await cost([{ type: 'message', model: 'claude-opus-5-6', input_tokens: 10_000, output_tokens: 0 },
    { type: 'fallback_message', model: 'claude-opus-4-8', input_tokens: 10_000, output_tokens: 1_000 }]), [0.115, 20_000, 1_000]);
});

test('Arabic numbers and spelled-out 3D require a faithful translation verdict', async () => {
  const original = [{ title: '3D design', summary: 'Pass rate of 51.5 percent.', why: 'Important.' }];
  const attempt = { calls: [{ model: 'gemini-4-neon' }] };
  const translate = async (value, verdict) => {
    const replies = [{ stories: [{ post: 1, title: 'تصميم ثلاثي الأبعاد', summary: `نسبة النجاح ${value} بالمئة`, why: 'هذا مهم.' }] },
      { checks: [{ post: 1, verdict, reason: '' }] }];
    return arabicEdition(original, async () => replies.shift(), attempt);
  };
  assert.equal((await translate('٥١٫٥', 'ok')).writer, 'Gemini');
  assert.equal(await translate('٥١٫٦', 'ok'), null);
  assert.equal(await translate('51.5', 'unsupported'), null);
});
