import rss from '@astrojs/rss';
import changelogs from '../../data/auto/changelogs.json';
import updatesAr from '../../data/auto/updates-ar.json';
import { SITE } from '../../config.js';
import { buildUpdatesModel } from '../../lib/updates.js';

export function GET(context) {
  const model = buildUpdatesModel(changelogs, updatesAr);
  const fallbackDate = new Date(model.updated || Date.now());
  return rss({
    title: 'رادار تحديثات الذكاء الاصطناعي | ai4you.site',
    description: 'متابعة يومية لإصدارات Claude Code وCodex وGemini CLI وOllama وvLLM وMCP وحزم المختبرات الكبرى بالعربية.',
    site: context.site ?? SITE.url,
    customData: '<language>ar</language>',
    items: model.timeline.slice(0, 50).map((r) => ({
      title: r.ar?.title ? `${r.productName} v${r.version} — ${r.ar.title}` : `${r.productName} v${r.version} — ${r.headline}`,
      link: `/ar/changelog#${r.id}`,
      pubDate: r.date ? new Date(r.date) : fallbackDate,
      categories: [r.lab, r.categoryAr],
      description: (r.ar?.summary || r.bullets.slice(0, 3).map((b) => b.plain).join(' · ')).replaceAll('<', '&lt;'),
    })),
  });
}
