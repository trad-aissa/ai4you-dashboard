// Fetching and reading feeds and pages, shared by the news job and the daily brief.
import { cutSnippet } from './headlines.mjs';

export const UA = { 'User-Agent': 'ai4you.site-daily-bot (+https://www.ai4you.site)' };

export const FEEDS = [
  { source: 'OpenAI', url: 'https://openai.com/news/rss.xml' },
  { source: 'Google DeepMind', url: 'https://deepmind.google/blog/rss.xml' },
  { source: 'Google AI', url: 'https://blog.google/technology/ai/rss/' },
  { source: 'Hugging Face', url: 'https://huggingface.co/blog/feed.xml' },
  { source: 'TechCrunch', url: 'https://techcrunch.com/category/artificial-intelligence/feed/' },
  { source: 'Ars Technica', url: 'https://arstechnica.com/ai/feed/' },
  { source: 'The Verge', url: 'https://www.theverge.com/rss/ai-artificial-intelligence/index.xml' },
  { source: 'MIT Technology Review', url: 'https://www.technologyreview.com/topic/artificial-intelligence/feed' },
  { source: 'Simon Willison', url: 'https://simonwillison.net/atom/everything/', filter: /\b(AI|LLM|GPT|GPT-?5|Claude|Gemini|Codex|agent|model)\b/i },
];

export async function fetchText(url, timeoutMs = 20_000) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { headers: UA, signal: ctl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.text();
  } finally { clearTimeout(t); }
}

const charOf = (code) => (code <= 0x10ffff ? String.fromCodePoint(code) : '\ufffd'); // the sign that browsers show too
export const decode = (s = '') => s
  .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
  .replace(/&#(\d+);/g, (_, n) => charOf(Number(n)))
  .replace(/&#x([0-9a-f]+);/gi, (_, n) => charOf(parseInt(n, 16)))
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
  .replace(/&#0?39;|&apos;|&rsquo;|&lsquo;/g, "'").replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');
export const stripTags = (s = '') => decode(s).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
const tag = (block, name) => stripTags(block.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`, 'i'))?.[1] ?? '');
const linkOf = (block) => {
  const href = block.match(/<link[^>]*href="([^"]+)"/i)?.[1];
  return href ? stripTags(href) : stripTags(block.match(/<link>([\s\S]*?)<\/link>/i)?.[1] ?? '');
};

const NOT_ARTICLE = /<(script|style|noscript|svg|nav|header|footer|aside|form|button|template)\b[\s\S]*?<\/\1>/gi;
const TAG = /<(?:"[^"]*"|'[^']*'|[^'">])*>/g; // quotes matter: class names contain ">"

/** An article's HTML as plain text, without menus, buttons and scripts. */
const plainText = (html) => decode(html.replace(/<!--[\s\S]*?-->/g, ' ').replace(NOT_ARTICLE, ' ').replace(TAG, ' '))
  .replace(/\(opens in a new window\)|[\u200b\u2060\ufeff]/g, '')
  .replace(/\s+/g, ' ')
  .trim();

/** The HTML inside a feed's element, which is either in CDATA or escaped once. */
const htmlOf = (block, name) => {
  const raw = block.match(new RegExp(`<${name}\\b[^>]*>([\\s\\S]*?)</${name}>`, 'i'))?.[1] ?? '';
  return raw.match(/<!\[CDATA\[([\s\S]*?)\]\]>/)?.[1] ?? decode(raw);
};

/** Parse RSS 2.0 or Atom into common items. `text` is the longest text the feed has for an item. */
export function parseFeed(xml) {
  const entries = [...xml.matchAll(/<(?:item|entry)[\s\S]*?<\/(?:item|entry)>/gi)].map((m) => m[0]);
  return entries.map((e) => ({
    title: tag(e, 'title'),
    url: linkOf(e),
    date: tag(e, 'pubDate') || tag(e, 'published') || tag(e, 'updated') || tag(e, 'date'),
    snippet: cutSnippet(stripTags(tag(e, 'description') || tag(e, 'summary') || tag(e, 'content'))),
    text: ['content:encoded', 'content', 'summary', 'description']
      .map((name) => plainText(htmlOf(e, name)))
      .reduce((longest, text) => (text.length > longest.length ? text : longest)),
  }));
}

/** Readers' comments on Hugging Face start here, inside <main>. Anyone can write one, so Claude must never get them. */
export const HF_COMMENTS = '<div class="SVELTE_HYDRATER contents" data-target="DiscussionEvents"';

/** The text from <main> to `until`, or '' if either is missing. */
export function pageText(html, until = '</main>') {
  const start = html.search(/<main\b/i);
  const end = html.indexOf(until, start);
  return start < 0 || end < 0 ? '' : plainText(html.slice(start, end));
}
