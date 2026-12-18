import {Skeleton} from '@/components/ui/skeleton';
import {TableSkeleton} from '@/components/portal/skeleton-handoff';

/** Route-level skeleton shown inside the portal shell while a page's data is fetched. */
export default function PortalLoading(){
 return <div className="page-loading portal-page-skeleton" role="status" aria-label="Loading page"><div className="route-progress"><span/></div><span className="loading-label">Loading…</span><div className="portal-page-skeleton-head"><Skeleton className="h-8 w-56 rounded-xl"/><Skeleton className="h-10 w-32 rounded-full"/></div><div className="portal-page-skeleton-cards">{[0,1,2,3].map(i=><div key={i} className="panel"><Skeleton className="h-3 w-24"/><Skeleton className="h-7 w-16"/><Skeleton className="h-3 w-32"/></div>)}</div><section className="panel"><TableSkeleton/></section></div>;
}
