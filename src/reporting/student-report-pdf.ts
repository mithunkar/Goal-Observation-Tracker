import { readFile } from "node:fs/promises";
import path from "node:path";
import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, rgb, type PDFFont } from "pdf-lib";
import { reportKey, type StudentReport } from "./student-report";

function wrap(text: string, font: PDFFont, size: number, width: number) {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(/\s+/)) {
    const candidate = line ? `${line} ${word}` : word;
    if (font.widthOfTextAtSize(candidate, size) <= width) { line = candidate; continue; }
    if (line) lines.push(line);
    line = "";
    // Split unusually long words too, without dropping Unicode characters.
    for (const char of word) {
      if (line && font.widthOfTextAtSize(line + char, size) > width) { lines.push(line); line = ""; }
      line += char;
    }
  }
  if (line) lines.push(line);
  return lines.length ? lines : [""];
}

export async function renderStudentReportPdf(report: StudentReport) {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const bytes = await readFile(path.join(process.cwd(), "src/assets/fonts/NotoSans.ttf"));
  const font = await pdf.embedFont(bytes, { subset: true });
  pdf.setTitle(`${report.studentName} - Parent progress report`);
  const margin = 32, width = 792, height = 612, tableWidth = width - margin * 2;
  const objectiveWidth = 276, size = 10, lineHeight = 14, bottom = 155;
  const dateChunks: string[][] = [];
  for (let index = 0; index < report.dates.length; index += 8) dateChunks.push(report.dates.slice(index, index + 8));
  if (!dateChunks.length) dateChunks.push([]);
  for (const dates of dateChunks) {
    const cellWidth = (tableWidth - objectiveWidth) / Math.max(1, dates.length);
    let page = pdf.addPage([width, height]);
    let y = 0;
    const text = (value: string, x: number, top: number, fontSize = size) => page.drawText(value, { x, y: top - fontSize, font, size: fontSize, color: rgb(.12, .17, .22) });
    const startPage = () => {
      let top = height - margin;
      for (const line of wrap(`Parent progress report: ${report.studentName}`, font, 16, tableWidth)) { text(line, margin, top, 16); top -= 21; }
      text(`${report.start} to ${report.end}`, margin, top - 2, 10);
      y = top - 28;
      page.drawRectangle({ x: margin, y: y - 27, width: tableWidth, height: 27, color: rgb(.92, .95, .96) });
      text("Objective", margin + 7, y - 6);
      dates.forEach((date, i) => text(date.slice(5).replace("-", "/"), margin + objectiveWidth + i * cellWidth + 6, y - 6));
      y -= 27;
      let keyY = bottom - 14;
      for (const item of reportKey) for (const line of wrap(item, font, 8, tableWidth)) { text(line, margin, keyY, 8); keyY -= 11; }
      text("Multiple scores on one day are shown in recorded order.", margin, keyY - 4, 8);
    };
    startPage();
    if (!report.goals.length) text("No goals or observations are available for this period.", margin + 7, y - 12);
    for (const goal of report.goals) {
      const objective = wrap(`${goal.domain} (v${goal.version})\n${goal.objective}`, font, size, objectiveWidth - 16);
      const cells = dates.map((date) => wrap(goal.cells[date]?.join(", ") || "-", font, size, cellWidth - 12));
      let offset = 0;
      const total = Math.max(objective.length, ...cells.map((lines) => lines.length));
      while (offset < total) {
        if (y - bottom < lineHeight + 16) { page = pdf.addPage([width, height]); startPage(); }
        const capacity = Math.max(1, Math.floor((y - bottom - 16) / lineHeight));
        const count = Math.min(capacity, total - offset);
        const rowHeight = count * lineHeight + 16;
        page.drawRectangle({ x: margin, y: y - rowHeight, width: tableWidth, height: rowHeight, borderColor: rgb(.65, .7, .74), borderWidth: .5 });
        objective.slice(offset, offset + count).forEach((line, i) => text(line, margin + 7, y - 7 - i * lineHeight));
        if (offset > 0 && offset >= objective.length) text("Objective continued", margin + 7, y - 7);
        dates.forEach((date, index) => {
          const x = margin + objectiveWidth + index * cellWidth;
          page.drawLine({ start: { x, y }, end: { x, y: y - rowHeight }, thickness: .5, color: rgb(.65, .7, .74) });
          cells[index].slice(offset, offset + count).forEach((line, i) => text(line, x + 6, y - 7 - i * lineHeight));
        });
        y -= rowHeight;
        offset += count;
      }
    }
  }
  const pages = pdf.getPages();
  pages.forEach((page, index) => page.drawText(`Page ${index + 1} of ${pages.length}`, { x: width - 100, y: 20, size: 8, font }));
  return pdf.save();
}
