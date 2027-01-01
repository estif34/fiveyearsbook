# The Five-Year Log

The Five-Year Log is the main page of the application.

## How the spread works

For the selected date, the log takes its **month and day (`MM-DD`)** and displays that month-day across five consecutive years (`startYear` through `startYear + 4`):

- **Which date each card saves to:** each year card corresponds to `YYYY-MM-DD` for its year and the spread's month and day. Writing in the 2024 card saves to `2024-12-31`; writing in a 2031 card saves to `2031-12-31`.
- **Multiple entries per day, newest on top:** you can write more than one entry for the same date (for example a morning and an evening entry). Entries for a date are shown **newest first** (most recently added at the top), and **Add another memory** opens the new editor **above** existing entries so you never have to scroll down to write a new one.
- **Empty-content behavior:** saving an existing entry after clearing its text deletes that entry. An unsaved new entry that is still blank is not stored.

### Navigation and layout

- **Date toolbar:** previous/next day arrows, the date popover (month, day, year, with **View** or **View & write** options), a **Today** button when viewing another date, a week badge (`W…`), and context pill (`Today`, `Yesterday`, `Tomorrow`, or `Day X/365`).
- **Keyboard shortcuts on this page:** `T` for today, `[` previous day, `]` next day. Current selection is also kept in the URL as `?date=YYYY-MM-DD` so links are bookmarkable. Adding `&write=1` (for example `/app?date=2030-05-14&write=1`) also opens an editor on that exact date's card and shifts the visible window so that year is visible.
- **Layouts:**
  - **Stack (default):** five year cards stacked vertically with the year header on the left on wide screens — calm to read and generous to write in.
  - **Columns:** five year cards side by side (horizontal scroll on narrower screens).
  - Layout preference is saved per device in `localStorage` (`fyb.logLayout.v1`).
- **Quick entry box above all years (when viewing today):** a compact *Today* composer sits right above the five year cards whenever you're viewing today (below the daily question banner). Write and hit **Save entry** (or `⌘/Ctrl+S`) and the note is saved straight to today and appears at the top of today's year card below, while the box resets for your next thought. It has its own local draft key so it never mixes with an editor open inside a year card. Use the chevron button in its top-right to collapse or expand it (remembered per device); collapsing it restores the classic auto-open editor inside today's year card. **Use question** attaches the daily question to the quick entry.

### Year card labels

Relative to the current calendar year:

- Past years show a chip like **`3y ago`** on a lightly tinted card.
- Current year shows **`This year`** with an accent border.
- Future years show a dashed border and **`Ny ahead`** hourglass chip.

## Start year settings

Configured in **Settings → Five-Year Log start year**. Let `Y` be the current calendar year and `S` the custom start year:

| Preset (`spanPreset`) | Range | Notes |
| --- | --- | --- |
| `next-starting-this` (default) | `Y` … `Y+4` | This year is Year 1 of 5 — today's year comes first. |
| `past-ending-this` | `Y-4` … `Y` | Today is in Year 5 of 5. |
| `past-complete` | `Y-5` … `Y-1` | Five complete past calendar years. |
| `next-starting-next` | `Y+1` … `Y+5` | Five years starting next year. |
| `custom` | `S` … `S+4` | `customStartYear` is clamped to 100–9999; span end is clamped visually to four-digit years. |

### Shifting temporarily

The span bar on the Five-Year Log shows the window currently on screen (for example `2022 – 2026`).

- **`−5 years` / `+5 years`** shifts the visible window without changing saved settings.
- **`Reset`** appears whenever shifted and restores the window derived from Settings.
- Changing a preset or custom start year in Settings resets any temporary offset.

## Past days, past years & future notes

- **Filling missed days:** click **Write for YYYY** on any blank past year card, or open a past date via the date popover, calendar, heatmap, search, or Memories.
- **Past & future page** (`/memories`, sidebar label *Past & future*):
  - **On this day** — every entry in your archive with the selected month and day, across *all* years (including years outside your five-year window), grouped by year descending. Use the month and day selectors to inspect any date.
  - **Past years** — expandable year groups sorted newest first, with entry counts, word counts, month jump chips, and a **Print / Save as PDF** button for that year.

### Future notes (time capsules)

A future note is any non-empty entry whose date is strictly after today's local date (`entry.date > todayKey()`). There is no separate `is_future` column — the status is derived from the calendar date.

- Write them from a future year card (**Write to future me**) or from **Past & future → Future notes** (preset buttons for 1, 3, or 5 years ahead, or a custom date input).
- The Future notes tab lists all pending notes ordered by arrival date with a live day countdown, and supports editing and deleting like normal entries.
- Future notes **do not count** toward streaks, `totalDaysWritten`, or `totalEntries` in reflection stats.

## Leap day (February 29)

On a spread for `02-29`, leap years use `YYYY-02-29`. Non-leap years map the card's target date to `YYYY-02-28` and display a small note that the non-leap year is shown on Feb 28 (`makeDateKey()` in `src/lib/date.ts`).

## Daily questions

Fiveyearsbook includes **366 curated prompts** in `src/lib/prompts.ts` — one for every `MM-DD` from `01-01` to `12-31`, plus `02-29`.

Because keys are `MM-DD` rather than a sequence counter, **the question for a given date is identical every year**.

Three modes in Settings (`promptMode`):

- `classic` (default): uses the built-in 366 questions.
- `custom`: rotates lines from your custom question list by non-leap `MM-DD` day index, so custom questions also return on the same calendar date every year.
- `off`: hides the prompt banner.

### Attaching a prompt

Prompts are optional. Clicking **Answer question** on the prompt banner jumps directly to **today's** card (resetting any temporary span shift if needed), opens or focuses today's editor, and attaches the question text. You can detach it with the `×` on the question chip before saving.

Saved entries store both `prompt_id` and a text snapshot `prompt_text`, so historical entries keep the exact question that was answered even if you later edit your custom prompts. Re-attaching a prompt to an already-open editor updates it without discarding typed text.

## Fuzzy search

Search (`/search`) searches `content`, `prompt_text`, and `tags` using `fuzzySearchEntries()` in `src/lib/search.ts`:

- Multiple query words use **AND** semantics — every query token must match.
- Per query token, candidates are tried in order: **exact word** (score 100) → **prefix match** (score ~60–70) → **fuzzy match** via bounded Damerau-Levenshtein distance with adjacent-transposition support.
- Allowed edit distance scales with query token length: length ≤ 2 requires an exact match, length 3–5 allows 1 edit, length 6+ allows 2 edits (which catches swaps like `freind` → `friend` as 1 edit).
- Exact contiguous phrase matches in entry content receive a large score bonus so exact phrase results rank first. Results are sorted by score by default (**Best match**), with **Newest first** and **Oldest first** options, plus year and tag filters.
- Results highlight the **actual matched words** (`matchedTerms`) found in the entry rather than only the typed query text.
