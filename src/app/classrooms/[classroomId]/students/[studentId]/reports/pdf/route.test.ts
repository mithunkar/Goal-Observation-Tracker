import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ identity: vi.fn(), load: vi.fn(), render: vi.fn() }));
vi.mock("@/auth/application-session", () => ({ getCurrentApplicationIdentity: mocks.identity }));
vi.mock("@/reporting/load-student-report", () => ({ loadStudentReport: mocks.load }));
vi.mock("@/reporting/student-report-pdf", () => ({ renderStudentReportPdf: mocks.render }));
import { GET } from "./route";
const params = Promise.resolve({ classroomId: "classroom", studentId: "student" });
beforeEach(() => vi.resetAllMocks());

describe("parent PDF endpoint", () => {
  it("requires an active classroom identity before reading student data", async () => {
    mocks.identity.mockResolvedValue(null);
    const response = await GET(new Request("https://tracker.test/report"), { params });
    expect(response.status).toBe(401);
    expect(response.headers.get("Cache-Control")).toContain("no-store");
    expect(mocks.load).not.toHaveBeenCalled();
  });
  it("rejects unavailable students without generating a PDF", async () => {
    mocks.identity.mockResolvedValue({ workspaceId: "classroom" }); mocks.load.mockResolvedValue(null);
    const response = await GET(new Request("https://tracker.test/report"), { params });
    expect(response.status).toBe(404);
    expect(mocks.render).not.toHaveBeenCalled();
  });
  it("downloads the selected period with private no-store headers and a safe filename", async () => {
    const actor = { workspaceId: "classroom" };
    mocks.identity.mockResolvedValue(actor);
    mocks.load.mockResolvedValue({ student: { displayName: 'Eli "García"' }, period: { start: "2026-12-01", end: "2026-12-31" }, report: { studentName: "Eli" } });
    mocks.render.mockResolvedValue(new Uint8Array([37,80,68,70]));
    const response = await GET(new Request("https://tracker.test/report?start=2026-12-01&end=2026-12-31"), { params });
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("application/pdf");
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(response.headers.get("Content-Disposition")).toMatch(/^attachment; filename="Eli-Garc-a--2026-12-01-2026-12-31.pdf"$/);
    expect(mocks.load).toHaveBeenCalledWith(actor, "student", { start: "2026-12-01", end: "2026-12-31" });
    expect(await response.text()).toBe("%PDF");
  });
});
