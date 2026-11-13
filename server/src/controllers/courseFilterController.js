
import { Course } from "../models/Course.js";

export async function getCourseFilterOptions(req, res, next) {
  try {
    const courses = await Course.find(
      {},
      {
        _id: 0,
        courseCode: 1,
        name: 1,
      }
    )
      .sort({ courseCode: 1 })
      .lean();

    const data = courses
      .filter((course) => course.courseCode)
      .map((course) => ({
        value: course.courseCode,
        label: `${course.courseCode} — ${course.name ?? ""}`.trim(),
      }));

    return res.json({ data });
  } catch (error) {
    next(error);
  }
}
