import {PreferencesProvider} from '@/components/portal/preferences';
import '@/app/portal.css';import {PortalProvider} from '@/components/portal/provider';import Shell from '@/components/portal/shell';import {portalBootstrap} from '@/lib/portal-server';
export default async function PortalLayout({children}:{children:React.ReactNode}){const initial=await portalBootstrap();return <PreferencesProvider><PortalProvider initial={initial}><Shell>{children}</Shell></PortalProvider></PreferencesProvider>}
