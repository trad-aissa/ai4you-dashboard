// Pure Node-safe Arabic OG card definitions + route helpers
// Imported by both src/data/og-cards.js (Astro build) and scripts/generate-brand-assets.mjs (Node).

export const AR_OG_CARDS = {
  '/ar': {
    tag: 'نشرة يومية · موثّقة بالمصادر',
    title: 'الذكاء الاصطناعي بالعربية، بوضوح ومن دون ضجيج',
    sub: 'موجز يومي لأهم النماذج والأبحاث وتحديثات المختبرات العالمية مع رابط للمصدر في كل خبر.',
  },
  '/ar/changelog': {
    tag: 'رادار التحديثات · 10 منصات ذكاء اصطناعي',
    title: 'تحديثات وكلاء البرمجة ومختبرات الذكاء الاصطناعي',
    sub: 'تتبّع إصدارات Claude Code وCodex وGemini CLI وOllama وvLLM وMCP مع مقارنة الإصدارات وملخصات عربية.',
  },
  '/ar/news': {
    tag: 'عناوين الساعة · مصادر أولية',
    title: 'أحدث أخبار الذكاء الاصطناعي من المختبرات والصحافة',
    sub: 'تغطية محدثة كل ساعة لأهم الإطلاقات والأبحاث مرتبطة مباشرة بالناشر الأصلي.',
  },
  '/ar/tools': {
    tag: 'دليل الأدوات · شفافية كاملة',
    title: 'أدوات الذكاء الاصطناعي التي تستحق وقتك ومالك',
    sub: 'مختارات عملية للكتابة والبرمجة والبحث مع إفصاح واضح ومستقل عن كل رابط.',
  },
  '/ar/learn': {
    tag: 'تعلّم بالتطبيق · وكلاء البرمجة',
    title: 'أتقن Claude Code وCodex بخطوات عملية',
    sub: 'أدلة تطبيقية ومحاكاة طرفية وباني إعدادات لفهم المهارات والخطافات وبروتوكول MCP.',
  },
  '/ar/stories': {
    tag: 'الأرشيف · الموجزات اليومية',
    title: 'كل الموجزات اليومية والتقارير الموثّقة بالمصادر',
    sub: 'تصفّح أرشيف النشرات اليومية للذكاء الاصطناعي بالعربية مع روابط المصادر الأصلية.',
  },
  '/ar/brief': {
    tag: 'الموجز اليومي للذكاء الاصطناعي',
    title: 'أهم ما حدث في عالم الذكاء الاصطناعي اليوم',
    sub: 'خلاصة مختصرة وموثّقة بالمصادر الرسمية لأبرز النماذج والإطلاقات والأبحاث.',
  },
  '/ar/about': {
    tag: 'عن الموقع · الشفافية والخصوصية',
    title: 'معايير التحرير والاستقلالية في ai4you.site',
    sub: 'كيف نتحقّق من المصادر، كيف نحمي خصوصيتك، وكيف نفصح بوضوح عن روابط الشركاء.',
  },
  '/ar/terms': {
    tag: 'ai4you.site · شروط الاستخدام',
    title: 'شروط الاستخدام وسياسة الإفصاح',
    sub: 'القواعد المنظّمة لاستخدام الموقع وروابط المصادر الخارجية والإفصاحات.',
  },
};

/** Normalize a route path (strip trailing slash, preserve '/'). */
export const normalizePath = (path = '') => {
  if (!path || path === '/') return '/';
  const cleaned = path.replace(/\/+$/, '');
  return cleaned || '/';
};

/** Route path -> the slug used by /og/<slug>.png ('/' becomes 'index'). */
export const ogSlug = (path) => {
  const norm = normalizePath(path);
  return norm === '/' ? 'index' : norm.replace(/^\/+/, '');
};
