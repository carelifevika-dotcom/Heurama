import { BookOpen } from 'lucide-react';
import { findNextLesson } from '../lib/resume';
import { TRACK_LABELS, type Course, type Enrollment } from '../types';
import { Button, EmptyState, ProgressBar, TrackTag } from './ui';

/**
 * Resume learning (Feature 1). Shows the next unfinished lesson of the
 * most recently accessed enrollment, with a progress bar and one
 * "Continue" button deep-linking to `/courses/<slug>?lesson=<n>`
 * (1-based; CourseDetailPage already reads ?lesson=).
 *
 * Returns null while the course list has not loaded, so the card never
 * shows a wrong next lesson. When the learner has not enrolled yet it
 * shows a friendly empty state with a "Browse courses" button.
 */
export function ContinueLearningCard({
  courses,
  enrollments,
  onNavigate,
}: {
  courses: Course[];
  enrollments: Enrollment[];
  onNavigate: (path: string) => void;
}) {
  if (!Array.isArray(courses) || courses.length === 0) return null;

  const next = findNextLesson(courses, enrollments);

  if (!next) {
    if (Array.isArray(enrollments) && enrollments.length > 0) {
      return (
        <section aria-labelledby="continue-learning-heading" className="card p-6">
          <h2
            id="continue-learning-heading"
            className="type-title-large text-on-surface"
          >
            Continue learning
          </h2>
          <p className="type-body-medium mt-2 text-on-surface-variant">
            You have finished every lesson in the courses you enrolled in. Pick another course to keep going.
          </p>
          <Button variant="primary" className="mt-4" onClick={() => onNavigate('/courses')}>
            <BookOpen className="h-4 w-4" aria-hidden="true" />
            Browse courses
          </Button>
        </section>
      );
    }
    return (
      <EmptyState
        title="Pick up where you left off"
        body="You haven't enrolled in a course yet. Browse Healthcare, Business, or Computer Science to start, and your next lesson will show up here."
        action={
          <Button variant="primary" onClick={() => onNavigate('/courses')}>
            <BookOpen className="h-4 w-4" aria-hidden="true" />
            Browse courses
          </Button>
        }
      />
    );
  }

  return (
    <section aria-labelledby="continue-learning-heading" className="card p-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h2
            id="continue-learning-heading"
            className="type-title-large text-on-surface"
          >
            Continue learning
          </h2>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <TrackTag track={next.course.track} label={TRACK_LABELS[next.course.track]} />
            <p className="type-title-medium truncate text-on-surface">
              {next.course.title}
            </p>
          </div>
          <p className="type-body-medium mt-1.5 text-on-surface-variant">
            Next up: Lesson {next.lessonIndex + 1} — {next.lesson.title}
          </p>
          <div className="mt-3 max-w-md">
            <ProgressBar
              value={next.completedCount}
              max={next.totalCount}
              label={`${next.course.title} progress`}
            />
            <p className="type-body-medium mt-1.5 text-on-surface-variant">
              {next.completedCount} of {next.totalCount} lessons done
            </p>
          </div>
        </div>
        <Button
          variant="primary"
          className="shrink-0"
          onClick={() => onNavigate(`/courses/${next.course.slug}?lesson=${next.lessonIndex + 1}`)}
        >
          Continue
        </Button>
      </div>
    </section>
  );
}
