/**
 * Discord app handoff for phones.
 * Discord's universal links exclude /oauth2/authorize, so an https authorize link stays in the mobile browser.
 * The app's own scheme opens the same authorization in the Discord app. This route is not documented by Discord:
 * every caller must keep the https URL as a fallback.
 */
export type DiscordAppPlatform='ios'|'android';
export const DISCORD_APP_WAIT_MS=2500;
export const DISCORD_APP_REFRESH_MS=8*60*1000;
export function discordAppPlatform(userAgent:string,maxTouchPoints=0):DiscordAppPlatform|null{
 if(/Android/i.test(userAgent))return 'android';
 if(/iPhone|iPad|iPod/i.test(userAgent))return 'ios';
 // iPadOS reports a desktop Safari user agent; touch support tells it apart from a Mac.
 if(/Macintosh/i.test(userAgent)&&maxTouchPoints>1)return 'ios';
 return null;
}
/** Accepts only Discord's https authorize URL and returns it with an explicit consent prompt. */
export function discordAuthorizeUrl(candidate:string|null|undefined):URL|null{
 if(!candidate)return null;
 try{
  const url=new URL(candidate);
  if(url.protocol!=='https:'||!/^(?:[a-z0-9-]+\.)?discord\.com$/i.test(url.hostname)||!/^\/(?:api\/(?:v\d+\/)?)?oauth2\/authorize$/.test(url.pathname))return null;
  if(!url.searchParams.get('client_id')||!url.searchParams.get('redirect_uri'))return null;
  url.searchParams.set('prompt','consent');
  return url;
 }catch{return null}
}
export function discordAppUrls(candidate:string|null|undefined,platform:DiscordAppPlatform):{app:string;web:string}|null{
 const url=discordAuthorizeUrl(candidate);if(!url)return null;
 const web=url.toString(),query=url.searchParams.toString();
 if(platform==='android')return {app:`intent://-/oauth2/authorize?${query}#Intent;scheme=discord;package=com.discord;S.browser_fallback_url=${encodeURIComponent(web)};end`,web};
 return {app:`discord://-/oauth2/authorize?${query}`,web};
}
/** Server-side guard: only this project's Supabase Discord authorize endpoint may be resolved. */
export function supabaseDiscordAuthorizeUrl(candidate:unknown,supabaseUrl:string|undefined):URL|null{
 if(typeof candidate!=='string'||candidate.length>4096||!supabaseUrl)return null;
 try{
  const url=new URL(candidate),base=new URL(supabaseUrl);
  if(url.origin!==base.origin||url.pathname!=='/auth/v1/authorize'||url.searchParams.get('provider')!=='discord'||url.username||url.password)return null;
  return url;
 }catch{return null}
}
