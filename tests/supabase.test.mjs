import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { supabase } from '../src/lib/supabase.js';

test('a database that never answers cannot hang the build', { timeout: 2_000 }, async (t) => {
  const server = createServer(() => {}).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const { fetch } = globalThis;
  const { timeout } = AbortSignal;
  t.after(() => {
    globalThis.fetch = fetch;
    AbortSignal.timeout = timeout;
    server.closeAllConnections();
    server.close();
  });
  globalThis.fetch = (_url, init) => fetch(`http://127.0.0.1:${server.address().port}`, init);
  AbortSignal.timeout = (ms) => timeout.call(AbortSignal, ms / 200); // 10 seconds pass in 50 ms

  const { error } = await supabase.from('link_units').select('slug').retry(false);
  assert.match(error.message, /timeout/i);
});
