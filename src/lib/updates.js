// ============================================================
// ai4you.site — Multi-Lab AI Updates Catalog, Classifier & Diff Engine
// Pure ESM module (zero browser/Vite globals) shared by:
//   - scripts/fetch-daily.mjs
//   - scripts/translate-updates.mjs
//   - src/components/UpdatesHub.astro (/changelog & /ar/changelog)
//   - src/pages/updates.json.js, /updates.xml.js, /ar/updates.xml.js
// ============================================================

export const TRACKED_PRODUCTS = [
  {
    id: 'claude-code',
    name: 'Claude Code',
    nameAr: 'Claude Code',
    lab: 'Anthropic',
    labId: 'anthropic',
    category: 'Agentic CLI',
    categoryAr: 'وكيل برمجة طرفي',
    repo: 'anthropics/claude-code',
    docsUrl: 'https://docs.anthropic.com/en/docs/claude-code/overview',
    installCmd: 'npm i -g @anthropic-ai/claude-code',
    sourceKind: 'changelog-md',
    changelogUrl: 'https://raw.githubusercontent.com/anthropics/claude-code/main/CHANGELOG.md',
    releaseBaseUrl: 'https://github.com/anthropics/claude-code/blob/main/CHANGELOG.md',
    learnPath: '/learn/claude-code-101',
    accent: 'model',
  },
  {
    id: 'codex',
    name: 'OpenAI Codex',
    nameAr: 'OpenAI Codex',
    lab: 'OpenAI',
    labId: 'openai',
    category: 'Agentic CLI',
    categoryAr: 'وكيل برمجة طرفي',
    repo: 'openai/codex',
    docsUrl: 'https://github.com/openai/codex#readme',
    installCmd: 'npm i -g @openai/codex',
    sourceKind: 'github-releases',
    releaseBaseUrl: 'https://github.com/openai/codex/releases',
    learnPath: '/learn/codex-cli-101',
    accent: 'product',
  },
  {
    id: 'gemini-cli',
    name: 'Gemini CLI',
    nameAr: 'Gemini CLI',
    lab: 'Google',
    labId: 'google',
    category: 'Agentic CLI',
    categoryAr: 'وكيل برمجة طرفي',
    repo: 'google-gemini/gemini-cli',
    docsUrl: 'https://github.com/google-gemini/gemini-cli#readme',
    installCmd: 'npm i -g @google/gemini-cli',
    sourceKind: 'github-releases',
    releaseBaseUrl: 'https://github.com/google-gemini/gemini-cli/releases',
    learnPath: '/learn',
    accent: 'pricing',
  },
  {
    id: 'anthropic-sdk',
    name: 'Anthropic SDK',
    nameAr: 'حزمة Anthropic SDK',
    lab: 'Anthropic',
    labId: 'anthropic',
    category: 'Model SDK',
    categoryAr: 'حزمة تطوير API',
    repo: 'anthropics/anthropic-sdk-typescript',
    docsUrl: 'https://docs.anthropic.com/en/api/client-sdks',
    installCmd: 'npm i @anthropic-ai/sdk',
    sourceKind: 'github-releases',
    releaseBaseUrl: 'https://github.com/anthropics/anthropic-sdk-typescript/releases',
    learnPath: '/learn',
    accent: 'model',
  },
  {
    id: 'openai-sdk',
    name: 'OpenAI SDK',
    nameAr: 'حزمة OpenAI SDK',
    lab: 'OpenAI',
    labId: 'openai',
    category: 'Model SDK',
    categoryAr: 'حزمة تطوير API',
    repo: 'openai/openai-node',
    docsUrl: 'https://github.com/openai/openai-node#readme',
    installCmd: 'npm i openai',
    sourceKind: 'github-releases',
    releaseBaseUrl: 'https://github.com/openai/openai-node/releases',
    learnPath: '/learn',
    accent: 'product',
  },
  {
    id: 'google-genai',
    name: 'Google GenAI SDK',
    nameAr: 'حزمة Google GenAI',
    lab: 'Google',
    labId: 'google',
    category: 'Model SDK',
    categoryAr: 'حزمة تطوير API',
    repo: 'googleapis/js-genai',
    docsUrl: 'https://github.com/googleapis/js-genai#readme',
    installCmd: 'npm i @google/genai',
    sourceKind: 'github-releases',
    releaseBaseUrl: 'https://github.com/googleapis/js-genai/releases',
    learnPath: '/learn',
    accent: 'pricing',
  },
  {
    id: 'ollama',
    name: 'Ollama',
    nameAr: 'Ollama',
    lab: 'Open-Weights',
    labId: 'open-weights',
    category: 'Local Runtime',
    categoryAr: 'تشغيل محلي للنماذج',
    repo: 'ollama/ollama',
    docsUrl: 'https://github.com/ollama/ollama#readme',
    installCmd: 'curl -fsSL https://ollama.com/install.sh | sh',
    sourceKind: 'github-releases',
    releaseBaseUrl: 'https://github.com/ollama/ollama/releases',
    learnPath: '/tools',
    accent: 'research',
  },
  {
    id: 'transformers',
    name: 'HF Transformers',
    nameAr: 'HF Transformers',
    lab: 'Open-Weights',
    labId: 'open-weights',
    category: 'ML Framework',
    categoryAr: 'مكتبة نماذج مفتوحة',
    repo: 'huggingface/transformers',
    docsUrl: 'https://huggingface.co/docs/transformers',
    installCmd: 'pip install -U transformers',
    sourceKind: 'github-releases',
    releaseBaseUrl: 'https://github.com/huggingface/transformers/releases',
    learnPath: '/tools',
    accent: 'research',
  },
  {
    id: 'vllm',
    name: 'vLLM',
    nameAr: 'vLLM',
    lab: 'Open-Weights',
    labId: 'open-weights',
    category: 'Inference Engine',
    categoryAr: 'محرّك استدلال مفتوح',
    repo: 'vllm-project/vllm',
    docsUrl: 'https://docs.vllm.ai',
    installCmd: 'pip install -U vllm',
    sourceKind: 'github-releases',
    releaseBaseUrl: 'https://github.com/vllm-project/vllm/releases',
    learnPath: '/tools',
    accent: 'research',
  },
  {
    id: 'mcp',
    name: 'MCP Spec',
    nameAr: 'بروتوكول MCP',
    lab: 'Protocol',
    labId: 'protocol',
    category: 'Open Standard',
    categoryAr: 'معيار مفتوح للأدوات',
    repo: 'modelcontextprotocol/modelcontextprotocol',
    docsUrl: 'https://modelcontextprotocol.io',
    installCmd: 'npx @modelcontextprotocol/inspector',
    sourceKind: 'github-releases',
    releaseBaseUrl: 'https://github.com/modelcontextprotocol/modelcontextprotocol/releases',
    learnPath: '/learn/mcp',
    accent: 'industry',
  },
];

export const LAB_FILTERS = [
  { id: 'all', label: 'All Labs', labelAr: 'كل المختبرات' },
  { id: 'anthropic', label: 'Anthropic', labelAr: 'Anthropic' },
  { id: 'openai', label: 'OpenAI', labelAr: 'OpenAI' },
  { id: 'google', label: 'Google', labelAr: 'Google' },
  { id: 'open-weights', label: 'Open-Weights', labelAr: 'النماذج المفتوحة' },
  { id: 'protocol', label: 'Protocol (MCP)', labelAr: 'البروتوكولات (MCP)' },
];

export const KIND_META = {
  added: { id: 'added', label: 'Added', labelAr: 'إضافات', order: 0 },
  fixed: { id: 'fixed', label: 'Fixed', labelAr: 'إصلاحات', order: 1 },
  changed: { id: 'changed', label: 'Changed', labelAr: 'تحسينات', order: 2 },
  security: { id: 'security', label: 'Security', labelAr: 'أمان', order: 3 },
  breaking: { id: 'breaking', label: 'Breaking', labelAr: 'تغييرات جذرية', order: 4 },
  other: { id: 'other', label: 'Notes', labelAr: 'ملاحظات', order: 5 },
};

const KIND_PATTERNS = [
  { kind: 'security', label: 'Security', rx: /^(?:security|cve|vuln(?:erability)?|harden(?:ed)?|redact(?:ed)?|sanitiz(?:e|ed)|auth(?:entication)? fix)\b|(\bCVE-\d{4}-\d+\b|\bsecurity\b|\bvulnerability\b|\bsandbox bypass\b)/i },
  { kind: 'breaking', label: 'Breaking', rx: /^(?:breaking|removed|remove|deprecated|deprecate|dropped|drop|discontinued)\b|\bbreaking change\b/i },
  { kind: 'added', label: 'Added', rx: /^(?:added|add|new|feat(?:\([^)]*\))?|introduced|introduce|support(?:ed|s)?|enabled|enable|implemented|implement|shipped)\b/i },
  { kind: 'fixed', label: 'Fixed', rx: /^(?:fixed|fix(?:\([^)]*\))?|resolved|resolve|corrected|correct|patched|patch|repaired|prevented|prevent|bugfix)\b/i },
  { kind: 'changed', label: 'Changed', rx: /^(?:changed|change|improved|improve|updated|update|perf(?:ormance)?|optimi[sz]ed?|refactor(?:ed)?|enhanced|enhance|migrated|upgraded|chore|docs|bump(?:ed)?)\b/i },
];

export const stripHtml = (s = '') => String(s).replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();

/** Classify a release bullet into semantic change kind + stripped leading verb badge. */
export function classifyBullet(rawHtml) {
  const plain = stripHtml(rawHtml);
  for (const { kind, label, rx } of KIND_PATTERNS) {
    if (!rx.test(plain)) continue;
    // Strip leading conventional-commit or verb prefix if at start of line
    const leadMatch = rawHtml.match(/^\s*(?:(?:feat|fix|chore|perf|refactor|docs|security|breaking)(?:\([^)]*\))?[:\s-]+|(?:added|new|fixed|changed|improved|updated|performance|security|removed|deprecated|breaking)[:\s—-]+)/i);
    const restHtml = leadMatch ? rawHtml.slice(leadMatch[0].length).trim() || rawHtml.trim() : rawHtml.trim();
    return { kind, label, html: restHtml, plain, fullHtml: rawHtml.trim() };
  }
  return { kind: 'other', label: null, html: rawHtml.trim(), plain, fullHtml: rawHtml.trim() };
}

/** Extract CLI commands, flags, env vars, and config files mentioned in release text. */
export function extractSymbols(bullets) {
  const found = new Set();
  const text = bullets.map((b) => stripHtml(typeof b === 'string' ? b : b.plain)).join(' ');
  // 1. Env vars like CLAUDE_CODE_*, CODEX_*, GEMINI_*, OLLAMA_*, VLLM_*, MCP_*
  for (const m of text.matchAll(/\b(?:CLAUDE|CODEX|GEMINI|OPENAI|ANTHROPIC|OLLAMA|VLLM|HF|MCP)_[A-Z0-9_]{3,42}\b/g)) {
    found.add(m[0]);
  }
  // 2. Slash commands like /compact, /mcp, /skills, /plugin
  for (const m of text.matchAll(/(?:^|[\s(`"'])\/([a-z][a-z0-9-]{1,24})\b/g)) {
    const cmd = `/${m[1]}`;
    if (!['/usr', '/etc', '/tmp', '/var', '/bin', '/dev', '/opt', '/api', '/docs', '/en', '/ar', '/v1', '/v2', '/main'].includes(cmd)) {
      found.add(cmd);
    }
  }
  // 3. Long CLI flags like --resume, --sandbox, --model
  for (const m of text.matchAll(/(?:^|[\s(`"'])(--[a-z][a-z0-9-]{2,28})\b/g)) {
    found.add(m[1]);
  }
  // 4. Key config filenames
  for (const m of text.matchAll(/\b(?:CLAUDE\.md|AGENTS\.md|SKILL\.md|settings\.json|settings\.local\.json|config\.toml|\.mcp\.json)\b/g)) {
    found.add(m[0]);
  }
  return [...found].slice(0, 12);
}

/** Stable DOM-safe anchor slug for a release. */
export const releaseAnchor = (productId, version) =>
  `${productId}-v${String(version).toLowerCase().replace(/[^a-z0-9.-]+/g, '-').replace(/^-+|-+$/g, '')}`;

/** Unique translation cache key for a product release. */
export const releaseKey = (productId, version) => `${productId}@${version}`;

/** Derive a crisp English headline when a release doesn't carry an explicit non-version title. */
export function deriveHeadline(productName, release, classified) {
  const rawTitle = stripHtml(release.title || '').trim();
  const versionRx = new RegExp(`^(?:release\\s+)?(?:${productName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s+)?v?${String(release.version).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i');
  if (rawTitle && !versionRx.test(rawTitle) && rawTitle.length >= 8) {
    return rawTitle.length > 110 ? `${rawTitle.slice(0, 107).trimEnd()}…` : rawTitle;
  }
  const lead = classified.find((b) => b.kind === 'breaking' || b.kind === 'security')
    ?? classified.find((b) => b.kind === 'added')
    ?? classified[0];
  if (!lead) return `${productName} v${release.version}`;
  const clean = lead.plain.replace(/^(?:Added|Fixed|Changed|Improved|Updated|New|Security|Breaking|Removed|Deprecated)[:\s—-]+/i, '').trim();
  return clean.length > 105 ? `${clean.slice(0, 102).trimEnd()}…` : clean;
}

/** Group classified bullets by kind in editorial display order. */
export function groupBullets(classified) {
  const groups = new Map();
  for (const b of classified) {
    const list = groups.get(b.kind) ?? [];
    list.push(b);
    groups.set(b.kind, list);
  }
  return [...groups.entries()]
    .map(([kind, items]) => ({ kind, meta: KIND_META[kind] ?? KIND_META.other, items }))
    .sort((a, b) => a.meta.order - b.meta.order);
}

/** Build the complete normalized Updates model for pages, APIs, and RSS feeds. */
export function buildUpdatesModel(rawChangelogs = {}, translations = {}, nowMs = Date.now()) {
  const arMap = translations?.releases ?? {};
  const products = [];
  const allReleases = [];
  const symbolCounts = new Map();

  for (const def of TRACKED_PRODUCTS) {
    const rawList = Array.isArray(rawChangelogs[def.id]) ? rawChangelogs[def.id] : [];
    const releases = rawList.map((rel, index) => {
      const classified = (rel.bullets ?? []).map(classifyBullet);
      const groups = groupBullets(classified);
      const symbols = extractSymbols(classified);
      for (const sym of symbols) symbolCounts.set(sym, (symbolCounts.get(sym) ?? 0) + 1);

      const kindCounts = { added: 0, fixed: 0, changed: 0, security: 0, breaking: 0, other: 0 };
      for (const b of classified) kindCounts[b.kind] = (kindCounts[b.kind] ?? 0) + 1;

      const ts = rel.date ? Date.parse(rel.date) : NaN;
      const ageDays = Number.isFinite(ts) ? Math.max(0, (nowMs - ts) / 86_400_000) : null;
      const isMajor = kindCounts.breaking > 0 || kindCounts.security > 0 || classified.length >= 8 || /\b\d+\.\d+\.0\b/.test(rel.version);

      const key = releaseKey(def.id, rel.version);
      const tr = arMap[key] ?? null;
      const headline = deriveHeadline(def.name, rel, classified);
      const url = rel.url || (def.sourceKind === 'github-releases'
        ? `${def.releaseBaseUrl}/tag/v${rel.version}`
        : def.releaseBaseUrl);

      const item = {
        id: releaseAnchor(def.id, rel.version),
        key,
        productId: def.id,
        productName: def.name,
        productNameAr: def.nameAr,
        lab: def.lab,
        labId: def.labId,
        category: def.category,
        categoryAr: def.categoryAr,
        accent: def.accent,
        repo: def.repo,
        docsUrl: def.docsUrl,
        installCmd: def.installCmd,
        learnPath: def.learnPath,
        version: rel.version,
        isLatest: index === 0,
        date: rel.date ?? null,
        timestamp: Number.isFinite(ts) ? ts : 0,
        ageDays,
        isRecent: ageDays !== null && ageDays <= 3,
        isMajor,
        headline,
        summary: rel.summary ? stripHtml(rel.summary) : '',
        url,
        bullets: classified,
        groups,
        kindCounts,
        kinds: Object.entries(kindCounts).filter(([, c]) => c > 0).map(([k]) => k),
        symbols,
        ar: tr ? {
          title: tr.title,
          summary: tr.summary,
          highlights: Array.isArray(tr.highlights) ? tr.highlights : [],
        } : null,
      };
      allReleases.push(item);
      return item;
    });

    const recent30 = releases.filter((r) => r.ageDays !== null && r.ageDays <= 30).length;
    products.push({
      ...def,
      count: releases.length,
      recent30,
      latest: releases[0]?.version ?? null,
      latestDate: releases[0]?.date ?? null,
      releases,
    });
  }

  // Chronological timeline across all labs (dated items newest first, undated claude-code interleaved near top by index)
  const dated = allReleases.filter((r) => r.timestamp > 0).sort((a, b) => b.timestamp - a.timestamp);
  const undated = allReleases.filter((r) => r.timestamp === 0);
  // Give undated releases (like claude-code CHANGELOG.md entries without dates) deterministic synthetic order after newest dated
  const timeline = [];
  let uIdx = 0;
  for (let i = 0; i < dated.length; i++) {
    if (i % 3 === 0 && uIdx < undated.length) timeline.push(undated[uIdx++]);
    timeline.push(dated[i]);
  }
  while (uIdx < undated.length) timeline.push(undated[uIdx++]);

  // 30-day velocity sparkline (bucket 0 = 29 days ago, bucket 29 = today)
  const sparkline = Array(30).fill(0);
  for (const r of dated) {
    const dayAgo = Math.floor((nowMs - r.timestamp) / 86_400_000);
    if (dayAgo >= 0 && dayAgo < 30) sparkline[29 - dayAgo]++;
  }

  const last7Count = dated.filter((r) => r.ageDays !== null && r.ageDays <= 7).length;
  const last30Count = dated.filter((r) => r.ageDays !== null && r.ageDays <= 30).length;
  const translatedCount = allReleases.filter((r) => r.ar).length;
  const topSymbols = [...symbolCounts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 24)
    .map(([symbol, count]) => ({ symbol, count }));

  return {
    updated: rawChangelogs.updated ?? new Date(nowMs).toISOString(),
    products,
    timeline,
    sparkline,
    topSymbols,
    stats: {
      products: products.filter((p) => p.count > 0).length,
      totalReleases: allReleases.length,
      last7: last7Count,
      last30: last30Count,
      translated: translatedCount,
    },
  };
}

/** Compute an aggregated diff between an older version index and newer version index (0 = latest). */
export function diffReleases(releases, fromVersion, toVersion) {
  const fromIdx = releases.findIndex((r) => r.version === fromVersion);
  const toIdx = releases.findIndex((r) => r.version === toVersion);
  if (fromIdx < 0 || toIdx < 0) return null;
  const start = Math.min(fromIdx, toIdx);
  const end = Math.max(fromIdx, toIdx);
  // releases are newest-first; changes from older (end) to newer (start) are indices [start .. end - 1]
  const slice = start === end ? [releases[start]] : releases.slice(start, end);
  const byKind = { breaking: [], security: [], added: [], changed: [], fixed: [], other: [] };
  const seen = new Set();
  for (const rel of slice) {
    for (const b of rel.bullets) {
      const norm = b.plain.toLowerCase();
      if (seen.has(norm)) continue;
      seen.add(norm);
      (byKind[b.kind] ?? byKind.other).push({ version: rel.version, plain: b.plain, html: b.html, label: b.label });
    }
  }
  return {
    from: releases[end].version,
    to: releases[start].version,
    releaseCount: slice.length,
    totalChanges: seen.size,
    byKind,
  };
}
