import { LocalizedView } from '@/components/portal/localized-view';
import {requirePortalSession} from '@/lib/portal-server';
import { CASE_ASSISTANT_ENABLED } from '@/lib/feature-flags';
import CaseAssistant from '@/components/portal/case-assistant';
export default async function Page() {
  await requirePortalSession();
  return <LocalizedView>{CASE_ASSISTANT_ENABLED ? <CaseAssistant /> : <section><h1>Case Assistant</h1><p>Case Assistant is temporarily unavailable.</p></section>}</LocalizedView>;
}
