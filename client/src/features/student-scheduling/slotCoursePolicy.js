export function isBachelorProjectCourse(course) {
  if (!course) return false;

  const code = String(course.courseCode ?? "")
    .trim()
    .toUpperCase();

  const name = String(course.name ?? "")
    .trim()
    .toLowerCase();

  const type = String(course.courseType ?? "")
    .trim()
    .toUpperCase()
    .replace(/[\s_-]+/g, "");

  return (
    code === "BACH001" ||
    name === "bachelor project" ||
    type === "BACHELORPROJECT"
  );
}