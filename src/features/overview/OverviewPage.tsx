import { PageHeader, useOverview } from '@/components/layout';
import { formatCount } from '@/lib/format';
import { CleanupSection } from './components/CleanupSection';
import { StorageCard } from './components/StorageCard';

export function OverviewPage() {
  const { data: overview } = useOverview();
  if (!overview) return null;
  return (
    <>
      <PageHeader
        title="Tổng quan"
        description={`${formatCount(overview.fileCount)} file trong ${formatCount(overview.folderCount)} folder`}
      />
      <StorageCard quota={overview.quota} />
      <CleanupSection overview={overview} />
    </>
  );
}
