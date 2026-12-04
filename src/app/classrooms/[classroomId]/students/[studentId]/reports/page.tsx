import { redirect } from "next/navigation";
import { classroomPath } from "@/classroom/routes";
export default async function LegacyReport({ params, searchParams }: { params: Promise<{ classroomId: string; studentId: string }>; searchParams: Promise<{ start?: string; end?: string }> }) {
  const [{ classroomId, studentId }, search] = await Promise.all([params, searchParams]);
  const query = new URLSearchParams();
  if (search.start) query.set("start", search.start);
  if (search.end) query.set("end", search.end);
  redirect(`${classroomPath(classroomId, `/students/${studentId}/progress`)}?${query}`);
}
