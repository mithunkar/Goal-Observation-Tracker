import { describe, expect, it } from "vitest";
import { safeReturnTo } from "./routes";

describe("navigation return locations", () => {
  const root = "/classrooms/room/dashboard";
  it("preserves internal group and reporting filters", () => {
    const location = "/classrooms/room/students/eli/progress?start=2026-12-01&end=2026-12-31#visit-1";
    expect(safeReturnTo(location, "room", root)).toBe(location);
    expect(safeReturnTo(`${root}?group=AM`, "room", root)).toBe(`${root}?group=AM`);
  });
  it.each(["https://evil.test", "//evil.test", "javascript:alert(1)", "/classrooms/other/dashboard", "/classrooms/room/../../sign-in", "/classrooms/room/\\evil", "/classrooms/room/\n/dashboard", undefined])("rejects unsafe or missing origin %s", (value) => {
    expect(safeReturnTo(value, "room", root)).toBe(root);
  });
});
