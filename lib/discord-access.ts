import 'server-only';
import {serviceClient} from './supabase/service';
import {cookies} from 'next/headers';
import type {User} from '@supabase/supabase-js';
import {checkDiscordMembership,type DiscordAccess} from './discord-membership';
import {createDiscordTicket,validDiscordTicket,DISCORD_TICKET_TTL} from './discord-ticket';
const cookieName='sahd-discord-membership';
const context=(user:Pick<User,'id'>)=>({userId:user.id,guildId:process.env.DISCORD_GUILD_ID||'',patientRoleId:process.env.DISCORD_PATIENT_ROLE_ID||''});
export async function hasDiscordAccess(user:Pick<User,'id'>){return validDiscordTicket((await cookies()).get(cookieName)?.value,context(user),process.env.DISCORD_VERIFICATION_SECRET)}
export async function verifyDiscordLogin(user:User,providerToken:string|undefined,sessionId:string|undefined):Promise<DiscordAccess>{
 if(!process.env.DISCORD_VERIFICATION_SECRET||process.env.DISCORD_VERIFICATION_SECRET.length<32)return {allowed:false,reason:'discord_verification_unavailable'};
 const identity=user.identities?.find(identity=>identity.provider==='discord');
 // Use provider identity data, never editable user_metadata or a client-supplied ID.
 const id=identity?.identity_data?.provider_id||identity?.identity_data?.sub||identity?.id;
 const result=await checkDiscordMembership(typeof id==='string'?id:undefined,{...context(user),providerToken});
 if(result.allowed){
  const service=serviceClient();
  if(!service||!sessionId)return {allowed:false,reason:'discord_verification_unavailable'};
  const {data,error}=await service.rpc('register_verified_discord_session',{verified_user:user.id,verified_session:sessionId,verified_roles:result.roleIds});
  if(error||data!==true){(await cookies()).delete(cookieName);return {allowed:false,reason:error?.message==='Conflicting Discord divisions'?'discord_assignment_conflict':'discord_verification_unavailable'}}
  (await cookies()).set(cookieName,createDiscordTicket(context(user),process.env.DISCORD_VERIFICATION_SECRET),{httpOnly:true,secure:process.env.NODE_ENV==='production',sameSite:'lax',path:'/',maxAge:DISCORD_TICKET_TTL});
 }else (await cookies()).delete(cookieName);
 return result;
}
