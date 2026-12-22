import test from 'node:test';
import assert from 'node:assert/strict';
import { TRACKED_PRODUCTS, buildUpdatesModel, classifyBullet, deriveHeadline, diffReleases, extractSymbols, releaseAnchor, releaseKey } from '../src/lib/updates.js';
import { AR_OG_CARDS, normalizePath, ogSlug } from '../src/data/og-ar-cards.js';

test('classifyBullet categorizes added, fixed, changed, security, breaking, and other items cleanly', () => {
  assert.equal(classifyBullet('Added support for `/mcp` reconnect').kind, 'added');
  assert.equal(classifyBullet('Fixed crash when reading `settings.json`').kind, 'fixed');
  assert.equal(classifyBullet('Improved startup performance by 40%').kind, 'changed');
  assert.equal(classifyBullet('Security: hardened sandbox bypass protection (CVE-2026-1234)').kind, 'security');
  assert.equal(classifyBullet('Breaking: removed legacy `--old-flag` option').kind, 'breaking');
  assert.equal(classifyBullet('Release 1.0.0 maintenance notes').kind, 'other');
});

test('extractSymbols pulls CLI slash commands, env vars, flags, and config files without noise', () => {
  const syms = extractSymbols([
    'Added `CLAUDE_CODE_IMAGE_THUMBNAILS` and `/compact` support with `--sandbox` in `CLAUDE.md` and `settings.local.json`.',
    'Ignored system path /usr/bin/env and /api/v1.',
  ]);
  assert.ok(syms.includes('CLAUDE_CODE_IMAGE_THUMBNAILS'));
  assert.ok(syms.includes('/compact'));
  assert.ok(syms.includes('--sandbox'));
  assert.ok(syms.includes('CLAUDE.md'));
  assert.ok(syms.includes('settings.local.json'));
  assert.ok(!syms.includes('/usr'));
  assert.ok(!syms.includes('/api'));
});

test('buildUpdatesModel normalizes multi-lab releases, Arabic translations, sparkline, and diffReleases', () => {
  const now = Date.parse('2026-12-22T12:00:00Z');
  const raw = {
    updated: '2026-12-22T12:00:00Z',
    'claude-code': [
      { version: '2.1.355', date: '2026-12-22T09:00:00Z', bullets: ['Security: fixed token leak', 'Added `/mcp` events subscription'] },
      { version: '2.1.354', date: '2026-12-20T09:00:00Z', bullets: ['Fixed crash on `CLAUDE.md` reload'] },
      { version: '2.1.353', date: '2026-12-18T09:00:00Z', bullets: ['Improved diff speed'] },
    ],
    ollama: [
      { version: '0.40.25', date: '2026-12-19T12:00:00Z', bullets: ['Added support for new GGUF model'] },
    ],
  };
  const ar = {
    releases: {
      [releaseKey('claude-code', '2.1.355')]: {
        title: 'إصلاح أمني واشتراك أحداث MCP في Claude Code',
        summary: 'يغلق الإصدار ثغرة تسريب ويضيف دعم أحداث MCP.',
        highlights: ['إغلاق ثغرة أمان', 'دعم أحداث /mcp'],
      },
    },
  };

  const model = buildUpdatesModel(raw, ar, now);
  assert.equal(TRACKED_PRODUCTS.length, 10);
  assert.equal(model.stats.products, 2);
  assert.equal(model.stats.totalReleases, 4);
  assert.equal(model.stats.last7, 4);
  assert.equal(model.stats.translated, 1);
  assert.equal(model.sparkline.length, 30);
  assert.equal(model.sparkline[29], 1); // today
  assert.equal(model.timeline[0].id, releaseAnchor('claude-code', '2.1.355'));
  assert.equal(model.timeline[0].ar.title, 'إصلاح أمني واشتراك أحداث MCP في Claude Code');
  assert.equal(model.timeline[0].isMajor, true);

  const cc = model.products.find((p) => p.id === 'claude-code');
  const diff = diffReleases(cc.releases, '2.1.353', '2.1.355');
  assert.equal(diff.from, '2.1.353');
  assert.equal(diff.to, '2.1.355');
  assert.equal(diff.releaseCount, 2);
  assert.equal(diff.byKind.security.length, 1);
  assert.equal(diff.byKind.added.length, 1);
  assert.equal(diff.byKind.fixed.length, 1);
});

test('deriveHeadline skips redundant version-only titles and picks lead change', () => {
  const bullets = [classifyBullet('Added fast mode on Vertex AI')];
  assert.equal(deriveHeadline('Codex', { version: '0.180.0', title: 'Release 0.180.0' }, bullets), 'fast mode on Vertex AI');
  assert.equal(deriveHeadline('Codex', { version: '0.180.0', title: 'Major sandbox & Windows upgrade' }, bullets), 'Major sandbox & Windows upgrade');
});

test('AR_OG_CARDS covers all primary Arabic routes and normalizes trailing slashes', () => {
  for (const route of ['/ar', '/ar/changelog', '/ar/news', '/ar/tools', '/ar/learn', '/ar/stories', '/ar/brief', '/ar/about', '/ar/terms']) {
    assert.ok(AR_OG_CARDS[route], `missing Arabic OG card for ${route}`);
    assert.ok(AR_OG_CARDS[route].title.length > 5 && AR_OG_CARDS[route].sub.length > 10);
  }
  assert.equal(normalizePath('/ar/'), '/ar');
  assert.equal(normalizePath('/'), '/');
  assert.equal(ogSlug('/ar/changelog/'), 'ar/changelog');
});
