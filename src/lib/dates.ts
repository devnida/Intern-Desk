// Calendar helpers shared by the server pages and the in-browser logic. Days are Zurich days,
// like the daily sync and the trackers' deadlines.

const ymd = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Zurich", year: "numeric", month: "2-digit", day: "2-digit" });

export const toDate = (v: string) => new Date(v.length === 10 ? `${v}T12:00:00Z` : v);

/** Today's date in Zurich as YYYY-MM-DD (not UTC). */
export function zurichToday(now = new Date()) {
  return ymd.format(now);
}

/** Zurich calendar day (YYYY-MM-DD) of a timestamp or date string. */
export function zurichDay(v: string | null | undefined): string | null {
  if (!v) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return v;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : ymd.format(d);
}

/** YYYY-MM-DD plus n days. */
export function addDays(day: string, n: number) {
  return new Date(toDate(day).getTime() + n * 86400000).toISOString().slice(0, 10);
}

export function daysFromToday(v: string | null | undefined, today = zurichToday()): number | null {
  if (!v) return null;
  const d = toDate(v.slice(0, 10)).getTime();
  return Math.round((d - toDate(today).getTime()) / 86400000);
}

/** Monday (YYYY-MM-DD) of the week containing a day. */
export function mondayOf(day: string) {
  const d = toDate(day);
  return addDays(day, -((d.getUTCDay() + 6) % 7));
}
