# Insights & statistics

Analytics live on the **Insights** page (and partly on **Calendar** and in the sidebar streak card). All calculations are pure functions in `src/lib/stats.ts` and `src/lib/date.ts`, unit-tested in `tests/stats.test.ts` and `tests/date.test.ts`.

## Streaks

Computed by `calculateStreaks(entries, today)`:

- Only non-empty entries dated **today or earlier** (`date <= today`) are included.
- Multiple entries on the same calendar date count as **one written day**.
- Future notes never increase or break streaks.

**Outputs:**

| Field | Meaning |
| --- | --- |
| `currentStreak` | Consecutive written days ending today — or ending yesterday if today has not been written yet (`writtenToday` is `false`). |
| `longestStreak` | Longest run of consecutive calendar dates anywhere in `date <= today`. |
| `totalDaysWritten` | Number of distinct written dates `<= today`. |
| `totalEntries` | Number of non-empty entries dated `<= today` (consistent with streak scope). |
| `writtenToday` | Whether today already has a non-empty entry. |
| `lastEntryDate` | Latest written date `<= today` (or `null`). |

**Morning grace rule:** if you wrote yesterday but haven't written today yet, your current streak still shows yesterday's run rather than dropping to 0 in the morning. UI text switches between *Written today*, *Write today to extend*, and *Write today to start*.

## Year progress

`getYearProgress(year, now)` computes the fraction of the calendar year elapsed using exact millisecond timestamps from local Jan 1 00:00 to next Jan 1 00:00:

```
percent = (now - yearStart) / (nextYearStart - yearStart) × 100
```

- Returns `percent` (rounded to two decimals), `daysInYear` (365 or 366), `dayOfYear` (1-based), `elapsedDays` (completed days), and `remainingDays` (full calendar days remaining after today).
- Displayed to one decimal on Insights KPI cards (`XX.X%`) with a progress bar, and capped below `100%` until the year has actually finished.

## Week numbering (`W1`–`W53`)

Selectable in **Settings → Week numbering (`weekConvention`)** and displayed via `getWeekInfo()` as `W1`…`W53`.

### ISO-8601 (default)

`getISOWeek()` follows ISO-8601:

- Weeks start on **Monday**.
- **Week 1** is the week containing the year's first Thursday (equivalently containing January 4).
- A year has **52 or 53** weeks. It has 53 weeks when January 1 falls on Thursday, or on Wednesday in a leap year.
- Dates near year boundaries can belong to the adjacent ISO week-year (for example January 1, 2027 belongs to `W53` of ISO year 2026). Return value includes `week`, `weeksInYear`, and `isoYear`.

### Simple calendar weeks

`getSimpleWeek()` always counts `W1` starting on **January 1**:

```
week = floor((dayOfYear - 1 + startOffset) / 7) + 1
```

where `startOffset` is the weekday offset of January 1 relative to your configured week-start day (Monday or Sunday). Result can be 52 or 53 weeks.

## Five-year span progress

`computeSpanProgress(startYear, entries, today)` evaluates the span `startYear` to `startYear + 4`:

- `status`: `upcoming` (today before `startYear-01-01`), `active`, or `completed` (today after `endYear-12-31`).
- `activeYearOfFive`: 1–5 when active (0 upcoming, 5 completed).
- `percent`: percentage of the span's days elapsed through today (five-year spans usually contain a leap day, so total span length is typically 1,826 days), rounded to one decimal.
- `daysWrittenInSpan`: distinct dates with non-empty entries anywhere inside `[startYear-01-01, endYear-12-31]`. Unlike streaks, this coverage metric includes future notes written into future years of the span.

The Insights span card shows a **5-segment bar** where each segment's fill is the percentage of that specific calendar year elapsed (`getYearProgress(year).percent`), so past years are full, the current year partially filled, and future years empty.

## Consistency heatmap (on Calendar & Heatmap)

The activity/consistency heatmap lives on the **Calendar & heatmap** page (not duplicated on Insights). `buildHeatmap()` in `src/lib/stats.ts` builds columns of 7-day weeks starting on your configured week-start day.

**Available windows:**

- **Calendar year** (`YYYY-01-01` to `YYYY-12-31`, switchable by year with arrows)
- **Last 6 months** (`today − 181 days` through `today`)
- **Last 12 months** (`today − 364 days` through `today`)

Leading days before `startDate` are rendered transparent (not part of range). Days after `today` are marked `isFuture` and dimmed.

### Intensity levels

Switchable between **Entries** and **Words** (`heatmapMetric` setting):

| Level | Accent mix over `--grid-empty` | By entries (`activity`) | By words (`words`) |
| --- | --- | --- | --- |
| 0 | Empty (`--grid-empty`) | 0 entries | 0 entries |
| 1 | 38% | 1 entry | 1–49 words |
| 2 | 62% | 2 entries | 50–149 words |
| 3 | 84% | 3 entries | 150–299 words |
| 4 | 100% (`--accent`) | 4+ entries | 300+ words |

Colors use CSS `color-mix()`, so every accent theme and light/dark mode recolors heatmaps automatically. Hover or focus shows a tooltip with date, entry count, words, and ISO week; clicking an in-range non-future cell opens that date on the Five-Year Log.

## Other stats on Insights

- **Writing across years:** days written and words per year (scope toggle: **5-year span** or **All years**).
- **Totals:** total entries (`<= today`), total words, and average words per written day. `countWords` trims and splits on Unicode whitespace.
- **Weekday rhythm:** entries per weekday (ordered according to `weekStart`).
- **Mood distribution:** optional 1–5 mood ratings from entries: **Heavy** (1), **Low** (2), **Okay** (3), **Good** (4), **Bright** (5).
- **Recurring themes & tags:** top 14 normalized tags with counts, linking to pre-filtered Search.

## Backup reminders (related consistency signal)

Not part of streaks, but part of Settings and the top bar: `computeBackupReminder()` in `src/lib/backupReminder.ts` suggests a `.zip` backup only when the journal has entries and either no `.zip` has been exported from that browser (once at least 5 entries exist) or at least 14 days have passed since `fyb.lastBackupAt`. Details in [Backups & data](./05-backups-and-data.md).

## Print / Save as PDF

`/app/print` (`/print` on an app subdomain) renders clean book pages via `PrintReviewPage.tsx` for **one year**, **five-year span**, or **all years**, with date, weekday, week badge, prompt, mood, and tags. `@media print` styles hide all app navigation and chrome so browser *Print → Save as PDF* produces clean pages.

## Mood heatmap

On the **Insights** page, a **Mood heatmap** (below the summary cards and charts) shows the emotional big picture rather than writing volume — kept separate from the consistency heatmap on Calendar so nothing is duplicated:

- **What each square means:** days are colored by their average logged mood using the five mood colors (**Heavy → Low → Okay → Good → Bright**). If a day has multiple mood-rated entries, the average is rounded to the nearest mood level. Unwritten days stay as plain empty squares; days where you **wrote without choosing a mood dot** show a small neutral dot so "no mood logged" is never confused with "no entry written."
- **Ranges:** switch between **6 months** (default), **12 months**, and **Year** (with year arrows for the Year view).
- **Big-picture summary strip:** above the grid, three numbers summarize the period:
  1. **Average mood in this period** (label + numeric value across mood-rated entries).
  2. **Compared with previous period** (change vs. the immediately preceding equal-length window — *Higher by X*, *Lower by X*, or *Same as before*).
  3. **Okay or better days** (percentage of mood-rated entries with mood ≥ 3, plus how many days had a mood logged).
- **Tooltips & navigation:** hovering shows date, mood (or unrated note), and ISO week. Clicking any in-range day opens that exact date in the Five-Year Log. Pure aggregation lives in `computeMoodLandscape()` (`src/lib/stats.ts`) and is unit-tested in `tests/moodLandscape.test.ts`.
