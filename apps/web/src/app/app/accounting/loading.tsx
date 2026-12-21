import { PageHeaderSkeleton, StatCardSkeleton, TableSkeleton } from '@medrishi/ui';

export default function AccountingLoading() {
  return (
    <div className="space-y-6">
      <PageHeaderSkeleton />
      <div className="grid gap-4 sm:grid-cols-4">
        <StatCardSkeleton />
        <StatCardSkeleton />
        <StatCardSkeleton />
        <StatCardSkeleton />
      </div>
      <TableSkeleton rows={6} cols={6} />
    </div>
  );
}
