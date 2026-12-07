const datePattern = /^(\d{4})-(\d{2})-(\d{2})$/;

type DateFormatOptions = Omit<Intl.DateTimeFormatOptions, "timeZone">;

export function formatDateInTimeZone(
  date: Date,
  timeZone: string,
  options: DateFormatOptions = {},
) {
  return new Intl.DateTimeFormat("en-US", { ...options, timeZone }).format(date);
}

function partsInTimeZone(date: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-US-u-ca-iso8601", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const values = Object.fromEntries(
    parts.map((part) => [part.type, part.value]),
  );

  return {
    year: Number(values.year),
    month: Number(values.month),
    day: Number(values.day),
    hour: Number(values.hour),
    minute: Number(values.minute),
    second: Number(values.second),
  };
}

/** Converts local midnight in an IANA timezone to its absolute UTC instant. */
export function startOfDateInTimeZone(value: string, timeZone: string) {
  const match = datePattern.exec(value);
  if (!match) throw new Error(`Invalid calendar date: ${value}`);

  const [, yearText, monthText, dayText] = match;
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const target = Date.UTC(year, month - 1, day);
  let candidate = target;

  // Resolve the timezone offset at the target date. Repeating handles an
  // offset transition between the initial UTC guess and local midnight.
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const local = partsInTimeZone(new Date(candidate), timeZone);
    const representedAsUtc = Date.UTC(
      local.year,
      local.month - 1,
      local.day,
      local.hour,
      local.minute,
      local.second,
    );
    const adjustment = target - representedAsUtc;
    candidate += adjustment;
    if (adjustment === 0) break;
  }

  return new Date(candidate);
}

export function addCalendarDays(value: string, days: number) {
  const match = datePattern.exec(value);
  if (!match) throw new Error(`Invalid calendar date: ${value}`);
  const [, yearText, monthText, dayText] = match;
  const date = new Date(
    Date.UTC(Number(yearText), Number(monthText) - 1, Number(dayText) + days),
  );
  return date.toISOString().slice(0, 10);
}

export function localDateTimeInTimeZone(date: Date, timeZone: string) {
  const p = partsInTimeZone(date, timeZone);
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${p.year}-${pad(p.month)}-${pad(p.day)}T${pad(p.hour)}:${pad(p.minute)}`;
}

/** Resolve a datetime-local input in the classroom timezone, independent of device timezone. */
export function dateTimeInTimeZone(value: string, timeZone: string) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) throw new Error("Enter a valid visit date and time.");
  const target = new Date(`${value}:00Z`).getTime();
  let candidate = target;
  for (let i = 0; i < 4; i += 1) {
    const local = partsInTimeZone(new Date(candidate), timeZone);
    const represented = Date.UTC(local.year, local.month - 1, local.day, local.hour, local.minute, local.second);
    candidate += target - represented;
    if (target === represented) break;
  }
  const date = new Date(candidate);
  if (localDateTimeInTimeZone(date, timeZone) !== value) throw new Error("This local time does not exist because of daylight saving time. Choose another time.");
  return date;
}

/** Keep today's actual time; use local noon when only a past calendar date is known. */
export function observationDateTime(value: string, timeZone: string, now = new Date()) {
  const today = localDateTimeInTimeZone(now, timeZone).slice(0, 10);
  if (!datePattern.test(value) || value > today) throw new Error("Choose today or an earlier observation date.");
  const date = dateTimeInTimeZone(`${value}T12:00`, timeZone);
  return value === today ? now : date;
}
