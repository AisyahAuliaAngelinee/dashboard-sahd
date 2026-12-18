'use client';
import {useEffect,useRef,useState} from 'react';
import {loadReportView} from '@/lib/report-view';
import {fireReportPdf,medicalReportPdf,plasticReportPdf} from '@/lib/report-pdf';
/** A4 at 96 CSS px per inch: the same page size the PDF export uses, shown at its actual web size. */
const PAGE_WIDTH=794;
/** Renders the exported PDF itself, page by page, so the tab shows exactly what the PDF file contains. */
export default function ReportPdfView(){
 const pagesRef=useRef<HTMLDivElement>(null);const [state,setState]=useState<'loading'|'ready'|'missing'|'error'>('loading');
 useEffect(()=>{
  let cancelled=false;
  (async()=>{
   const payload=loadReportView(localStorage,new URLSearchParams(window.location.search).get('id'));
   if(!payload){setState('missing');return}
   document.title=payload.title||'SAHD Report';
   try{
    const blob=payload.kind==='medical'?await medicalReportPdf(payload.content):payload.kind==='fire'?await fireReportPdf(payload.content):await plasticReportPdf(payload.content);
    const {getDocument,GlobalWorkerOptions}=await import('pdfjs-dist');
    GlobalWorkerOptions.workerSrc=new URL('pdfjs-dist/build/pdf.worker.min.mjs',import.meta.url).toString();
    const pdf=await getDocument({data:new Uint8Array(await blob.arrayBuffer()),enableXfa:false,useWasm:false}).promise;
    const host=pagesRef.current;if(cancelled||!host)return;host.replaceChildren();
    const ratio=Math.min(3,Math.max(2,window.devicePixelRatio||1));
    for(let index=1;index<=pdf.numPages;index++){
     const page=await pdf.getPage(index);if(cancelled)return;
     const base=page.getViewport({scale:1}),viewport=page.getViewport({scale:PAGE_WIDTH/base.width*ratio});
     const canvas=document.createElement('canvas');canvas.width=Math.floor(viewport.width);canvas.height=Math.floor(viewport.height);
     canvas.className='report-view-page';canvas.style.width=`${PAGE_WIDTH}px`;canvas.style.height=`${Math.round(viewport.height/ratio)}px`;
     canvas.setAttribute('role','img');canvas.setAttribute('aria-label',`Page ${index} of ${pdf.numPages}`);
     host.append(canvas);
     await page.render({canvas,canvasContext:canvas.getContext('2d')!,viewport}).promise;
    }
    if(!cancelled)setState('ready');
   }catch{if(!cancelled)setState('error')}
  })();
  return()=>{cancelled=true};
 },[]);
 return <main className="report-view">
  {state==='missing'&&<p className="report-view-status">Report tidak ditemukan atau sudah kedaluwarsa. Buka kembali dari halaman report.</p>}
  {state==='error'&&<p className="report-view-status">Report gagal ditampilkan. Silakan coba lagi.</p>}
  {state==='loading'&&<p className="report-view-status" role="status">Menyiapkan report…</p>}
  <div ref={pagesRef} className="report-view-pages"/>
 </main>;
}
