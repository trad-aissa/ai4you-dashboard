import rss from '@astrojs/rss';
import { arabicBriefs } from '../../data/briefs.js';
import { arabicDate } from '../../lib/briefs.js';

export function GET(context) {
  return rss({
    title: 'موجز الذكاء الاصطناعي بالعربية | ai4you.site',
    description: 'أهم أخبار الذكاء الاصطناعي مع روابط المصادر الأصلية.',
    site: context.site,
    customData: '<language>ar</language>',
    items: arabicBriefs.map((brief) => ({
      title: `موجز ${arabicDate(brief.day)}`,
      link: `/ar/brief/${brief.day}`,
      pubDate: new Date(brief.written),
      description: 'أُعدّ بالذكاء الاصطناعي. ' + brief.stories.map((s) => s.title).join(' · ').replaceAll('<', '&lt;'),
    })),
  });
}
