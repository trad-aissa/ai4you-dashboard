const need = (value, what) => { if (!value) throw new Error(`no ${what}`); };

/**
 * The daily briefs to show, newest first, from their files: { path: text }.
 * The owner edits these files by hand. A slip in one may cost that brief, but
 * must not stop the build, because the news would stop with it.
 */
export function readBriefs(files) {
  return Object.entries(files).flatMap(([path, text]) => {
    try {
      const day = path.match(/\/(\d{4}-\d\d-\d\d)\.json$/)?.[1];
      need(Date.parse(day), 'day as its name');
      const { hidden, ...brief } = JSON.parse(text);
      if (hidden) return [];
      need(Date.parse(brief.written), 'valid "written"');
      need(brief.stories?.length, '"stories"');
      for (const [i, story] of brief.stories.entries()) {
        for (const field of ['title', 'summary', 'why', 'source', 'url']) need(story[field], `"${field}" in story ${i + 1}`);
        need(Date.parse(story.date), `valid "date" in story ${i + 1}`);
      }
      return [{ ...brief, day }];
    } catch (error) {
      console.error(`[briefs] ${path} is not shown: ${error.message}`);
      return [];
    }
  }).sort((a, b) => b.day.localeCompare(a.day));
}

/** The newest brief, unless it was written more than 36 hours before the last news update. */
export const freshBrief = ([newest], updated) =>
  newest && Date.parse(updated) - Date.parse(newest.written) <= 36 * 3_600_000 ? newest : undefined;

/** "AI brief, December 22, 2026" */
export const briefName = (day) => `AI brief, ${new Date(day).toLocaleDateString('en-US', { dateStyle: 'long', timeZone: 'UTC' })}`;

export function byline(brief) {
  const writer = ['Gemini', 'Gemini and Claude'].includes(brief.writer) ? brief.writer : 'Claude';
  return `Written by AI (${writer}) from the linked sources.`;
}

export const arabicDate = (date) => new Date(date).toLocaleDateString('ar-DZ-u-nu-latn', { dateStyle: 'long', timeZone: 'UTC' });

// Original source URLs and dates always come from the checked English edition.
export function inArabic(brief) {
  const ar = brief.ar;
  if (!Array.isArray(ar?.stories) || ar.stories.length !== brief.stories.length ||
    ar.stories.some((s) => ![s?.title, s?.summary, s?.why].every((v) => typeof v === 'string' && v.trim()))) return [];
  return [{
    ...brief, correction: ar.correction, writer: ar.writer,
    stories: brief.stories.map((story, i) => {
      const { title, summary, why } = ar.stories[i];
      return { ...story, title, summary, why };
    }),
  }];
}
