import test from 'node:test';
import assert from 'node:assert/strict';
import { timeAgo, utcDay, utcStamp } from '../src/lib/dates.js';

const NOW = Date.parse('2026-12-22T12:00:00Z');

test('prints UTC labels', () => {
  assert.equal(utcDay('2026-12-22T01:04:00Z'), 'Tue, Dec 22');
  assert.equal(utcStamp('2026-12-22T01:04:00Z'), 'Dec 22, 01:04 UTC');
  assert.equal(utcStamp('2026-12-22T00:05:00Z'), 'Dec 22, 00:05 UTC');
});

test('turns recent times into words and leaves the rest alone', () => {
  const ago = (iso) => timeAgo(iso, NOW);
  assert.equal(ago('2026-12-22T11:59:50Z'), 'just now');
  assert.equal(ago('2026-12-22T11:48:00Z'), '12 min ago');
  assert.equal(ago('2026-12-22T09:00:00Z'), '3 h ago');
  assert.equal(ago('2026-12-22T12:05:00Z'), 'just now');
  assert.equal(ago('2026-12-21T11:00:00Z'), null);
  assert.equal(ago('not a date'), null);
});
