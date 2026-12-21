import { PageHeaderSkeleton, TableSkeleton } from '@medrishi/ui';

export default function InventoryLoading() {
  return (
    <div className="space-y-6">
      <PageHeaderSkeleton />
      <TableSkeleton rows={8} cols={6} />
    </div>
  );
}
