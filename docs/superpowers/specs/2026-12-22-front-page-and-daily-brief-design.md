# Front page and daily AI brief: design

December 22, 2026. Approved by the owner the same day. Corrected while planning: the Hacker News
rule, Anthropic's dates, the side-padding fix, the Resources page and code boxes on learn pages.
The owner also approved offering Claude 20 posts a day instead of 12.

## Why

Visitors should have a reason to come back every day. Today the site works against that:

- The front page leads with stories from July and August. The first of today's headlines
  is 3,695 px down on a computer (about 4 screens) and 5,422 px down on a phone (about 6).
- Headlines refresh once a day, 5 to 20 hours after the 06:00 UTC the site promises.
- At tablet width, text touches the screen edge on 9 of the 11 pages I measured.

Loading speed is already good: the four live pages I tested score 100 out of 100 in
Google Lighthouse. What feels slow is finding today's news, so that is what this fixes.

## What gets built

1. **Repairs and a fresh front page.**
2. **A daily brief written by Claude.** Needs a Claude API key.

Each step is its own pull request and goes live only after the owner approves the push.

## Goals and how we check them

| Goal | Check |
|---|---|
| Today's news comes first | At 1440×900 the lead story and at least 5 headlines show without scrolling. At 390×844 the whole lead story shows. |
| News stays fresh | The job runs hourly. We count the real runs for a day. Pages always show the true update time. |
| Nothing touches the screen edge | An automatic test at 390, 820 and 1440 px on every page |
| Still fast | The Lighthouse test fails below 90 for performance (today it allows 75) |
| Nothing untrue on the site | Every text listed below is replaced |

**Not included:** a new visual style, sending the newsletter (the next project), accounts,
comments, search, translations.

**It has failed if** the brief says something its source doesn't, the site claims to be
"live" when it isn't, or affiliate links get mixed into the news.

## Decided by the owner

| Question | Choice |
|---|---|
| Scope | Fix it, keep the look |
| Who publishes the brief | AI, with no approval step |
| AI writer | Claude Opus 5.6 |
| Sources for the brief | Only those open to Claude |
| Newsletter | Honest text now, sending later |
| Front page | Brief and headlines side by side |

## Approaches

| Way to run it | Good | Bad |
|---|---|---|
| **A. Extend the existing GitHub job (proposed)** | Already works end to end, no new service, pages stay static and fast | GitHub starts scheduled jobs late and may skip some |
| B. Load headlines in the reader's browser | Freshest | The page shifts while people read, and Google may see the older version |
| C. Build pages on the server for each visit | No commits | After a quiet spell, the first visitor still gets an old page |

Approving this document confirms A.

## Step 1: repairs and front page

### The news job (`daily-update.yml`, `fetch-daily.mjs`)

- Runs every hour at minute 17. GitHub says the start of the hour is its busiest time.
- Order: fetch, stop if nothing changed, test-build the site, commit, pull with rebase,
  push. If the build fails, no news is published and the site stays as it was.
- `cancel-in-progress` becomes `false`, so a second run can't stop one that is publishing.
- That is at most 24 site builds a day, well under Vercel's limit of 100.
- After one day we count the runs. If gaps over 3 hours are common, the owner decides on an
  outside timer (Supabase could start the job, using a new GitHub token).
- **Sources added:** Google AI, Hugging Face, MIT Technology Review and Anthropic. I found
  no feed for Anthropic, so the job reads its news page. That page gives a day but no time,
  so a new post gets the time we first saw it, but never later than the end of that day.
- **Source removed:** VentureBeat. It refuses our requests (error 429), and none of the last
  40 saved updates has a story from it.
- **Mix:** still 80 headlines, none older than 14 days. Keep the 5 newest from each source,
  add up to 10 from Hacker News, fill the rest by date. Today 31 of the 80 are from Hacker
  News and DeepMind's December 16 posts are missing.
- **Hacker News rule:** stories from the last 48 hours whose title mentions AI, LLM, OpenAI,
  Anthropic, Claude, ChatGPT, Gemini or GPT, with at least 20 points and a link to another
  site, which drops "Ask HN" posts. Searching for "AI" alone missed the four most discussed
  stories on December 22. Titles with swear words are skipped. The 10 with the most points are
  kept, with points and comments saved as fields.
- Snippets end at a whole word. Today 15 of 80 stop in the middle of one.

### Front page

What ships first, using the real stories from December 22 at 01:00 UTC:

```
ai4you · the AI wire   Today Headlines Tools Learn Updates Deep dives About  [theme]
------------------------------------------------------------------------------------
Tue, Dec 22 · The model race, decoded for busy humans.
Today in AI                                | Latest             updated 14 min ago
Most discussed, ranked by Hacker News      |
                                           | 1 h ago · The Verge
Goodbye, Anthropic                         | Nvidia scandal propels Congress to
verne.sh · 1,706 points · 894 comments     | crack down on chip exports
                                           | 3 h ago · TechCrunch
2  Block Anthropic traffic from your       | Microsoft CEO blasts AI labs for
   websites                                | creating a cybersecurity crisis
   github.com · 1,630 points · 652 comments| 3 h ago · Ars Technica
3  I hope Anthropic don't bring an end     | Vibe coders take on Strava's $80
   to our luck                             | "Year in Sport" paywall
   simmsreeve.com · 862 points             | ... 10 rows
4  ...  5  ...                             | All headlines
------------------------------------------------------------------------------------
Deep dives               | Recommended tool            | Newsletter
```

Once briefs are running, the left column becomes:

```
Today in AI
Written by AI (Claude) from the linked sources

Introducing OpenAI Voyager
Two-line summary: "OpenAI says ..."
Why it matters: one line.
Source: OpenAI
2  Updating Claude's constitution
   One-line summary. Source: Anthropic
3  ...
Read the full brief
```

- **Left column:** today's brief, or "Most discussed" in step 1 and on any day without a
  brief. "Most discussed" is the top 5 from the Hacker News rule above. These stories have no
  summary, so the lead is a large title with its site, points and comments. If there are fewer
  than 5, the newest headlines fill the gap.
- **Right column:** the 10 newest headlines, leaving out Hacker News.
- **Below:** the 3 newest deep dives, one tool with its affiliate notice, the newsletter form.
- **On phones:** one column in the same order.
- **Removed from this page:** the big title area, the ticker that stopped on August 26, the
  July and August stories, and the token calculator. The calculator stays on `/tools` and the
  stories stay on `/stories`.
- Nothing on the first screen fades in. Today's scroll effect would hide the news for half a
  second.
- The new blocks reuse the class names `lead-story`, `side-story` and `today-item`, so the look
  and the keyboard shortcuts carry over.

### Header

One row on computers, about 60 px tall instead of 110. On phones the theme buttons move next to
the logo and the links still scroll sideways. "Latest" becomes "Today". "Deep dive" becomes
"Deep dives" and opens `/stories` instead of a single article.

### Layout fixes (`site.css`)

| Problem | Cause | Fix |
|---|---|---|
| Text touches the screen edge, and misses the logo's left edge by 28 px on computers | Sections set `padding: X 0 Y`, which erases the side padding from `.wrap` | `.wrap` gets its side space from its width, so no padding rule can erase it |
| Sections lose their spacing on phones | `.wrap { padding: 0 20px }` in the phone rules | The same change |
| The Resources page is wider than the screen: 456 px on phones, 199 px on computers | Its columns stretch to fit long code lines | `minmax(0, 1fr)` columns |
| Code boxes on six learn pages can't be scrolled with a keyboard | They can't be selected with the Tab key | `tabindex="0"` |
| Selected menu item is stretched | The menu row has no vertical alignment | `align-items: center` |
| "Back to top" button always shows | `display: inline-flex` beats the `hidden` attribute | A `.to-top[hidden]` rule |
| Label, date and copy button run together | `.card-meta` is only laid out inside `.feed-card` | Apply it everywhere |

### Headlines page (`/news`)

- Grouped by day under plain dates. "Today" and "Yesterday" would be wrong after midnight.
- "12 min ago" is worked out in the browser. Today it is frozen when the site is built. Without
  JavaScript, readers see the date and time.
- "Live wire" shows recent posts only. Today it mixes posts from 2023 to 2026.

### Speed

Pages load in advance when a reader points at or touches a link. Real clicks are measured before
and after, and this is left out if it doesn't help.

### Text to replace in step 1

| Where | Now | New |
|---|---|---|
| `/news`, line above the title | "Auto-gathered · refreshed daily at 06:00 UTC" | "Gathered automatically · updated [real time]" |
| `/news`, intro | "Every morning we sweep the primary labs …" | "New stories from the AI labs and the outlets that cover them. Each headline links to the original." |
| `/news`, search description | "… gathered every morning from … VentureBeat …" | "AI headlines from [real source list], each linked to the original story." |
| `/news`, footnote | "Our editorial picks with analysis live on the homepage." | "Our own in-depth articles are under Deep dives." |
| `/news`, live wire | "What the Hacker News crowd is reading about AI, right now" and "refreshes every 15 min" | "AI stories on Hacker News, newest first" and "From hn.algolia.com" |
| `/news`, share card | "Headlines · updated 06:00 UTC" | "Headlines · linked to the source" |
| `/stories`, intro | "Our hand-written briefs …" | "Our deep dives, plus the news briefs we published in July and August 2026, each linked to its source. For today's news, see Headlines." |
| Newsletter form, all pages | "The 3-minute AI brief, every weekday." and two other versions | "The AI brief by email, coming soon." Below it: "We haven't started sending yet. Leave your address and you'll get the first issue when we do." Button: "Join the list" |
| After signing up | "The next brief lands in your inbox." | "Thanks, you're on the list. We'll email you when the first issue goes out." |
| Already signed up | "… see you in the next brief." | "You're already on the list. We'll email you when the first issue goes out." |
| Privacy, short version | "No personal information is collected … at all." | "The only personal information we store is your email address, and only if you join the newsletter list. We never sell it." |
| Privacy, newsletter | "… Every issue contains a one-click unsubscribe. …" | "If you join the list, we store your email address and use it only for the newsletter. We haven't started sending yet. When we do, every issue will have a one-click unsubscribe. We never sell the list, and we share it only with the email service that delivers it." |
| `llms.txt` | "Daily editorial coverage" and a source list with xAI and Z.ai | "AI news and our own deep dives" and the real source list |
| `llms.txt`, changelogs | "Real-time release logs" | "Release logs, checked hourly," |

The README's "Where things live" section is updated to match.

## Step 2: the daily brief

### Which stories Claude may use

- OpenAI, Anthropic, Google DeepMind, Google AI and Hugging Face: we read the full post.
- Simon Willison and MIT Technology Review: we read the text in their feeds. MIT's rules block
  crawlers that collect AI training data, but allow Claude to read pages for a user.
- **Headlines only, never sent to Claude:** The Verge shuts out every Claude agent, Ars Technica
  won't show its rules, and TechCrunch's feed text is about 130 characters per story.
- Candidates are posts from the last 36 hours that weren't in the last three briefs: at most 4 per
  source and 20 in all, each with at least 400 characters of text, cut at 12,000.
- **Quiet days, mostly weekends, will have no brief.** On 11 of the last 14 days there were 6 or
  more candidates. The other three, two Sundays and a Monday, had 4 off-topic posts, 3 and 2.

### Writing

- The first run after 05:00 UTC writes the brief if the day has none.
- Claude picks 3 to 5 stories, at most two about the same company. The owner added this limit on
  2026-12-22, after the first live brief had three stories about Anthropic. Claude identifies the
  companies each story covers, including in third-party reporting. Code also counts known company
  blogs and names in headlines, groups Google's two blogs together and checks the limit again after
  rewrites. Each story gets a title (90 characters at most), a summary (45 words) and "why it matters"
  (30 words).
- **A company's claim about itself is written as its claim:** "OpenAI says …". Scores a company
  measured on its own product are described that way. This keeps the site's editorial standard 4.
- Links, source names and dates come from our data, never from Claude.
- Source text can't make Claude do anything else: it has no tools, can't open links, and its words
  are shown as plain text.

### Checks before publishing

Any one of these stops the story:

1. It has a number that isn't in the source or omits a reasoning effort setting tied to a percentage.
2. It copies 12 or more words in a row.
3. It contains a web address or runs over its length limit.
4. A second Claude call, which sees only the source and the finished text, finds a statement the
   source doesn't support, or a company's claim stated as plain fact. "Why it matters" may give a
   view but no new facts.

A stopped story gets one second chance (also the owner's decision of 2026-12-22): Claude rewrites it
from the source and the problem found, and the rewrite must pass all four checks, or the story is
dropped. A rewrite can't bring another story. If the rewrite itself fails with an error, the brief
goes out without that story, as long as 3 are left.

If fewer than 3 stories survive, or the initial writing or checking call fails, there is no brief and
"Most discussed" leads the page. A problem with the brief never blocks the headlines.

A failed try repeats on the next run, up to 3 tries a day. Every try is saved in `brief-log.json`,
and that file is committed even when the brief or the site build fails. Otherwise the count would
reset every hour and keep spending.

### Where it appears

- Front page, a permanent page per day such as `/brief/2026-12-22` with previous and next links, a
  list on `/stories`, the RSS feed and the sitemap. All briefs share one share card.
- A brief older than 36 hours leaves the front page at the next update.
- Every brief says: "Written by AI (Claude) from the linked sources. Spotted a mistake? Email
  hello [at] ai4you [dot] site."
- Each brief is one file, `src/data/auto/briefs/2026-12-22.json`. On GitHub the owner can add
  `"hidden": true` to take it down, or edit the text and add `"correction": "what changed"`, which
  shows on the page. The job never rewrites a day that has a file.

### Cost

The four sample days averaged $0.33 per normal attempt and $0.03 for the quiet one. A normal attempt
read about 73,000 tokens and wrote 2,200. Allow roughly $9 to $11 a month with repeats. The monthly limit in the
Claude Console is set from that, at about twice the measured month. `brief-log.json` records the cost
of every try.

### Before the first one goes live

The owner sees sample briefs made from real days, with their measured cost. Publishing starts after
one yes.

### For the builder

- `@anthropic-ai/sdk` as a dev dependency, model `claude-opus-5-6`, effort `medium`, `max_tokens`
  16000, JSON schema output through `output_config.format`.
- `fallbacks: "default"` with beta `server-side-fallback-2026-07-01`.
- Publish nothing on `refusal`, `max_tokens` or `schema_enforcement_failed`.
- The key is the GitHub secret `ANTHROPIC_API_KEY`, given to the brief step only. The job runs on a
  timer or by hand, never on pull requests.
- Anthropic keeps requests for 30 days. Its usage policy (December 8, 2026) has no human-review rule
  for news.

### Text to replace in step 2, the day the first brief goes live

About page, standard 5, now "AI-assisted, human-verified":

> **The daily brief is written by AI.** Claude picks the stories, writes the summaries and publishes
> them without a person reading them first. Automatic checks drop stories whose numbers or claims
> don't match the source, but mistakes can still get through. If you spot one, email us and we'll
> correct it on the page. Claude is made by Anthropic, one of the companies we cover.
>
> **Our articles and guides are read by a person.** We sometimes use AI tools to draft or summarize
> them, and a person reads them before publication.

The second paragraph is the promise for articles and guides, worded so that it holds for every one.

The `/stories` intro and `llms.txt` also gain a mention of the daily brief.

## Tests

- `node --test`: the headline mix, the Hacker News rule, whole-word snippets, the 3-try limit and
  every brief check, including fewer than 3 stories, a refusal and an API error. No test calls the
  paid API.
- The browser suite checks every page at three widths, including the screen edge. Of the brief pages
  it checks only the newest.
- The full quality suite runs before each pull request.

## Calls made in this design

- If Claude Opus 5.6 declines a request, Anthropic retries it on another Claude model. Security
  stories can trigger this.
- A second Claude call checks the first.
- "Most discussed" fills the brief's place when there is none.
- Brief pages can appear in Google. One line turns that off.
- The four new sources, the dropped VentureBeat and the new menu names.

## Left to the builder

CSS details, file and component names, prompt wording, and how the tests are split.
