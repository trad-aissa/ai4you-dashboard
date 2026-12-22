const LEAD = 5;
const LATEST = 10;

/** The front page's two columns: the daily brief, or else what people discuss most, then the newest headlines. */
export function frontPage(items, brief) {
  const lead = brief?.stories ?? items.filter((i) => i.points).sort((a, b) => b.points - a.points).slice(0, LEAD);
  const used = new Set(lead.map((i) => i.url));
  const newest = items.filter((i) => i.source !== 'Hacker News' && !used.has(i.url));
  if (!brief) lead.push(...newest.splice(0, LEAD - lead.length));
  return { lead, latest: newest.slice(0, LATEST) };
}
