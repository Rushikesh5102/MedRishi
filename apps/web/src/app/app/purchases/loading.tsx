import { PageHeaderSkeleton, TableSkeleton } from '@medrishi/ui';

export default function PurchasesLoading() {
  return (
    <div className="space-y-6">
      <PageHeaderSkeleton />
      <TableSkeleton rows={6} cols={6} />
    </div>
  );
}
