import {serverClient} from '@/lib/supabase/server';
export async function GET(){
 const c=await serverClient();if(!c||!(await c.auth.getUser()).data.user)return Response.json({error:'Login diperlukan.'},{status:401});
 const {data,error}=await c.from('civilian_consultations').select('id,name,specialty,appointment_date,appointment_time,discord_id,discord_username,complaint,created_at,completed_at,completed_by,history_delete_at,history_deleted_at').order('created_at',{ascending:false});
 return error?Response.json({error:'Konsultasi civilian belum tersedia. Migration 040 diperlukan.'},{status:503}):Response.json({consultations:data},{headers:{'Cache-Control':'no-store'}});
}
export async function POST(){return Response.json({error:'Gunakan formulir civilian di /consultation.'},{status:405,headers:{Allow:'GET'}})}
export async function PATCH(){return Response.json({error:'Konsultasi civilian hanya dapat dibaca. Hubungi civilian melalui Discord.'},{status:405,headers:{Allow:'GET'}})}
