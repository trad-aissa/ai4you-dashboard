import test from 'node:test';
import assert from 'node:assert/strict';
import { buildJsonPrompt, extractJson, parseAccountPool } from '../scripts/stealth-chrome.mjs';
import { briefGenerator, resolveBriefExecution } from '../scripts/brief-providers.mjs';
import { writeBrief } from '../scripts/brief.mjs';

test('resolveBriefExecution defaults to free stealth Chrome and blocks paid APIs unless explicitly opted in', () => {
  assert.deepEqual(resolveBriefExecution({}, []), {
    mode: 'chrome',
    allowPaidApi: false,
    useChrome: true,
    usePaidApi: false,
  });
  assert.deepEqual(resolveBriefExecution({ BRIEF_PROVIDER: 'api' }, []), {
    mode: 'api',
    allowPaidApi: false,
    useChrome: false,
    usePaidApi: false,
  });
  assert.deepEqual(resolveBriefExecution({ ALLOW_PAID_API: '1' }, []), {
    mode: 'auto',
    allowPaidApi: true,
    useChrome: true,
    usePaidApi: true,
  });
  assert.deepEqual(resolveBriefExecution({}, ['--mode=api', '--allow-paid-api']), {
    mode: 'api',
    allowPaidApi: true,
    useChrome: false,
    usePaidApi: true,
  });
});

test('extractJson handles raw JSON, fenced markdown blocks, and noisy prose wrappers', () => {
  assert.deepEqual(extractJson('{"ok":true,"n":2}'), { ok: true, n: 2 });
  assert.deepEqual(extractJson('Sure, here is the result:\n```json\n{"stories":[{"post":1}]}\n```\nDone!'), { stories: [{ post: 1 }] });
  assert.deepEqual(extractJson('Result -> {"a":"brace } inside string","b":[1,2,3]} trailing text'), { a: 'brace } inside string', b: [1, 2, 3] });
  assert.throws(() => extractJson('no json at all'), /no valid JSON/);
});

test('parseAccountPool filters invalid entries and preserves order without duplicates', () => {
  assert.deepEqual(parseAccountPool('1, 3, 6, 3, 99, abc, 4'), [1, 3, 6, 4]);
  assert.deepEqual(parseAccountPool(''), [1, 3, 6, 4, 5]);
});

test('buildJsonPrompt embeds system rules, schema, and untrusted input delimiter', () => {
  const prompt = buildJsonPrompt('Be concise.', { type: 'object', properties: { ok: { type: 'string' } }, required: ['ok'] }, { a: 1 });
  assert.match(prompt, /SYSTEM INSTRUCTIONS/);
  assert.match(prompt, /REQUIRED JSON OUTPUT SCHEMA/);
  assert.match(prompt, /UNTRUSTED DATA/);
  assert.match(prompt, /\{"a":1\}/);
});

test('writeBrief runs completely free ($0) through chromeAsk without touching paid APIs', async () => {
  const now = Date.parse('2026-12-22T06:00:00Z');
  const posts = ['OpenAI', 'Anthropic', 'Google AI'].map((source, i) => ({
    title: `Release ${i + 1}`,
    url: `https://example.org/r${i + 1}`,
    source,
    date: '2026-12-22T01:00:00.000Z',
    text: `Announcement from ${source} about model ${i + 1}. ` + 'detail '.repeat(80),
  }));
  const replies = [
    { stories: [1, 2, 3].map((post) => ({ post, companies: [posts[post - 1].source], title: `Story ${post}`, summary: 'Summary.', why: 'Matters.' })) },
    { checks: [1, 2, 3].map((post) => ({ post, verdict: 'ok', reason: '' })) },
    { stories: [1, 2, 3].map((post) => ({ post, title: `قصة ${post}`, summary: 'ملخص الخبر.', why: 'سبب الأهمية.' })) },
    { checks: [1, 2, 3].map((post) => ({ post, verdict: 'ok', reason: '' })) },
  ];
  let paidCalled = false;
  const fakeClaude = { beta: { messages: { stream: () => { paidCalled = true; throw new Error('must not call paid claude'); } } } };

  const { brief, attempt } = await writeBrief({
    posts,
    covered: [],
    now,
    translate: true,
    client: fakeClaude,
    geminiKey: '',
    chromeAsk: async () => ({ model: 'gemini-4-neon', surface: 'chrome-aistudio', parsed: replies.shift() }),
    signal: new AbortController().signal,
  });

  assert.equal(paidCalled, false);
  assert.equal(attempt.result, 'written');
  assert.equal(attempt.usd, 0);
  assert.equal(attempt.model, 'gemini-4-neon');
  assert.equal(attempt.calls.length, 4);
  assert.ok(attempt.calls.every((c) => c.usd === 0 && c.surface === 'chrome-aistudio'));
  assert.equal(brief.writer, 'Gemini');
  assert.equal(brief.ar.stories.length, 3);
});

test('briefGenerator only falls back from stealth Chrome to paid client when explicitly provided', async () => {
  const attempt = { model: null, calls: [], read: 0, written: 0, usd: 0 };
  const schema = { type: 'object', properties: { ok: { type: 'string' } }, required: ['ok'] };
  const askNoPaid = briefGenerator({
    chromeAsk: async () => { throw Object.assign(new Error('down'), { type: 'chrome_unavailable', limited: true }); },
    geminiKey: '',
    client: null,
    signal: new AbortController().signal,
    attempt,
  });
  await assert.rejects(() => askNoPaid('sys', schema, {}), /down/);
  assert.equal(attempt.fallback, undefined);
});
