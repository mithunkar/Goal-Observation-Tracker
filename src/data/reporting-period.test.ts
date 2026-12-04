import { describe, expect, it } from "vitest";

import { reportingPeriodFromSearch } from "@/data/reporting-period";

describe("reportingPeriodFromSearch", () => {
  it("uses complete Los Angeles calendar days for filtering", () => {
    const period = reportingPeriodFromSearch(
      { start: "2026-12-01", end: "2026-12-01" },
      "America/Los_Angeles",
    );

    expect(period.startAt.toISOString()).toBe("2026-12-01T08:00:00.000Z");
    expect(period.endAt.toISOString()).toBe("2026-12-02T07:59:59.999Z");
  });

  it("accounts for daylight-saving changes within a period", () => {
    const period = reportingPeriodFromSearch(
      { start: "2026-10-31", end: "2026-11-01" },
      "America/Los_Angeles",
    );

    expect(period.startAt.toISOString()).toBe("2026-10-31T07:00:00.000Z");
    expect(period.endAt.toISOString()).toBe("2026-11-02T07:59:59.999Z");
  });
});

describe("invalid reporting dates", () => {
  it("falls back safely for impossible calendar dates", () => {
    const defaults = reportingPeriodFromSearch({}, "UTC");
    const invalid = reportingPeriodFromSearch({ start: "2026-99-99", end: "2026-02-30" }, "UTC");
    expect(invalid.start).toBe(defaults.start);
    expect(invalid.end).toBe(defaults.end);
  });
});
