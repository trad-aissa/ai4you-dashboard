# Front page refresh (step 1) implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Put today's news first on the front page, refresh it hourly, and fix the layout bugs and untrue text on every page.

**Architecture:** The site stays static. The GitHub job fetches headlines through small tested functions, test-builds the site and pushes the data, and Vercel deploys it. Pages print UTC times, and a few lines of browser code turn recent ones into "12 min ago".

**Tech stack:** Astro 7.2, plain JavaScript modules, Node's own test runner, Playwright with axe, Lighthouse, GitHub Actions.

**Spec:** `docs/superpowers/specs/2026-12-22-front-page-and-daily-brief-design.md`, step 1 only. The daily brief gets its own plan.

## Global constraints

- Keep the current fonts, colors and overall style. Use the existing CSS variables.
- No new dependencies.
- New text is copied exactly from the spec's table "Text to replace in step 1".
- News links keep `target="_blank" rel="noopener"`. Affiliate links keep `renderUnit()` and its notice.
- Do not commit `src/data/auto/*`. The job on `master` changes those files, so committing them here would cause conflicts. Task 9 restores them.
- Every commit passes `npm run check`, `npm run build` and, from Task 2 on, `npm run test:unit`.
- Commit files by name, never `git add -A`: `src/data/auto` stays changed from Task 3 to Task 9.
- Commit on `front-page-and-daily-brief` only. The first commit also adds this plan and the design. Push nothing until the owner says so.

## Review focus

1. **Hacker News is down or quiet:** the left column fills with the newest headlines, no story shows twice, and nothing reads "undefined points". (Task 6)
2. **A feed breaks, or Anthropic changes its page:** that source is skipped with a warning and saved stories stay. (Tasks 2 and 3)
3. **A very long title or word on a phone:** the page never scrolls sideways. (Task 6)
4. **A story dated in the future, or a reader's clock that is wrong:** never "-5 min ago", and no story pinned to the top until its date passes. (Tasks 2 and 5)
5. **No tool has a real link, or the database is down during a build:** the tool block disappears and the page still builds. (Task 6)

## Files

| File | Job |
|---|---|
| `src/lib/hn.js` (new) | The Hacker News rule, shared by the job and the live wire |
| `scripts/headlines.mjs` (new) | Pure functions for the job: snippets, mix, Anthropic page |
| `src/lib/dates.js` (new) | UTC labels and "12 min ago" |
| `src/lib/front-page.js` (new) | Which stories go left and right |
| `tests/*.test.mjs` (new) | One test file for each of the four above |
| `src/components/NewsFeed.astro` | Deleted |

---

### Task 1: Layout bugs, with a browser check that catches them

**Files:**
- Modify: `scripts/run-ui-tests.mjs`, `src/styles/site.css`, `src/pages/learn/resources.astro`, `src/data/learn.js`, `src/pages/news/[slug].astro:51-52`, `src/pages/best-writing-tools.astro:128`

**Interfaces:**
- Produces: `.wrap` gets its side space from its width. Any element with `.wrap` may set any `padding` without losing it.

- [ ] **Step 1: Extend the browser suite**

`PAGES` becomes every path in `${BASE}/sitemap-0.xml` plus `/admin`, 30 today. Add `{ name: 'tablet', width: 820, height: 1180 }` to `VIEWPORTS` and run the three widths at the same time with `Promise.all`. Open pages with `reducedMotion: 'reduce'`, so axe checks the whole page instead of only what has faded in. Return two more values from the existing `page.evaluate`:

```js
const scrollsSideways = (el) => {
  for (let p = el.parentElement; p; p = p.parentElement) if (/auto|scroll/.test(getComputedStyle(p).overflowX)) return true;
  return false;
};
const atEdge = [...document.querySelectorAll('main :is(h1, h2, h3, p, li, input, button)')].filter((el) => {
  const r = el.getBoundingClientRect();
  return r.width > 1 && r.height > 1 && !el.closest('.visually-hidden') && !scrollsSideways(el)
    && (r.left < 16 || r.right > innerWidth - 16);
}).map((el) => `${el.tagName} "${el.textContent.trim().slice(0, 30)}"`);
const toTop = document.getElementById('to-top');
const toTopShown = !!toTop && getComputedStyle(toTop).display !== 'none';
```

`atEdge.length` fails the page with `touches the screen edge: N (first one)`. `toTopShown` fails it with `back-to-top shows before scrolling`. Pages without the site header, such as `/admin`, skip only the checks whose elements are missing.

- [ ] **Step 2: See it fail**

Run: `npm run build && npm run test:ui`
Expected: FAIL. Tablet pages touch the edge, `/learn/resources` overflows at all three widths, back-to-top shows on every page, and axe reports `scrollable-region-focusable` on six learn pages: code boxes that a keyboard can't scroll.

- [ ] **Step 3: Fix the causes**

| Where | Change |
|---|---|
| `site.css` `.wrap` | `width: min(1104px, 100% - 56px); margin-inline: auto;` with no `padding` and no `max-width` |
| `site.css` phone rules (720 px and below) | `.wrap { width: calc(100% - 40px); }` replaces its `padding` |
| `site.css` `.masthead nav` | `align-items: center` |
| `site.css` `.feed-card .card-meta` and `.feed-card .card-date` | Drop the `.feed-card` part |
| `site.css` | `.to-top[hidden] { display: none; }` |
| `resources.astro` `.rs-grid` | `minmax(0, 1fr)` columns, one or two as now |
| `resources.astro:168` and the 7 `<pre>` in `learn.js` | Add `tabindex="0"` |
| `[slug].astro:51-52` and `best-writing-tools.astro:128` | Remove the nested `wrap` class, keep the inline width and margin |

- [ ] **Step 4: See it pass**

Run: `npm run build && npm run test:ui`
Expected: `90/90 page/viewport checks passed` and no dead links. The 86 outside links on the 20 added pages all worked on December 22. If one has died since, fix it here.

- [ ] **Step 5: Commit** as `fix: keep text off the screen edge on every page`

---

### Task 2: Headline rules

**Files:**
- Create: `src/lib/hn.js`, `scripts/headlines.mjs`, `tests/hn.test.mjs`, `tests/headlines.test.mjs`
- Modify: `package.json`, `.github/workflows/quality.yml`

**Interfaces:**
- Produces, where `Item = { id, title, url, source, date, snippet, points?, comments? }`, `date` is an ISO string and Hacker News stories have `snippet: ''`:
  - `hnUrl({ since: number, newestFirst?: boolean }): string`, up to 100 stories
  - `cleanHits(hits: object[]): { title, url, date, points, comments }[]`, in the order given
  - `hnLine(item: { points?, comments? }): string`, or `''` without points
  - `cutSnippet(text: string, max = 220): string`
  - `mixHeadlines(fresh: Item[], saved: Item[], now: number): Item[]`
  - `parseAnthropicNews(html: string): { path: string, day: string }[]`, with `day` as `YYYY-MM-DD`
- `package.json` gets `"test:unit": "node --test \"tests/**/*.test.mjs\""`. `test:quality` runs it first, and `quality.yml` runs it after `npm ci`.

- [ ] **Step 1: Write the failing tests**

`tests/hn.test.mjs`:

```js
const hit = (title, more = {}) => ({ title, url: 'https://example.org/a', points: 50, num_comments: 3, created_at: '2026-12-21T10:00:00Z', ...more });
const kept = (...hits) => cleanHits(hits).map((s) => s.title);

test('keeps stories about AI or a big AI name', () => {
  const titles = ['Goodbye, Anthropic', 'OpenAI Voyager', "Everyone's Gemini chat titles", 'FAA pushes for A.I. in towers', 'Open-source LLM research'];
  assert.deepEqual(kept(...titles.map((t) => hit(t))), titles);
});
test('drops other topics, text posts, unsafe links and swearing', () => {
  assert.deepEqual(kept(hit('Rust 2.0 released'), hit('Paid maid service'), hit('Ask HN: Future of AI?', { url: undefined }),
    hit('AI news', { url: 'javascript:alert(1)' }), hit('The whole AI shitshow')), []);
});
test('asks for recent, popular stories by title', () => {
  const url = new URL(hnUrl({ since: 1_797_700_000_000, newestFirst: true }));
  assert.equal(url.origin + url.pathname, 'https://hn.algolia.com/api/v1/search_by_date');
  // Both word lists are needed: an empty query returns stories about anything.
  assert.deepEqual(Object.fromEntries(url.searchParams), {
    query: 'AI LLM OpenAI Anthropic Claude ChatGPT Gemini GPT', optionalWords: 'AI,LLM,OpenAI,Anthropic,Claude,ChatGPT,Gemini,GPT',
    tags: 'story', hitsPerPage: '100', typoTolerance: 'false', restrictSearchableAttributes: 'title',
    numericFilters: 'created_at_i>1797700000,points>=20',
  });
  assert.equal(new URL(hnUrl({ since: 0 })).pathname, '/api/v1/search');
});
test('writes points and comments in words', () => {
  assert.equal(hnLine({ points: 1706, comments: 894 }), '1,706 points · 894 comments');
  assert.equal(hnLine({ points: 20, comments: 1 }), '20 points · 1 comment');
  assert.equal(hnLine({}), '');
});
```

`tests/headlines.test.mjs`, with `NOW = Date.parse('2026-12-22T12:00:00Z')` and `item(source, hoursAgo, more)` building an `Item` whose `url` is unique unless given:

```js
test('snippets end at a whole word', () => {
  assert.equal(cutSnippet('Short text.'), 'Short text.');
  assert.equal(cutSnippet('alpha beta, gamma', 12), 'alpha beta…');
  assert.ok(cutSnippet('word '.repeat(80)).length <= 221);
});
test('a busy source cannot push out a quiet one', () => {
  const busy = Array.from({ length: 100 }, (_, i) => item('TechCrunch', i / 10));
  const quiet = Array.from({ length: 6 }, (_, i) => item('Google DeepMind', 150 + i));
  const mix = mixHeadlines([...busy, ...quiet], [], NOW);
  assert.equal(mix.length, 80);
  assert.equal(mix.filter((i) => i.source === 'Google DeepMind').length, 5);
  assert.deepEqual(mix, mix.toSorted((a, b) => b.date.localeCompare(a.date)));
});
test('Hacker News gives its 10 most discussed stories of the last 48 hours', () => {
  const hn = Array.from({ length: 15 }, (_, i) => item('Hacker News', 1 + i, { points: 100 + i }));
  const savedBeforeThisChange = item('Hacker News', 1); // no points field
  const mix = mixHeadlines([...hn, item('Hacker News', 49, { points: 9999 })], [savedBeforeThisChange], NOW);
  assert.deepEqual(mix.map((i) => i.points).sort((a, b) => a - b), [105, 106, 107, 108, 109, 110, 111, 112, 113, 114]);
});
test('a story in a feed and on Hacker News shows once, with its points', () => {
  const mix = mixHeadlines([item('OpenAI', 5, { url: 'https://openai.com/index/voyager' }),
    item('Hacker News', 4, { url: 'https://www.openai.com/index/voyager/?utm_source=hn', points: 527, comments: 390 })], [], NOW);
  assert.equal(mix.length, 1);
  assert.deepEqual([mix[0].source, mix[0].points, mix[0].comments], ['OpenAI', 527, 390]);
});
test('points expire after 48 hours', () => {
  assert.equal(mixHeadlines([], [item('OpenAI', 50, { points: 900 })], NOW)[0].points, undefined);
});
test('saved stories stay when every feed fails', () => {
  assert.equal(mixHeadlines([], [item('OpenAI', 3), item('The Verge', 5)], NOW).length, 2);
});
test('skips stories over 14 days old, and future ones until their time comes', () => {
  assert.deepEqual(mixHeadlines([item('OpenAI', 15 * 24), item('OpenAI', -3)], [], NOW), []);
});
test('reads posts and launches from the Anthropic news page once each, without topic links', () => {
  const html = `<a href="/science">Science</a><time>Dec 17, 2026</time><a href="/conjectures"><img></a><a href="/conjectures">Claude Conjectures</a>
    <time>Dec 18, 2026</time><a href="/news/policy">Policy</a><a href="/news/speed-limit">Speed limit</a>
    <time>Dec 17, 2026</time><a href="/science">Science</a><a href="/conjectures">Claude Conjectures</a>`;
  assert.deepEqual(parseAnthropicNews(html), [{ path: '/conjectures', day: '2026-12-17' }, { path: '/news/speed-limit', day: '2026-12-18' }]);
  assert.deepEqual(parseAnthropicNews('<h1>Something went wrong</h1>'), []);
});
```

- [ ] **Step 2: See them fail**

Run: `npm run test:unit`
Expected: FAIL, modules not found.

- [ ] **Step 3: Implement the six functions**

- `cleanHits`: "AI" and "LLM" match case-sensitively as whole words (`A.I.` and `LLMs` too). Company and product names match in any case.
- `mixHeadlines`, in order: drop future stories and those over 14 days; merge the same story, first one wins and takes the points; drop points older than 48 hours; keep Hacker News' top 10 by points from the last 48 hours; keep the 5 newest of every other source; fill to 80 by date; sort newest first. Two addresses are the same story when they match without `www.`, `utm_` parameters, `#…` and the last `/`.
- `parseAnthropicNews`: ignore scripts. For each `<time>`, take the first link after it that isn't a topic: `/news/<one word>`, `/science` or `/research/team/…`. Keep each address once. Tried on the real page on December 22: it finds 30 posts, and all 22 that print a date match. All 9 one-word `/news/` addresses in Anthropic's sitemap are topics.

- [ ] **Step 4: See them pass**

Run: `npm run test:unit`
Expected: PASS, 12 tests.

- [ ] **Step 5: Commit** as `feat: headline rules that keep quiet sources and popular stories`

---

### Task 3: Fetch from the new sources

**Files:**
- Modify: `scripts/fetch-daily.mjs`

**Interfaces:**
- Consumes: `hnUrl`, `cleanHits`, `cutSnippet`, `mixHeadlines` and `parseAnthropicNews` from Task 2.
- Produces: `headlines.json` with `{ updated, count, items: Item[] }`, as now, plus `points` and `comments`.

- [ ] **Step 1: Change the sources**

Remove VentureBeat. Add `Google AI` (`https://blog.google/technology/ai/rss/`), `Hugging Face` (`https://huggingface.co/blog/feed.xml`) and `MIT Technology Review` (`https://www.technologyreview.com/topic/artificial-intelligence/feed`).

Read Anthropic from `https://www.anthropic.com/news`. For each post under 14 days old that isn't saved yet, fetch the page and use its `og:title` and `og:description`, decoded with `stripTags`. The date is the end of its published day, or now if that is earlier. Saved posts keep the date they have. No posts found counts as a failed feed.

- [ ] **Step 2: Use the shared rules**

Snippets go through `cutSnippet`, Hacker News through `hnUrl` and `cleanHits` with a 48-hour window, and the result through `mixHeadlines`. Delete the code they replace. A failed source still only logs `feed FAILED: <name>`.

- [ ] **Step 3: Run it for real**

```bash
node scripts/fetch-daily.mjs && node -e "
const { items } = JSON.parse(require('fs').readFileSync('src/data/auto/headlines.json', 'utf8'));
console.log(items.length, Object.fromEntries(Object.entries(Object.groupBy(items, (i) => i.source)).map(([k, v]) => [k, v.length])));
console.log('long snippets:', items.filter((i) => i.snippet.length > 221).length, '| most points:', Math.max(...items.map((i) => i.points ?? 0)));"
```

Expected: 80 items; Hacker News at most 10; Anthropic, Google DeepMind, Google AI, Hugging Face and MIT Technology Review all present; no long snippets; no `feed FAILED` line.

- [ ] **Step 4: Commit** the script only, as `feat: fetch Anthropic, Google AI, Hugging Face and MIT Technology Review`. Leave the refreshed data uncommitted for Tasks 6 and 7.

---

### Task 4: Hourly job that can't publish a broken site

**Files:**
- Modify: `.github/workflows/daily-update.yml`

- [ ] **Step 1: Rewrite the job**

- Schedule `17 * * * *`, plus `workflow_dispatch`. `cancel-in-progress: false`. `timeout-minutes: 15`.
- Steps: checkout; Node 22 with the npm cache; fetch, with `GITHUB_TOKEN`; `git add src/data/auto`, then record whether anything changed; if so, `npm ci`, `npm run build`, commit as `chore(auto): headlines + changelogs`, `git pull --rebase origin master`, `git push`.

- [ ] **Step 2: Rehearse it on this computer**

Write a throwaway script in the scratchpad that reads the `run` blocks from the YAML and plays them, honoring each `if`, in a `--depth 1` clone, like GitHub's, whose `origin` is a local bare repo opened through `file://` and whose `npm` and `node` are stand-ins.

Expected:

| Case | Result |
|---|---|
| Data unchanged | No build, no commit |
| Data changed while someone else pushed | Both commits end up on `master` |
| Build fails | The job fails and `master` is unchanged |

- [ ] **Step 3: Commit** as `ci: refresh headlines hourly and test the build before publishing`

---

### Task 5: Dates and header

**Files:**
- Create: `src/lib/dates.js`, `tests/dates.test.mjs`
- Modify: `src/layouts/Layout.astro`, `src/styles/site.css` (masthead rules)

**Interfaces:**
- Produces:
  - `utcDay(iso: string): string`, such as `Tue, Dec 22`
  - `utcStamp(iso: string): string`, such as `Dec 22, 01:04 UTC`
  - `timeAgo(iso: string, now = Date.now()): string | null`
  - `<time data-ago datetime={iso}>{utcStamp(iso)}</time>`: on every page, Layout replaces the text with `timeAgo()` unless that is `null`

- [ ] **Step 1: Write the failing tests**

```js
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
```

- [ ] **Step 2: See them fail, implement, see them pass** with `npm run test:unit`

- [ ] **Step 3: Rebuild the header in `Layout.astro`**

- One flex row in this order: logo, menu, theme buttons. Remove the date and "Independent & reader-supported" block and its script.
- Menu: Today `/`, Headlines `/news`, Tools `/tools`, Learn `/learn`, Updates `/changelog`, Deep dives `/stories`, About `/about`. "Deep dives" is also current on `/news/<article>`.
- Below 960 px the menu moves to a second row. At 720 px and below it scrolls sideways and the header isn't sticky, as now.
- Footer: "Latest" becomes "Today", and the "Deep dive" line goes, since "Story archive" already opens `/stories`.
- The scroll effect skips anything already on screen when the page loads.

- [ ] **Step 4: Check it**

Run: `npm run build && npm run test:ui`
Expected: PASS. In headless screenshots, the header is at most 64 px tall at 1440, and the theme buttons sit beside the logo at 390.

- [ ] **Step 5: Commit** as `feat: one-row header and times that stay true`

---

### Task 6: The new front page

**Files:**
- Create: `src/lib/front-page.js`, `tests/front-page.test.mjs`
- Modify: `src/pages/index.astro` (rewritten), `src/lib/link-units.js`, `src/components/KeyboardNav.astro`, `src/data/news.js`, `src/styles/site.css`, `scripts/run-ui-tests.mjs`
- Delete: `src/components/NewsFeed.astro`

**Interfaces:**
- Consumes: `Item` and `hnLine` (Task 2), `utcDay`, `utcStamp` and `time[data-ago]` (Task 5).
- Produces:
  - `frontPage(items: Item[]): { lead: Item[], latest: Item[] }`, with 5 and 10 stories
  - `firstUnitHtml(units: object[]): string`, the first unit `renderUnit()` accepts, or `''`

- [ ] **Step 1: Write the failing tests**

`items` is newest first. `s(title, more)` builds an `Item` with source `OpenAI`.

```js
test('most points lead, newest headlines follow, nothing shows twice', () => {
  const items = [...Array.from({ length: 12 }, (_, i) => s(`new ${i}`)), ...[10, 50, 30, 20, 40, 5].map((points) => s(`hn ${points}`, { source: 'Hacker News', points }))];
  const { lead, latest } = frontPage(items);
  assert.deepEqual(lead.map((i) => i.points), [50, 40, 30, 20, 10]);
  assert.deepEqual(latest.map((i) => i.title), Array.from({ length: 10 }, (_, i) => `new ${i}`));
});
test('newest headlines fill in when Hacker News is quiet', () => {
  const { lead, latest } = frontPage([s('a'), s('b'), s('c'), s('d'), s('e'), s('f'), s('hn', { source: 'Hacker News', points: 9 })]);
  assert.deepEqual(lead.map((i) => i.title), ['hn', 'a', 'b', 'c', 'd']);
  assert.deepEqual(latest.map((i) => i.title), ['e', 'f']);
});
test('no headlines at all is not a crash', () => assert.deepEqual(frontPage([]), { lead: [], latest: [] }));
test('placeholder tools are skipped', () => {
  const unit = (url) => ({ slug: 'x', type: 'card', label: 'Tool', note: '', url });
  assert.match(firstUnitHtml([unit('https://example.com/REPLACE_ME'), unit('https://real.tool/')]), /real\.tool/);
  assert.equal(firstUnitHtml([unit('https://example.com/REPLACE_ME')]), '');
  assert.equal(firstUnitHtml([]), '');
});
```

- [ ] **Step 2: See them fail, implement both functions, see them pass** with `npm run test:unit`

- [ ] **Step 3: Add front page checks to the browser suite**

- At 1440×900, `.lead-story` and at least 5 `.front-latest .today-item` end above the bottom of the screen. At 390×844, `.lead-story` does, also with a 200-character title, the longest the job saves.
- With normal motion, `.lead-story` and the first `.front-latest .today-item` have opacity 1 as soon as the page loads.
- The line under each lead story reads like `verne.sh · 1,706 points · 894 comments` or `OpenAI · Dec 22, 01:04 UTC`.
- At 390 px, after setting every `.today-title`, `.lead-story h2` and `.side-story h3` to 120 letters without a space, the page still has no sideways overflow.
- With `page.clock` fixed 12 minutes after the first `.front-latest time`, that element reads `12 min ago`. With JavaScript off, it reads like `Dec 22, 01:04 UTC`.
- Pressing `j` until a `.today-item` is highlighted, then Enter, opens that item's own address (replace `window.open` with a recorder).

- [ ] **Step 4: See them fail**, then rewrite `index.astro` to the spec's sketch

- Top line: `utcDay(headlines.updated)`, then " · The model race, decoded for busy humans."
- Left: `h1` "Today in AI". Label "Most discussed, ranked by Hacker News", or "Newest headlines" when the first story has no points. Story 1 is `article.lead-story` with an `h2`, stories 2 to 5 are `article.side-story` with an `h3`. Under each: its site, then `hnLine()`. A story without points shows its source and time instead.
- Right: `aside.front-latest`, `h2` "Latest", "updated" plus the time, 10 links with class `today-item` (time, `.today-src`, `.today-title`), and "All headlines" to `/news`.
- Below, in three columns: `h2` "Deep dives" with the 3 newest from `articles` and a link to `/stories`; `h2` "Recommended tool" with `firstUnitHtml()`; `<NewsletterSignup sources />`, left-aligned and compact. Without a tool, that column goes and the other two share the row.
- On phones: one column in the same order.

- [ ] **Step 5: Clean up what the old page leaves behind**

- Delete `NewsFeed.astro`, the unused `briefs` list in `news.js`, and the CSS no page uses any more: `.hero*`, `.briefs*`, `.lead-section`, `.feed-section`, `.tools-strip`, `.tool-card*`, `.today-grid`, their keyframes, and their phone, print and reduced-motion rules. Search `src` before each removal.
- `KeyboardNav.astro`: a highlighted card that is itself a link opens and copies its own address, titles may be an `h2`, and `/` looks for `st-filters` instead of the removed `feed-filters`.

- [ ] **Step 6: See everything pass**

Run: `npm run test:unit && npm run build && npm run test:ui`
Expected: PASS. Look at headless screenshots at all three widths, light and dark.

- [ ] **Step 7: Commit** as `feat: front page that leads with today's news`

---

### Task 7: Headlines page

**Files:**
- Modify: `src/pages/news.astro`, `src/lib/wire.js`

**Interfaces:**
- Consumes: `utcDay`, `utcStamp`, `time[data-ago]` (Task 5); `hnUrl`, `cleanHits`, `hnLine` (Task 2).

- [ ] **Step 1: Add the checks to the browser suite**

- Each `.news-day` `h2` matches `/^[A-Z][a-z]{2}, [A-Z][a-z]{2} \d{1,2}$/`, and the days run newest first.
- After choosing the last source filter, every visible story has that source and no visible day is empty.
- With the Hacker News request answered by a fixture of one AI story, one text post and one unrelated story, the live wire shows only the first.

- [ ] **Step 2: See them fail**, then change the page

- Group stories in `section.news-day` with an `h2` from `utcDay`. A day with no visible story hides itself with CSS `:has()`.
- Times use `<time data-ago>`. Delete `ago()`. Under its title a story shows its snippet, or `hnLine()` when it has none.
- Live wire: `hnUrl({ since: 48 hours ago, newestFirst: true })`, then `cleanHits`, first 12. Drop the address checks that `cleanHits` now does.
- Replace the page's text from the spec's table.

- [ ] **Step 3: See them pass** with `npm run build && npm run test:ui`

- [ ] **Step 4: Commit** as `feat: headlines by day and a live wire that is live`

---

### Task 8: Honest text everywhere else

**Files:**
- Modify: `src/components/NewsletterSignup.astro`, `src/pages/learn/[slug].astro:62`, `src/pages/news/[slug].astro:55`, `src/pages/about.astro` (privacy only), `src/pages/stories.astro:24`, `src/data/og-cards.js`, `public/llms.txt`, `README.md`

- [ ] **Step 1: Replace the text** from the spec's table

The newsletter form has one text for all pages, so its `heading` and `blurb` options go, along with the two pages' custom versions. The README's "Where things live" lists the new front page, the headline rules, the hourly job and the July and August archive, and "How placements work" shows `<LinkUnit slug="SLUG" />`, which is what the pages use.

- [ ] **Step 2: Check that nothing untrue is left**

```bash
grep -rnE "06:00 UTC|[Ee]very morning|every weekday|VentureBeat|hand-written|lands in your inbox|No personal information|you'll hear it here first|xAI, Z\.ai|Real-time release|Daily editorial" src/pages src/components src/layouts src/data/og-cards.js public README.md
```

Expected: no output. `src/data/news.js` is left out on purpose: VentureBeat really was the source of two August stories.

- [ ] **Step 3: Build, run `npm run test:ui`, commit** as `fix: stop promising what the site doesn't do`

---

### Task 9: Speed, then the full check

**Files:**
- Modify: `astro.config.mjs`, `scripts/run-lighthouse.mjs`

- [ ] **Step 1: Measure page changes without preloading**

A throwaway Playwright script serves `dist` with Vercel's headers (`cache-control: public, max-age=0, must-revalidate`, `etag`) and a 300 ms delay on pages. It points at a menu link for 200 ms, clicks, and records the time from click to first paint. Median of 10, `/` to `/news` and `/news` to `/tools`.

- [ ] **Step 2: Turn on `prefetch: { prefetchAll: true }`, rebuild, and measure again**

Keep it if the median drops by at least 100 ms. Otherwise remove it and say so in the final report.

- [ ] **Step 3: Raise the Lighthouse performance floor** from `0.75` to `0.9`. GitHub's slower machines scored 95 to 98 in the last six runs.

- [ ] **Step 4: Run everything**

Run: `npm run test:quality`
Expected: unit tests, `astro check`, build, browser suite and Lighthouse all pass.

- [ ] **Step 5: Check the page with the data `master` has today**

Run: `git checkout -- src/data/auto && npm run build && npm run test:ui`
Expected: PASS. That data has no points yet, so the left column says "Newest headlines". Running the job once after the merge brings "Most discussed".

- [ ] **Step 6: Commit** as `perf: preload pages and hold the speed floor at 90`, then show the owner screenshots and wait for the OK to push.

## After it is live

1. Start the job once by hand, so "Most discussed" appears right away. Check its log for `feed FAILED`: a site may refuse GitHub's machines and still answer this computer.
2. A day later, list the real run times with `gh run list --workflow daily-update.yml`. If gaps over 3 hours are common, ask the owner about an outside timer.
