/**
 * Authored marketing samples: the home page's question strip and the animated sample market.
 * Plain data, no pricing engine: the percentages are written by hand.
 *
 * Seasonal entries carry a month-day window (inclusive, America/Detroit), so "Will it snow on the 25th?"
 * never shows on the 26th. Year-round entries have no window.
 */

/** Inclusive month-day window, "MM-DD". `from` after `until` wraps the new year. */
export interface Season {
  from: string;
  until: string;
}

export interface SampleQuestion {
  title: string;
  /** YES probability, 0–1. */
  chance: number;
  traded: number;
  season?: Season;
}

export interface SampleTrade {
  who: string;
  side: "YES" | "NO";
  /** Whole-percent chance after this trade. Kept two-digit so the readout never changes width. */
  to: number;
  tokens: number;
}

export interface SampleLoop {
  title: string;
  /** Whole-percent chance before the first trade. */
  start: number;
  trades: SampleTrade[];
  season?: Season;
}

const HOLIDAYS: Season = { from: "12-01", until: "12-25" };
const NEW_YEAR: Season = { from: "12-26", until: "01-15" };

export const SAMPLE_QUESTIONS: SampleQuestion[] = [
  { title: "Will it snow on the 25th?", chance: 0.47, traded: 390, season: HOLIDAYS },
  { title: "Who brings the store-bought pie?", chance: 0.82, traded: 96, season: { from: "11-01", until: "12-25" } },
  { title: "Does anyone keep their resolution past the 15th?", chance: 0.18, traded: 204, season: NEW_YEAR },
  { title: "Will Uncle Ray mention crypto before dessert?", chance: 0.91, traded: 260 },
  { title: "Does the 1000-piece puzzle get finished?", chance: 0.31, traded: 148 },
  { title: "Is the group trip booked by February?", chance: 0.23, traded: 175 },
  { title: "Will the group chat pick a restaurant by 7?", chance: 0.36, traded: 122 },
  { title: "Does the sourdough starter survive the month?", chance: 0.44, traded: 87 },
];

export const SAMPLE_LOOPS: SampleLoop[] = [
  {
    title: "Will the office party run past ten?",
    start: 50,
    season: HOLIDAYS,
    trades: [
      { who: "Theo", side: "YES", to: 58, tokens: 12 },
      { who: "Maya", side: "YES", to: 64, tokens: 9 },
      { who: "Sam", side: "NO", to: 57, tokens: 10 },
      { who: "Priya", side: "YES", to: 66, tokens: 14 },
    ],
  },
  {
    title: "Is Sam on time for his own birthday dinner?",
    start: 50,
    trades: [
      { who: "Priya", side: "NO", to: 42, tokens: 10 },
      { who: "Theo", side: "NO", to: 35, tokens: 8 },
      { who: "Sam", side: "YES", to: 52, tokens: 25 },
      { who: "Maya", side: "NO", to: 44, tokens: 11 },
    ],
  },
  {
    title: "Will the group chat pick a restaurant by 7?",
    start: 40,
    trades: [
      { who: "Maya", side: "NO", to: 33, tokens: 9 },
      { who: "Theo", side: "YES", to: 41, tokens: 11 },
      { who: "Priya", side: "NO", to: 29, tokens: 16 },
      { who: "Sam", side: "NO", to: 22, tokens: 9 },
    ],
  },
  {
    title: "Does the 1000-piece puzzle get finished?",
    start: 45,
    trades: [
      { who: "Priya", side: "YES", to: 52, tokens: 9 },
      { who: "Theo", side: "NO", to: 40, tokens: 15 },
      { who: "Maya", side: "NO", to: 31, tokens: 12 },
      { who: "Sam", side: "YES", to: 36, tokens: 6 },
    ],
  },
];

const monthDay = new Intl.DateTimeFormat("en-US", { timeZone: "America/Detroit", month: "2-digit", day: "2-digit" });

/** Whether `now` falls inside the window, in Detroit's calendar. Year-round entries are always in season. */
export function inSeason(season: Season | undefined, now: Date): boolean {
  if (!season) return true;
  const parts = Object.fromEntries(monthDay.formatToParts(now).map((p) => [p.type, p.value]));
  const today = `${parts.month}-${parts.day}`;
  return season.from <= season.until ? today >= season.from && today <= season.until : today >= season.from || today <= season.until;
}

/** The question strip: in-season seasonal questions first, then year-round, five in all. */
export function stripQuestions(now: Date, count = 5): SampleQuestion[] {
  const live = SAMPLE_QUESTIONS.filter((q) => inSeason(q.season, now));
  return [...live.filter((q) => q.season), ...live.filter((q) => !q.season)].slice(0, count);
}

/** Loops that may play today. */
export function liveLoops(now: Date): SampleLoop[] {
  return SAMPLE_LOOPS.filter((l) => inSeason(l.season, now));
}
