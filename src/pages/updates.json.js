// src/pages/updates.json.js — machine-readable multi-lab AI updates feed (EN + AR)
import changelogs from '../data/auto/changelogs.json';
import updatesAr from '../data/auto/updates-ar.json';
import { SITE } from '../config.js';
import { buildUpdatesModel } from '../lib/updates.js';

export function GET() {
  const model = buildUpdatesModel(changelogs, updatesAr);
  const payload = {
    title: 'ai4you.site — AI Ecosystem Updates Radar',
    description: 'Daily tracked releases across Claude Code, OpenAI Codex, Gemini CLI, Anthropic/OpenAI/Google SDKs, Ollama, Hugging Face Transformers, vLLM, and MCP — in English and Arabic.',
    home_page_url: `${SITE.url}/changelog`,
    arabic_page_url: `${SITE.url}/ar/changelog`,
    feed_url: `${SITE.url}/updates.json`,
    updated_at: model.updated,
    stats: model.stats,
    products: model.products.map((p) => ({
      id: p.id,
      name: p.name,
      lab: p.lab,
      category: p.category,
      repo: `https://github.com/${p.repo}`,
      docs_url: p.docsUrl,
      install_cmd: p.installCmd,
      latest: p.latest,
      latest_date: p.latestDate,
      release_count: p.count,
    })),
    releases: model.timeline.slice(0, 80).map((r) => ({
      id: r.id,
      product: r.productId,
      product_name: r.productName,
      lab: r.lab,
      version: r.version,
      date: r.date,
      headline: r.headline,
      url: r.url,
      kinds: r.kinds,
      symbols: r.symbols,
      changes: r.bullets.map((b) => ({ kind: b.kind, text: b.plain })),
      ar: r.ar,
    })),
  };

  return new Response(JSON.stringify(payload, null, 2), { status: 200 });
}
