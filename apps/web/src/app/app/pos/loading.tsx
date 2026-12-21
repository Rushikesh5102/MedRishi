import { Card, ListSkeleton, PageHeaderSkeleton, SearchResultSkeleton } from '@medrishi/ui';

export default function PosLoading() {
  return (
    <div className="space-y-4">
      <PageHeaderSkeleton />
      <div className="grid gap-4 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <SearchResultSkeleton cards={4} />
        </div>
        <Card className="lg:col-span-7">
          <ListSkeleton rows={6} />
        </Card>
      </div>
    </div>
  );
}
