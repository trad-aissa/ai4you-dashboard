import assert from 'node:assert/strict';
import { beforeEach, mock, test } from 'node:test';
import { briefName, freshBrief, inArabic, readBriefs } from '../src/lib/briefs.js';

const story = { title: 'T', summary: 'S', why: 'W', source: 'OpenAI', url: 'https://example.org/1', date: '2026-12-21T10:00:00.000Z' };
const file = (day, more = {}) => [`./auto/briefs/${day}.json`, JSON.stringify({ day, written: `${day}T05:20:00.000Z`, stories: [story, story, story], ...more })];
const days = (...files) => readBriefs(Object.fromEntries(files)).map((b) => b.day);

const errors = mock.method(console, 'error', () => {});
beforeEach(() => errors.mock.resetCalls());

test('newest first, without hidden ones', () => {
  assert.deepEqual(days(file('2026-12-20'), file('2026-12-22'), file('2026-12-21', { hidden: true })), ['2026-12-22', '2026-12-20']);
  assert.equal(errors.mock.callCount(), 0);
});

test('a slip in one file costs only that brief', () => {
  const [path, text] = file('2026-12-22');
  assert.deepEqual(days([path, text.replace(',', '')], file('2026-12-21', { stories: [{ ...story, url: undefined }] }), file('2026-12-20')), ['2026-12-20']);
  assert.equal(errors.mock.callCount(), 2);
});

test('a slip that would stop the site from building costs only that brief', () => {
  const slips = [
    file('2026-12-22', { written: undefined }),
    file('2026-12-21', { written: 'this morning' }),
    file('2026-12-19', { stories: [] }),
    file('2026-12-18', { stories: undefined }),
    file('2026-12-17', { stories: [story, null] }),
    file('2026-12-16', { stories: [{ ...story, date: 'yesterday' }] }),
    ['./auto/briefs/2026-12-15.json', 'null'],
    file('2026-12-14 (1)', { written: '2026-12-14T05:20:00.000Z' }),
    file('2026-13-45', { written: '2026-12-13T05:20:00.000Z' }),
  ];
  assert.deepEqual(days(...slips, file('2026-12-20')), ['2026-12-20']);
  assert.equal(errors.mock.callCount(), slips.length);
});

test('a brief leads for 36 hours', () => {
  const briefs = readBriefs(Object.fromEntries([file('2026-12-22')]));
  assert.equal(freshBrief(briefs, '2026-12-23T17:20:00.000Z'), briefs[0]);
  assert.equal(freshBrief(briefs, '2026-12-23T17:21:00.000Z'), undefined);
  assert.equal(freshBrief([], '2026-12-23T17:20:00.000Z'), undefined);
});

test('a brief is named after its day', () => assert.equal(briefName('2026-12-22'), 'AI brief, December 22, 2026'));

test('Arabic briefs keep the original links and skip incomplete translations', () => {
  const ar = { stories: [{ title: 'العنوان', summary: 'الملخص', why: 'الأهمية', url: 'https://invalid.test' }] };
  const original = { stories: [story], ar };
  assert.deepEqual(inArabic(original)[0].stories[0], { ...story, title: 'العنوان', summary: 'الملخص', why: 'الأهمية' });
  for (const value of [undefined, {}, { stories: [] }, { stories: [null] }]) {
    assert.deepEqual(inArabic({ ...original, ar: value }), []);
  }
});
