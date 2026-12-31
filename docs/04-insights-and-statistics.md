# Insights & statistics

Fiveyearsbook includes reflection analytics designed to encourage a long-term habit without turning journaling into a stressful scoreboard.

All statistics functions live in `src/lib/stats.ts` and `src/lib/date.ts` as **pure functions** — they take plain entry arrays and date strings and return numbers, which makes them fast and thoroughly unit-tested.

## Streaks

Computed by `calculateStreaks(entries, today)`:

- Only entries with **non-empty trimmed content** and a date **`<= today`** count.
- **Future notes never count toward a streak** and never break one.
- Multiple entries on the same calendar day count as **one written day** (day-level deduplication).
- `totalDaysWritten` is the count of distinct past/today dates with an entry.
- `totalEntries` (shown as "Total entries" on Insights) counts non-empty entries dated today or earlier — consistent with streak logic. Future notes are counted separately in **Past & future → Future notes**.

### Current streak grace rule

Let `D` be the set of dates you have written on.

- If `today ∈ D`, `currentStreak` counts consecutive days backwards from `today`.
- If `today ∉ D`, the streak is not punished prematurely in the morning — it counts consecutive days backwards from **yesterday** (`today - 1 day`), and the UI shows whether today's entry is still pending (`writtenToday`).

In other words: waking up with an 18-day streak shows **18 days**, plus *"Write today to keep it going"* — rather than telling you your streak is zero before breakfast.

### Longest streak

`longestStreak` is the maximum run of consecutive calendar dates found by scanning the sorted set of unique written dates `<= today` and checking `diffDays(current, previous) === 1`. Date differences are computed in UTC midnight space so daylight-saving 23-hour or 25-hour days never break day arithmetic.

## How far the year has gone

Computed by `getYearProgress(year, now)`:

```
percent = clamp(now - Jan 1 00:00 of year, 0, totalYearMs) / totalYearMs × 100
```

- Reported to **two decimals** on the homepage live counter (for example `99.93%` on the evening of December 31) and **one decimal** on Insights (`99.9%`).
- Uses exact milliseconds elapsed in the year, so leap years (31,536,000 vs 31,622,400 seconds) are exact.
- Also reports:
  - `daysInYear` (365 or 366)
  - `dayOfYear` (1-based calendar day of the year)
  - `remainingDays` (full calendar days remaining **after today**)

## Week numbers: W1, W33, W52, W53

Fiveyearsbook shows week badges everywhere as `W1` … `W53` (`week.label` from `getWeekInfo()`). You can switch the convention in **Settings → Week numbering (W1–W53)**.

### 1. ISO-8601 weeks (default)

`getISOWeek(key)` implements the international ISO-8601 standard:

- Weeks start on **Monday**.
- **Week 1** is the week containing the **first Thursday** of the year (equivalently, the week containing January 4).
- Years therefore contain **52 or 53 weeks**. A year has 53 ISO weeks when January 1 falls on a Thursday, or on a Wednesday in a leap year.
- Dates in early January can belong to the last ISO week of the previous year (for example January 1 can be `W52` or `W53`), and late December can belong to `W1` of the next ISO year.

For example, **2026 starts on a Thursday**, so 2026 genuinely has **53 ISO weeks** — December 31, 2026 displays `W53` (`Week 53 of 53 ISO weeks in 2026`). This directly answers why you sometimes see `W53` and sometimes `W52`.

### 2. Simple calendar weeks

`getSimpleWeek(key, weekStart)` never shifts dates across year boundaries:

- `W1` always begins on **January 1** of that calendar year.
- Partial first weeks are aligned so the first full week column respects your **Week starts on** preference (Monday or Sunday).
- `week = floor((dayOfYear - 1 + startOffset) / 7) + 1`, where `startOffset` is the weekday offset of January 1 relative to your week start.
- A simple week count is always 52 or 53 (`W53` appears when Jan 1 lands late enough in the week that a 53rd partial week starts before Dec 31).

## Five-year span progress

`computeSpanProgress(startYear, entries, today)` measures where you are inside a five-year book (`startYear` through `startYear + 4`):

- `status`: `upcoming`, `active`, or `completed`.
- `activeYearOfFive`: 1–5 when active (which year of the five you are in), 0 when upcoming, 5 when completed.
- `percent`: percentage of total days in the five-year span (`1,826` days across 5 years because a five-year span almost always contains a leap day) elapsed through today, rounded to one decimal.
- `daysWrittenInSpan`: distinct dates with non-empty entries inside `[startYear-01-01, endYear-12-31]` — note this **does** count future notes if you wrote into future years of the span, since it measures span coverage rather than streak.

On **Insights**, the five-segment bar shows each calendar year of your span as its own segment, with past years filled 100%, the current year partially filled according to year progress, and future years unfilled.

## Heatmaps

The `Heatmap` component (`src/components/Heatmap.tsx`) renders a GitHub-style grid of weeks as columns and weekdays as rows, with month labels placed at the first in-range column of each month.

### Time windows

Available on both **Calendar** and **Insights** pages:

- **Calendar year** (`YYYY-01-01` to `YYYY-12-31`) with previous/next year arrows.
- **Last 6 months** (`today − 181 days` through `today`, 182 days total).
- **Last 12 months** (`today − 364 days` through `today`, 365 days total).

Columns start on your configured week-start day (Monday or Sunday), with leading days from before the range rendered blank so the grid lines up cleanly.

### Intensity levels

You can switch heatmap coloring between **Entries** and **Words** (saved as `heatmapMetric` in settings):

| Level | Color intensity | By entries (`activity`) | By words (`words`) |
| --- | --- | --- | --- |
| 0 | Empty (`--grid-empty`) | No entry | No entry |
| 1 | 38% accent mix | 1 entry on that day | 1–49 words |
| 2 | 62% accent mix | 2 entries | 50–149 words |
| 3 | 84% accent mix | 3 entries | 150–299 words |
| 4 | Full accent color | 4 or more entries | 300+ words |

Colors use CSS `color-mix(in srgb, var(--accent) …, var(--grid-empty))`, so switching between Teal (default), Indigo, Forest, Plum, Burgundy, Ink — or between light and dark mode — automatically restyles every cell harmoniously.

Hovering or focusing any cell shows a tooltip with the full date, entry count, word count, and ISO week number. Clicking an in-range past or today cell opens that exact date on the Five-Year Log.

## Other analytics on Insights

- **Year breakdowns:** per-year days written, entries, and word counts, switchable between **5-year span** and **All years**.
- **Total statistics:** total entries, total words (`countWords` splits on Unicode whitespace after trimming), average words per written day.
- **Weekday rhythm:** bar chart of which days of the week you write on most (ordered by your week-start preference).
- **Mood distribution:** optional 1–5 mood dots in the editor — **Heavy** (slate), **Low** (muted blue), **Okay** (ochre), **Good** (sage), **Bright** (terracotta) — with proportions across all moods you have recorded.
- **Recurring themes & tags:** your top 14 tags with counts, each linking directly to a pre-filtered Search view.
