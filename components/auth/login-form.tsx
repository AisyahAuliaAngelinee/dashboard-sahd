'use client';
import {useFeedbackState} from '@/components/runtime/feedback-toast';
import {useEffect,useRef,useState} from 'react';import {DISCORD_APP_REFRESH_MS,DISCORD_APP_WAIT_MS,discordAppPlatform,discordAppUrls,type DiscordAppPlatform} from '@/lib/discord-app-login';import {useRouter} from 'next/navigation';import Link from 'next/link';import {ArrowLeft,ArrowRight,LoaderCircle,LockKeyhole} from 'lucide-react';import DiscordIcon from './discord-icon';
import {Button} from '@/components/ui/button';import {authConfigured,browserClient} from '@/lib/supabase/client';import {loginFeedback} from '@/lib/login-feedback';
export default function LoginForm({allowDemo}:{allowDemo:boolean}){const router=useRouter(),[busy,setBusy]=useState(false),[message,setMessage]=useFeedbackState('', 'notice'),configured=authConfigured();useEffect(()=>{const params=new URLSearchParams(window.location.search);if(params.has('error'))setMessage(loginFeedback(params.get('error')||'callback'))},[]);
 const oauthOptions=()=>({scopes:'guilds.members.read',queryParams:{prompt:'consent'},redirectTo:`${window.location.origin}/auth/callback`});
 // Phones: prepare the Discord address before the tap, so the tap itself opens the Discord app.
 // Each preparation stores a new PKCE verifier cookie, so preparation stops for good once a sign-in has started.
 const appLogin=useRef<{platform:DiscordAppPlatform;urls:{app:string;web:string}|null;started:boolean}|null>(null);
 useEffect(()=>{
  const platform=configured?discordAppPlatform(navigator.userAgent,navigator.maxTouchPoints):null;if(!platform)return;
  const state:{platform:DiscordAppPlatform;urls:{app:string;web:string}|null;started:boolean}={platform,urls:null,started:false};appLogin.current=state;let stopped=false;
  async function prepare(){
   if(stopped||state.started)return;state.urls=null;
   try{const {data,error}=await browserClient().auth.signInWithOAuth({provider:'discord',options:{...oauthOptions(),skipBrowserRedirect:true}});if(error||!data.url||stopped||state.started)return;
    const r=await fetch('/api/auth/discord-app',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({url:data.url})});const body=await r.json().catch(()=>null);
    if(!stopped&&!state.started&&r.ok)state.urls=discordAppUrls(body?.url,state.platform);
   }catch{/* The browser sign-in remains available. */}
  }
  void prepare();const timer=window.setInterval(()=>void prepare(),DISCORD_APP_REFRESH_MS);
  // Returning from the Discord app leaves this tab waiting; re-enable the button without touching the verifier.
  const resume=()=>{if(document.visibilityState==='visible'&&state.started)setBusy(false)};document.addEventListener('visibilitychange',resume);
  return()=>{stopped=true;window.clearInterval(timer);document.removeEventListener('visibilitychange',resume);appLogin.current=null};
 },[configured]);
 function openDiscordApp(platform:DiscordAppPlatform,urls:{app:string;web:string}){
  setBusy(true);setMessage('');
  if(platform==='android'){window.location.href=urls.app;return}
  // iPhone has no store fallback for a custom scheme: open the website if the app did not take over.
  const cancel=()=>{if(document.visibilityState==='hidden'){window.clearTimeout(timer);document.removeEventListener('visibilitychange',cancel);window.removeEventListener('pagehide',cancel)}};
  const timer=window.setTimeout(()=>{document.removeEventListener('visibilitychange',cancel);window.removeEventListener('pagehide',cancel);if(document.visibilityState==='visible')window.location.href=urls.web},DISCORD_APP_WAIT_MS);
  document.addEventListener('visibilitychange',cancel);window.addEventListener('pagehide',cancel);
  window.location.href=urls.app;
 }
 async function oauth(){const prepared=appLogin.current;if(prepared)prepared.started=true;if(prepared?.urls){const urls=prepared.urls;prepared.urls=null;openDiscordApp(prepared.platform,urls);return}
  setBusy(true);setMessage('');try{const {error}=await browserClient().auth.signInWithOAuth({provider:'discord',options:oauthOptions()});if(error)throw Error(loginFeedback(error.code))}catch(e){setMessage(e instanceof Error?e.message:'Unable to start sign-in. Please try again.');setBusy(false)}}
 async function enterDemo(){setBusy(true);setMessage('');try{const r=await fetch('/api/demo',{method:'POST'});if(!r.ok)throw Error('The development workspace is unavailable.');router.push('/dashboard');router.refresh()}catch(e){setMessage(e instanceof Error?e.message:'Unable to open the development workspace.');setBusy(false)}}
 return <div className="login-form-content"><Link href="/" className="login-back"><ArrowLeft size={15}/>Back to website</Link><span className="login-welcome-icon"><LockKeyhole size={23}/></span><p className="login-eyebrow">YOUR TEAM. YOUR WORKSPACE.</p><h1>Welcome back.</h1><p className="login-intro">Sign in to your SAHD workspace.<br/>Your next story starts here.</p>{!configured&&<p role="status" className="login-feedback">Sign-in is currently unavailable. Please contact an administrator.</p>}<div className="oauth-options"><Button className="discord-login" disabled={busy||!configured} onClick={oauth}><DiscordIcon/><span>{busy?'Connecting to Discord…':'Continue with Discord'}</span>{busy?<LoaderCircle size={18} className="animate-spin"/>:<ArrowRight size={18}/>}</Button></div><p className="login-help">SAHD server members only. The Patient role cannot access the portal.</p><p className="login-help">On phones, sign-in may open the Discord app. If you return to an error, try again from your phone's main browser.</p><Link href="/consultation" className="login-help">Civilian? Open consultation without signing in.</Link>{message&&<p role="status" className="login-feedback">{message}</p>}{allowDemo&&<div className="login-demo"><span>LOCAL DEVELOPMENT</span><Button variant="outline" disabled={busy} onClick={enterDemo}>Open demo workspace<ArrowRight size={15}/></Button><p>Sample data only. This option is never available on Vercel.</p></div>}</div>
}
