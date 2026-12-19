import FireReports from '@/components/portal/fire-reports';
import {requirePortalSession} from '@/lib/portal-server';
export default async function Page(){await requirePortalSession();return <FireReports/>}
