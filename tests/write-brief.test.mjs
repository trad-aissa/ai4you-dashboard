// Runs the hourly job's scripts in a throwaway folder. fake-web.mjs answers every request, Claude's included.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { cp, mkdir, mkdtemp, readdir, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const FAKE_WEB = new URL('./fake-web.mjs', import.meta.url).href;
const SIMON = 'https://simonwillison.net/atom/everything/';
const MIT = 'https://www.technologyreview.com/topic/artificial-intelligence/feed';

const long = (name) => `Text of ${name}. ${'word '.repeat(100)}`;
const item = (source, name) => ({ id: name, title: `About ${name}`, url: `https://example.org/${name}`, source, date: '2026-12-21T20:00:00.000Z', snippet: '' });
const page = (name) => ({ body: `<nav>Menu</nav><main><p>${long(name)}</p></main>` });
const story = (name) => ({ title: `Old ${name}`, summary: 'S', why: 'W', source: 'OpenAI', url: `https://example.org/${name}`, date: '2026-12-20T10:00:00.000Z' });
const brief = (day, name, more = {}) => JSON.stringify({ day, written: `${day}T05:17:00.000Z`, stories: [story(name)], ...more });

const written = { json: { stories: [1, 2, 3].map((post) => ({ post, companies: [], title: `Story ${'abc'[post - 1]}`, summary: 'A summary.', why: 'A reason.' })) } };
const checked = { json: { checks: [1, 2, 3].map((post) => ({ post, verdict: 'ok', reason: '' })) } };

const translation = { json: { stories: [1, 2, 3].map((post) => ({ post, title: 'عنوان الخبر', summary: 'تفاصيل الخبر', why: 'أهمية الخبر' })) } };
const bilingual = [written, checked, translation, checked];
const threePosts = {
  items: [item('OpenAI', 'a'), item('Google AI', 'b'), item('Anthropic', 'c')],
  pages: Object.fromEntries(['a', 'b', 'c'].map((name) => [`https://example.org/${name}`, page(name)])),
};

/** Every file under a folder, as { path: text }. */
async function filesIn(dir) {
  const entries = await readdir(dir, { recursive: true, withFileTypes: true });
  const files = entries.filter((e) => e.isFile()).map((e) => join(e.parentPath, e.name));
  return Object.fromEntries(await Promise.all(files.map(async (f) => [f.slice(dir.length + 1), await readFile(f, 'utf8')])));
}

async function runJob({ script = 'write-brief.mjs', items, pages = {}, claude = [], gemini, files = {}, key = 'test-key', allowPaidApi = true, briefProvider = 'api', cdpUrl = 'http://127.0.0.1:1' }) {
  const dir = await mkdtemp(join(tmpdir(), 'write-brief-'));
  try {
    const auto = join(dir, 'src/data/auto');
    const requests = join(dir, 'requests.jsonl');
    for (const folder of ['scripts', 'src/lib']) await cp(join(ROOT, folder), join(dir, folder), { recursive: true });
    await symlink(join(ROOT, 'node_modules'), join(dir, 'node_modules'));
    await mkdir(join(auto, 'briefs'), { recursive: true });
    for (const [name, text] of Object.entries({ 'headlines.json': JSON.stringify({ items }), ...files })) await writeFile(join(auto, name), text);
    await writeFile(requests, '');
    await writeFile(join(dir, 'web.json'), JSON.stringify({ pages, claude, gemini, requests }));

    const before = await filesIn(auto);
    // Only these settings: no key or sign-in of this computer may reach the script.
    const env = {
      PATH: process.env.PATH,
      HOME: dir,
      ANTHROPIC_API_KEY: key,
      GEMINI_API_KEY: gemini ? 'fake-google' : '',
      ALLOW_PAID_API: allowPaidApi ? '1' : '',
      BRIEF_PROVIDER: briefProvider,
      AI4YOU_CHROME_CDP: cdpUrl,
      FAKE_WEB: join(dir, 'web.json'),
    };
    const child = spawn(process.execPath, ['--import', FAKE_WEB, `scripts/${script}`], { cwd: dir, env });
    let output = '';
    for (const stream of [child.stdout, child.stderr]) stream.on('data', (chunk) => { output += chunk; });
    const code = await new Promise((resolve) => child.on('close', resolve));

    const after = await filesIn(auto);
    const sent = (await readFile(requests, 'utf8')).split('\n').filter(Boolean).map((line) => JSON.parse(line));
    const [toClaude, toWeb] = [true, false].map((is) => sent.filter(({ url }) => url.startsWith('https://api.anthropic.com/') === is));
    return { code, output, before, after, toClaude, google: toWeb.filter(({ url }) => url.includes('generativelanguage.googleapis.com')), toWeb: toWeb.filter(({ url }) => !url.includes('generativelanguage.googleapis.com')).map(({ url }) => url).sort(), get log() { return JSON.parse(after['brief-log.json'] ?? '[]'); } };
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

const tries = (count, day) => JSON.stringify(Array(count).fill({ day, result: 'too few stories' }));

for (const [name, change] of [
  ['the secret is missing, which GitHub passes on as an empty text', { key: '' }],
  ['the day has a brief', { files: { 'briefs/2026-12-22.json': brief('2026-12-22', 'x', { hidden: true }) } }],
  ['the day had 3 tries', { files: { 'brief-log.json': tries(3, '2026-12-22') } }],
  ['there are only 2 recent posts', { items: threePosts.items.slice(1) }],
]) test(`asks nobody and writes nothing when ${name}`, async () => {
  const { code, output, before, after, toClaude, toWeb } = await runJob({ ...threePosts, ...change });
  assert.deepEqual([code, toClaude, toWeb], [0, [], []], output);
  assert.deepEqual(after, before);
});

test('posts that can\'t be read are left out, and 2 are too few to ask Claude', async () => {
  const { code, output, before, after, toClaude, toWeb } = await runJob({
    items: ['a', 'b', 'blocked', 'slow', 'odd'].map((name) => item('Google AI', name)),
    pages: { 'https://example.org/a': page('a'), 'https://example.org/b': page('b'), 'https://example.org/blocked': { status: 403 }, 'https://example.org/slow': 'timeout', 'https://example.org/odd': { body: `<p>${long('odd')}</p>` } },
  });
  assert.deepEqual([code, toClaude, toWeb.length], [0, [], 7], output); // two failed twice
  assert.deepEqual(after, before);
});

test('a page or feed that fails once is asked again', async () => {
  const { output, toClaude } = await runJob({
    items: [item('OpenAI', 'a'), item('OpenAI', 'b'), item('Simon Willison', 'c')],
    pages: {
      'https://example.org/a': [{ status: 503 }, page('a')],
      'https://example.org/b': ['timeout', page('b')],
      [SIMON]: [{ status: 502 }, { body: `<feed><entry><title>About c</title><link href="https://example.org/c"/><summary>${long('c')}</summary></entry></feed>` }],
    },
    claude: bilingual,
  });
  assert.equal(toClaude.length, 4, output);
});

test('a normal day', async () => {
  const { code, output, before, after, toClaude, toWeb, log } = await runJob({
    items: [item('Anthropic', 'used'), item('OpenAI', 'a'), item('Hugging Face', 'b'), item('Simon Willison', 'c'), item('MIT Technology Review', 'd'), item('Google AI', 'e'), item('The Verge', 'f'), item('Simon Willison', 'gone from the feed')],
    pages: {
      'https://example.org/a': page('a'),
      'https://example.org/b': { body: `<main><p>${long('b')}</p><div class="SVELTE_HYDRATER contents" data-target="DiscussionEvents"><p>Buy mine!</p></div></main>` },
      'https://example.org/e': page('e'),
      [SIMON]: { body: `<feed><entry><title>About c</title><link href="https://example.org/c"/><summary type="html">&lt;p&gt;${long('c')}&lt;/p&gt;</summary></entry></feed>` },
      [MIT]: { body: `<rss><item><title>About d</title><link>https://example.org/d</link><description>Short.</description><content:encoded><![CDATA[<p>${long('d')}</p>]]></content:encoded></item></rss>` },
    },
    claude: bilingual,
    files: {
      'brief-log.json': tries(100, '2026-12-21'),
      'briefs/2026-12-21.json': brief('2026-12-21', 'used', { hidden: true }),
      'briefs/2026-12-20.json': brief('2026-12-20', 'a').replace(',', ''), // a slip by hand
      'briefs/2026-12-19.json': brief('2026-12-19', 'x'),
      'briefs/2026-12-18.json': brief('2026-12-18', 'e'), // not one of the last three
    },
  });
  assert.equal(code, 0, output);
  assert.deepEqual(toWeb, ['https://example.org/a', 'https://example.org/b', 'https://example.org/e', SIMON, MIT].sort());

  const [writer] = toClaude.map(({ body }) => JSON.parse(body.messages[0].content));
  assert.equal(toClaude.length, 4);
  assert.deepEqual(writer.already_covered, ['Old used', 'Old x']);
  assert.deepEqual(writer.posts.map((p) => p.text), ['a', 'b', 'c', 'd', 'e'].map((name) => long(name).trim()));

  const { 'briefs/2026-12-22.json': published, 'brief-log.json': _, ...others } = after;
  const { 'brief-log.json': __, ...othersBefore } = before;
  assert.deepEqual(others, othersBefore);
  assert.deepEqual(JSON.parse(published), {
    day: '2026-12-22',
    written: '2026-12-22T05:17:00.000Z',
    ar: { writer: 'Claude', stories: translation.json.stories.map(({ post, ...fields }) => fields) },
    stories: [['a', 'OpenAI'], ['b', 'Hugging Face'], ['c', 'Simon Willison']].map(([name, source]) =>
      ({ title: `Story ${name}`, summary: 'A summary.', why: 'A reason.', source, url: `https://example.org/${name}`, date: '2026-12-21T20:00:00.000Z' })),
  });
  assert.deepEqual([log.length, log.at(-1).day, log.at(-1).result, log.at(-1).usd], [100, '2026-12-22', 'written', 0.24]);
});

test('a damaged story in an older brief does not stop the new one', async () => {
  const { code, output, toClaude } = await runJob({ ...threePosts, claude: bilingual, files: { 'briefs/2026-12-21.json': JSON.stringify({ stories: [null, story('x')] }) } });
  assert.deepEqual([code, toClaude.length], [0, 4], output);
  assert.deepEqual(JSON.parse(toClaude[0].body.messages[0].content).already_covered, ['Old x']);
});

test('the news job keeps a headline whose article has an impossible character, and never saves the article', async () => {
  const { output, after } = await runJob({ script: 'fetch-daily.mjs', items: [], pages: { [MIT]: { body: `<rss><item><title>About d</title><link>https://example.org/d</link>
    <pubDate>Mon, 21 Dec 2026 20:00:00 GMT</pubDate><description>Short.</description><content:encoded><![CDATA[<p>&#1114112; &#x110000; ${long('d')}</p>]]></content:encoded></item></rss>` } } });
  const [{ id, ...headline } = {}] = JSON.parse(after['headlines.json']).items;
  assert.deepEqual(headline, { title: 'About d', url: 'https://example.org/d', source: 'MIT Technology Review', date: '2026-12-21T20:00:00.000Z', snippet: 'Short.' }, output);
});

test('a broken log stops the job, because spending would have no limit', async () => {
  const { code, output, before, after, toClaude } = await runJob({ ...threePosts, claude: bilingual, files: { 'brief-log.json': `${tries(3, '2026-12-22')}]` } });
  assert.deepEqual([code, toClaude], [1, []], output);
  assert.deepEqual(after, before);
});

test('a refusal is a try without a brief, and no failure of the job', async () => {
  const { code, output, after, log } = await runJob({ ...threePosts, claude: [{ ...written, stop_reason: 'refusal' }] });
  assert.deepEqual([code, Object.keys(after).sort(), log.map((t) => t.result)], [0, ['brief-log.json', 'headlines.json'], ['refusal']], output);
});

test('when Claude\'s service fails, the job fails, and nothing public shows the account', async () => {
  const account = '11111111-2222-3333-4444-555555555555';
  const failed = { status: 500, json: { type: 'error', error: { type: 'api_error', message: `Failed for organization ${account}` } } };
  const { code, output, after, toClaude, log } = await runJob({ ...threePosts, claude: [failed, failed] });
  assert.deepEqual([code, toClaude.length, log.map((t) => t.result)], [1, 2, ['error: 500 api_error']], output);
  assert.ok(!('briefs/2026-12-22.json' in after));
  assert.ok(!(output + JSON.stringify(after)).includes(account), output);
});

test('a try that is killed still counts', async () => {
  const { after, log } = await runJob({ ...threePosts, claude: ['killed'] });
  assert.deepEqual(log.map((t) => [t.day, t.result]), [['2026-12-22', 'started']]);
  assert.ok(!('briefs/2026-12-22.json' in after));
});

const limit = { status: 402, json: { error: { message: 'No credits in private-project' } } };
const published = (job) => JSON.parse(job.after['briefs/2026-12-22.json']);

test('Neon High produces a bilingual brief and one shared image with only a Google key', async () => {
  const { default: sharp } = await import('sharp');
  const png = await sharp({ create: { width: 200, height: 100, channels: 3, background: 'teal' } }).png().toBuffer();
  const image = { part: { inlineData: { mimeType: 'image/png', data: png.toString('base64') } } };
  const job = await runJob({ ...threePosts, gemini: [...bilingual, image], key: '' });
  assert.equal(job.code, 0, job.output);
  assert.equal(job.google.length, 5);
  for (const { url, body } of job.google.slice(0, 4)) {
    assert.equal(url, 'https://generativelanguage.googleapis.com/v1beta/models/gemini-4-neon:generateContent');
    assert.equal(body.generationConfig.thinkingConfig.thinkingLevel, 'HIGH');
    assert.equal(body.generationConfig.responseMimeType, 'application/json');
    assert.ok(body.generationConfig.responseJsonSchema.required.length);
  }
  assert.match(job.google.at(-1).url, /gemini-nano-banana-3:generateContent$/);
  assert.equal(job.log[0].image, 'written');
  assert.ok(job.after['briefs/2026-12-22.jpg']);
  assert.equal(job.log[0].calls[0].usd, 0.045);
  assert.equal(published(job).writer, 'Gemini');
  assert.equal(published(job).ar.stories[0].title, 'عنوان الخبر');
  assert.ok(!JSON.stringify(job).includes('not for publication'));
});

for (const status of [402, 429, 403, 400]) test(`Google limit ${status} uses Claude in the same attempt`, async () => {
  const job = await runJob({ ...threePosts, gemini: [{ ...limit, status }], claude: bilingual });
  assert.equal(job.code, 0, job.output);
  assert.deepEqual([job.google.length, job.toClaude.length, job.log.length], [1, 4, 1]);
  assert.equal(job.log[0].model, 'claude-opus-5-6');
  assert.equal(job.log[0].fallback.reason, `${status} gemini_limit`);
  assert.ok(!JSON.stringify(job).includes('private-project'));
});

test('switch on a check preserves the draft, both costs and the correct authors', async () => {
  const job = await runJob({ ...threePosts, gemini: [written, limit], claude: [checked, translation, checked] });
  assert.equal(published(job).writer, 'Gemini');
  assert.equal(published(job).ar.writer, 'Claude');
  assert.deepEqual([job.google.length, job.toClaude.length, job.log[0].usd], [2, 3, 0.225]);
  assert.match(job.toClaude[0].body.system, /^You check/);
});

test('both out of credit stops after one switch without leaking an error or publishing', async () => {
  const job = await runJob({ ...threePosts, gemini: [limit], claude: [{ status: 400, json: { type: 'error', error: { type: 'invalid_request_error', message: 'private-project' } } }] });
  assert.deepEqual([job.code, job.google.length, job.toClaude.length, job.log.length], [1, 1, 1, 1]);
  assert.ok(!JSON.stringify(job).includes('private-project'));
  assert.ok(!job.after['briefs/2026-12-22.json']);
});

test('invalid credentials, refusal and malformed answers never route around a rejection', async () => {
  for (const answer of [{ status: 403, json: { error: { message: 'key invalid' } } }, { finish: 'SAFETY' }, { json: { stories: [{}] } }]) {
    const job = await runJob({ ...threePosts, gemini: [answer], claude: bilingual });
    assert.equal(job.toClaude.length, 0);
    assert.ok(!job.after['briefs/2026-12-22.json']);
  }
});

test('bad translation and unavailable image leave the checked text intact', async () => {
  const changed = structuredClone(translation);
  changed.json.stories[1].summary += ' 999';
  const job = await runJob({ ...threePosts, gemini: [written, checked, changed, limit] });
  assert.equal(job.code, 0);
  assert.equal(published(job).ar, undefined);
  assert.equal(job.log[0].image, '402 gemini_limit');
  assert.equal(job.google.length, 4);
  assert.equal(job.toClaude.length, 0);
});

test('a failed translation check keeps the original language, even with a complete draft', async () => {
  const job = await runJob({ ...threePosts, gemini: [written, checked, translation, { json: { checks: [] } }, limit] });
  assert.equal(job.log[0].arabic, 'failed checks');
  assert.equal(published(job).ar, undefined);
  assert.equal(job.google.length, 5);
});

test('a Google key cannot bypass the daily limit or rewrite a saved brief', async () => {
  for (const files of [{ 'brief-log.json': tries(3, '2026-12-22') }, { 'briefs/2026-12-22.json': brief('2026-12-22', 'saved') }]) {
    const job = await runJob({ ...threePosts, files, gemini: bilingual });
    assert.deepEqual([job.google, job.toClaude], [[], []]);
    assert.deepEqual(job.before, job.after);
  }
});

test('never spends paid Gemini or Claude API keys unless ALLOW_PAID_API=1 is explicitly set', async () => {
  const job = await runJob({
    ...threePosts,
    gemini: bilingual,
    claude: bilingual,
    key: 'real-looking-claude-key',
    allowPaidApi: false,
    briefProvider: '',
    cdpUrl: 'http://127.0.0.1:1',
  });
  assert.equal(job.code, 0, job.output);
  assert.deepEqual([job.google, job.toClaude], [[], []]);
  assert.deepEqual(job.before, job.after);
  assert.match(job.output, /paid API keys disabled/i);
});
