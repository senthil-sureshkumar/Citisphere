'use client';

import dynamic from 'next/dynamic';
import { Skeleton } from '../../ui-foundation';

export const workflowLoading = () => <Skeleton lines={6} />;
export const LiveWorkflowPage = dynamic(() => import('./live-workflows').then((module) => module.LiveWorkflowPage), {
  loading: workflowLoading,
});
export const ScenarioPlanningPage = dynamic(
  () => import('../planning/scenario-planning').then((module) => module.ScenarioPlanningPage),
  { loading: workflowLoading },
);
export const WorkforcePlanningPage = dynamic(
  () => import('../planning/workforce-planning').then((module) => module.WorkforcePlanningPage),
  { loading: workflowLoading },
);
