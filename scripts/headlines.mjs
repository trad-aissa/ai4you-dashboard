// Rules for the hourly job. No network and no files here, so tests can run them.
const HOUR = 3_600_000;
const MAX_HEADLINES = 80;
const MAX_AGE = 14 * 24 * HOUR;
const MIN_PER_SOURCE = 5;
const HN = 'Hacker News';
const HN_AGE = 48 * HOUR;
const HN_MAX = 10;

/** Shorten to at most `max` characters, ending at a whole word. */
export function cutSnippet(text, max = 220) {
  if (text.length <= max) return text;
  return `${text.slice(0, max + 1).replace(/\s+\S*$/, '').slice(0, max).replace(/[\s,;:.–—-]+$/, '')}…`;
}

/** Two addresses are the same story without www., tracking, #part or the last slash. */
function storyKey(address) {
  const url = new URL(address);
  for (const name of [...url.searchParams.keys()]) if (/^utm_/i.test(name)) url.searchParams.delete(name);
  return url.hostname.replace(/^www\./, '') + url.pathname.replace(/\/$/, '') + url.search;
}

/** Fresh + saved stories → the list we publish, newest first. */
export function mixHeadlines(fresh, saved, now) {
  const age = (story) => now - Date.parse(story.date);

  const byKey = new Map();
  for (const story of [...fresh, ...saved]) {
    if (!URL.canParse(story.url) || !(age(story) >= 0 && age(story) <= MAX_AGE)) continue;
    const key = storyKey(story.url);
    const first = byKey.get(key);
    if (!first) byKey.set(key, { ...story });
    else if (first.points == null && story.points != null) Object.assign(first, { points: story.points, comments: story.comments });
  }

  const stories = [...byKey.values()].sort((a, b) => b.date.localeCompare(a.date));
  for (const story of stories) if (age(story) > HN_AGE) { delete story.points; delete story.comments; }

  const discussed = stories.filter((s) => s.source === HN && age(s) <= HN_AGE)
    .sort((a, b) => (b.points ?? 0) - (a.points ?? 0)).slice(0, HN_MAX);
  const others = stories.filter((s) => s.source !== HN);
  const count = {};
  const newestPerSource = others.filter((s) => (count[s.source] = (count[s.source] ?? 0) + 1) <= MIN_PER_SOURCE);

  const keep = new Set([...discussed, ...newestPerSource]);
  for (const story of others) if (keep.size < MAX_HEADLINES) keep.add(story);
  return stories.filter((s) => keep.has(s)).slice(0, MAX_HEADLINES);
}

const ANTHROPIC_TOPIC = /^\/(?:news\/[a-z]+|science|research\/team\/.*)$/;

/** Anthropic has no feed. Its news page shows a day, then links to the topic and the post. */
export function parseAnthropicNews(html) {
  const posts = new Map();
  let day = null;
  const parts = html.replace(/<script[\s\S]*?<\/script>/g, '')
    .matchAll(/<time[^>]*>([^<]+)<\/time>|<a\b[^>]*\bhref="(\/[^"#?]*)"/g);
  for (const [, date, path] of parts) {
    if (date) {
      const time = Date.parse(`${date} UTC`);
      day = Number.isNaN(time) ? null : new Date(time).toISOString().slice(0, 10);
    } else if (day && !ANTHROPIC_TOPIC.test(path)) {
      if (!posts.has(path)) posts.set(path, day);
      day = null;
    }
  }
  return [...posts].map(([path, postDay]) => ({ path, day: postDay }));
}
