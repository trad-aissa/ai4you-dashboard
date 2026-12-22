const LEAD = 5;
const LATEST = 10;

/** The front page's two columns: what people discuss most, then the newest headlines. */
export function frontPage(items) {
  const discussed = items.filter((i) => i.points).sort((a, b) => b.points - a.points).slice(0, LEAD);
  const newest = items.filter((i) => i.source !== 'Hacker News' && !discussed.includes(i));
  const lead = [...discussed, ...newest.splice(0, LEAD - discussed.length)];
  return { lead, latest: newest.slice(0, LATEST) };
}
