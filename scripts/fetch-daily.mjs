// ============================================================
// ai4you.site — news + multi-lab updates fetcher (no deps, Node 22+)
// Runs hourly in GitHub Actions (100% free) and before local stealth-Chrome briefs.
//
//   node scripts/fetch-daily.mjs
//
// Writes:
//   src/data/auto/headlines.json   — merged, deduped, newest-first (80 at most)
//   src/data/auto/changelogs.json  — 10 official AI ecosystem repos (Claude Code,
//                                    Codex, Gemini CLI, Anthropic/OpenAI/Google SDKs,
//                                    Ollama, HF Transformers, vLLM, MCP)
// Every feed failing is non-fatal: previous data is kept and merged.
// ============================================================
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { cleanHits, hnUrl } from '../src/lib/hn.js';
import { TRACKED_PRODUCTS } from '../src/lib/updates.js';
import { cutSnippet, HN_AGE, MAX_AGE, mixHeadlines, parseAnthropicNews, printsDay } from './headlines.mjs';
import { decode, FEEDS, fetchText, parseFeed, stripTags, UA } from './web.mjs';

const DATA_DIR = new URL('../src/data/auto/', import.meta.url);

const toIso = (d) => { const t = Date.parse(d); return Number.isNaN(t) ? null : new Date(t).toISOString(); };
const idOf = (url) => createHash('sha1').update(url).digest('hex').slice(0, 12);

/** Markdown inline → safe HTML: strip links to their text, escape, then `x` → <code>x</code>. */
const mdInline = (s = '') =>
  decode(s)
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/<[^>]*>/g, '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\s+/g, ' ')
    .trim();

async function readJson(file, fallback) {
  try { return JSON.parse(await readFile(new URL(file, DATA_DIR), 'utf8')); } catch { return fallback; }
}

// ---------- headlines ----------
const metaOf = (html, name) =>
  stripTags(html.match(new RegExp(`<meta[^>]*\\b(?:property|name)="${name}"[^>]*>`, 'i'))?.[0].match(/\bcontent="([^"]*)"/i)?.[1] ?? '');

async function readFeed({ url, filter }) {
  const entries = parseFeed(await fetchText(url));
  if (!entries.length) throw new Error('no stories found');
  return entries
    .map(({ text, ...entry }) => ({ ...entry, date: toIso(entry.date) })) // the full text isn't ours to publish
    .filter((entry) => entry.title && entry.date && /^https?:/.test(entry.url) && (!filter || filter.test(entry.title)));
}

/** Posts from Anthropic's news page that aren't saved yet. The page gives a day but no time. */
async function readAnthropic(saved, now) {
  const posts = parseAnthropicNews(await fetchText('https://www.anthropic.com/news'));
  if (!posts.length) throw new Error('no posts found');
  const known = new Set(saved.filter((story) => story.source === 'Anthropic').map((story) => story.url));
  const fresh = [];
  for (const { path, day } of posts) {
    const url = `https://www.anthropic.com${path}`;
    const endOfDay = Date.parse(`${day}T23:59:59Z`);
    if (known.has(url) || now - endOfDay > MAX_AGE) continue;
    try {
      const html = await fetchText(url);
      const title = metaOf(html, 'og:title');
      if (!title) throw new Error('no title');
      if (!printsDay(html, day)) throw new Error(`not a post of ${day}`);
      fresh.push({ title, url, date: new Date(Math.min(endOfDay, now)).toISOString(), snippet: cutSnippet(metaOf(html, 'og:description')) });
    } catch (e) { console.warn(`feed FAILED: Anthropic ${path} (${e.message})`); }
  }
  return fresh;
}

async function readHackerNews(now) {
  return cleanHits(JSON.parse(await fetchText(hnUrl({ since: now - HN_AGE }))).hits);
}

async function fetchHeadlines() {
  const now = Date.now();
  const saved = (await readJson('headlines.json', {})).items ?? [];
  const sources = [
    ...FEEDS.map((feed) => [feed.source, () => readFeed(feed)]),
    ['Anthropic', () => readAnthropic(saved, now)],
    ['Hacker News', () => readHackerNews(now)],
  ];

  const fresh = [];
  for (const [source, read] of sources) {
    try {
      for (const { title, url, date, snippet = '', ...points } of await read()) {
        fresh.push({ id: idOf(url), title: title.slice(0, 200), url, source, date, snippet, ...points });
      }
      console.log(`feed ok: ${source}`);
    } catch (e) { console.warn(`feed FAILED: ${source} (${e.message})`); }
  }

  const items = mixHeadlines(fresh, saved, now);
  return { updated: new Date(now).toISOString(), count: items.length, items };
}

// ---------- multi-lab changelogs ----------
function parseClaudeChangelog(md, max = 25) {
  const releases = [];
  const parts = md.split(/^## /m).slice(1);
  for (const part of parts) {
    const header = part.split('\n')[0].trim();
    const version = header.replace(/^\[?([\d.]+[\w.-]*)\]?.*$/, '$1').trim();
    if (!/^[\d.]/.test(version)) continue;
    const dateMatch = header.match(/\b(\d{4}-\d{2}-\d{2})\b/);
    const bullets = [...part.matchAll(/^[-*] (.+)$/gm)].map((m) => mdInline(m[1])).filter(Boolean);
    if (bullets.length) {
      releases.push({
        version,
        date: dateMatch ? toIso(`${dateMatch[1]}T12:00:00Z`) : null,
        url: 'https://github.com/anthropics/claude-code/blob/main/CHANGELOG.md',
        bullets: bullets.slice(0, 30),
      });
    }
    if (releases.length >= max) break;
  }
  return releases;
}

/** Parse GitHub release markdown body into clean, categorized bullet lines. */
function parseReleaseBody(body = '', fallbackTitle = '') {
  const lines = String(body || '').replace(/\r\n/g, '\n').split('\n');
  let sectionPrefix = '';
  const bullets = [];
  const seen = new Set();

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    // Detect section headings like "### Added", "### Bug Fixes", "### Breaking Changes", "### Security"
    const heading = line.match(/^#{1,4}\s+(.+)$/);
    if (heading) {
      const h = heading[1].toLowerCase();
      if (/break|remov|deprecat/.test(h)) sectionPrefix = 'Breaking: ';
      else if (/secur/.test(h)) sectionPrefix = 'Security: ';
      else if (/feat|add|new|highlight|model/.test(h)) sectionPrefix = 'Added: ';
      else if (/fix|bug/.test(h)) sectionPrefix = 'Fixed: ';
      else if (/chang|improv|perf|enhanc|refactor|updat/.test(h)) sectionPrefix = 'Changed: ';
      else sectionPrefix = '';
      continue;
    }
    if (/^(?:full changelog|compare|new contributors|install|checksums?|sha256|assets?)\b/i.test(line)) continue;
    if (/^<!--/.test(line) || /^\|/.test(line) || /^```/.test(line)) continue;

    const bulletMatch = line.match(/^(?:[-*•]|\d+\.)\s+(.+)$/);
    let content = bulletMatch ? bulletMatch[1] : (bullets.length < 4 && line.length > 24 && line.length < 240 ? line : '');
    if (!content) continue;
    // Strip trailing PR author / commit boilerplate like "by @user in https://..."
    content = content
      .replace(/\s+by\s+@[\w-]+\s+in\s+https?:\/\/\S+/gi, '')
      .replace(/\s*\(#\d+\)\s*$/g, '')
      .replace(/\s*\([a-f0-9]{7,40}\)\s*$/g, '')
      .trim();
    if (content.length < 5) continue;

    const hasOwnPrefix = /^(?:added|fixed|changed|improved|updated|new|security|breaking|removed|deprecated|feat|fix|perf|refactor)\b/i.test(content);
    const formatted = mdInline(hasOwnPrefix || !sectionPrefix ? content : `${sectionPrefix}${content}`);
    const key = formatted.toLowerCase();
    if (formatted.length >= 6 && !seen.has(key)) {
      seen.add(key);
      bullets.push(formatted);
    }
    if (bullets.length >= 16) break;
  }

  if (!bullets.length && fallbackTitle) {
    bullets.push(mdInline(fallbackTitle));
  }
  return bullets;
}

const cleanTagVersion = (tag = '') =>
  String(tag)
    .replace(/^(?:rust|sdk|cli|core|node|js|py|mcp|release|pkg)[-_]v?/i, '')
    .replace(/^v(?=\d)/i, '')
    .trim();

async function fetchGithubReleases(repo, max = 14) {
  const headers = { ...UA, Accept: 'application/vnd.github+json' };
  if (process.env.GH_TOKEN || process.env.GITHUB_TOKEN) {
    headers.Authorization = `Bearer ${process.env.GH_TOKEN || process.env.GITHUB_TOKEN}`;
  }
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 20_000);
  try {
    const res = await fetch(`https://api.github.com/repos/${repo}/releases?per_page=${Math.min(30, max * 2)}`, { headers, signal: ctl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    if (!Array.isArray(json)) return [];
    const stableFirst = json.filter((r) => !r.draft && !/^(?:bedrock|vertex|aws|foundry)-sdk/i.test(r.tag_name || ''));
    // Prefer stable non-nightly releases when available; fall back to all releases for fast-moving CLIs like Codex
    const nonPre = stableFirst.filter((r) => !r.prerelease && !/nightly|canary/i.test(r.tag_name || ''));
    const chosen = (nonPre.length >= Math.min(5, max) ? nonPre : stableFirst).slice(0, max);

    return chosen.map((r) => {
      const version = cleanTagVersion(r.tag_name || r.name || '');
      const title = stripTags(r.name || '').trim();
      const bullets = parseReleaseBody(r.body ?? '', title || `Release ${version}`);
      return {
        version,
        title: title && title !== r.tag_name ? title.slice(0, 140) : undefined,
        date: toIso(r.published_at || r.created_at),
        url: r.html_url || `https://github.com/${repo}/releases`,
        bullets,
      };
    }).filter((r) => r.version && r.bullets.length);
  } finally { clearTimeout(t); }
}

async function fetchChangelogs() {
  const prev = await readJson('changelogs.json', {});
  const result = { updated: new Date().toISOString() };

  for (const product of TRACKED_PRODUCTS) {
    let list = [];
    try {
      if (product.sourceKind === 'changelog-md') {
        list = parseClaudeChangelog(await fetchText(product.changelogUrl), 25);
      } else {
        list = await fetchGithubReleases(product.repo, product.id === 'codex' ? 18 : 12);
      }
      if (list.length) console.log(`changelog ok: ${product.id} (${list.length} releases)`);
    } catch (e) {
      console.warn(`changelog FAILED: ${product.id} (${e.message})`);
    }
    result[product.id] = list.length ? list : (prev?.[product.id] ?? []);
  }
  return result;
}

// ---------- main ----------
await mkdir(DATA_DIR, { recursive: true });
const headlines = await fetchHeadlines();
const changelogs = await fetchChangelogs();

// Keep the previous `updated` timestamp when content is identical, so
// quiet days produce zero git diffs (and the workflow makes no commit).
const prevAll = await readJson('headlines.json', null);
const prevCl = await readJson('changelogs.json', null);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
if (prevAll && same(headlines.items, prevAll.items)) headlines.updated = prevAll.updated;
if (prevCl) {
  const pick = (obj) => Object.fromEntries(TRACKED_PRODUCTS.map((p) => [p.id, obj?.[p.id] ?? []]));
  if (same(pick(changelogs), pick(prevCl))) changelogs.updated = prevCl.updated;
}

await writeFile(new URL('headlines.json', DATA_DIR), JSON.stringify(headlines, null, 2) + '\n');
await writeFile(new URL('changelogs.json', DATA_DIR), JSON.stringify(changelogs, null, 2) + '\n');
const summary = TRACKED_PRODUCTS.map((p) => `${p.id}:${changelogs[p.id]?.length ?? 0}`).join(' | ');
console.log(`headlines: ${headlines.count} | ${summary}`);
