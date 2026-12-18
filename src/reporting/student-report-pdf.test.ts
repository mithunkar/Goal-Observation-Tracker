import { describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import { renderStudentReportPdf } from "./student-report-pdf";
import type { StudentReport } from "./student-report";

export const sampleReport: StudentReport = {
  studentName: "Eli Renée García", start: "2026-12-01", end: "2026-12-31",
  dates: Array.from({ length: 18 }, (_, i) => `2026-12-${String(i + 1).padStart(2, "0")}`),
  goals: Array.from({ length: 8 }, (_, i) => ({
    key: `g${i}:1`, version: 1, domain: "Communication",
    objective: i === 0 ? "Eli will follow 1-2 step verbal directions, requests, and safety commands (e.g., come play catch, run over here, try this one, wait, stop)." : ("Eli will communicate with familiar adults and peers using words, short phrases, and gestures to make requests and sustain an interaction. ").repeat(i === 7 ? 9 : 1),
    cells: { "2026-12-01": ["0", "ND (absent)", "ND (session interrupted)", "4"], "2026-12-02": ["3"], "2026-12-18": ["4"] },
  })),
};

describe("parent PDF generation", () => {
  it("paginates long objectives and more than eight dates into landscape Letter pages", async () => {
    const bytes = await renderStudentReportPdf(sampleReport);
    const pdf = await PDFDocument.load(bytes);
    expect(pdf.getPageCount()).toBeGreaterThanOrEqual(6);
    for (const page of pdf.getPages()) expect(page.getSize()).toEqual({ width: 792, height: 612 });
    expect(pdf.getTitle()).toContain(sampleReport.studentName);
  });
  it("renders a readable empty period with active objectives", async () => {
    const bytes = await renderStudentReportPdf({ ...sampleReport, dates: [], goals: sampleReport.goals.slice(0, 1) });
    expect((await PDFDocument.load(bytes)).getPageCount()).toBe(1);
  });
});
