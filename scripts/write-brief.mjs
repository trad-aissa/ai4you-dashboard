// ============================================================
// ai4you.site — writes the daily brief when one is due
// GitHub runs it every hour, after the headlines are published
// (see .github/workflows/daily-update.yml). The rules are in brief.mjs.
//
//   GEMINI_API_KEY=... ANTHROPIC_API_KEY=... node scripts/write-brief.mjs
//
// Writes:
//   src/data/auto/briefs/YYYY-MM-DD.json — the brief. A day that has a file is never rewritten.
//   src/data/auto/brief-log.json         — every try and its cost, failed ones too
// ============================================================
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { illustrate, publicReason } from './brief-providers.mjs';
import Anthropic from '@anthropic-ai/sdk';
import { briefIsDue, pickCandidates, recentPosts, writeBrief } from './brief.mjs';
import { FEEDS, fetchText, HF_COMMENTS, pageText, parseFeed } from './web.mjs';

const AUTO = new URL('../src/data/auto/', import.meta.url);
const BRIEFS = new URL('briefs/', AUTO);
const LOG = new URL('brief-log.json', AUTO);
const save = (file, data) => writeFile(file, `${JSON.stringify(data, null, 2)}\n`);

/** Asks once more after a failure: a post that is missed today is often too old for tomorrow's brief. */
const load = (url) => fetchText(url).catch(() => fetchText(url));

const feeds = {};
/** These two have their text in the feed. MIT's rules don't let robots collect its pages. */
const FROM_FEED = ['Simon Willison', 'MIT Technology Review'];

async function textOf({ source, url }) {
  if (!FROM_FEED.includes(source)) return pageText(await load(url), source === 'Hugging Face' ? HF_COMMENTS : undefined);
  feeds[source] ??= load(FEEDS.find((feed) => feed.source === source).url).then(parseFeed);
  return (await feeds[source]).find((entry) => entry.url === url)?.text ?? '';
}

async function run() {
  const now = Date.now();
  const files = (await readdir(BRIEFS).catch(() => [])).filter((name) => name.endsWith('.json')).sort().reverse();
  // No log yet is fine. A broken one stops the job here: without its count of tries, spending has no limit.
  const log = await readFile(LOG, 'utf8').then(JSON.parse, () => []);
  if (!briefIsDue({ now, days: files.map((name) => name.slice(0, 10)), log })) return 'not due';
  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  const claudeKey = process.env.ANTHROPIC_API_KEY?.trim();
  if (!geminiKey && !claudeKey) return 'no API key';

  const covered = [];
  for (const name of files.slice(0, 3)) {
    try { covered.push(...JSON.parse(await readFile(new URL(name, BRIEFS), 'utf8')).stories.filter(Boolean)); } catch { console.warn(`can't read ${name}`); }
  }
  const { items } = JSON.parse(await readFile(new URL('headlines.json', AUTO), 'utf8'));
  const recent = recentPosts(items, new Set(covered.map((story) => story.url)), now);
  if (recent.length < 3) return `only ${recent.length} recent posts`;

  const posts = pickCandidates(await Promise.all(recent.map(async (post) => {
    const text = await textOf(post).catch((error) => { console.warn(`${post.url}: ${error.message}`); return ''; });
    console.log(`${text.length} characters: ${post.url}`);
    return { ...post, text };
  })));
  if (posts.length < 3) return `only ${posts.length} posts with enough text`;

  const saveTry = (attempt) => save(LOG, [...log, attempt].slice(-100));
  const at = new Date(now).toISOString();
  await saveTry({ day: at.slice(0, 10), at, result: 'started' }); // counts even if this run is killed
  const { brief, attempt } = await writeBrief({
    posts,
    covered: covered.map((story) => story.title),
    now,
    geminiKey, translate: true,
    client: claudeKey ? new Anthropic({ apiKey: claudeKey, maxRetries: 1 }) : null,
    signal: AbortSignal.timeout(20 * 60_000), // leave time for the illustration and saving the result
  });
  if (brief) {
    await mkdir(BRIEFS, { recursive: true });
    await save(new URL(`${brief.day}.json`, BRIEFS), brief);
    // Save the text first. An unavailable image service must never cost us a brief.
    if (geminiKey && !attempt.fallback) {
      await saveTry(attempt);
      try {
        const image = await illustrate(brief, geminiKey, attempt, AbortSignal.timeout(90_000));
        await writeFile(new URL(`${brief.day}.jpg`, BRIEFS), image);
        attempt.image = 'written';
      } catch (error) {
        attempt.image = publicReason(error);
      }
      attempt.usd = +attempt.usd.toFixed(4);
    } else attempt.image = geminiKey ? 'Google limit' : 'no Google key';
  }
  await saveTry(attempt);
  if (attempt.result.startsWith('error:')) process.exitCode = 1; // a red run on GitHub
  return `${attempt.result}, ${attempt.stories} stories, $${attempt.usd}`;
}

console.log(`brief: ${await run()}`);
