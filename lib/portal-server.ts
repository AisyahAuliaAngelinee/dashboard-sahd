import {canSeeReportPerformance,type PerformanceReports} from './report-performance';
import {reportPersonnelIds,reportMemberIds} from './report-involvement';
import {civilianConsultationStatus} from './civilian-consultation';
import type {User} from '@supabase/supabase-js';
import 'server-only';import {cache} from 'react';import {cookies} from 'next/headers';import {redirect} from 'next/navigation';import {demoAllowed,serverClient} from './supabase/server';
import {demoProfile,demoMembers,demoNotices,demoAppointments,type Profile,type Notice,type Appointment,type Surgery} from './portal-data';
export type Bootstrap={mode:'demo'|'live';profile:Profile;members:Profile[];notices:Notice[];appointments:Appointment[];surgeries:Surgery[];bigFires:Surgery[];performance?:PerformanceReports;announcements:{id:string;title:string;subtitle:string;body:string;publishedAt:string}[];error:string|null};
type PortalClient=NonNullable<Awaited<ReturnType<typeof serverClient>>>;
/** Signed-in active member, or null for the local demo; otherwise redirects. Runs once per request. */
const portalSession=cache(async function portalSession():Promise<{client:PortalClient;user:User}|null>{
 const client=await serverClient();const user=client?(await client.auth.getUser()).data.user:null;
 if(!user){if(demoAllowed()&&(await cookies()).get('sahd-demo')?.value==='active')return null;redirect('/login')}
 const active=await client!.rpc('is_active_member');if(!active.error&&active.data===false)redirect('/login?error=membership_removed');
 return {client:client!,user};
});
/**
 * Auth gate for pages that load their own data. Same redirects as portalBootstrap without its
 * report, member, avatar and announcement queries: on client navigation only the page re-renders,
 * so calling portalBootstrap there reloaded the whole portal just to check the session.
 */
export async function requirePortalSession(){await portalSession()}
export const portalBootstrap=cache(async function portalBootstrap():Promise<Bootstrap>{
 const session=await portalSession();
 if(!session)return {mode:'demo',profile:demoProfile,members:demoMembers,notices:demoNotices,appointments:demoAppointments,surgeries:[],bigFires:[],announcements:[{id:'briefing',title:'Briefing tim medis — Jumat, 9 Oktober',subtitle:'Informasi jadwal dan koordinasi terbaru untuk seluruh anggota SAHD.',body:'Briefing tim dijadwalkan pada Jumat pukul 20.00 WIB. Pembahasan meliputi koordinasi pelayanan, penyusunan laporan, serta jadwal consultation.',publishedAt:'2026-10-08T06:30:00Z'}],error:null};
 const {client,user}=session;
 const results=await Promise.all([client!.from('profiles').select('*').eq('id',user.id).single(),client!.from('member_directory').select('*').order('display_name'),client!.from('notifications').select('*').eq('recipient_id',user.id).order('created_at',{ascending:false}).limit(50),appointmentRows(client!),reportRows(client!,'medical_reports'),reportRows(client!,'fire_reports'),client!.from('announcements').select('*').eq('status','published').is('deleted_at',null).order('created_at',{ascending:false})]);
 const [own,memberRows,notifications,consultations,medicalReports,fireReports,announcements]=results;const mapProfile=(p:Record<string,unknown>):Profile=>({id:String(p.id),name:String(p.display_name||'Member'),badgeNumber:String(p.badge_number||''),role:String(p.role||'SAHD'),accessRole:(p.access_role|| (p.role==='Admin'?'Admin':'Member')) as Profile['accessRole'],division:String(p.division||'Belum ditetapkan'),position:String(p.job_title||''),teams:Array.isArray(p.teams)?p.teams.map(String):[],providers:Array.isArray(p.providers)?p.providers.map(String):[],avatar:String(p.avatar_url||''),tutorialCompleted:p.tutorial_completed_at!==null,notifications:p.notifications_enabled!==false});
 const base={id:user.id,display_name:own.data?.display_name||user.user_metadata?.display_name||'Member',role:'Member',division:null,providers:user.identities?.map(i=>i.provider==='email'?'Register':i.provider==='google'?'Google':'Discord')||[]};
 if(own.data?.is_active===false)redirect('/login?error=membership_removed');const profile=mapProfile(own.data||base);profile.providers=base.providers;const providerAvatar=user.user_metadata?.avatar_url||user.user_metadata?.picture;if(typeof providerAvatar==='string'&&providerAvatar.startsWith('https://'))profile.avatar=providerAvatar;
 const discordIdentity=user.identities?.find(identity=>identity.provider==='discord');
 if(user.app_metadata?.provider==='discord'||user.identities?.length===1&&discordIdentity){
  const discordData={...user.user_metadata,...discordIdentity?.identity_data};
  const discordName=[discordData.global_name,discordData.full_name,discordData.name,discordData.preferred_username,discordData.user_name].find(value=>typeof value==='string'&&value.trim());
  if(typeof discordName==='string')profile.accountName=discordName.trim();
 }
 const members=(memberRows.data||[]).map(mapProfile);
 // One storage request signs every avatar (it used to be one request per member).
 const avatarTargets=([[profile,own.data?.avatar_path],...members.map((m,i)=>[m,memberRows.data?.[i]?.avatar_path])] as [Profile,unknown][]).filter((t):t is [Profile,string]=>typeof t[1]==='string'&&t[1].length>0);
 if(avatarTargets.length){const {data}=await client.storage.from('avatars').createSignedUrls([...new Set(avatarTargets.map(([,path])=>path))],3600);const urls=new Map((data||[]).flatMap(d=>d.path&&d.signedUrl?[[d.path,d.signedUrl] as const]:[]));for(const [target,path] of avatarTargets)target.avatar=urls.get(path)||target.avatar}
 const surgeries=(medicalReports.data||[]).map(r=>({id:String(r.id),createdBy:String(r.created_by),doctorId:typeof r.doctor_id==='string'?r.doctor_id:undefined,doctorName:(r.report_fields as Record<string,string>|null)?.['Head Operation (Surgeon)'],participantIds:reportMemberIds(r.assistant_ids),assistantNames:r.assistant_ids==null?String((r.report_fields as Record<string,unknown>|null)?.['Assistant Operation']||'').split('\n').filter(Boolean):[],category:r.category,performedAt:String(r.created_at),status:'completed',final:true} as Surgery));
 const fireRows=(fireReports.data||[]).map(r=>({id:String(r.id),createdBy:String(r.created_by),participantIds:[...(typeof r.commander_id==='string'?[r.commander_id]:[]),...reportPersonnelIds(r.personnel)],category:'minor',performedAt:String(r.created_at),status:'completed',final:r.status==='resolved'} as Surgery));
 const plastic=canSeeReportPerformance(profile.position)?await reportRows(client!,'plastic_reports'):null;
 const performance:PerformanceReports|undefined=plastic?{
  surgery:surgeries,
  bigFire:fireRows,
  others:plastic.data.map(r=>({id:String(r.id),createdBy:String(r.created_by),category:'minor',performedAt:String(r.created_at),status:'completed',final:true})),
 }:undefined;
 return {mode:'live',performance,profile,members,notices:(notifications.data||[]).map(n=>({id:n.id,title:n.title,body:n.body||'',type:n.is_mentioned?'mention':n.type,href:n.target_path,read:!!n.read_at,at:new Date(n.created_at).toLocaleString('id-ID',{timeZone:'Asia/Jakarta'})} as Notice)),appointments:(consultations.data||[]).map(a=>({id:a.id,name:a.name,complaint:a.complaint,doctor:a.specialty,date:a.appointment_date,createdAt:a.created_at,status:civilianConsultationStatus(a)})),surgeries,bigFires:fireRows.filter(r=>r.final),announcements:(announcements.data||[]).map(a=>({id:a.id,title:a.title,subtitle:a.subtitle||'',body:a.body_text||'',publishedAt:a.published_at})),error:(plastic?.error||results.some(r=>r.error))?'Sebagian data belum dapat dimuat. Periksa koneksi dan migration database; data contoh tidak digunakan sebagai pengganti.':null};
});

async function reportRows(client:NonNullable<Awaited<ReturnType<typeof serverClient>>>,table:'medical_reports'|'fire_reports'|'plastic_reports'){const rows:Record<string,unknown>[]=[];for(let offset=0;;offset+=1000){const result=await client.from(table).select(table==='medical_reports'?'id,created_by,category,created_at,doctor_id:draft->>doctorId,assistant_ids:draft->assistantIds,report_fields:draft->fields':table==='plastic_reports'?'id,created_by,created_at':'id,created_by,status,created_at,commander_id:draft->>commanderId,personnel:draft->personnel').is('deleted_at',null).order('id').range(offset,offset+999).overrideTypes<Record<string,unknown>[],{merge:false}>();if(result.error)return {data:rows,error:result.error};rows.push(...result.data);if(result.data.length<1000)return {data:rows,error:null}}}

async function appointmentRows(client:NonNullable<Awaited<ReturnType<typeof serverClient>>>){
 const query=()=>client.from('civilian_consultations').select('id,name,specialty,appointment_date,appointment_time,complaint,created_at,completed_at').order('created_at',{ascending:false}).order('id');
 const rows:NonNullable<Awaited<ReturnType<typeof query>>['data']>=[];
 for(let offset=0;;offset+=1000){
  const {data,error}=await query().range(offset,offset+999);
  if(error)return {data:rows,error};
  rows.push(...data);
  if(data.length<1000)return {data:rows,error:null};
 }
}
