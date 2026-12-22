// Pages print UTC times, so they stay true after the build and without JavaScript.
// In the browser, Layout.astro turns recent ones into "12 min ago".
const format = (iso, options) => new Date(iso).toLocaleString('en-US', { timeZone: 'UTC', ...options });

/** "Tue, Dec 22" */
export const utcDay = (iso) => format(iso, { weekday: 'short', month: 'short', day: 'numeric' });

/** "Dec 22, 2026" */
export const utcDate = (iso) => format(iso, { month: 'short', day: 'numeric', year: 'numeric' });

/** "Dec 22, 01:04 UTC" */
export const utcStamp = (iso) =>
  `${format(iso, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })} UTC`;

/** "12 min ago", or null when the printed date says more: a day or older, or not a date. */
export function timeAgo(iso, now = Date.now()) {
  const minutes = Math.floor((now - Date.parse(iso)) / 60_000);
  if (Number.isNaN(minutes) || minutes >= 24 * 60) return null;
  if (minutes < 1) return 'just now'; // also when the reader's clock runs behind
  return minutes < 60 ? `${minutes} min ago` : `${Math.floor(minutes / 60)} h ago`;
}
