/** Hands a report from the editor to the report view tab through this browser's own storage. Nothing is sent to the server. */
export type ReportViewKind='medical'|'fire'|'plastic';
export type ReportViewPayload={kind:ReportViewKind;title:string;content:string;createdAt:number};
type Store=Pick<Storage,'getItem'|'setItem'|'removeItem'|'key'|'length'>;
export const REPORT_VIEW_PREFIX='sahd-report-view:';
export const REPORT_VIEW_TTL_MS=24*60*60*1000;
const MAX_CONTENT=500_000;
export function validReportView(value:unknown):value is ReportViewPayload{
 const v=value as ReportViewPayload;
 return !!v&&typeof v==='object'&&['medical','fire','plastic'].includes(v.kind)&&typeof v.title==='string'&&typeof v.content==='string'&&v.content.length<=MAX_CONTENT&&typeof v.createdAt==='number';
}
/** Removes views older than the TTL, so report contents do not linger in the browser. */
export function pruneReportViews(store:Store,now=Date.now()){
 const keys:string[]=[];for(let i=0;i<store.length;i++){const key=store.key(i);if(key?.startsWith(REPORT_VIEW_PREFIX))keys.push(key)}
 for(const key of keys){try{const value=JSON.parse(store.getItem(key)||'null');if(!validReportView(value)||now-value.createdAt>REPORT_VIEW_TTL_MS)store.removeItem(key)}catch{store.removeItem(key)}}
}
export function saveReportView(store:Store,payload:Omit<ReportViewPayload,'createdAt'>,id:string,now=Date.now()):string|null{
 const value={...payload,title:payload.title.slice(0,200),createdAt:now};if(!validReportView(value)||!/^[a-z0-9-]{8,64}$/i.test(id))return null;
 pruneReportViews(store,now);store.setItem(REPORT_VIEW_PREFIX+id,JSON.stringify(value));return `/report-view?id=${encodeURIComponent(id)}`;
}
export function loadReportView(store:Store,id:string|null,now=Date.now()):ReportViewPayload|null{
 if(!id||!/^[a-z0-9-]{8,64}$/i.test(id))return null;
 try{const value=JSON.parse(store.getItem(REPORT_VIEW_PREFIX+id)||'null');return validReportView(value)&&now-value.createdAt<=REPORT_VIEW_TTL_MS?value:null}catch{return null}
}
/** Removes every handed-off report, e.g. at logout, so another user of this browser cannot reopen them. */
export function clearReportViews(store:Store){
 const keys:string[]=[];for(let i=0;i<store.length;i++){const key=store.key(i);if(key?.startsWith(REPORT_VIEW_PREFIX))keys.push(key)}
 keys.forEach(key=>store.removeItem(key));
}
