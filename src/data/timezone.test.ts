import { describe, expect, it } from "vitest";

import {
  addCalendarDays,
  formatDateInTimeZone,
  startOfDateInTimeZone,
} from "@/data/timezone";

describe("timezone helpers", () => {
  it("formats a next-day UTC instant as the prior Los Angeles date", () => {
    const occurredAt = new Date("2026-12-02T06:26:02.944Z");

    expect(formatDateInTimeZone(occurredAt, "America/Los_Angeles")).toBe(
      "12/1/2026",
    );
  });

  it("converts local midnight using the standard-time offset", () => {
    expect(
      startOfDateInTimeZone("2026-12-01", "America/Los_Angeles").toISOString(),
    ).toBe("2026-12-01T08:00:00.000Z");
  });

  it("converts local midnight using the daylight-time offset", () => {
    expect(
      startOfDateInTimeZone("2026-07-01", "America/Los_Angeles").toISOString(),
    ).toBe("2026-07-01T07:00:00.000Z");
  });

  it("adds calendar days without depending on the server timezone", () => {
    expect(addCalendarDays("2026-12-31", 1)).toBe("2027-01-01");
  });
});

// Corrections must use the classroom timezone even when the device is elsewhere.
describe("local visit datetime conversion", () => {
  it("round-trips winter and summer classroom times", async () => {
    const { dateTimeInTimeZone, localDateTimeInTimeZone } = await import("./timezone");
    expect(dateTimeInTimeZone("2026-12-04T09:30", "America/Los_Angeles").toISOString()).toBe("2026-12-04T17:30:00.000Z");
    expect(localDateTimeInTimeZone(dateTimeInTimeZone("2026-07-04T09:30", "America/Los_Angeles"), "America/Los_Angeles")).toBe("2026-07-04T09:30");
  });
  it("rejects nonexistent daylight-saving times", async () => {
    const { dateTimeInTimeZone } = await import("./timezone");
    expect(() => dateTimeInTimeZone("2026-03-08T02:30", "America/Los_Angeles")).toThrow("does not exist");
  });
});

describe("new observation dates", () => {
  it("defaults to the actual instant for today's classroom date, including near UTC midnight", async () => {
    const { observationDateTime } = await import("./timezone");
    const now = new Date("2026-12-07T03:00:00Z");
    expect(observationDateTime("2026-12-06", "America/Los_Angeles", now)).toEqual(now);
  });
  it("resolves a past date in the classroom timezone across DST and month boundaries", async () => {
    const { observationDateTime } = await import("./timezone");
    const now = new Date("2026-12-07T03:00:00Z");
    expect(observationDateTime("2026-07-31", "America/Los_Angeles", now).toISOString()).toBe("2026-07-31T19:00:00.000Z");
    expect(observationDateTime("2026-11-01", "America/Los_Angeles", now).toISOString()).toBe("2026-11-01T20:00:00.000Z");
  });
  it("rejects invalid, missing, and future calendar dates", async () => {
    const { observationDateTime } = await import("./timezone");
    for (const date of ["", "2026-02-30", "2026-13-01", "2026-12-07"]) {
      expect(() => observationDateTime(date, "America/Los_Angeles", new Date("2026-12-07T03:00:00Z"))).toThrow();
    }
  });
});
