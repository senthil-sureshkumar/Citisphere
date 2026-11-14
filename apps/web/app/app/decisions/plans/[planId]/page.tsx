import { PlanDetail } from '../../../../ledger/plan-detail';

export const metadata = { title: 'Workforce plan' };

export default async function PlanPage({ params }: { params: Promise<{ planId: string }> }) {
  const { planId } = await params;
  return <PlanDetail planId={planId} />;
}
