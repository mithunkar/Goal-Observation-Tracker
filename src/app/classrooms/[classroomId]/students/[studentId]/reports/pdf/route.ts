import { getCurrentApplicationIdentity } from "@/auth/application-session";
import { loadStudentReport } from "@/reporting/load-student-report";
import { renderStudentReportPdf } from "@/reporting/student-report-pdf";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store", "Content-Type": "application/pdf" };

export async function GET(request: Request, { params }: { params: Promise<{ classroomId: string; studentId: string }> }) {
  const { classroomId, studentId } = await params;
  const actor = await getCurrentApplicationIdentity(classroomId);
  if (!actor) return new Response("Sign in with an active classroom account to download this report.", { status: 401, headers: { "Cache-Control": "private, no-store" } });
  const url = new URL(request.url);
  const data = await loadStudentReport(actor, studentId, { start: url.searchParams.get("start") ?? undefined, end: url.searchParams.get("end") ?? undefined });
  if (!data) return new Response("Student not found.", { status: 404, headers: { "Cache-Control": "private, no-store" } });
  const bytes = await renderStudentReportPdf(data.report);
  const name = data.student.displayName.replace(/[^a-zA-Z0-9_-]+/g, "-").slice(0, 80) || "Student";
  return new Response(Buffer.from(bytes), { headers: { ...headers, "Content-Disposition": `attachment; filename="${name}-${data.period.start}-${data.period.end}.pdf"` } });
}
