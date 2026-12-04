export function classroomPath(classroomId: string, path = "/dashboard") {
  const suffix = path.startsWith("/") ? path : `/${path}`;
  return `/classrooms/${classroomId}${suffix}`;
}

/** Only permit local destinations within the current classroom. */
export function safeReturnTo(value: string | undefined | null, classroomId: string, fallback: string) {
  if (!value || value.includes("\\") || /[\u0000-\u0020]/.test(value)) return fallback;
  try {
    const url = new URL(value, "https://tracker.invalid");
    const root = `/classrooms/${classroomId}/`;
    if (!value.startsWith(root) || url.origin !== "https://tracker.invalid" || !url.pathname.startsWith(root)) return fallback;
    return `${url.pathname}${url.search}${url.hash}`;
  } catch { return fallback; }
}
