import {LocalizedView} from '@/components/portal/localized-view';
import {requirePortalSession} from '@/lib/portal-server';
import MedicalReports from '@/components/portal/medical-reports';
export default async function Page(){await requirePortalSession();return <LocalizedView>{<MedicalReports/>}</LocalizedView>}
