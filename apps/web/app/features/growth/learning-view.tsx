'use client';

import { GraduationCap } from 'lucide-react';
import {
  AppButton,
  Drawer,
  EmptyState,
  FeedbackSurface,
  FormField,
  Input,
  PageHeader,
  ProgressDisplay,
  StatCard,
  StatusBadge,
} from '../../ui-foundation';
import type { UseGrowthState } from './use-growth';

export function LearningView({ g }: { g: UseGrowthState }) {
  const {
    courses,
    selectedCourse,
    setSelectedCourse,
    progress,
    setProgress,
    message,
    tone,
    pendingId,
    enrollments,
    learningAverage,
    enroll,
    updateCourse,
  } = g;
  return (
    <section className="page-surface employee-growth-page">
      <PageHeader
        eyebrow="Personal development"
        title="Learning"
        description="Continue enrolled learning and discover published courses available to you."
      />
      <FeedbackSurface message={message} tone={tone} />
      <div className="ui-stat-grid employee-growth-stats">
        <StatCard label="Enrolled" value={enrollments.length} note="Your courses" icon={<GraduationCap />} />
        <StatCard
          label="In progress"
          value={enrollments.filter((item) => item.progress > 0 && item.progress < 100).length}
          note="Started courses"
          tone="info"
        />
        <StatCard
          label="Completed"
          value={enrollments.filter((item) => item.progress === 100).length}
          note="Finished courses"
          tone="success"
        />
        <StatCard label="Overall progress" value={`${learningAverage}%`} note="Average enrollment progress" />
      </div>
      <div className="employee-course-grid">
        {courses.map((course) => {
          const enrollment = course.enrollments[0];
          return (
            <article key={course.id}>
              <span>
                <GraduationCap size={19} />
              </span>
              <div>
                <StatusBadge status={enrollment?.status ?? 'AVAILABLE'} />
                <h3>{course.title}</h3>
                <p>{course.description}</p>
                <small>{course.durationMinutes} minutes</small>
                <ProgressDisplay value={enrollment?.progress ?? 0} label="Course progress" />
              </div>
              {enrollment ? (
                <AppButton
                  variant="secondary"
                  onClick={() => {
                    setSelectedCourse(course);
                    setProgress(enrollment.progress);
                  }}
                >
                  View course
                </AppButton>
              ) : (
                <AppButton loading={pendingId === course.id} onClick={() => void enroll(course.id)}>
                  Enroll
                </AppButton>
              )}
            </article>
          );
        })}
        {!courses.length ? (
          <EmptyState title="No published courses" description="Published courses will appear here." />
        ) : null}
      </div>
      <Drawer
        open={Boolean(selectedCourse)}
        title={selectedCourse?.title ?? 'Course'}
        description="Your personal enrollment and completion progress."
        onClose={() => setSelectedCourse(null)}
        footer={
          selectedCourse?.enrollments[0] ? (
            <AppButton loading={pendingId === selectedCourse.enrollments[0].id} onClick={() => void updateCourse()}>
              Save progress
            </AppButton>
          ) : undefined
        }
      >
        {selectedCourse ? (
          <div className="employee-detail-stack">
            <p>{selectedCourse.description}</p>
            <StatusBadge status={selectedCourse.enrollments[0]?.status ?? 'AVAILABLE'} />
            <FormField label="Progress" helper="Record the completed percentage for this enrollment.">
              <Input
                type="range"
                min={0}
                max={100}
                step={5}
                value={progress}
                onChange={(event) => setProgress(Number(event.target.value))}
              />
            </FormField>
            <ProgressDisplay value={progress} label="Selected progress" />
          </div>
        ) : null}
      </Drawer>
    </section>
  );
}
