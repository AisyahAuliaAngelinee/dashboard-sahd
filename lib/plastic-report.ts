import {renderReportTemplate,validReportTemplate} from './medical-report';
import {validFireAttachments,type FireAttachment} from './fire-attachments';
export type PlasticPaymentMethod='cash'|'bank';
export type PlasticDraft={template?:string;name:string;dob:string;phone:string;sex:string;bloodType:string;job:string;bp:string;hr:string;rr:string;temperature:string;spo2:string;gcs:string;condition:string;reasons:string;
 /** Free-text note of older reports. New reports keep it empty and use the note points below. */
 note:string;author:string;paymentStatus?:'paid'|'unpaid';attachments?:FireAttachment[];
 /** Whether the patient is a new player (first visit). */
 newPlayer?:boolean;
 /** Insurance length in days, shown as the first note point ("Insurance 2 Days"). */
 insuranceDays?:string;
 /** How a paid report was settled, shown in the payment note point. */
 paymentMethod?:PlasticPaymentMethod;
 /** Extra note points added by the doctor. */
 notes?:string[]};
export const plasticFields=[['name','Name'],['dob','Date of Birth'],['phone','Phone Number'],['sex','Sex'],['bloodType','Blood Type'],['job','Jobs'],['bp','Blood Pressure (mmHg)'],['hr','Heart Rate (bpm)'],['rr','Respiratory Rate (x/min)'],['temperature','Temperature (°C)'],['spo2','SpO₂ (%)'],['gcs','GCS'],['condition','Condition & Allergy Confirmation'],['reasons','Reasons'],['note','Note'],['author','Best Regards']] as const;
export const plasticBloodTypes=['A','B','AB','O'] as const;
export const MAX_PLASTIC_NOTES=20;
export function freshPlasticDraft(author=''):PlasticDraft{return {name:'',dob:'',phone:'',sex:'Female',bloodType:'',job:'',bp:'',hr:'',rr:'',temperature:'',spo2:'',gcs:'',condition:'',reasons:'',note:'',author,paymentStatus:'unpaid',attachments:[],newPlayer:false,insuranceDays:'2',paymentMethod:'cash',notes:[]}}

/** Random vital signs in a healthy adult range, plus a random blood type. */
export function randomPlasticVitals(random:()=>number=Math.random):Pick<PlasticDraft,'bp'|'hr'|'rr'|'temperature'|'spo2'|'gcs'|'bloodType'>{
 const between=(min:number,max:number)=>min+Math.floor(random()*(max-min+1));
 const systolic=between(105,130),diastolic=between(65,Math.min(85,systolic-30));
 return {bp:`${systolic}/${diastolic}`,hr:String(between(62,98)),rr:String(between(14,20)),temperature:(between(361,372)/10).toFixed(1),spo2:String(between(96,100)),gcs:'15',bloodType:plasticBloodTypes[between(0,plasticBloodTypes.length-1)]};
}

/** Note points in output order: insurance, payment, then the extra points. */
/** Payment shown for a plastic report: new players are treated for free. */
export const NEW_CITIZEN_PAYMENT='FREE - New Citizens';
export function plasticPaymentLabel(d:Pick<PlasticDraft,'newPlayer'|'paymentStatus'|'paymentMethod'>){if(d.newPlayer)return NEW_CITIZEN_PAYMENT;return d.paymentStatus==='paid'?`Paid${d.paymentMethod?` (${d.paymentMethod==='bank'?'Bank':'Cash'})`:''}`:'Unpaid'}
/** Payment key for badges, sorting and filters: free | paid | unpaid. */
export function plasticPaymentKey(d:Pick<PlasticDraft,'newPlayer'|'paymentStatus'>){return d.newPlayer?'free':d.paymentStatus||'unpaid'}
export function plasticNotePoints(d:PlasticDraft){
 const points:string[]=[];
 if(d.insuranceDays===undefined){points.push(...d.note.split('\n').map(v=>v.trim()).filter(Boolean))}
 else if(d.insuranceDays.trim())points.push(`Insurance ${d.insuranceDays.trim()} ${d.insuranceDays.trim()==='1'?'Day':'Days'}`);
 points.push(plasticPaymentLabel(d));
 points.push(...(d.notes||[]).map(v=>v.trim()).filter(Boolean));
 return points;
}

export function validPlasticDraft(d:unknown):d is PlasticDraft{if(!d||typeof d!=='object')return false;const v=d as PlasticDraft;return validReportTemplate(v.template)&&(!v.template||plasticText(v).length<=100000)&&plasticFields.every(([k])=>typeof v[k]==='string'&&v[k].length<=10000)&&!!v.name.trim()&&v.name.length<=100&&!!v.condition.trim()&&!!v.reasons.trim()&&!!v.author.trim()&&(!v.dob||/^\d{2}\/\d{2}\/\d{4}$/.test(v.dob))&&['Female','Male'].includes(v.sex)&&(v.paymentStatus===undefined||['paid','unpaid'].includes(v.paymentStatus))&&(v.attachments===undefined||validFireAttachments(v.attachments))
 &&(v.newPlayer===undefined||typeof v.newPlayer==='boolean')
 &&(v.insuranceDays===undefined||(typeof v.insuranceDays==='string'&&/^\d{0,3}$/.test(v.insuranceDays.trim())))
 &&(v.paymentMethod===undefined||['cash','bank'].includes(v.paymentMethod))
 &&(v.notes===undefined||(Array.isArray(v.notes)&&v.notes.length<=MAX_PLASTIC_NOTES&&v.notes.every(n=>typeof n==='string'&&n.length<=500)))}

export function plasticText(d:PlasticDraft){
 const points=plasticNotePoints(d),newPlayer=d.newPlayer?'Yes':'No';
 if(d.template)return renderReportTemplate(d.template,{...d,Title:'Plastic Surgery Report',...Object.fromEntries(plasticFields.map(([key,label])=>[label,d[key]])),Note:points.join('\n'),'New Player':newPlayer});
 const divider='='.repeat(90);
 // Same layout as the Surgery report: titled sections between dividers, one "Label : value" per form field.
 const unit=(value:string,suffix:string)=>value.trim()?`${value.trim()}${suffix}`:'';
 const block=(title:string,value:string)=>[title,value.trim(),divider];
 return [
  `Report Created by : ${d.author}`,
  divider,
  'PATIENT DATA',
  // A new player is marked right after the name.
  `Name : ${d.name}${d.newPlayer?' (NEW)':''}`,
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
  'NOTE',
  ...points.map(point=>`- ${point}`),
  divider,
  'Best regards,',
  d.author,
 ].join('\n');}

/**
 * Opens a saved draft for editing. Older reports only had a free-text note: "3 Days insurance" becomes
 * the insurance point and every other line becomes an extra point, so nothing is lost on save.
 */
export function editablePlasticDraft(saved:PlasticDraft,author=''):PlasticDraft{
 const base={...freshPlasticDraft(author),...saved};
 if(saved.insuranceDays!==undefined)return {...base,notes:saved.notes||[]};
 const lines=(saved.note||'').split('\n').map(v=>v.trim()).filter(Boolean);
 const insurance=lines.map(line=>line.match(/^(?:insurance\s*(\d{1,3})\s*days?|(\d{1,3})\s*days?\s*insurance)$/i)).find(Boolean);
 return {...base,note:'',insuranceDays:insurance?(insurance[1]||insurance[2]):'',notes:lines.filter(line=>!/^(?:insurance\s*\d{1,3}\s*days?|\d{1,3}\s*days?\s*insurance)$/i.test(line)).slice(0,MAX_PLASTIC_NOTES),paymentMethod:saved.paymentMethod||'cash',newPlayer:saved.newPlayer??false};
}
