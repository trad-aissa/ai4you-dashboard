import { existsSync } from 'node:fs';
import { inArabic, readBriefs } from '../lib/briefs.js';

/** The daily briefs, one file per day, written by scripts/write-brief.mjs. */
export const briefs = readBriefs(import.meta.glob('./auto/briefs/*.json', { query: '?raw', import: 'default', eager: true }));

export const arabicBriefs = briefs.flatMap(inArabic);
export const illustration = (day) =>
  existsSync(`src/data/auto/briefs/${day}.jpg`) ? `/brief-images/${day}.jpg` : undefined;
