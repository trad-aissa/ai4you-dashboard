import rss from '@astrojs/rss';
import changelogs from '../data/auto/changelogs.json';
import updatesAr from '../data/auto/updates-ar.json';
import { SITE } from '../config.js';
import { buildUpdatesModel } from '../lib/updates.js';

export function GET(context) {
  const model = buildUpdatesModel(changelogs, updatesAr);
  const fallbackDate = new Date(model.updated || Date.now());
  return rss({
    title: 'ai4you.site — AI Ecosystem Updates Radar',
    description: 'Verified daily releases across Claude Code, OpenAI Codex, Gemini CLI, Anthropic/OpenAI/Google SDKs, Ollama, HF Transformers, vLLM, and MCP.',
    site: context.site ?? SITE.url,
    customData: '<language>en-us</language>',
    items: model.timeline.slice(0, 50).map((r) => ({
      title: `${r.productName} v${r.version} — ${r.headline}`,
      link: `/changelog#${r.id}`,
      pubDate: r.date ? new Date(r.date) : fallbackDate,
      categories: [r.lab, r.category, ...r.kinds],
      description: `${r.bullets.slice(0, 4).map((b) => b.plain).join(' · ').replaceAll('<', '&lt;')} (Source: ${r.url})`,
    })),
  });
}
