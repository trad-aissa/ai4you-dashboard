// ============================================================
// ai4you.site — one social card per English page, rendered at BUILD time.
// Optimized with Sharp palette PNG compression (<100 KB) so WhatsApp, X,
// Telegram, LinkedIn, and Discord always render crisp rich previews.
//
// Arabic RTL cards live as pre-rendered Pango/HarfBuzz PNGs in public/og/ar/
// (generated via scripts/generate-brand-assets.mjs).
// ============================================================
import { readFileSync } from 'node:fs';
import { Resvg } from '@resvg/resvg-js';
import satori from 'satori';
import sharp from 'sharp';
import { OG_CARDS, ogSlug } from '../../data/og-cards.js';

const font = (p: string) => readFileSync(new URL(`../../../node_modules/${p}`, import.meta.url));
const SERIF = font('@fontsource/instrument-serif/files/instrument-serif-latin-400-normal.woff');
const MONO = font('@fontsource/jetbrains-mono/files/jetbrains-mono-latin-400-normal.woff');
const SANS = font('@fontsource-variable/instrument-sans/files/instrument-sans-latin-wght-normal.woff2');

// Brand tokens, matching src/styles/site.css dark editorial palette.
const INK = '#F7F5F0', MUTED = '#B5B1A8', FAINT = '#8E8B82';
const LINE = '#2E2C27', EMERALD = '#10E89B', MINT = '#6EE7B7';

const svgEl = (type: string, attrs: Record<string, unknown>, ...kids: unknown[]): any => ({
  type,
  props: { ...attrs, children: kids.flat().filter(Boolean) },
  key: null,
});

const h = (type: string, style: Record<string, unknown>, ...kids: unknown[]): any => {
  const children = kids.flat().filter((k) => k !== null && k !== undefined);
  return {
    type,
    props: { style: { display: 'flex', ...style }, children: children.length === 1 ? children[0] : children },
    key: null,
  };
};

function card(title: string, tag: string, sub?: string) {
  return h('div', {
    width: 1200,
    height: 630,
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'space-between',
    padding: '54px 76px',
    backgroundColor: '#141311',
    backgroundImage: 'radial-gradient(circle at 86% 18%, rgba(16, 232, 155, 0.16), transparent 46%), linear-gradient(135deg, #141311 0%, #1C1B17 60%, #22201B 100%)',
    border: `1px solid ${LINE}`,
    fontFamily: 'JetBrains Mono',
    position: 'relative',
  },
    // Top masthead bar
    h('div', { display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' },
      h('div', { display: 'flex', alignItems: 'center' },
        svgEl('svg', { width: 56, height: 56, viewBox: '0 0 64 64' },
          svgEl('rect', { width: 64, height: 64, rx: 15, fill: '#22211C', stroke: '#3D3B35', strokeWidth: 1.5 }),
          svgEl('path', {
            d: 'M9 33h9l5.5-14.5L31.5 45l5.5-12h11.5',
            fill: 'none',
            stroke: '#FBFBFA',
            strokeWidth: 4.4,
            strokeLinecap: 'round',
            strokeLinejoin: 'round',
          }),
          svgEl('circle', { cx: 53, cy: 32.5, r: 3.4, fill: EMERALD }),
        ),
        h('div', { display: 'flex', marginLeft: 18, fontSize: 28, color: INK, letterSpacing: '-0.02em' }, 'ai4you'),
        h('div', { display: 'flex', fontSize: 28, color: MINT }, '.site'),
        h('div', { display: 'flex', marginLeft: 12, fontSize: 20, color: FAINT }, '· the AI wire'),
      ),
      h('div', {
        display: 'flex', alignItems: 'center',
        backgroundColor: '#1E1D19', border: '1px solid #35332C',
        borderRadius: 999, padding: '8px 18px',
      },
        h('div', { width: 9, height: 9, borderRadius: 999, backgroundColor: EMERALD, marginRight: 10 }),
        h('div', { display: 'flex', fontSize: 14, color: '#D9D6CE', letterSpacing: 1.4 }, 'EN · AR'),
      ),
    ),

    // Center hero block: pill + display title + crisp value subtitle
    h('div', { display: 'flex', flexDirection: 'column', marginTop: 8 },
      h('div', {
        display: 'flex', alignItems: 'center', alignSelf: 'flex-start',
        backgroundColor: '#172A22', border: '1px solid #2A5A48',
        borderRadius: 999, padding: '8px 18px 8px 14px', marginBottom: 24,
      },
        h('div', { width: 8, height: 8, borderRadius: 999, backgroundColor: EMERALD, marginRight: 10 }),
        h('div', { display: 'flex', fontSize: 15, color: MINT, letterSpacing: 1.3 }, tag.toUpperCase()),
      ),
      h('div', {
        display: 'flex', fontFamily: 'Instrument Serif',
        fontSize: title.length > 44 ? 62 : 76, lineHeight: 1.06,
        color: INK, letterSpacing: '-0.02em', maxWidth: 1040,
      }, title),
      sub ? h('div', {
        display: 'flex', fontFamily: 'JetBrains Mono',
        fontSize: 20, lineHeight: 1.45, color: MUTED,
        marginTop: 22, maxWidth: 980,
      }, sub) : null,
    ),

    // Footer telemetry baseline
    h('div', { display: 'flex', flexDirection: 'column', width: '100%' },
      svgEl('svg', { width: 1048, height: 28, viewBox: '0 0 1048 28', style: { marginBottom: 14 } },
        svgEl('path', {
          d: 'M0 14 H260 L282 4 L306 24 L328 14 H560 L582 5 L606 23 L628 14 H860 L882 4 L906 24 L928 14 H1048',
          fill: 'none', stroke: '#2F463D', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round',
        }),
      ),
      h('div', { display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%' },
        h('div', { display: 'flex', fontSize: 16, color: MUTED, letterSpacing: 1.8 }, 'WWW.AI4YOU.SITE'),
        h('div', { display: 'flex', fontSize: 15, color: MINT, letterSpacing: 1.5 }, 'INDEPENDENT · SOURCED · AI UNDER THE LENS'),
      ),
    ),
  );
}

export function getStaticPaths() {
  return Object.entries(OG_CARDS).map(([path, copy]) => ({
    params: { slug: ogSlug(path) },
    props: copy,
  }));
}

export async function GET({ props }: { props: { title: string; tag: string; sub?: string } }) {
  const fonts: any[] = [
    { name: 'Instrument Serif', data: SERIF, weight: 400, style: 'normal' },
    { name: 'JetBrains Mono', data: MONO, weight: 400, style: 'normal' },
  ];
  // Only include SANS if satori accepts it (WOFF2 support varies by version); MONO + SERIF always succeed.
  void SANS;
  const svg = await satori(card(props.title, props.tag, props.sub), {
    width: 1200,
    height: 630,
    fonts,
  });
  const rawPng = new Resvg(svg, { fitTo: { mode: 'width', value: 1200 } }).render().asPng();
  const optimized = await sharp(rawPng).png({ compressionLevel: 9, palette: true, quality: 92 }).toBuffer();
  return new Response(new Uint8Array(optimized), { headers: { 'Content-Type': 'image/png' } });
}
