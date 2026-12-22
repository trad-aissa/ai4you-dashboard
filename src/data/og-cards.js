// ============================================================
// ai4you.site — social card copy, one entry per shareable page (EN + AR).
//
// Deliberately separate from each page's <title>: SEO titles carry a
// "· ai4you.site" suffix and qualifiers that waste space on a 1200x630
// card. These are the short, punchy versions with clear value-prop copy.
//
// English cards render at build time via src/pages/og/[...slug].png.ts.
// Arabic RTL cards are pre-rendered with Pango/HarfBuzz Noto Sans Arabic into
// public/og/ar/*.png via scripts/generate-brand-assets.mjs so Vercel and CI
// always serve crisp, properly shaped Arabic social banners (<120 KB for WhatsApp).
// ============================================================
import { modules } from './learn.js';
import { articles } from './articles.js';
import { AR_OG_CARDS, normalizePath, ogSlug } from './og-ar-cards.js';
export { AR_OG_CARDS, normalizePath, ogSlug };

const PAGES = {
  '/': {
    title: 'The model race, decoded for busy humans',
    tag: 'Daily AI Brief · 10 Labs Tracked',
    sub: 'Verified daily AI briefs, multi-lab changelogs, and tools worth paying for — in English & Arabic.',
  },
  '/news': {
    title: 'AI headlines, gathered every hour',
    tag: 'Live Wire · Primary Sources',
    sub: 'Frontier lab releases, research papers, and Hacker News AI discussions linked straight to the source.',
  },
  '/stories': {
    title: 'Every daily brief & deep dive we published',
    tag: 'Archive · Sourced Briefings',
    sub: 'Searchable archive of verified daily AI briefs and hands-on engineering deep dives.',
  },
  '/brief': {
    title: 'The daily AI brief',
    tag: 'Daily Edition · Source-Verified',
    sub: 'Three to five stories that actually matter today, fact-checked against primary sources.',
  },
  '/tools': {
    title: 'The AI tool shelf',
    tag: 'Tools · Independently Curated',
    sub: 'Practical AI tools worth your workflow and budget — with clear affiliate disclosure.',
  },
  '/best-writing-tools': {
    title: 'The 4 best AI writing tools in 2026',
    tag: 'Compared · Writing & Editing',
    sub: 'Hands-on comparison of the strongest AI writing assistants, pricing, and real trade-offs.',
  },
  '/changelog': {
    title: 'AI Ecosystem Updates Radar',
    tag: '10 AI Labs · Version Diff · Daily',
    sub: 'Claude Code, Codex, Gemini CLI, SDKs, Ollama, vLLM & MCP releases — searchable, diffable, and bilingual.',
  },
  '/learn': {
    title: 'Learn AI coding agents by doing',
    tag: 'Learn · Interactive Modules',
    sub: 'Hands-on lessons, terminal simulator, config builder, and cheat sheets for Claude Code & Codex.',
  },
  '/learn/playground': {
    title: 'A safe terminal to practise in',
    tag: 'Learn · Interactive Playground',
    sub: 'Try agentic CLI commands, hooks, and workflows right in the browser with zero setup.',
  },
  '/learn/builder': {
    title: 'Generate your CLAUDE.md, hooks and MCP config',
    tag: 'Learn · Config Builder',
    sub: 'Build clean, copy-ready project memory, permission rules, and MCP configurations in seconds.',
  },
  '/learn/cheat-sheet': {
    title: 'Claude Code & Codex quick reference',
    tag: 'Learn · Cheat Sheet',
    sub: 'Every essential slash command, flag, shortcut, and config file on one scannable page.',
  },
  '/learn/features': {
    title: 'Every command, flag and file',
    tag: 'Learn · Feature Index',
    sub: 'Filterable catalog of agentic CLI commands, hooks, modes, and protocols linked to lessons.',
  },
  '/learn/resources': {
    title: 'Templates and starter packs',
    tag: 'Learn · Starter Kits',
    sub: 'Ready-to-use workflows, templates, and reference links for AI-assisted engineering.',
  },
  '/about': {
    title: 'Who we are, and how we stay independent',
    tag: 'About · Editorial Standards',
    sub: 'Source-first verification, transparent affiliate disclosure, and zero-tracker privacy.',
  },
  '/terms': {
    title: 'Terms of use',
    tag: 'ai4you.site · Legal & Disclosure',
    sub: 'Terms, content attribution, and link disclosure for ai4you.site.',
  },
};

// Lessons keep their own titles — those are already short.
for (const m of modules) {
  PAGES[`/learn/${m.slug}`] = {
    title: m.title,
    tag: `Learn · ${m.tool} · ${m.minutes} min`,
    sub: m.summary ?? 'Interactive AI coding agent module on ai4you.site.',
  };
}

for (const a of articles) {
  PAGES[a.path] = {
    title: a.cardTitle ?? a.seoTitle ?? a.title,
    tag: a.cardTag ?? 'Deep dive',
    sub: a.description ?? 'Independent analysis and benchmarks on ai4you.site.',
  };
}

export const OG_CARDS = PAGES;

/** Resolve the best static OG banner path for any EN or AR route. */
export const ogImageForPath = (path = '') => {
  const norm = normalizePath(path);
  if (norm === '/ar' || norm.startsWith('/ar/')) {
    if (AR_OG_CARDS[norm]) {
      const sub = ogSlug(norm).replace(/^ar\/?/, '') || 'index';
      return `/og/ar/${sub}.png`;
    }
    if (norm.startsWith('/ar/brief/')) return '/og/ar/brief.png';
    return '/og-default-ar.png';
  }
  if (OG_CARDS[norm]) return `/og/${ogSlug(norm)}.png`;
  if (norm.startsWith('/brief/')) return '/og/brief.png';
  return '/og-default.png';
};
