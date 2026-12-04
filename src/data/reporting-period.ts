import {
  addCalendarDays,
  startOfDateInTimeZone,
} from "@/data/timezone";

const datePattern = /^\d{4}-\d{2}-\d{2}$/;
function validDate(value: string) {
  if (!datePattern.test(value)) return false;
  const date = new Date(`${value}T12:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export type ReportingPeriod = { start: string; end: string; startAt: Date; endAt: Date };

export function reportingPeriodFromSearch(input: { start?: string; end?: string }, timeZone = "America/Los_Angeles"): ReportingPeriod {
  const now = new Date();
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone, year: "numeric", month: "2-digit" }).formatToParts(now).map((part) => [part.type, part.value]));
  const year = Number(parts.year);
  const month = Number(parts.month);
  const fallbackStart = `${parts.year}-${parts.month}-01`;
  const fallbackEnd = `${parts.year}-${parts.month}-${String(new Date(Date.UTC(year, month, 0)).getUTCDate()).padStart(2, "0")}`;
  const start = input.start && validDate(input.start) ? input.start : fallbackStart;
  const end = input.end && validDate(input.end) && input.end >= start ? input.end : fallbackEnd >= start ? fallbackEnd : start;
  const startAt = startOfDateInTimeZone(start, timeZone);
  const endAt = new Date(
    startOfDateInTimeZone(addCalendarDays(end, 1), timeZone).getTime() - 1,
  );
  return { start, end, startAt, endAt };
}
