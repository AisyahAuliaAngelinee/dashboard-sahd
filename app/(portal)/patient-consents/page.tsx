import {LocalizedView} from '@/components/portal/localized-view';
import {requirePortalSession} from '@/lib/portal-server';import PatientConsent from '@/components/portal/patient-consent';
export default async function Page(){await requirePortalSession();return <LocalizedView>{<PatientConsent/>}</LocalizedView>}
