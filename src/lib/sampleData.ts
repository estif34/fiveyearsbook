import type { JournalEntry, JournalSettings } from './types';
import { addDays, toDateKey } from './date';
import { getPromptForDate } from './prompts';
import { createId } from './db';

const SAMPLE_ID_PREFIX = 'fyb-sample-';

export function isSampleEntry(e: JournalEntry): boolean {
  return e.id.startsWith(SAMPLE_ID_PREFIX);
}

export function isSampleDataPresent(entries: JournalEntry[]): boolean {
  return entries.some(isSampleEntry);
}

const SENTENCES = [
  'Slow morning with coffee by the window before everything got loud.',
  'Walked home the long way and noticed the light on the old brick buildings.',
  'Hard conversation, but we finally said what we meant instead of circling it.',
  'Made soup from scratch and called my mom while it simmered.',
  'Tired today. Did the bare minimum and tried not to feel guilty about it.',
  'Finished a chapter I have been stuck on for three weeks. Felt like opening a window.',
  'Rain against the glass all afternoon — stayed in and read half a novel.',
  'Little wins at work: the demo actually went smoothly and nobody asked for changes.',
  'Missed the train by ten seconds and somehow met an old friend on the next platform.',
  'Shoulders are tight. Need to stretch and sleep earlier instead of scrolling.',
  'Baked bread again; the kitchen smelled like Saturday mornings when I was twelve.',
  'Wrote down three things I am grateful for and two of them were just clean socks and quiet.',
  'Ran further than I planned because the evening air felt so clear.',
  'Doubt crept in about the big decision, then I remembered why I started.',
  'Long dinner with friends that stretched until the candles burned down.',
  'Cleaned my desk, cleared forty tabs, and found my focus underneath the clutter.',
  'A small kindness from a stranger on the bus stayed with me all day.',
  'Woke up before the alarm and watched the sky turn pink over the rooftops.',
  'Felt nostalgic for a place I haven’t been to in years. Might book that ticket.',
  'Taught myself a tiny new skill tonight and felt ridiculously proud of it.',
  'Ordinary day, nothing dramatic, and somehow that felt like a gift.',
  'Said no to something I would have forced myself to do last year. Growth, I think.',
];

const TAGS = ['reflection', 'gratitude', 'work', 'family', 'friends', 'health', 'travel', 'growth', 'books', 'quiet'];

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Generate a realistic, clearly-labelled sample journal spanning five years
 * (default: currentYear-4 .. currentYear) plus future notes for coming years.
 * Every generated ID starts with `fyb-sample-` so it can be removed in one click.
 */
export function buildSampleEntries(now: Date = new Date()): JournalEntry[] {
  const currentYear = now.getFullYear();
  const today = toDateKey(now);
  const startYear = currentYear - 4;
  const rand = mulberry32(20260105);
  const out: JournalEntry[] = [];
  const anchorMonthDay = today.slice(5);

  // Guarantee rich "On this day" overlap for today's month-day across prior years.
  for (let y = startYear; y < currentYear; y++) {
    const md = y === startYear && anchorMonthDay === '02-29' ? '03-01' : anchorMonthDay;
    const key = `${y}-${md}`;
    out.push(makeEntry(
      key,
      sampleStoryForYear(y, currentYear),
      4 + Math.floor(rand() * 2),
      ['memories', 'milestones'].slice(0, 1 + Math.floor(rand() * 2)),
      now,
    ));
  }

  // Sprinkle ~380 believable entries across the past four years and current year to date.
  for (let y = startYear; y <= currentYear; y++) {
    const daysCount = y === currentYear ? Math.max(1, dayIndexOfYear(today)) : 365;
    for (let d = 0; d < daysCount; d++) {
      const date = toDateKey(new Date(y, 0, 1 + d));
      if (date > today) continue;
      // Higher density in the most recent ~4 months so the default 6-month heatmap looks alive.
      const recent = y === currentYear || (y === currentYear - 1 && date >= addDays(today, -210));
      const chance = recent ? 0.72 : 0.34;
      if (rand() > chance) continue;
      const s = SENTENCES[Math.floor(rand() * SENTENCES.length)];
      const extra = rand() > 0.65 ? ' ' + SENTENCES[Math.floor(rand() * SENTENCES.length)] : '';
      const tag1 = TAGS[Math.floor(rand() * TAGS.length)];
      const tag2 = rand() > 0.55 ? TAGS[Math.floor(rand() * TAGS.length)] : null;
      const tags = tag2 && tag2 !== tag1 ? [tag1, tag2] : [tag1];
      out.push(makeEntry(date, s + extra, 2 + Math.floor(rand() * 4), tags, now));
    }
  }

  // Future notes ("jot down for the coming years") on coming dates.
  const futureNotes: Array<[number, string, string[]]> = [
    [1, 'Future me: I hope you still make time for slow Sunday mornings. Did we ever move somewhere with a real garden?', ['future', 'hopes']],
    [2, 'If you’re reading this on a hard day, remember we survived the winter of doubt and kept going anyway.', ['future', 'encouragement']],
    [5, 'Five years from now — are you still writing? I really hope Fiveyearsbook still has all our pages.', ['future', 'fiveyearsbook']],
  ];
  for (const [yearsAhead, text, tags] of futureNotes) {
    const targetYear = currentYear + yearsAhead;
    const date = `${targetYear}-${anchorMonthDay === '02-29' ? '03-01' : anchorMonthDay}`;
    out.push(makeEntry(date, text, null, tags, now, true));
  }

  // Deduplicate by date+content for safety.
  const seen = new Set<string>();
  return out.filter((e) => {
    const k = `${e.date}::${e.content}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

function dayIndexOfYear(key: string): number {
  return Math.round((Date.UTC(Number(key.slice(0, 4)), Number(key.slice(5, 7)) - 1, Number(key.slice(8, 10))) - Date.UTC(Number(key.slice(0, 4)), 0, 1)) / 86400000) + 1;
}

function sampleStoryForYear(year: number, currentYear: number): string {
  const diff = currentYear - year;
  switch (diff) {
    case 4:
      return 'Moved into the small second-floor apartment with the creaky hallway. Boxes everywhere, but from the window I can see trees. I wonder what these years will turn into.';
    case 3:
      return 'Started a new job this spring and still have imposter syndrome some mornings. Today I realized I know more than I give myself credit for.';
    case 2:
      return 'Long walk along the river after dinner. We talked about taking a trip next year and actually booked the train tickets when we got home.';
    case 1:
      return 'Quiet evening cooking pasta and calling an old friend. Life feels less urgent than it used to — or maybe I’m just learning what matters.';
    default:
      return 'Back here again on the same page. So much has changed, and somehow the smell of coffee in the morning is exactly the same.';
  }
}

function makeEntry(date: string, content: string, mood: number | null, tags: string[], now: Date, future = false): JournalEntry {
  const ts = future
    ? now.toISOString()
    : date === toDateKey(now)
      ? new Date(now.getTime() - (2 + (Math.floor(Math.random() * 8) * 3600_000 / 4))).toISOString()
      : `${date}T20:${String(Math.floor(Math.random() * 50) + 10).padStart(2, '0')}:00.000Z`;
  const prompt = getPromptForDate(date);
  return {
    id: `${SAMPLE_ID_PREFIX}${date}-${Math.floor(Math.random() * 1e9).toString(36)}`,
    date,
    content,
    mood,
    tags,
    promptId: prompt?.id ?? null,
    promptText: null,
    createdAt: ts,
    updatedAt: ts,
  };
}

export const SAMPLE_SETTINGS_PATCH: Partial<JournalSettings> = {
  spanPreset: 'past-ending-this',
  journalTitle: 'Five Years of Us',
};
