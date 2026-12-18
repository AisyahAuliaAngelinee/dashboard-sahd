import {reportParagraphs} from './report-format';
/** PDF builders shared by report export and the report view tab, so both show the same document. */
export async function medicalReportPdf(html:string):Promise<Blob>{
 const {jsPDF}=await import('jspdf');const pdf=new jsPDF();pdf.setFontSize(10);let y=18,x=18;const newline=()=>{x=18;y+=5;if(y>278){pdf.addPage();y=18}};
 // A blank line is a short gap, not a full line; repeated blank lines count once.
 let blank=false;for(const runs of reportParagraphs(html)){if(!runs.some(run=>run.text.trim())){if(!blank){x=18;y+=2.5;if(y>278){pdf.addPage();y=18}}blank=true;continue}blank=false;for(const run of runs){pdf.setFont('helvetica',run.bold?(run.italic?'bolditalic':'bold'):(run.italic?'italic':'normal'));for(const token of run.text.replace(/SpO₂/g,'SpO2').split(/(\s+)/)){if(token.includes('\n')){newline();continue}let remaining=token;while(remaining){let chunk=remaining;while(pdf.getTextWidth(chunk)>174&&chunk.length>1)chunk=chunk.slice(0,-1);const width=pdf.getTextWidth(chunk);if(x+width>192)newline();pdf.text(chunk,x,y);if(run.underline)pdf.line(x,y+.7,x+width,y+.7);if(run.strike)pdf.line(x,y-1,x+width,y-1);x+=width;remaining=remaining.slice(chunk.length);if(remaining)newline()}}}newline()}
 return pdf.output('blob');
}
export async function fireReportPdf(text:string):Promise<Blob>{
 const {jsPDF}=await import('jspdf');const doc=new jsPDF();doc.setFont('helvetica');doc.setFontSize(11);let y=20;
 let blank=false;for(const line of text.split('\n')){if(!line.trim()){if(!blank)y+=3;blank=true;continue}blank=false;for(const wrapped of doc.splitTextToSize(line,170)){if(y>275){doc.addPage();y=20}doc.text(wrapped,20,y);y+=6}}
 return doc.output('blob');
}
export async function plasticReportPdf(text:string):Promise<Blob>{
 const {jsPDF}=await import('jspdf');const doc=new jsPDF();doc.setFontSize(11);let y=20;
 let blank=false;for(const line of text.split('\n')){if(!line.trim()){if(!blank)y+=3;blank=true;continue}blank=false;for(const wrapped of doc.splitTextToSize(line,170)){if(y>275){doc.addPage();y=20}doc.text(wrapped,20,y);y+=6}}
 return doc.output('blob');
}
