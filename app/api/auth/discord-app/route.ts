import {validOrigin} from '@/lib/supabase/server';
import {discordAuthorizeUrl,supabaseDiscordAuthorizeUrl} from '@/lib/discord-app-login';
const noStore={'Cache-Control':'no-store'};
/** Resolves this project's Supabase authorize URL to Discord's authorize URL so phones can open the Discord app. */
export async function POST(request:Request){
 if(!validOrigin(request))return Response.json({error:'Invalid origin.'},{status:403,headers:noStore});
 const body=await request.json().catch(()=>null);
 const authorize=supabaseDiscordAuthorizeUrl(body?.url,process.env.NEXT_PUBLIC_SUPABASE_URL);
 if(!authorize)return Response.json({error:'Invalid sign-in request.'},{status:400,headers:noStore});
 try{
  const upstream=await fetch(authorize,{redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(8000)});
  const discord=discordAuthorizeUrl(upstream.headers.get('location'));
  if(!discord)return Response.json({error:'Discord sign-in is unavailable.'},{status:502,headers:noStore});
  return Response.json({url:discord.toString()},{headers:noStore});
 }catch{return Response.json({error:'Discord sign-in is unavailable.'},{status:502,headers:noStore})}
}
