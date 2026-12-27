import type { Course, Enrollment, Lesson } from '../types';

/**
 * Resume learning (Feature 1). Pure function — no storage, no fetching.
 * Picks the most recently accessed enrollment (by lastAccessedAt) that
 * still has an unfinished lesson; the next lesson is the first lesson
 * whose id is not in that enrollment's completedLessonIds.
 * Returns null when there is nothing to resume (no enrollments, course
 * not found, or every enrolled course is fully complete).
 */
export interface ResumeTarget {
  course: Course;
  lesson: Lesson;
  /** 0-based index of the next lesson in course.lessons. */
  lessonIndex: number;
  completedCount: number;
  totalCount: number;
}

function parseTime(value: string | undefined): number {
  if (!value) return 0;
  const t = new Date(value).getTime();
  return Number.isNaN(t) ? 0 : t;
}

export function findNextLesson(
  courses: Course[] | null | undefined,
  enrollments: Enrollment[] | null | undefined,
): ResumeTarget | null {
  if (!Array.isArray(courses) || courses.length === 0) return null;
  if (!Array.isArray(enrollments) || enrollments.length === 0) return null;

  const byId = new Map(courses.map((course) => [course.id, course]));
  const sorted = [...enrollments].sort(
    (a, b) => parseTime(b.lastAccessedAt) - parseTime(a.lastAccessedAt),
  );

  for (const enrollment of sorted) {
    const course = byId.get(enrollment.courseId);
    if (!course || !Array.isArray(course.lessons) || course.lessons.length === 0) continue;
    const completed = new Set(enrollment.completedLessonIds ?? []);
    const lessonIndex = course.lessons.findIndex((lesson) => !completed.has(lesson.id));
    if (lessonIndex === -1) continue;
    return {
      course,
      lesson: course.lessons[lessonIndex],
      lessonIndex,
      completedCount: completed.size,
      totalCount: course.lessons.length,
    };
  }
  return null;
}
