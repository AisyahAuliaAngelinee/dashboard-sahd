import {fireReportText,type FireDraft} from './fire-report';import {fireReportPdf} from './report-pdf';
export async function exportFireReport(draft:FireDraft,kind:'pdf'|'docx'){
 const text=fireReportText(draft);let blob:Blob;
 if(kind==='docx'){const {Document,Packer,Paragraph,TextRun}=await import('docx');blob=await Packer.toBlob(new Document({sections:[{children:text.split('\n').map((line,i)=>line.trim()?new Paragraph({children:[new TextRun({text:line,font:'Arial',size:i===0?26:22,bold:i===0})],spacing:{after:40}}):new Paragraph({text:'',spacing:{line:120,after:0}}))}]}))}
 else blob=await fireReportPdf(text);
 const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=`SAHD-Big-Fire-${draft.location.replace(/[^\p{L}\p{N}-]/gu,'-').slice(0,60)||'draft'}.${kind}`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)
}
