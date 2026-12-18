import {renderReportTemplate,validReportTemplate} from './medical-report';
import {validFireAttachments,type FireAttachment} from './fire-attachments';
export type PlasticDraft={template?:string;name:string;dob:string;phone:string;sex:string;bloodType:string;job:string;bp:string;hr:string;rr:string;temperature:string;spo2:string;gcs:string;condition:string;reasons:string;note:string;author:string;paymentStatus?:'paid'|'unpaid';attachments?:FireAttachment[]};
export const plasticFields=[['name','Name'],['dob','Date of Birth'],['phone','Phone Number'],['sex','Sex'],['bloodType','Blood Type'],['job','Jobs'],['bp','Blood Pressure (mmHg)'],['hr','Heart Rate (bpm)'],['rr','Respiratory Rate (x/min)'],['temperature','Temperature (°C)'],['spo2','SpO₂ (%)'],['gcs','GCS'],['condition','Condition & Allergy Confirmation'],['reasons','Reasons'],['note','Note'],['author','Best Regards']] as const;
export function freshPlasticDraft(author=''):PlasticDraft{return {name:'',dob:'',phone:'',sex:'Female',bloodType:'',job:'',bp:'',hr:'',rr:'',temperature:'',spo2:'',gcs:'',condition:'',reasons:'',note:'3 Days insurance',author,paymentStatus:'unpaid',attachments:[]}}
export function validPlasticDraft(d:unknown):d is PlasticDraft{if(!d||typeof d!=='object')return false;const v=d as PlasticDraft;return validReportTemplate(v.template)&&(!v.template||plasticText(v).length<=100000)&&plasticFields.every(([k])=>typeof v[k]==='string'&&v[k].length<=10000)&&!!v.name.trim()&&v.name.length<=100&&!!v.condition.trim()&&!!v.reasons.trim()&&!!v.author.trim()&&(!v.dob||/^\d{2}\/\d{2}\/\d{4}$/.test(v.dob))&&['Female','Male'].includes(v.sex)&&(v.paymentStatus===undefined||['paid','unpaid'].includes(v.paymentStatus))&&(v.attachments===undefined||validFireAttachments(v.attachments))}
export function plasticText(d:PlasticDraft){if(d.template)return renderReportTemplate(d.template,{...d,Title:'Plastic Surgery Report',...Object.fromEntries(plasticFields.map(([key,label])=>[label,d[key]]))});const divider='='.repeat(90);
 // Same layout as the Surgery report: titled sections between dividers, one "Label : value" per form field.
 const unit=(value:string,suffix:string)=>value.trim()?`${value.trim()}${suffix}`:'';
 const block=(title:string,value:string)=>[title,value.trim(),divider];
 return [
  `Report Created by : ${d.author}`,
  divider,
  'PATIENT DATA',
  `Name : ${d.name}`,
  `Date of Birth : ${d.dob}`,
  `Phone Number : ${d.phone}`,
  `Sex : ${d.sex}`,
  `Blood Type : ${d.bloodType}`,
  `Jobs : ${d.job}`,
  divider,
  'VITAL SIGN CONDITION',
  `Blood Pressure : ${unit(d.bp,' mmHg')}`,
  `Heart Rate : ${unit(d.hr,' bpm')}`,
  `Respiratory Rate : ${unit(d.rr,' x/min')}`,
  `Temperature : ${unit(d.temperature,' °C')}`,
  `SpO₂ : ${unit(d.spo2,'%')}`,
  `GCS : ${d.gcs}`,
  divider,
  ...block('CONDITION & ALLERGY CONFIRMATION',d.condition),
  ...block('REASONS',d.reasons),
  ...block('NOTE',d.note),
  'Best regards,',
  d.author,
 ].join('\n');}
