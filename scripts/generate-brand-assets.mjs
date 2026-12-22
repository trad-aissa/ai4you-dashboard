// ============================================================
// ai4you.site — brand favicons, PWA icons, manifest & localized OG banners
// Generates crisp icons + WhatsApp-safe (<150 KB) 1200x630 PNG social cards
// including native Pango/HarfBuzz-shaped Arabic RTL banners under public/og/ar/.
//
//   node scripts/generate-brand-assets.mjs
// ============================================================
import { mkdir, writeFile } from 'node:fs/promises';
import { Resvg } from '@resvg/resvg-js';
import sharp from 'sharp';
import { AR_OG_CARDS, ogSlug } from '../src/data/og-ar-cards.js';

const PUBLIC = new URL('../public/', import.meta.url);
const AR_OG_DIR = new URL('og/ar/', PUBLIC);

const FAVICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#1E1D1A"/>
      <stop offset="100%" stop-color="#11100E"/>
    </linearGradient>
    <radialGradient id="glow" cx="53" cy="31" r="16" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#10E89B" stop-opacity="0.42"/>
      <stop offset="100%" stop-color="#10E89B" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="64" height="64" rx="15" fill="url(#bg)"/>
  <rect width="64" height="64" rx="15" fill="url(#glow)"/>
  <rect x="1.25" y="1.25" width="61.5" height="61.5" rx="13.75" fill="none" stroke="#34322C" stroke-width="1.5"/>
  <path d="M9 33h9l5.5-14.5L31.5 45l5.5-12h11.5" fill="none" stroke="#FBFBFA" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/>
  <circle cx="53" cy="32.5" r="6.5" fill="#10E89B" fill-opacity="0.22"/>
  <circle cx="53" cy="32.5" r="3.4" fill="#10E89B"/>
</svg>
`;

const APPLE_ICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 180">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="180" y2="180" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#201F1B"/>
      <stop offset="100%" stop-color="#11100E"/>
    </linearGradient>
    <radialGradient id="glow" cx="145" cy="90" r="56" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#10E89B" stop-opacity="0.38"/>
      <stop offset="100%" stop-color="#10E89B" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="180" height="180" fill="url(#bg)"/>
  <rect width="180" height="180" fill="url(#glow)"/>
  <g transform="translate(18,18) scale(2.25)">
    <path d="M9 33h9l5.5-14.5L31.5 45l5.5-12h11.5" fill="none" stroke="#FBFBFA" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/>
    <circle cx="53" cy="32.5" r="6.5" fill="#10E89B" fill-opacity="0.22"/>
    <circle cx="53" cy="32.5" r="3.4" fill="#10E89B"/>
  </g>
</svg>
`;

const MASKABLE_ICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="512" y2="512" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#201F1B"/>
      <stop offset="100%" stop-color="#11100E"/>
    </linearGradient>
    <radialGradient id="glow" cx="375" cy="256" r="140" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#10E89B" stop-opacity="0.34"/>
      <stop offset="100%" stop-color="#10E89B" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="512" height="512" fill="url(#bg)"/>
  <rect width="512" height="512" fill="url(#glow)"/>
  <g transform="translate(96,96) scale(5)">
    <path d="M9 33h9l5.5-14.5L31.5 45l5.5-12h11.5" fill="none" stroke="#FBFBFA" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/>
    <circle cx="53" cy="32.5" r="6.5" fill="#10E89B" fill-opacity="0.22"/>
    <circle cx="53" cy="32.5" r="3.4" fill="#10E89B"/>
  </g>
</svg>
`;

/** Build a valid multi-resolution .ico file wrapping PNG frames (16, 32, 48). */
function buildIco(frames) {
  const count = frames.length;
  const header = Buffer.alloc(6 + count * 16);
  header.writeUInt16LE(0, 0);     // reserved
  header.writeUInt16LE(1, 2);     // ICO type
  header.writeUInt16LE(count, 4); // image count
  let offset = header.length;
  frames.forEach(({ size, png }, i) => {
    const pos = 6 + i * 16;
    header.writeUInt8(size >= 256 ? 0 : size, pos);
    header.writeUInt8(size >= 256 ? 0 : size, pos + 1);
    header.writeUInt8(0, pos + 2);
    header.writeUInt8(0, pos + 3);
    header.writeUInt16LE(1, pos + 4);
    header.writeUInt16LE(32, pos + 6);
    header.writeUInt32LE(png.length, pos + 8);
    header.writeUInt32LE(offset, pos + 12);
    offset += png.length;
  });
  return Buffer.concat([header, ...frames.map((f) => f.png)]);
}

function renderSvgPng(svg, width) {
  return Buffer.from(new Resvg(svg, { fitTo: { mode: 'width', value: width } }).render().asPng());
}

const escXml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Editorial 1200x630 background frame for both EN default and AR RTL banners. */
function bannerBackdropSvg({ rtl = false, badge = 'EN' } = {}) {
  const glowX = rtl ? 170 : 1030;
  const logoX = rtl ? 1054 : 76;
  const brandTextX = rtl ? 1032 : 148;
  const brandAnchor = rtl ? 'end' : 'start';
  const pillW = rtl ? 128 : 114;
  const pillX = rtl ? 76 : 1124 - pillW;

  // Subtle architectural grid lines
  const grid = [];
  for (let x = 80; x <= 1120; x += 80) grid.push(`<line x1="${x}" y1="0" x2="${x}" y2="630" stroke="#FFFFFF" stroke-opacity="0.025" stroke-width="1"/>`);
  for (let y = 70; y <= 560; y += 70) grid.push(`<line x1="0" y1="${y}" x2="1200" y2="${y}" stroke="#FFFFFF" stroke-opacity="0.025" stroke-width="1"/>`);

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <defs>
    <linearGradient id="canvas" x1="0" y1="0" x2="1200" y2="630" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#141311"/>
      <stop offset="55%" stop-color="#191815"/>
      <stop offset="100%" stop-color="#201E19"/>
    </linearGradient>
    <radialGradient id="aura" cx="${glowX}" cy="110" r="460" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#10E89B" stop-opacity="0.16"/>
      <stop offset="55%" stop-color="#1F6C9F" stop-opacity="0.06"/>
      <stop offset="100%" stop-color="#141311" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="wave" x1="0" y1="0" x2="1200" y2="0" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#10E89B" stop-opacity="0"/>
      <stop offset="35%" stop-color="#10E89B" stop-opacity="0.22"/>
      <stop offset="65%" stop-color="#85BEE8" stop-opacity="0.24"/>
      <stop offset="100%" stop-color="#10E89B" stop-opacity="0"/>
    </linearGradient>
  </defs>
  <rect width="1200" height="630" fill="url(#canvas)"/>
  <rect width="1200" height="630" fill="url(#aura)"/>
  ${grid.join('')}
  <!-- Subtle editorial border frame -->
  <rect x="24" y="24" width="1152" height="582" rx="22" fill="none" stroke="#2D2B26" stroke-width="1.5"/>
  <!-- Telemetry wave horizon -->
  <path d="M76 496 H290 L314 470 L346 516 L372 492 H565 L588 472 L620 512 L646 494 H850 L874 468 L906 516 L934 494 H1124" fill="none" stroke="url(#wave)" stroke-opacity="0.72" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
  <!-- Top masthead -->
  <g transform="translate(${logoX},56)">
    <rect width="58" height="58" rx="14" fill="#23221D" stroke="#3E3C35" stroke-width="1.5"/>
    <path d="M9 30h8l5-13 7.5 23 5-11h10" fill="none" stroke="#FBFBFA" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
    <circle cx="48" cy="29.5" r="3.2" fill="#10E89B"/>
  </g>
  <text x="${brandTextX}" y="95" text-anchor="${brandAnchor}" font-family="DejaVu Sans, sans-serif" font-weight="700" font-size="31" fill="#F4F2ED">ai4you<tspan fill="#93C48E">.site</tspan></text>
  <!-- Language / Edition pill -->
  <rect x="${pillX}" y="66" width="${pillW}" height="38" rx="19" fill="#21201B" stroke="#36342D" stroke-width="1.2"/>
  <circle cx="${pillX + 20}" cy="85" r="4.5" fill="#10E89B"/>
  <text x="${pillX + 34}" y="91" text-anchor="start" font-family="DejaVu Sans Mono, monospace" font-weight="700" font-size="15" fill="#D9D6CE">${escXml(badge)}</text>
  <!-- Footer hairline -->
  <line x1="76" y1="534" x2="1124" y2="534" stroke="#2E2C27" stroke-width="1.5"/>
  <text x="76" y="572" font-family="DejaVu Sans Mono, monospace" font-size="17" letter-spacing="2" fill="#9A968E">WWW.AI4YOU.SITE</text>
</svg>`;
}

/** Split text into visually balanced lines so Arabic RTL lines are ALWAYS flush-right with no orphan words. */
function wrapBalanced(text, maxChars) {
  const words = text.trim().split(/\s+/);
  if (text.length <= maxChars || words.length <= 2) return [text.trim()];
  const lineCount = Math.ceil(text.length / maxChars);
  const target = Math.ceil(text.length / lineCount);
  const lines = [];
  let current = '';
  for (const word of words) {
    if (current && (current.length + 1 + word.length) > maxChars && lines.length < lineCount - 1) {
      lines.push(current);
      current = word;
    } else if (current && current.length >= target && lines.length < lineCount - 1) {
      lines.push(current);
      current = word;
    } else {
      current = current ? `${current} ${word}` : word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

/** Render a single native Pango-shaped text line PNG via Sharp. */
async function pangoLine({ text, fontSize, color, bold = false, font = 'Noto Sans Arabic', rtl = false, maxWidth = 1040 }) {
  const weight = bold ? 'bold' : 'normal';
  const body = rtl ? `\u202B${escXml(text)}\u202C` : escXml(text);
  const markup = `<span foreground="${color}" font_desc="${font} ${weight} ${fontSize}">${body}</span>`;
  return sharp({
    text: {
      text: markup,
      rgba: true,
      width: maxWidth,
      align: rtl ? 'right' : 'left',
      dpi: 96,
      wrap: 'word-char',
    },
  }).png().toBuffer({ resolveWithObject: true });
}

/** Build a crisp 1200x630 Arabic RTL OG PNG (<120 KB) with balanced flush-right lines. */
async function buildArabicOgPng({ tag, title, sub }) {
  const backdrop = renderSvgPng(bannerBackdropSvg({ rtl: true, badge: 'AR · RTL' }), 1200);

  const kicker = await pangoLine({ text: tag, fontSize: 17, color: '#6EE7B7', bold: true, rtl: true, maxWidth: 820 });
  const titleLines = wrapBalanced(title, 30);
  const titleSize = titleLines.length > 1 ? 42 : 46;
  const renderedTitle = await Promise.all(titleLines.map((line) =>
    pangoLine({ text: line, fontSize: titleSize, color: '#F7F5F0', bold: true, rtl: true, maxWidth: 1040 })));

  const subLines = wrapBalanced(sub, 58);
  const renderedSub = await Promise.all(subLines.map((line) =>
    pangoLine({ text: line, fontSize: 20, color: '#C2BEB5', bold: false, rtl: true, maxWidth: 1020 })));

  const footer = await pangoLine({ text: 'مستقل · موثّق بالمصادر · تحديث يومي · AI تحت المجهر', fontSize: 15, color: '#93C48E', bold: false, rtl: true, maxWidth: 720 });

  const pillW = Math.min(820, kicker.info.width + 54);
  const pillH = kicker.info.height + 16;
  const pillLeft = 1124 - pillW;
  const pillTop = 148;
  const pillSvg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${pillW}" height="${pillH}">
    <rect x="0.75" y="0.75" width="${pillW - 1.5}" height="${pillH - 1.5}" rx="${Math.round(pillH / 2)}" fill="#182A23" stroke="#2B5B49" stroke-width="1.5"/>
    <circle cx="${pillW - 20}" cy="${Math.round(pillH / 2)}" r="4.5" fill="#10E89B"/>
  </svg>`);

  const composites = [
    { input: pillSvg, left: pillLeft, top: pillTop },
    { input: kicker.data, left: 1124 - 36 - kicker.info.width, top: pillTop + 8 },
  ];

  let y = pillTop + pillH + 26;
  for (const item of renderedTitle) {
    composites.push({ input: item.data, left: Math.max(76, 1124 - item.info.width), top: y });
    y += item.info.height + 8;
  }
  y += 14;
  for (const item of renderedSub) {
    composites.push({ input: item.data, left: Math.max(76, 1124 - item.info.width), top: y });
    y += item.info.height + 8;
  }
  composites.push({ input: footer.data, left: 1124 - footer.info.width, top: 551 });

  return sharp(backdrop)
    .composite(composites)
    .png({ compressionLevel: 9, palette: true, quality: 92 })
    .toBuffer();
}

/** Build the static English default OG PNG (<120 KB) so crawlers hitting /og-default.png get the upgraded banner. */
async function buildEnglishDefaultOgPng() {
  const backdrop = renderSvgPng(bannerBackdropSvg({ rtl: false, badge: 'AI WIRE' }), 1200);
  const kicker = await pangoLine({ text: 'DAILY BRIEF · 10 AI LABS · INDEPENDENT', fontSize: 16, color: '#6EE7B7', bold: true, font: 'DejaVu Sans Mono', maxWidth: 820 });
  const titleLines = ['The model race, decoded', 'for busy humans.'];
  const renderedTitle = await Promise.all(titleLines.map((line) =>
    pangoLine({ text: line, fontSize: 52, color: '#F7F5F0', bold: true, font: 'DejaVu Serif', maxWidth: 1020 })));
  const subLines = ['Daily verified AI briefs, multi-lab changelogs, and tools', 'worth your time — in English & Arabic.'];
  const renderedSub = await Promise.all(subLines.map((line) =>
    pangoLine({ text: line, fontSize: 21, color: '#C2BEB5', bold: false, font: 'DejaVu Sans', maxWidth: 980 })));
  const footer = await pangoLine({ text: 'INDEPENDENT · SOURCED · AI UNDER THE LENS', fontSize: 15, color: '#93C48E', bold: false, font: 'DejaVu Sans Mono', maxWidth: 680 });

  const pillW = Math.min(820, kicker.info.width + 52);
  const pillH = kicker.info.height + 18;
  const pillSvg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${pillW}" height="${pillH}">
    <rect x="0.75" y="0.75" width="${pillW - 1.5}" height="${pillH - 1.5}" rx="${Math.round(pillH / 2)}" fill="#182A23" stroke="#2B5B49" stroke-width="1.5"/>
    <circle cx="20" cy="${Math.round(pillH / 2)}" r="4.5" fill="#10E89B"/>
  </svg>`);

  const pillTop = 152;
  const composites = [
    { input: pillSvg, left: 76, top: pillTop },
    { input: kicker.data, left: 76 + 34, top: pillTop + 9 },
  ];
  let y = pillTop + pillH + 26;
  for (const item of renderedTitle) {
    composites.push({ input: item.data, left: 76, top: y });
    y += item.info.height + 8;
  }
  y += 14;
  for (const item of renderedSub) {
    composites.push({ input: item.data, left: 76, top: y });
    y += item.info.height + 8;
  }
  composites.push({ input: footer.data, left: 1124 - footer.info.width, top: 551 });

  return sharp(backdrop)
    .composite(composites)
    .png({ compressionLevel: 9, palette: true, quality: 92 })
    .toBuffer();
}

await mkdir(AR_OG_DIR, { recursive: true });

// 1. Favicons + PWA icons + Web Manifest
await writeFile(new URL('favicon.svg', PUBLIC), FAVICON_SVG);
await writeFile(new URL('logo.svg', PUBLIC), FAVICON_SVG);

const icon16 = await sharp(renderSvgPng(FAVICON_SVG, 64)).resize(16, 16).png({ compressionLevel: 9 }).toBuffer();
const icon32 = await sharp(renderSvgPng(FAVICON_SVG, 64)).resize(32, 32).png({ compressionLevel: 9 }).toBuffer();
const icon48 = await sharp(renderSvgPng(FAVICON_SVG, 96)).resize(48, 48).png({ compressionLevel: 9 }).toBuffer();
const apple180 = await sharp(renderSvgPng(APPLE_ICON_SVG, 180)).png({ compressionLevel: 9 }).toBuffer();
const icon192 = await sharp(renderSvgPng(FAVICON_SVG, 192)).png({ compressionLevel: 9 }).toBuffer();
const icon512 = await sharp(renderSvgPng(FAVICON_SVG, 512)).png({ compressionLevel: 9 }).toBuffer();
const maskable512 = await sharp(renderSvgPng(MASKABLE_ICON_SVG, 512)).png({ compressionLevel: 9 }).toBuffer();
const ico = buildIco([
  { size: 16, png: icon16 },
  { size: 32, png: icon32 },
  { size: 48, png: icon48 },
]);

await Promise.all([
  writeFile(new URL('favicon-16x16.png', PUBLIC), icon16),
  writeFile(new URL('favicon-32x32.png', PUBLIC), icon32),
  writeFile(new URL('favicon-48x48.png', PUBLIC), icon48),
  writeFile(new URL('favicon.ico', PUBLIC), ico),
  writeFile(new URL('apple-touch-icon.png', PUBLIC), apple180),
  writeFile(new URL('icon-192.png', PUBLIC), icon192),
  writeFile(new URL('icon-512.png', PUBLIC), icon512),
  writeFile(new URL('icon-maskable-512.png', PUBLIC), maskable512),
  writeFile(new URL('site.webmanifest', PUBLIC), JSON.stringify({
    name: 'ai4you.site — The AI Wire',
    short_name: 'ai4you',
    description: 'Independent AI news, frontier model releases, multi-lab changelogs, and tools — in English and Arabic.',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: '#FBFBFA',
    theme_color: '#171614',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }, null, 2) + '\n'),
]);

// 2. Default English & Arabic OG PNG banners
const defaultEn = await buildEnglishDefaultOgPng();
await writeFile(new URL('og-default.png', PUBLIC), defaultEn);
console.log(`og-default.png: ${(defaultEn.length / 1024).toFixed(1)} KB`);

let defaultAr = null;
for (const [route, copy] of Object.entries(AR_OG_CARDS)) {
  const png = await buildArabicOgPng(copy);
  const slug = ogSlug(route).replace(/^ar\/?/, '') || 'index';
  const out = new URL(`${slug}.png`, AR_OG_DIR);
  await writeFile(out, png);
  if (route === '/ar') defaultAr = png;
  console.log(`og/ar/${slug}.png: ${(png.length / 1024).toFixed(1)} KB`);
}
if (defaultAr) await writeFile(new URL('og-default-ar.png', PUBLIC), defaultAr);
console.log('Brand icons, manifest, and EN/AR OG banners generated successfully.');
