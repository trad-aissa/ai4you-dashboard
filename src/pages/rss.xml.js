import rss from '@astrojs/rss';
import news from '../data/news.js';
import { articles } from '../data/articles.js';
import { briefs } from '../data/briefs.js';
import { SITE } from '../config.js';
import { briefName } from '../lib/briefs.js';

export function GET(context) {
  const items = (news.items ?? []).map((n) => {
    const parsed = new Date(`${n.date}T12:00:00Z`);
    return {
      title: n.headline,
      description: n.summary,
      link: n.url,
      pubDate: Number.isNaN(parsed.getTime()) ? new Date() : parsed,
      categories: [n.category],
    };
  });
  const own = articles.map((a) => ({
    title: a.seoTitle ?? a.title,
    description: a.description,
    link: a.path,
    pubDate: new Date(`${a.date}T12:00:00Z`),
    categories: ['deep-dive'],
  }));
  const daily = briefs.map((b) => ({
    title: briefName(b.day),
    // Feed readers show a description as HTML, and these titles are plain text.
    description: `Written by AI (Claude) from the linked sources. ${b.stories.map((s) => s.title).join(' · ').replaceAll('<', '&lt;')}`,
    link: `/brief/${b.day}`,
    pubDate: new Date(b.written),
    categories: ['daily-brief'],
  }));
  return rss({
    title: 'ai4you.site — AI news, model releases & tools, minus the hype',
    description:
      'A calm, sourced briefing on AI: every frontier-model release, price change and industry move — plus the AI tools actually worth your money.',
    site: context.site ?? SITE.url,
    items: [...own, ...daily, ...items].sort((x, y) => y.pubDate - x.pubDate),
    customData: '<language>en-us</language>',
  });
}
