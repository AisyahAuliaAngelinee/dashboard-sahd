import 'server-only';
import type {serverClient} from './supabase/server';

type Client=NonNullable<Awaited<ReturnType<typeof serverClient>>>;
/** PostgREST returns at most 1000 rows per request; page through all of them. */
export const REPORT_PAGE_SIZE=1000;

/** Every non-deleted report, newest first, with id as a stable tie-breaker so pages never skip or repeat rows. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function activeReportRows(client:Client,table:'medical_reports'|'fire_reports'|'plastic_reports'|'patient_consents'):Promise<{data:any[];error:unknown}>{
 // eslint-disable-next-line @typescript-eslint/no-explicit-any
 const rows:any[]=[];
 for(let offset=0;;offset+=REPORT_PAGE_SIZE){
  const {data,error}=await client.from(table).select('*').is('deleted_at',null).order('created_at',{ascending:false}).order('id',{ascending:false}).range(offset,offset+REPORT_PAGE_SIZE-1);
  if(error)return {data:[],error};
  rows.push(...(data||[]));
  if(!data||data.length<REPORT_PAGE_SIZE)return {data:rows,error:null};
 }
}
