import { redirect } from "next/navigation";
import { classroomPath } from "@/classroom/routes";
export default async function LegacyAnalytics({ params }: { params: Promise<{ classroomId: string }> }) {
  const { classroomId } = await params;
  redirect(classroomPath(classroomId));
}
