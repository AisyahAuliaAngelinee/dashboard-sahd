export type DiscordAccess = {allowed:true;roleIds:string[]}|{allowed:false;reason:'discord_only'|'discord_not_member'|'discord_patient'|'discord_verification_unavailable'|'discord_assignment_conflict'};
/** SAHD EXE Discord staff roles. A Patient who also holds one of these may log in. Keep in sync with migration 043. */
export const STAFF_ROLE_IDS:readonly string[]=[
 '1329427950201995284', // Admin
 '1374659182992822292', // Advisor
 '1329347865381699602', // Chief
 '1338833357093474328', // Finance
 '1382224741682778163', // Doctor - Resident
 '1382231790978076776', // Medical Service
 '1563870624911196180', // Event Staff
 '1351563773135294474', // Public Relations
 '1339080057322471454', // Paramedic
 '1338831133747707974', // Fire Department
 '1329347443132731422', // Human Resource
 '1382218155774181508', // Deputy
 '1382217768283279381', // Captain
 '1338833106983194636', // Doctor - Attending
 '1329343996425666592', // First Responder
 '1382224822699819048', // Doctor - General Practitioner
 '1329342018048098374', // Trainee
 '1482655729335799929', // Lieutenant
 '1354732065748287578', // Firefighter
 '1374707078286807060', // Medical Student
 '1374658172450766908', // Director
 '1374659075958112276', // Deputy Director
];
export type DiscordMembershipConfig={guildId?:string;patientRoleId?:string;providerToken?:string};
/** OAuth token remains on the server during this check. A failed check never grants access. */
export async function checkDiscordMembership(discordId:string|undefined,config:DiscordMembershipConfig,request:typeof fetch=fetch):Promise<DiscordAccess>{
 const snowflake=(value:string|undefined)=>!!value&&/^\d{17,20}$/.test(value);
 if(!snowflake(config.guildId)||!snowflake(config.patientRoleId)||!config.providerToken)return {allowed:false,reason:'discord_verification_unavailable'};
 if(!snowflake(discordId))return {allowed:false,reason:'discord_only'};
 try{
  const response=await request(`https://discord.com/api/v10/users/@me/guilds/${config.guildId}/member`,{headers:{Authorization:`Bearer ${config.providerToken}`},cache:'no-store',signal:AbortSignal.timeout(5000)});
  if(response.status===404){const error=await response.json().catch(()=>null);return {allowed:false,reason:error?.code===10007||error?.code===10004?'discord_not_member':'discord_verification_unavailable'}}
  if(!response.ok)return {allowed:false,reason:'discord_verification_unavailable'};
  const member=await response.json();
  if(member.user?.id!==discordId||!Array.isArray(member.roles)||!member.roles.every((role:unknown)=>typeof role==='string'))return {allowed:false,reason:'discord_verification_unavailable'};
  if(member.pending===true)return {allowed:false,reason:'discord_not_member'};
  // Patient is denied unless the member also holds a SAHD staff role. Keep in sync with migration 043.
  const patientOnly=member.roles.includes(config.patientRoleId)&&!member.roles.some((role:string)=>STAFF_ROLE_IDS.includes(role));
  return patientOnly?{allowed:false,reason:'discord_patient'}:{allowed:true,roleIds:member.roles};
 }catch{return {allowed:false,reason:'discord_verification_unavailable'}}
}
