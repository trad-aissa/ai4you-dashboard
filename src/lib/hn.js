// ============================================================
// ai4you.site — which Hacker News stories count as AI news.
// Shared by the hourly job (scripts/fetch-daily.mjs) and the live
// wire in the browser (wire.js), so keep it free of Node modules.
// ============================================================
const WORDS = ['AI', 'LLM', 'OpenAI', 'Anthropic', 'Claude', 'ChatGPT', 'Gemini', 'GPT'];

// "AI" and "LLM" only in capitals, so "ai" inside other words can't match.
const TOPIC = /\b(?:AI|A\.I|LLMs?)\b/;
const NAME = /\b(?:OpenAI|Anthropic|Claude|ChatGPT|Gemini|GPT)/i;
const SWEARING = /fuck|\b(?:bull)?shit|\basshole|\bbitch|\bcunt/i;

const isOpenable = (url) => /^https?:/i.test(url ?? '') && URL.canParse(url);

/** Search address for AI stories with 20+ points posted after `since` (ms). */
export function hnUrl({ since, newestFirst = false }) {
  const url = new URL(`https://hn.algolia.com/api/v1/search${newestFirst ? '_by_date' : ''}`);
  url.search = new URLSearchParams({
    // Any one of the words is enough, but only words that are also in the query count.
    query: WORDS.join(' '),
    optionalWords: WORDS.join(','),
    tags: 'story',
    hitsPerPage: '100',
    typoTolerance: 'false',
    restrictSearchableAttributes: 'title',
    numericFilters: `created_at_i>${Math.floor(since / 1000)},points>=20`,
  });
  return url.href;
}

/** Search results → stories we show: about AI, linking to another site, no swearing. */
export const cleanHits = (hits) => hits
  .filter(({ title = '', url, created_at }) =>
    (TOPIC.test(title) || NAME.test(title)) && !SWEARING.test(title) && isOpenable(url) && !Number.isNaN(Date.parse(created_at)))
  .map((h) => ({ title: h.title, url: h.url, date: new Date(h.created_at).toISOString(), points: h.points ?? 0, comments: h.num_comments ?? 0 }));

/** "1,706 points · 894 comments", or '' for a story without points. */
export const hnLine = ({ points, comments = 0 }) => points
  ? `${points.toLocaleString('en-US')} points · ${comments.toLocaleString('en-US')} comment${comments === 1 ? '' : 's'}`
  : '';
