# The Five-Year Log

The Five-Year Log is the **main page of the application** — the first thing you see when you open the app on `app.fiveyearsbook.com` or `/app`.

## How the spread works

For any selected date, the page takes its **month and day (`MM-DD`)** and shows that exact month-day across five consecutive years (displayed one year per card in **Stack** layout by default):

```
Selected date: December 31 (month-day = 12-31)
Start year 2022 → columns: 2022-12-31 · 2023-12-31 · 2024-12-31 · 2025-12-31 · 2026-12-31
```

- The year picker at the top (`<input type="date">`) changes the **month and day** of the spread and also moves your position in the calendar.
- Each year card belongs to one specific year. **The date an entry is saved to is the year of the card you write in**, combined with the spread's `MM-DD`.
  - Writing in the **2024** card writes to `2024-12-31`.
  - Writing in the **2031** card writes to `2031-12-31` — a future note!
- You can write **more than one entry per day**. Additional entries for the same date stack inside that year's card in chronological order. This is useful for a morning thought and an evening reflection on the same page.

### Date navigation and week badges

Above the grid you have:

- **Previous / next day arrows** and a native **date picker**. Selecting a date updates `?date=YYYY-MM-DD` in the URL, so you can bookmark or share a link to a specific day (for example `/app?date=2030-06-15`).
- **Today button** (appears whenever you are viewing another day).
- **`W` week badge** (`W1` through `W53`) using your chosen week convention (ISO-8601 or simple calendar weeks — see [Insights & statistics](04-insights-and-statistics.md)).
- **Context pill** showing `Today`, `Yesterday`, `Tomorrow`, or `Day X/365` (or `366` in leap years).
- **Columns / Stack layout toggle**:
  - **Stack** (the default and primary layout) places the five year cards vertically with the year header on the left — calm to read, generous room to write, and natural on every screen size from phone to desktop.
  - **Columns** shows all five years side by side like an accordion-fold book spread (scrollable horizontally on narrower screens).
  - Your layout choice is remembered on that device in `localStorage`.

## Start year preferences

Open **Settings → Five-Year Log start year** to change which five years appear by default. The preset is computed dynamically from the current calendar year `Y`:

| Preset key (in SQLite `settings`) | Label | Years displayed | Today sits… |
| --- | --- | --- | --- |
| `past-ending-this` (default) | This year + past 4 years | `Y-4` … `Y` | In the last column (Year 5) |
| `past-complete` | Five complete past years | `Y-5` … `Y-1` | Outside to the right (all 5 past) |
| `next-starting-this` | Five years starting this year | `Y` … `Y+4` | In the first column (Year 1) |
| `next-starting-next` | The next five years | `Y+1` … `Y+5` | Outside to the left (all 5 future) |
| `custom` | Custom start year | `startYear` … `startYear+4` | Depends on `startYear` |

`computeSpan(preset, customStartYear)` in `src/lib/date.ts` is the single pure function responsible for these ranges, and `computeSpan()` is also used in Settings previews and Insights.

### Shifting the window without changing settings

On the Five-Year Log itself, the span bar shows the exact window (`2022 – 2026`) and two shift buttons:

- **`−5 years`** jumps back to the previous five-year span (for example 2017–2021).
- **`+5 years`** jumps forward five years.
- **`Reset`** appears whenever you have shifted away from your default window, returning you to your Settings start-year rule.

Shifting only changes what you are viewing right now — it does **not** overwrite your saved preference in Settings.

### Relative time badges on year cards

Each year card header tells you where that year sits relative to **this calendar year**:

- Past years: a muted chip like **`4y ago`** on a subtly tinted surface.
- Current year: **`This year`** chip, accent border, and soft accent halo.
- Future years: a dashed border and an hourglass chip like **`3y ahead`** on a cool blue-tinted background.

## Reflecting on previous days and past years

Fiveyearsbook treats the past as fully writable:

- **Fill in a day you skipped:** navigate to it (date picker, Calendar page, heatmap cell, or Memories) and write an entry in that year's column.
- **Write into a blank past year for today's month-day:** every empty past year card shows **"A blank page in YYYY — you can still remember"** with a **Write for YYYY** button.
- **On This Day across all years:** open **Past & future → On this day** (in the sidebar, labeled *Past & future*). It lists every entry in your entire archive whose `MM-DD` matches — including years older or newer than your current five-year window — grouped by year with how many years ago each was. Pick any month and day to travel across decades.
- **Browse by year:** the **Past years** tab groups all past entries by year, with expandable months and paginated entry cards.

## Notes for coming years (time capsules)

Anything written to a date strictly after today's local calendar date is a **future note**.

- There is no special flag column to get out of sync — future notes are derived cleanly as `entry.date > todayKey()` (`local` date comparison).
- On the Five-Year Log, future year cards say **"Write to future me"** and explain that the note will appear in that future year's column when the year arrives.
- In **Past & future → Future notes**, you can:
  - Write to preset targets (*In 1 year*, *In 3 years*, *In 5 years*, *Next year's today*) or any custom date.
  - See all pending future notes ordered by arrival date with a live countdown (`1,825 days away`).
  - Edit or delete future notes at any time.
- Future notes **do not count toward reflection streaks** and do not inflate your "today" stats. They are gifts to a future date, not shortcuts for today.
- From the landing page's time-perspective timeline, clicking **Write to your 2031 self** opens `/app?date=2031-…&write=1`, which automatically focuses an open editor on that exact future date (shifting the visible span if needed so the date is visible).

## Leap day (February 29)

February 29 only exists in leap years (`isLeapYear`: divisible by 4, except centuries not divisible by 400). On a spread for `02-29`:

- Leap years (2024, 2028…) use `YYYY-02-29`.
- Non-leap years gracefully display `YYYY-02-28` with a small note **"Non-leap year shown on Feb 28"** so the card is still reachable.

## Daily questions and prompts

Fiveyearsbook ships **366 curated daily questions** in `src/lib/prompts.ts` across eight themes: gratitude, reflection, memories, dreams, self, relationships, growth, and joy.

The crucial design detail: **questions are keyed by `MM-DD` (`01-01` through `12-31` plus `02-29`), not by a running counter.** That means the question on June 14 in 2026 is the exact same question on June 14 in 2027, 2028, and beyond — the signature mechanism of the classic *Q&A a Day* five-year format.

In Settings you can choose:

1. **Classic 366 recurring questions** (default).
2. **My own questions** — write one question per line. They are rotated deterministically by calendar day number, so custom questions also repeat consistently on the same day each year.
3. **Off — free writing only** — hides the prompt banner completely.

### Attaching a prompt to an entry

Prompts never force themselves into your writing. Click **Answer question** on the prompt banner to open an editor with that question attached (you can detach it with the `×` on the chip before saving).

When saved, the entry stores **both** `prompt_id` and a snapshot of the text in `prompt_text`. Storing the text snapshot means that even if you later edit your custom question list, past entries forever show the exact question you originally answered.
