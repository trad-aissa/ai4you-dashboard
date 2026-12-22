// The daily brief: its rules, checks and Claude calls. No files and no network of its own, so tests can run it.
const HOUR = 3_600_000;

// The other sources don't allow it, or say too little in their feeds. They are only ever linked as headlines.
const SOURCES = new Set(['OpenAI', 'Anthropic', 'Google DeepMind', 'Google AI', 'Hugging Face', 'Simon Willison', 'MIT Technology Review']);

const dayOf = (time) => new Date(time).toISOString().slice(0, 10);

/** One brief a day, after 05:00 UTC, with 3 tries at most. `days` are the days that have a file. */
export function briefIsDue({ now, days, log }) {
  const day = dayOf(now);
  return new Date(now).getUTCHours() >= 5 && !days.includes(day) && log.filter((t) => t.day === day).length < 3;
}

/** The headlines that a brief may be about. */
export const recentPosts = (items, usedUrls, now) =>
  items.filter((item) => SOURCES.has(item.source) && now - Date.parse(item.date) <= 36 * HOUR && !usedUrls.has(item.url));

/** What Claude gets to choose from: the newest posts with enough text. */
export function pickCandidates(posts) {
  const count = {};
  return posts
    .filter((post) => post.text.length >= 400)
    .filter((post) => (count[post.source] = (count[post.source] ?? 0) + 1) <= 4)
    .slice(0, 20)
    .map((post) => ({ ...post, text: post.text.slice(0, 12_000) }));
}

const LIMITS = { title: [90, 'characters'], summary: [45, 'words'], why: [30, 'words'] };
const COPIED = 12;
const ADDRESS = /https?:|www\.|\b[\w-]+\.(?:com|org|net|ai|io|dev|co|app|gov|edu|site)\b/i;
const ONE_TO_TWELVE = 'one two three four five six seven eight nine ten eleven twelve'.split(' ');

const numbersIn = (text) =>
  (text.normalize('NFKC').match(/\d+(?:[.,]\d+)*/g) ?? []).map((n) => n.replace(/,(?=\d{3}(?!\d))/g, ''));

/** Lower case, without punctuation around words, so that quotes and dashes can't hide a copied sentence. */
const wordsIn = (text) => text.normalize('NFKC').toLowerCase().replace(/[\u2018\u2019]/g, "'").replace(/\u2010/g, '-')
  .split(/[\s–—]+/)
  .map((word) => word.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ''))
  .filter(Boolean);

function copies(text, source) {
  const words = wordsIn(text);
  const all = ` ${wordsIn(source).join(' ')} `;
  return words.some((_, i) => i + COPIED <= words.length && all.includes(` ${words.slice(i, i + COPIED).join(' ')} `));
}

/** Why a story can't be published, or null. The second Claude call checks what code can't. */
export function storyProblem(story, post) {
  const source = `${post.title}\n${post.text}`;
  const spelled = source.toLowerCase().match(new RegExp(`\\b(?:${ONE_TO_TWELVE.join('|')})\\b`, 'g')) ?? [];
  const known = new Set([...numbersIn(source), ...spelled.map((word) => String(ONE_TO_TWELVE.indexOf(word) + 1))]);
  for (const [field, [max, unit]] of Object.entries(LIMITS)) {
    const text = story[field].trim();
    if (!text) return `${field} is empty`;
    if ((unit === 'words' ? text.split(/\s+/) : text).length > max) return `${field} is over ${max} ${unit}`;
    const wrong = numbersIn(text).find((n) => !known.has(n));
    if (wrong) return `${field} has a number that isn't in the post: ${wrong}`;
    if (copies(text, source)) return `${field} copies ${COPIED} words in a row`;
    if (ADDRESS.test(text)) return `${field} has a web address`;
  }
  return null;
}
