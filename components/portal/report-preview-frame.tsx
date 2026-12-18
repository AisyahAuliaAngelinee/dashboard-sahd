'use client';
import {type ReactNode} from 'react';
import {ExternalLink} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {usePreferences} from './preferences';
import ReportPreview from './report-preview';
import {saveReportView,type ReportViewPayload} from '@/lib/report-view';
type View=()=>Omit<ReportViewPayload,'createdAt'>;
/** "Open in new tab": shows the report alone, rendered from its PDF. Can be placed anywhere (heading, toolbar). */
export function OpenInNewTab({title,view,variant='outline',size='default',className}:{title:string;view:View;variant?:'outline'|'ghost';size?:'default'|'sm';className?:string}){
 const {t}=usePreferences();
 function open(){
  // Opened synchronously from the tap, so mobile browsers do not block the new tab.
  let url:string|null=null;try{url=saveReportView(localStorage,view(),crypto.randomUUID())}catch{url=null}
  if(!url){window.dispatchEvent(new Event('sahd-draft-storage-error'));return}
  window.open(url,'_blank');
 }
 return <Button type="button" variant={variant} size={size} className={className} onClick={open} aria-label={`${t('Open in new tab')}: ${title}`}><ExternalLink size={16}/>{t('Open in new tab')}</Button>;
}
/**
 * Report preview (fixed web width, horizontal scroll on phones, fullscreen) plus "Open in new tab".
 * fullscreen=false leaves out the Fullscreen preview button; newTab=false leaves out Open in new tab
 * (use <OpenInNewTab/> elsewhere instead).
 */
export default function ReportPreviewFrame({title,view,children,fullscreen=true,newTab=true}:{title:string;view:View;children:ReactNode;fullscreen?:boolean;newTab?:boolean}){
 return <ReportPreview fullscreen={fullscreen} actions={newTab?<OpenInNewTab title={title} view={view}/>:undefined}>{children}</ReportPreview>;
}
