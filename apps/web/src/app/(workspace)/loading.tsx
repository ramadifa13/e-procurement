import { Skeleton } from '@/components/ui/skeleton';

export default function WorkspaceLoading() {
  return <div className="w-full space-y-5" role="status" aria-label="Loading workspace page">
    <div className="space-y-3"><Skeleton className="h-3 w-28" /><Skeleton className="h-9 w-64 max-w-full" /><Skeleton className="h-4 w-96 max-w-full" /></div>
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3"><Skeleton className="h-36" /><Skeleton className="h-36" /><Skeleton className="h-36" /></div>
    <Skeleton className="h-72" />
    <span className="sr-only">Loading page content</span>
  </div>;
}
