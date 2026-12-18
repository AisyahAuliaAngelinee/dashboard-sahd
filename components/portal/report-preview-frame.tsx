'use client';
import {type ReactNode} from 'react';
import {ExternalLink} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {usePreferences} from './preferences';
import ReportPreview from './report-preview';
import {saveReportView,type ReportViewPayload} from '@/lib/report-view';
/**
 * Report preview (fixed web width, horizontal scroll on phones, fullscreen) plus "Open in new tab",
 * which shows the report alone, rendered from its PDF.
 */
/** fullscreen=false leaves out the Fullscreen preview button. */
export default function ReportPreviewFrame({title,view,children,fullscreen=true}:{title:string;view:()=>Omit<ReportViewPayload,'createdAt'>;children:ReactNode;fullscreen?:boolean}){
 const {t}=usePreferences();
 function open(){
  // Opened synchronously from the tap, so mobile browsers do not block the new tab.
  let url:string|null=null;try{url=saveReportView(localStorage,view(),crypto.randomUUID())}catch{url=null}
  if(!url){window.dispatchEvent(new Event('sahd-draft-storage-error'));return}
  window.open(url,'_blank');
 }
 return <ReportPreview fullscreen={fullscreen} actions={<Button type="button" variant="outline" onClick={open} aria-label={`${t('Open in new tab')}: ${title}`}><ExternalLink size={16}/>{t('Open in new tab')}</Button>}>{children}</ReportPreview>;
}
