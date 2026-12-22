// ============================================================
// ai4you.site — non-intrusive health check for local stealth Chrome
// Verifies the shared hidden Chrome CDP endpoint (127.0.0.1:9223)
// without opening tabs, spending quota, or printing account details.
// ============================================================
import { checkStealthChrome, DEFAULT_CDP_URL, parseAccountPool } from './stealth-chrome.mjs';

const status = await checkStealthChrome(DEFAULT_CDP_URL);
const pool = parseAccountPool();

if (!status.ok) {
  console.error(`stealth-chrome: DOWN (${status.cdpUrl}: ${status.reason})`);
  console.error('Tip: start the shared hidden Chrome service with:');
  console.error('  systemctl --user start kitabi-chrome-xvfb.service kitabi-chrome-browser.service');
  process.exitCode = 1;
} else {
  console.log(`stealth-chrome: READY (${status.cdpUrl}, ${status.browser}, ${status.pageTabs} open page tab(s), account pool: ${pool.map((i) => `/u/${i}`).join(', ')})`);
}
