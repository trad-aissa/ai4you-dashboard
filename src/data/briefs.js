import { readBriefs } from '../lib/briefs.js';

/** The daily briefs, one file per day, written by scripts/write-brief.mjs. */
export const briefs = readBriefs(import.meta.glob('./auto/briefs/*.json', { query: '?raw', import: 'default', eager: true }));
