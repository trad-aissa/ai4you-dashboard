import sharp from 'sharp';
import AxeBuilder from '@axe-core/playwright';
import { chromium } from 'playwright';
import { execFile } from 'node:child_process';
import { createServer } from 'node:http';
import { cp, mkdir, readdir, readFile, rm, stat, symlink, writeFile } from 'node:fs/promises';
import { extname, join, normalize, resolve } from 'node:path';
import { promisify } from 'node:util';

const VIEWPORTS = [
  { name: 'desktop', width: 1440, height: 900 },
  { name: 'tablet', width: 820, height: 1180 },
  { name: 'mobile', width: 390, height: 844 },
];
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.json': 'application/json; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
};
const ARTIFACT_DIR = '.cluster/quality';
const LINK_TIMEOUT_MS = 15_000;
const BLOCKED_STATUSES = new Set([401, 403, 405, 429]);

async function resolveDistFile(root, pathname) {
  const safePath = normalize(decodeURIComponent(pathname)).replace(/^(\.\.(\/|\\|$))+/, '');
  const relative = safePath === '/' ? 'index.html' : safePath.replace(/^[/\\]/, '');
  const candidates = [join(root, relative)];
  if (!extname(relative)) candidates.push(join(root, `${relative}.html`), join(root, relative, 'index.html'));

  for (const candidate of candidates) {
    try {
      const info = await stat(candidate);
      if (info.isFile()) return candidate;
      if (info.isDirectory()) return join(candidate, 'index.html');
    } catch {}
  }
  return null;
}

async function serveDist(root = 'dist') {
  const server = createServer(async (req, res) => {
    const requestUrl = new URL(req.url ?? '/', 'http://localhost');
    const file = await resolveDistFile(root, requestUrl.pathname);
    if (!file) {
      res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(await readFile(join(root, '404.html')).catch(() => 'not found'));
      return;
    }
    try {
      res.writeHead(200, { 'Content-Type': MIME[extname(file)] ?? 'application/octet-stream' });
      res.end(await readFile(file));
    } catch {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('not found');
    }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return {
    url: `http://127.0.0.1:${server.address().port}`,
    close: () => new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve())),
  };
}

/** Text that would run as code if a page printed it as HTML. */
const MARKUP = '</script><img src=x onerror=alert(1)>';
const words = (count) => Array(count).fill('market').join(' ');

/** A copy of the site with made-up briefs of every kind, because the real site may have none yet. */
async function buildWithBriefs() {
  const root = '.cluster/with-briefs';
  await rm(root, { recursive: true, force: true });
  for (const name of ['src', 'public', 'package.json', 'tsconfig.json', 'astro.config.mjs']) await cp(name, join(root, name), { recursive: true });
  await symlink(resolve('node_modules'), join(root, 'node_modules'));

  const auto = join(root, 'src/data/auto');
  const { updated, items } = JSON.parse(await readFile(join(auto, 'headlines.json'), 'utf8'));
  const daysBefore = (count) => new Date(Date.parse(updated) - count * 86_400_000).toISOString();
  // The longest texts the job accepts: 90 characters, 45 words and 30 words.
  const story = { title: words(13), summary: words(45), why: words(30), source: 'OpenAI', url: 'https://example.org/post', date: '2026-12-21T10:00:00.000Z' };
  const stories = [{ ...story, url: items.find((item) => item.source !== 'Hacker News').url }, story, { ...story, title: `Markup ${MARKUP}`, summary: `More ${MARKUP}` }, story, story];
  await rm(join(auto, 'briefs'), { recursive: true, force: true });
  await mkdir(join(auto, 'briefs'));
  const days = await Promise.all(Array.from({ length: 9 }, async (_, i) => {
    const written = daysBefore(i);
    const day = written.slice(0, 10);
    const ar = { stories: stories.map(() => ({ title: 'عنوان الخبر', summary: 'ملخص الخبر', why: 'لماذا يهمّك؟' })) };
    if (i === 0) await sharp({ create: { width: 1200, height: 630, channels: 3, background: '#186454' } }).jpeg().toFile(join(auto, 'briefs', day + '.jpg'));
    const brief = JSON.stringify({ day, written, stories, ...(i === 0 && { writer: 'Gemini', ar }), ...(i === 1 && { correction: 'The price was wrong.' }), ...(i === 2 && { hidden: true }) }, null, 2);
    await writeFile(join(auto, 'briefs', `${day}.json`), i === 3 ? brief.replace(',', '') : brief);
    return day;
  }));
  await promisify(execFile)('npx', ['astro', 'build'], { cwd: root });

  const [newest, corrected, hidden, broken, ...older] = days;
  return { ...await serveDist(join(root, 'dist')), stories, newest, corrected, hidden, broken, older };
}

function normalizeLink(raw, pageUrl) {
  if (!raw || raw.startsWith('#')) return null;
  try {
    const url = new URL(raw, pageUrl);
    if (!['http:', 'https:'].includes(url.protocol)) return null;
    url.hash = '';
    return url.href;
  } catch {
    return null;
  }
}

async function mapConcurrent(items, limit, worker) {
  const results = new Array(items.length);
  let index = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (index < items.length) {
      const current = index++;
      results[current] = await worker(items[current]);
    }
  }));
  return results;
}

/** Every public page, straight from the site's own sitemap, plus /admin, which the sitemap leaves out. Of the daily briefs, only the newest. */
async function listPages(base) {
  const response = await fetch(`${base}/sitemap-0.xml`);
  const pages = [...(await response.text()).matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => new URL(match[1]).pathname);
  if (!pages.length) throw new Error(`no pages in ${base}/sitemap-0.xml (HTTP ${response.status})`);
  const isBrief = (path) => /^\/(?:ar\/)?brief\//.test(path);
  return [...pages.filter((path) => !isBrief(path)), ...['/brief/', '/ar/brief/'].flatMap((prefix) => pages.filter((p) => p.startsWith(prefix)).sort().slice(-1)), '/admin'];
}

async function requestLink(url, method) {
  const response = await fetch(url, {
    method,
    redirect: 'follow',
    signal: AbortSignal.timeout(LINK_TIMEOUT_MS),
    headers: {
      'User-Agent': 'Mozilla/5.0 (compatible; ai4you-quality-audit/1.0; +https://www.ai4you.site)',
      Accept: 'text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8',
    },
  });
  if (response.body) await response.body.cancel().catch(() => {});
  return { status: response.status, finalUrl: response.url };
}

async function checkLink(url, internal) {
  const methods = internal ? ['GET'] : ['HEAD', 'GET'];
  let lastError = '';
  let lastResult = null;

  for (let attempt = 0; attempt < 2; attempt++) {
    for (const method of methods) {
      try {
        const result = await requestLink(url, method);
        lastResult = result;
        if (result.status < 400 || (!internal && BLOCKED_STATUSES.has(result.status))) {
          return { url, ok: true, status: result.status, finalUrl: result.finalUrl, blocked: BLOCKED_STATUSES.has(result.status) };
        }
        if (method === 'HEAD' && [400, 404, 405, 500, 501].includes(result.status)) continue;
      } catch (error) {
        lastError = error instanceof Error ? error.message : String(error);
      }
    }
  }

  return {
    url,
    ok: false,
    status: lastResult?.status ?? null,
    finalUrl: lastResult?.finalUrl ?? null,
    error: lastError || `HTTP ${lastResult?.status ?? 'no response'}`,
  };
}

async function withPage(options, run) {
  const context = await browser.newContext(options);
  context.setDefaultTimeout(5_000);
  try { return await run(await context.newPage()); } finally { await context.close(); }
}

/** A search result as hn.algolia.com returns it. */
const hnStory = (title, extra) => ({ title, url: `${BASE}/`, points: 120, num_comments: 45, created_at: new Date(Date.now() - 3 * 3_600_000).toISOString(), ...extra });

const oneLine = (text) => text.replace(/\s+/g, ' ').trim();
const UTC_STAMP = /^[A-Z][a-z]{2} \d{1,2}, \d\d:\d\d UTC$/;
/** How many of these fit the first screen whole. */
const onScreen = (page, selector) => page.locator(selector)
  .evaluateAll((els) => els.filter((el) => el.checkVisibility() && el.getBoundingClientRect().bottom <= innerHeight).length);

/** An address or a name can be one very long word; it must break instead of widening the page. */
async function checkLongWords(page, selector, expect) {
  await page.locator(selector).evaluateAll((els) => { for (const el of els) el.textContent = 'W'.repeat(120); });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow <= 1, `phone: a very long word makes the page ${overflow}px too wide`);
}

/** What only the front page promises: news on the first screen, true times, working shortcuts. On `site` the daily brief must lead. */
async function checkFrontPage(expect, site) {
  const home = `${site?.url ?? BASE}/`;
  const headlines = '.front-latest .today-item';

  // Without JavaScript every line is complete as printed.
  const [firstDate, hasBrief] = await withPage({ javaScriptEnabled: false }, async (page) => {
    await page.goto(home);
    const fullBrief = page.getByRole('link', { name: 'Read the full brief' });
    const hasBrief = await fullBrief.count() === 1;
    const lines = (await page.locator('.lead-story .src-line, .side-story .src-line').allTextContents()).map(oneLine);
    expect(lines.length === 5 || (hasBrief && lines.length >= 3), `${lines.length} lead stories`);
    const known = hasBrief ? [/^Source: \S/] : [/^\S+\.\S+ · [\d,]+ points · [\d,]+ comments?$/, /^.+ · [A-Z][a-z]{2} \d{1,2}, \d\d:\d\d UTC$/];
    for (const line of lines) expect(known.some((pattern) => pattern.test(line)), `odd line under a lead story: "${line}"`);

    if (site) {
      const column = page.locator('section[aria-labelledby="today"]');
      const text = oneLine(await column.innerText());
      expect(/^Today in AI Written by AI \(Gemini\) from the linked sources\. .+ Spotted a mistake\? Email hello \[at\] ai4you \[dot\] site\.$/i.test(text), `the brief does not say who wrote it: "${text.slice(0, 80)} … ${text.slice(-80)}"`);
      const { title, summary, why, url } = site.stories[0];
      const lead = oneLine(await page.locator('.lead-story').innerText());
      expect(lead === `${title} ${summary} Why it matters: ${why} Source: OpenAI`, `the lead story reads "${lead}"`);
      const third = oneLine(await page.locator('.side-story').nth(1).innerText());
      expect(third === `3 ${site.stories[2].title} ${site.stories[2].summary} Source: OpenAI` && !await column.locator('img').count(), `the third story reads "${third}"`);
      expect(hasBrief && await fullBrief.getAttribute('href') === `/brief/${site.newest}`, '"Read the full brief" does not lead to the newest brief');
      expect(await page.locator(`${headlines}[href="${url}"]`).count() === 0, 'a story of the brief is repeated under Latest');
    }

    const time = page.locator(`${headlines} time`).first();
    const text = await time.textContent();
    expect(UTC_STAMP.test(text), `without JavaScript a headline's time reads "${text}"`);
    return [await time.getAttribute('datetime'), hasBrief];
  });

  await Promise.all([
    withPage({ viewport: { width: 1440, height: 900 } }, async (page) => {
      await page.goto(home, { waitUntil: 'load' });
      for (const selector of ['.lead-story', headlines]) {
        const opacity = await page.locator(selector).first().evaluate((el) => getComputedStyle(el).opacity);
        expect(opacity === '1', `${selector} fades in (opacity ${opacity} on load)`);
      }
      expect(await onScreen(page, '.lead-story') === 1, 'desktop: the lead story does not fit the first screen');
      const count = await onScreen(page, headlines);
      expect(count >= 5, `desktop: ${count} headlines on the first screen, fewer than 5`);
      const rows = await page.locator('.side-story p:not(.src-line)').evaluateAll((els) => els.map((el) => Math.round(el.clientHeight / parseFloat(getComputedStyle(el).lineHeight))));
      expect(rows.every((count) => count <= 2) && (!site || rows.length === 4), `the other summaries have ${rows.join(', ')} lines, not 2`);

      await page.evaluate(() => {
        window.open = (url) => { window.openedByKey = url; return null; };
        navigator.clipboard.writeText = async (text) => { window.copiedByKey = text; };
      });
      await page.keyboard.press('j');
      await page.keyboard.press('c');
      const [copied, story] = await page.evaluate(() => {
        const [title, summary, line] = ['h2 a', 'p:not(.src-line)', '.src-line'].map((selector) => document.querySelector(`.lead-story ${selector}`));
        return [window.copiedByKey, [`**${title.textContent.trim()}**`, summary?.textContent.trim(), `Source: [${line.textContent.trim().replace('Source: ', '')}](${title.href}) — via ai4you.site`]
          .filter(Boolean).map((row) => `> ${row}`).join('\n')];
      });
      expect(copied === story, `c on the lead story copies ${JSON.stringify(copied)}`);
      for (let i = 0; i < 20 && !(await page.locator('.today-item.a4u-focused').count()); i++) await page.keyboard.press('j');
      await page.keyboard.press('Enter');
      const [opened, wanted] = await page.evaluate(() => [window.openedByKey, document.querySelector('.today-item.a4u-focused')?.href]);
      expect(wanted && opened === wanted, `Enter on a headline opens ${opened} instead of ${wanted}`);
    }),
    withPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' }, async (page) => {
      await page.goto(home, { waitUntil: 'networkidle' });
      expect(await onScreen(page, '.lead-story') === 1, 'phone: the lead story does not fit the first screen');
      if (!hasBrief) {
        // 200 characters is the longest title the news job saves. A brief's longest texts are on the copy.
        await page.locator('.lead-story h2 a').evaluate((a) => { a.textContent = 'A very long headline that goes on '.repeat(6).slice(0, 200); });
        expect(await onScreen(page, '.lead-story') === 1, 'phone: a 200-character title pushes the lead story off the first screen');
      }
      await checkLongWords(page, '.front :is(h2 a, h3, article p, .today-title, .today-src, .dive, .lu-card-note)', expect);
    }),
    withPage({}, async (page) => {
      await page.clock.setFixedTime(Date.parse(firstDate) + 12 * 60_000);
      await page.goto(home, { waitUntil: 'networkidle' });
      const text = await page.locator(`${headlines} time`).first().textContent();
      expect(text === '12 min ago', `12 minutes after a story, its time reads "${text}"`);
    }),
  ]);
}

/** What only the Headlines page promises: stories by day, filters without empty days, a live wire with recent AI stories. */
async function checkHeadlines(expect) {
  const url = `${BASE}/news`;

  await Promise.all([
    withPage({ javaScriptEnabled: false }, async (page) => {
      await page.goto(url);
      const odd = (await page.locator('.news-item time').allTextContents()).filter((text) => !UTC_STAMP.test(text));
      expect(!odd.length, `without JavaScript ${odd.length} times read like "${odd[0]}"`);
    }),
    withPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' }, async (page) => {
      await page.goto(url, { waitUntil: 'load' });
      expect(await onScreen(page, '.news-item h3') > 0, 'phone: no headline on the first screen');
      await checkLongWords(page, '.news-item :is(h3 a, p)', expect);
    }),
    withPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' }, async (page) => {
      let asked = '';
      await page.route('https://hn.algolia.com/**', (route) => {
        asked = route.request().url();
        return route.fulfill({ json: { hits: [hnStory('OpenAI ships a new model', { num_comments: '<img src=x>' }), hnStory('Ask HN: which AI do you use?', { url: null }), hnStory('A new airfoil')] } });
      });
      await page.goto(url, { waitUntil: 'networkidle' });

      const days = await page.locator('.news-day').evaluateAll((els) => els.map((el) => ({ name: el.querySelector('h2').textContent, newest: el.querySelector('time').dateTime })));
      expect(days.length > 1, `${days.length} days on the page`);
      for (const { name } of days) expect(/^[A-Z][a-z]{2}, [A-Z][a-z]{2} \d{1,2}$/.test(name), `odd day heading "${name}"`);
      expect(days.every((day, i) => !i || day.newest < days[i - 1].newest), 'the days do not run newest first');

      const shown = page.locator('.news-item:visible');
      const total = await page.locator('.news-item').count();
      expect(await shown.count() === Math.min(20, total), `${await shown.count()} headlines at first, not 20`);
      if (total > 20) await page.locator('#news-more').click();
      expect(await shown.count() === Math.min(40, total), `${await shown.count()} headlines after "Show more", not 40`);

      const filter = page.locator('#news-filters .filter-btn').last();
      const source = await filter.getAttribute('data-filter');
      await filter.click();
      const sources = await shown.evaluateAll((els) => [...new Set(els.map((el) => el.dataset.source))]);
      expect(sources.join() === source, `the filter "${source}" shows stories from "${sources}"`);
      const emptyDays = await page.locator('.news-day:visible').evaluateAll((els) => els.filter((day) => ![...day.querySelectorAll('.news-item')].some((el) => el.checkVisibility())).length);
      expect(emptyDays === 0, `the filter "${source}" leaves ${emptyDays} empty days`);
      await page.keyboard.press('j');
      expect(await page.locator('.news-item.a4u-focused:visible').count() === 1, 'j highlights a story that the filter hides');

      const wire = await page.locator('#wire-list a').allTextContents();
      expect(wire.join() === 'OpenAI ships a new model', `the live wire shows "${wire.join('", "')}"`);
      expect(await page.locator('#wire-list img').count() === 0, 'the live wire runs code from the Hacker News answer');
      expect(asked.includes('/search_by_date?'), `the live wire asks for ${asked}`);
    }),
  ]);
}

/** Verify the 10x Updates Hub features (multi-lab filter, version diff, command palette, bookmarks, Arabic RTL). */
async function checkUpdatesHub(expect) {
  await Promise.all([
    withPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' }, async (page) => {
      await page.goto(`${BASE}/changelog`, { waitUntil: 'networkidle' });
      expect(await page.locator('#up-products .up-prod-card').count() >= 10, 'updates hub has fewer than 10 tracked platforms');
      expect(await page.locator('[data-release-card]:visible').count() >= 10, 'updates hub shows too few initial releases');
      // Lab filter works
      await page.locator('#up-lab-bar [data-lab="google"]').click();
      const labs = await page.locator('[data-release-card]:visible').evaluateAll((els) => [...new Set(els.map((e) => e.dataset.lab))]);
      expect(labs.length > 0 && labs.every((l) => l === 'google'), `Google lab filter returned labs: ${labs.join(',')}`);
      // Reset back to all
      await page.locator('#up-reset').click();
      // Interactive Version Diff Drawer works
      await page.locator('#up-open-diff').click();
      await page.waitForSelector('#up-diff-drawer:not([hidden])');
      expect((await page.locator('#up-diff-out').innerText()).includes('Upgrade report:'), 'version diff drawer did not render report');
      await page.locator('#up-diff-close').click();
      // ⌘K Command Palette opens & filters
      await page.locator('#up-open-palette').click();
      expect(await page.locator('#up-palette[open]').count() === 1, 'command palette dialog did not open');
      expect(await page.locator('#up-pal-results .up-pal-item').count() >= 5, 'command palette has too few items');
      await page.locator('#up-pal-close').click();
      // Bookmark persists & filters
      await page.locator('[data-release-card]:visible [data-action="bookmark"]').first().click();
      expect(await page.locator('#up-saved-count').textContent() === '(1)', 'bookmark count did not increment');
      await page.locator('#up-saved-btn').click();
      expect(await page.locator('[data-release-card]:visible').count() === 1, 'saved filter did not isolate bookmarked release');
      // Machine-readable JSON & RSS feeds exist
      const jsonRes = await fetch(`${BASE}/updates.json`);
      expect(jsonRes.ok, `updates.json returned ${jsonRes.status}`);
      const json = await jsonRes.json();
      expect(json.products.length >= 10 && json.releases.length >= 20, 'updates.json missing products or releases');
      for (const feed of ['/updates.xml', '/ar/updates.xml']) {
        const res = await fetch(`${BASE}${feed}`);
        expect(res.ok && (await res.text()).includes('<rss'), `${feed} is not valid RSS`);
      }
    }),
    withPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' }, async (page) => {
      await page.goto(`${BASE}/ar/changelog`, { waitUntil: 'networkidle' });
      expect(await page.locator('html[lang="ar"][dir="rtl"]').count() === 1, 'Arabic updates missing RTL direction');
      expect(await page.locator('[data-release-card]:visible').count() >= 10, 'Arabic updates shows too few releases');
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow <= 1, `Arabic updates mobile overflow: ${overflow}px`);
    }),
  ]);
}

/** Verify WhatsApp/Open Graph/favicon upgrade across EN and AR routes. */
async function checkSocialMeta(expect) {
  for (const [route, expectedOg] of [['/', '/og/index.png'], ['/ar', '/og/ar/index.png'], ['/changelog', '/og/changelog.png'], ['/ar/changelog', '/og/ar/changelog.png']]) {
    const html = await (await fetch(`${BASE}${route}`)).text();
    const ogImg = html.match(/property="og:image"\s+content="([^"]+)"/)?.[1] ?? '';
    expect(ogImg.endsWith(expectedOg), `${route}: og:image is ${ogImg}, expected *${expectedOg}`);
    expect(html.includes('property="og:image:secure_url"'), `${route}: missing og:image:secure_url`);
    expect(html.includes('rel="manifest" href="/site.webmanifest"'), `${route}: missing web manifest link`);
    expect(html.includes('href="/favicon.ico"'), `${route}: missing favicon.ico link`);
    const imgRes = await fetch(`${BASE}${expectedOg}`);
    const bytes = (await imgRes.arrayBuffer()).byteLength;
    expect(imgRes.ok && bytes > 10_000 && bytes < 300_000, `${expectedOg}: HTTP ${imgRes.status}, ${bytes} bytes (must be <300KB for WhatsApp)`);
  }
  const manifestRes = await fetch(`${BASE}/site.webmanifest`);
  expect(manifestRes.ok && (await manifestRes.json()).icons.length >= 3, 'site.webmanifest invalid');
}

/** The story shortcuts use the arrow keys; a page without stories must still scroll with them. */
async function checkArrowKeys(expect) {
  await withPage({ reducedMotion: 'reduce' }, async (page) => {
    await page.goto(`${BASE}/about`, { waitUntil: 'load' });
    await page.keyboard.press('ArrowDown');
    await page.waitForFunction(() => scrollY > 0, null, { timeout: 2_000 }).catch(() => expect(false, 'the Down arrow does not scroll /about'));
  });
}

/** Pointing at a link loads its page ahead (Chrome and Edge; other browsers skip it). */
async function checkPreload(expect) {
  await withPage({ viewport: { width: 1440, height: 900 } }, async (page) => {
    await page.goto(`${BASE}/`, { waitUntil: 'load' });
    const link = page.locator('.masthead nav a[href="/news"]');
    await link.hover();
    await page.waitForTimeout(500);
    await link.click();
    await page.waitForURL(`${BASE}/news`);
    const from = await page.evaluate(() => performance.getEntriesByType('navigation')[0].deliveryType);
    expect(from === 'navigational-prefetch', 'pointing at a menu link does not load its page ahead');
  });
}

/** The daily briefs, on the copy: every kind of brief file shows, or stays out, where it should. */
async function checkBriefs(expect) {
  const { url, stories, newest, corrected, hidden, broken, older } = copy;
  const shown = [newest, corrected, ...older];
  const pageOf = (day) => `${url}/brief/${day}`;

  for (const [kind, day] of Object.entries({ hidden, broken })) expect((await fetch(pageOf(day))).status === 404, `the ${kind} brief has a page`);
  for (const path of ['/stories', '/rss.xml', '/sitemap-0.xml']) {
    const text = await (await fetch(url + path)).text();
    const listed = [...new Set([...text.matchAll(/\/brief\/(\d{4}-\d\d-\d\d)/g)].map((match) => match[1]))].sort().reverse();
    expect(listed.join() === shown.join(), `${path} lists the briefs of ${listed.join(', ') || 'no day'} instead of ${shown.join(', ')}`);
  }

  await withPage({ viewport: { width: 1440, height: 900 } }, async (page) => {
    await page.goto(pageOf(newest), { waitUntil: 'load' });
    const main = page.locator('main');
    const day = new Date(newest).toLocaleDateString('en-US', { dateStyle: 'long', timeZone: 'UTC' });
    expect(await page.locator('h1').textContent() === `AI brief, ${day}`, `the brief's heading reads "${await page.locator('h1').textContent()}"`);
    expect(oneLine(await main.innerText()).includes('Written by AI (Gemini) from the linked sources. Spotted a mistake? Email hello [at] ai4you [dot] site.'), 'the brief does not say who wrote it');
    const cards = await main.locator('.feed-card').evaluateAll((els) => els.map((el) => ({ text: el.innerText, link: el.querySelector('a')?.getAttribute('href') })));
    expect(cards.length === stories.length, `${cards.length} stories instead of ${stories.length}`);
    for (const [i, { text, link }] of cards.entries()) {
      const { title, summary, why } = stories[i];
      expect(link === stories[i].url, `story ${i + 1} links to ${link}`);
      for (const part of [title, summary, `Why it matters: ${why}`, 'Source: OpenAI · Dec 21, 2026']) expect(oneLine(text).includes(part), `story ${i + 1} does not show "${part.slice(0, 60)}"`);
    }
    expect(await main.locator('article img').count() === 0, 'markup in a story runs as HTML');
    expect(await main.locator('figure img').count() === 1, 'missing illustration');
    expect(await page.locator('nav[aria-label="Main"] a[aria-current]').textContent() === 'Deep dives', 'the menu does not show where a brief belongs');
    const image = await page.locator('meta[property="og:image"]').getAttribute('content');
    expect(new URL(image).pathname === `/brief-images/${newest}.jpg` && (await fetch(url + new URL(image).pathname)).ok, `the brief's share card is ${image}`);
    expect(await main.locator('figure img').getAttribute('src') === new URL(image).pathname, 'article and social preview images differ');
    expect(await page.locator('meta[name="twitter:image"]').getAttribute('content') === image, 'Twitter preview differs');
    for (const channel of ['https://www.youtube.com/@AIUnderTheLens', 'https://www.tiktok.com/@aiunderthelens']) {
      expect(await page.locator(`main a[href="${channel}"], footer a[href="${channel}"]`).count() === 2, 'missing channel link ' + channel);
    }
    await page.locator('.masthead .language').click();
    await page.waitForURL(`${url}/ar/brief/${newest}`);
    expect(await page.locator('html[lang="ar"][dir="rtl"]').count() === 1, 'missing native Arabic direction');
    expect(await page.locator('main h2').first().innerText() === 'عنوان الخبر', 'missing Arabic story');
    expect(await page.locator('meta[property="og:image"]').getAttribute('content') === image, 'Arabic version generated a different image');
    await page.locator('.masthead .language').click();
    await page.waitForURL(pageOf(newest));

    // Feed readers show a description as HTML.
    const item = await page.evaluate(async (link) => {
      const xml = new DOMParser().parseFromString(await (await fetch('/rss.xml')).text(), 'text/xml');
      const found = [...xml.querySelectorAll('item')].find((el) => el.querySelector('link').textContent.includes(link));
      const html = new DOMParser().parseFromString(found.querySelector('description').textContent, 'text/html');
      return { text: html.body.textContent, images: html.images.length };
    }, `/brief/${newest}`);
    expect(item.text.startsWith('Written by AI (Gemini) from the linked sources.') && stories.every(({ title }) => item.text.includes(title)) && !item.images, `in the RSS feed the brief reads "${item.text.slice(0, 200)}" with ${item.images} images`);

    await page.getByRole('link', { name: /^Previous/ }).click();
    await page.waitForURL(pageOf(corrected));
    expect((await page.locator('meta[property="og:image"]').getAttribute('content')).endsWith('/og/brief.png'), 'missing shared fallback image');
    expect((await page.locator('main').innerText()).includes('Written by AI (Claude)'), 'older byline changed');
    const correction = page.getByText('Corrected: The price was wrong.');
    expect(await correction.count() === 1 && (await correction.boundingBox()).y < 500, 'the correction is not near the top');
    // The next two are hidden and broken.
    expect(await page.getByRole('link', { name: /^Previous/ }).getAttribute('href') === `/brief/${older[0]}`, 'the previous brief is not the one before the hidden and the broken one');
    expect(await page.getByRole('link', { name: /^Next/ }).getAttribute('href') === `/brief/${newest}`, 'the next brief is not the newest one');

    await page.goto(`${url}/stories`, { waitUntil: 'load' });
    const listed = page.locator('main a[href^="/brief/"]');
    expect(await listed.filter({ visible: true }).count() === 6, `/stories shows ${await listed.filter({ visible: true }).count()} briefs at first, not 6`);
    await page.getByText('Older briefs').click();
    expect(await listed.filter({ visible: true }).count() === shown.length, '"Older briefs" does not show the rest');
    expect(await main.locator('img').count() === 0, 'markup in a story runs as HTML on /stories');
  });
}

const local = process.env.BASE ? null : await serveDist();
const BASE = (process.env.BASE ?? local.url).replace(/\/$/, '');
const copy = local && await buildWithBriefs();
const origins = [BASE, copy?.url].filter(Boolean).map((url) => new URL(url).origin);
let browser;
const failures = [];
const pageResults = [];
const discoveredLinks = new Set();
let totalPageChecks = 0;

try {
  const pages = (await listPages(BASE)).map((path) => ({ base: BASE, path }));
  if (copy) pages.push(...['/', '/ar', '/stories', `/brief/${copy.newest}`, `/ar/brief/${copy.newest}`].map((path) => ({ base: copy.url, path })));
  totalPageChecks = pages.length * VIEWPORTS.length;
  browser = await chromium.launch();

  await Promise.all(VIEWPORTS.map(async (viewport) => {
    // Without the fade-in, axe sees the whole page instead of only what has scrolled into view.
    const context = await browser.newContext({ viewport: { width: viewport.width, height: viewport.height }, reducedMotion: 'reduce' });
    try {
      // A bad day at Hacker News must not fail these checks.
      await context.route('https://hn.algolia.com/**', (route) => route.fulfill({ json: { hits: [hnStory('OpenAI ships a new model')] } }));
      await mapConcurrent(pages, 2, async ({ base, path }) => {
        const page = await context.newPage();
        const errors = [];
        try {
          page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
          page.on('console', (message) => {
            if (message.type() === 'error') errors.push(`console: ${message.text().slice(0, 200)}`);
          });
          page.on('requestfailed', (request) => {
            errors.push(`request failed: ${request.url().slice(0, 140)} (${request.failure()?.errorText ?? 'unknown'})`);
          });

          const response = await page.goto(`${base}${path}`, { waitUntil: 'networkidle' }).catch(() => null);
          if (!response || response.status() >= 400) errors.push(`HTTP ${response?.status() ?? 'no response'}`);

          const layout = await page.evaluate(() => {
            // Text inside a box that scrolls sideways (tables, code) may leave the screen.
            const scrollsSideways = (el) => {
              for (let p = el.parentElement; p; p = p.parentElement) if (/auto|scroll/.test(getComputedStyle(p).overflowX)) return true;
              return false;
            };
            const atEdge = [...document.querySelectorAll('main :is(h1, h2, h3, p, li, input, button)')].filter((el) => {
              const r = el.getBoundingClientRect();
              return r.width > 1 && r.height > 1 && !el.closest('.visually-hidden') && !scrollsSideways(el)
                && (r.left < 16 || r.right > innerWidth - 16);
            }).map((el) => `${el.tagName} "${el.textContent.trim().slice(0, 30)}"`);
            const [header, brand, theme] = ['.masthead', '.masthead .brand', '.masthead .theme-switch'].map((selector) => document.querySelector(selector)?.getBoundingClientRect());
            return {
              headerHeight: header?.height ?? 0,
              themeBesideLogo: !brand || !theme || (theme.top < brand.bottom && theme.bottom > brand.top),
              overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
              unstyledHeading: [...document.querySelectorAll('main h1')].some((h1) => !getComputedStyle(h1).fontFamily.includes(document.documentElement.lang === 'ar' ? 'Noto Sans Arabic' : 'Instrument Serif')),
              atEdge,
              shownThoughHidden: [...document.querySelectorAll('[hidden]')].filter((el) => getComputedStyle(el).display !== 'none')
                .map((el) => `${el.tagName} "${(el.textContent.trim() || el.ariaLabel || el.id).slice(0, 30)}"`),
              brokenImages: [...document.images]
                .filter((image) => image.complete && image.naturalWidth === 0)
                .map((image) => image.currentSrc || image.src),
              links: [...document.querySelectorAll('a[href]')].map((anchor) => anchor.getAttribute('href')),
            };
          });
          if (layout.overflow > 1) errors.push(`horizontal overflow: ${layout.overflow}px`);
          if (layout.unstyledHeading) errors.push('the page heading has the browser\'s default style');
          if (layout.atEdge.length) errors.push(`touches the screen edge: ${layout.atEdge.length} (${layout.atEdge[0]})`);
          for (const el of layout.shownThoughHidden) errors.push(`marked hidden but showing: ${el}`);
          if (viewport.name === 'desktop' && layout.headerHeight > 64) errors.push(`header is ${layout.headerHeight}px tall, not one row`);
          if (!layout.themeBesideLogo) errors.push('theme buttons are not beside the logo');
          for (const src of layout.brokenImages) errors.push(`broken image: ${src}`);

          const axe = await new AxeBuilder({ page }).analyze();
          const severeViolations = axe.violations.filter((violation) => ['serious', 'critical'].includes(violation.impact ?? ''));
          for (const violation of severeViolations) {
            const targets = violation.nodes.flatMap((node) => node.target).slice(0, 3).join(', ');
            errors.push(`axe ${violation.impact}: ${violation.id} (${targets}) ${violation.helpUrl}`);
          }

          if (viewport.name === 'desktop') {
            for (const raw of layout.links) {
              const link = normalizeLink(raw, page.url());
              if (link && (base === BASE || link.startsWith(`${base}/`))) discoveredLinks.add(link); // the copy's stories link to made-up posts
            }
          }

          const label = `${path} @ ${viewport.name}${base === BASE ? '' : ' (copy with briefs)'}`;
          pageResults.push({ label, path, viewport: viewport.name, errors, axeViolations: axe.violations.length });
          if (errors.length) {
            failures.push({ label, errors });
            console.log(`FAIL ${label}`);
            for (const error of errors) console.log(`     ${error}`);
          } else {
            console.log(`ok   ${label}`);
          }
        } finally {
          await page.close();
        }
      });
    } finally {
      await context.close();
    }
  }));

  const checks = [['front page', checkFrontPage], ['headlines page', checkHeadlines], ['updates hub (EN + AR)', checkUpdatesHub], ['social & OG metadata', checkSocialMeta], ['arrow keys', checkArrowKeys], ['preloading', checkPreload]];
  if (copy) checks.push(['daily briefs', checkBriefs], ['front page with a brief', (expect) => checkFrontPage(expect, copy)]);
  await Promise.all(checks.map(async ([label, check]) => {
    const errors = [];
    await check((ok, message) => { if (!ok) errors.push(message); }).catch((error) => errors.push(error.message.split('\n')[0]));
    if (errors.length) failures.push({ label, errors });
    console.log([`${errors.length ? 'FAIL' : 'ok  '} ${label}`, ...errors].join('\n     '));
  }));

  const internalLinks = [...discoveredLinks].filter((url) => origins.includes(new URL(url).origin)).sort();
  const externalLinks = [...discoveredLinks].filter((url) => !origins.includes(new URL(url).origin)).sort();
  console.log(`\nChecking ${internalLinks.length} internal and ${externalLinks.length} external links...`);

  const internalResults = await mapConcurrent(internalLinks, 8, (url) => checkLink(url, true));
  const externalResults = await mapConcurrent(externalLinks, 6, (url) => checkLink(url, false));
  const brokenLinks = [...internalResults, ...externalResults].filter((result) => !result.ok);
  // Links the news job pulls in (headlines, changelogs, briefs) point at news sites we
  // don't control and that often block bots; a flaky one must not turn CI red.
  const auto = new URL('../src/data/auto/', import.meta.url);
  const autoFiles = (await readdir(auto, { recursive: true })).filter((name) => name.endsWith('.json'));
  const autoText = (await Promise.all(autoFiles.map((name) => readFile(new URL(name, auto), 'utf8')))).join('\n');
  const autoLinks = new Set([...autoText.matchAll(/https?:\/\/[^\s"'<>)\\]+/g)].map((m) => { try { return new URL(m[0]).href; } catch { return m[0]; } }));
  for (const result of brokenLinks) {
    if (autoLinks.has(result.url)) {
      console.log(`WARN link ${result.url} (${result.error}) — auto-fetched, not failing`);
      if (process.env.GITHUB_ACTIONS) console.log(`::warning::Unreachable auto-fetched link ${result.url}`);
      continue;
    }
    failures.push({ label: `link ${result.url}`, errors: [result.error] });
    console.log(`FAIL link ${result.url} (${result.error})`);
  }

  const blocked = externalResults.filter((result) => result.blocked).length;
  console.log(`Links: ${internalResults.filter((result) => result.ok).length}/${internalResults.length} internal, ${externalResults.filter((result) => result.ok).length}/${externalResults.length} external reachable${blocked ? ` (${blocked} anti-bot responses accepted)` : ''}`);

  await mkdir(ARTIFACT_DIR, { recursive: true });
  await writeFile(join(ARTIFACT_DIR, 'ui-audit.json'), `${JSON.stringify({
    generatedAt: new Date().toISOString(),
    base: BASE,
    pages: pageResults,
    links: { internal: internalResults, external: externalResults },
    failures,
  }, null, 2)}\n`);
} finally {
  if (browser) await browser.close();
  if (local) await local.close();
  if (copy) await copy.close();
}

console.log(`\n${totalPageChecks - pageResults.filter((result) => result.errors.length).length}/${totalPageChecks} page/viewport checks passed`);
console.log(failures.length ? `${failures.length} total failure(s)` : 'All UI, accessibility, and link audits passed');
process.exitCode = failures.length ? 1 : 0;
