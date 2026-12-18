'use client';

import {useState, type ReactNode} from 'react';
import {Maximize2} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {Dialog, DialogContent, DialogTitle, DialogDescription, DialogTrigger} from '@/components/ui/dialog';
import {useOptionalPreferences} from './preferences';

/** Keep document geometry identical on phones and desktops, including in fullscreen. */
export default function ReportPreview({children, width=960, actions, fullscreen=true}:{children:ReactNode; width?:number; actions?:ReactNode; fullscreen?:boolean}) {
 const [open,setOpen]=useState(false);
 const id=useOptionalPreferences()?.language==='id';
 const document=<div className="report-preview-scroll" tabIndex={0} role="region" aria-label={id?'Dokumen report, geser untuk melihat':'Report document, scroll to view'}><div className="report-preview-document" style={{width}}>{children}</div></div>;
 if(!fullscreen)return <div className="report-preview-frame">{actions&&<div className="report-preview-controls">{actions}</div>}{document}</div>;
 return <div className="report-preview-frame">
  <Dialog open={open} onOpenChange={setOpen}>
   <div className="report-preview-controls">{actions}<DialogTrigger asChild><Button type="button" variant="outline"><Maximize2 size={16}/>{id?'Layar penuh':'Fullscreen preview'}</Button></DialogTrigger></div>
   {document}
   <DialogContent className="portal report-fullscreen-preview" style={{position:"fixed",inset:0,transform:"none",translate:"none",animation:"none",width:"100%",maxWidth:"none",height:"100dvh",maxHeight:"none"}}>
    <div className="report-fullscreen-heading"><DialogTitle>{id?'Preview report':'Report preview'}</DialogTitle><DialogDescription>{id?'Geser untuk melihat seluruh dokumen.':'Scroll to view the entire document.'}</DialogDescription></div>
    {open&&document}
   </DialogContent>
  </Dialog>
 </div>;
}
