import { PageHeaderSkeleton, SearchResultSkeleton } from '@medrishi/ui';

export default function PublicPortalLoading() {
  return (
    <div className="space-y-6">
      <PageHeaderSkeleton />
      <SearchResultSkeleton cards={6} />
    </div>
  );
}
