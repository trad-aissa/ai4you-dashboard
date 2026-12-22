// Loaded before the script that write-brief.test.mjs runs: a fixed clock, and answers from a scenario instead of the network.
import { appendFileSync, readFileSync } from 'node:fs';

const { pages, claude, gemini, requests } = JSON.parse(readFileSync(process.env.FAKE_WEB, 'utf8'));
Date.now = () => Date.parse('2026-12-22T05:17:00Z');

const event = (type, data = {}) => `event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`;

/** An answer the way the API streams it. */
const stream = ({ json, stop_reason = 'end_turn' }) => [
  event('message_start', { message: { id: 'msg_1', type: 'message', role: 'assistant', model: 'claude-opus-5-6', content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 10_000, output_tokens: 1 } } }),
  event('content_block_start', { index: 0, content_block: { type: 'text', text: '' } }),
  event('content_block_delta', { index: 0, delta: { type: 'text_delta', text: JSON.stringify(json) } }),
  event('content_block_stop', { index: 0 }),
  event('message_delta', { delta: { stop_reason, stop_sequence: null }, usage: { input_tokens: 10_000, output_tokens: 1_000 } }),
  event('message_stop'),
].join('');

globalThis.fetch = async (address, { body, headers } = {}) => {
  const url = String(address);
  appendFileSync(requests, `${JSON.stringify({ url, body: body && JSON.parse(body) })}\n`);
  if (url.startsWith('https://generativelanguage.googleapis.com/')) {
    if (headers['x-goog-api-key'] !== 'fake-google') return Response.json({}, { status: 401 });
    const answer = gemini.shift();
    if (answer.status) return Response.json(answer.json, { status: answer.status });
    return Response.json({
      candidates: [{ finishReason: answer.finish ?? 'STOP', content: { parts: [
        { thought: true, text: 'not for publication' }, answer.part ?? { text: JSON.stringify(answer.json) },
      ] } }],
      usageMetadata: { promptTokenCount: 10000, candidatesTokenCount: 800, thoughtsTokenCount: 200 },
    });
  }
  if (url.startsWith('https://api.anthropic.com/')) {
    const answer = claude.shift();
    if (answer === 'killed') process.kill(process.pid, 'SIGKILL');
    return answer.status
      ? Response.json(answer.json, { status: answer.status })
      : new Response(stream(answer), { headers: { 'content-type': 'text/event-stream' } });
  }
  const page = (Array.isArray(pages[url]) ? pages[url].shift() : pages[url]) ?? { status: 404 };
  if (page === 'timeout') throw new DOMException('This operation was aborted', 'AbortError');
  return new Response(page.body, { status: page.status ?? 200 });
};
