// ============================================================
// ai4you.site — Live Wire: the newest AI stories on Hacker News
// Called from pages that have #wire-list.
// ============================================================
import { timeAgo, utcStamp } from './dates.js';
import { cleanHits, hnLine, hnUrl } from './hn.js';

const WIRE_TTL = 15 * 60_000;
const MAX_AGE = 48 * 3_600_000;
const CACHE_KEY = 'a4u-wire';

const esc = (s = '') =>
  String(s ?? '').replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } },
};

function renderWire(posts) {
  const list = document.getElementById('wire-list');
  const status = document.getElementById('wire-status');
  if (!list) return;
  list.innerHTML = posts.map((p) => `
    <li>
      <a href="${esc(p.url)}" target="_blank" rel="noopener noreferrer">${esc(p.title)}</a>
      <span class="src-line">${esc(hnLine(p))} · <time data-ago datetime="${p.date}" title="${utcStamp(p.date)}">${timeAgo(p.date) ?? utcStamp(p.date)}</time></span>
    </li>`).join('');
  if (status) status.style.display = 'none';
}

async function loadWire(force = false) {
  const list = document.getElementById('wire-list');
  const status = document.getElementById('wire-status');
  if (!list) return;
  const cached = store.get(CACHE_KEY);
  if (!force && cached && Date.now() - cached.t < WIRE_TTL) {
    renderWire(cached.posts);
    return;
  }
  if (status) {
    status.textContent = 'Loading live headlines…';
    status.style.display = '';
  }
  try {
    const res = await fetch(hnUrl({ since: Date.now() - MAX_AGE, newestFirst: true }));
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const posts = cleanHits((await res.json()).hits).slice(0, 12);
    if (!posts.length) throw new Error('no AI stories');
    store.set(CACHE_KEY, { t: Date.now(), posts });
    renderWire(posts);
  } catch {
    if (cached) renderWire(cached.posts);
    else if (status) {
      status.textContent = 'Live feed unavailable right now (offline or blocked).';
      status.classList.add('error');
    }
  }
}

export function initWire() {
  if (!document.getElementById('wire-list')) return;
  document.getElementById('wire-refresh')?.addEventListener('click', () => loadWire(true));
  loadWire();
}
