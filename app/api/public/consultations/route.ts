import {createGuestToken,hashGuestToken,privateConversationHeaders} from '@/lib/consultation-session';
import {createHmac} from 'node:crypto';
import {serviceClient} from '@/lib/supabase/service';
import {validOrigin} from '@/lib/supabase/server';
import {validateCivilianConsultation} from '@/lib/civilian-consultation';
export async function GET(){
 const c=serviceClient();if(!c)return Response.json({error:'Layanan konsultasi belum tersedia.'},{status:503});
 const {data,error}=await c.rpc('available_consultation_specialties');
 return error?Response.json({error:'Layanan konsultasi belum tersedia.'},{status:503}):Response.json({specialties:data},{headers:{'Cache-Control':'no-store'}});
}
export async function POST(request:Request){
 if(!validOrigin(request))return Response.json({error:'Origin tidak valid.'},{status:403});
 // Bound the streamed payload as well as Content-Length before parsing it.
 const reader=request.body?.getReader();if(!reader)return Response.json({error:'Formulir kosong.'},{status:400});
 let raw='',bytes=0;const decoder=new TextDecoder();
 while(true){const {done,value}=await reader.read();if(done)break;bytes+=value.length;if(bytes>24000){await reader.cancel();return Response.json({error:'Formulir terlalu besar.'},{status:413})}raw+=decoder.decode(value,{stream:true})}raw+=decoder.decode();
 let b;try{b=JSON.parse(raw)}catch{return Response.json({error:'Formulir tidak valid.'},{status:400})}
 const validation=validateCivilianConsultation(b);if(validation)return Response.json({error:validation},{status:400});
 if(b.website)return Response.json({error:'Formulir tidak valid.'},{status:400});
 const c=serviceClient();if(!c)return Response.json({error:'Layanan konsultasi belum tersedia.'},{status:503});
 // Vercel supplies this trusted edge header. Local traffic shares a local bucket.
 const ip=process.env.VERCEL?request.headers.get('x-vercel-forwarded-for')?.split(',')[0]?.trim()||'unknown':'local';
 const fingerprint=createHmac('sha256',process.env.SUPABASE_SERVICE_ROLE_KEY!).update(ip).digest('hex');
 const token=createGuestToken();
 const {error}=await c.rpc('create_civilian_conversation',{input:{name:b.name.trim(),specialty:b.specialty,date:b.date,time:b.time,discordUsername:b.discordUsername.trim(),complaint:b.complaint.trim()},request_fingerprint:fingerprint,token_hash:hashGuestToken(token)});
 if(error){const rate=error.message==='Rate limit exceeded';const unavailable=error.message==='Specialty unavailable';return Response.json({error:rate?'Terlalu banyak permintaan. Coba kembali dalam satu jam.':unavailable?'Spesialis tersebut belum tersedia. Silakan pilih yang lain.':'Konsultasi belum dapat dikirim. Silakan coba kembali.'},{status:rate?429:unavailable?409:503,...(rate?{headers:{'Retry-After':'3600'}}:{})})}
 // No cookie here: this path never receives the inbox cookie (scoped to /api/public/consultation-chat), so
 // setting the session here would overwrite the inbox with only this token and hide earlier chats.
 // The widget restores the token through the chat route, which merges it into the inbox.
 return Response.json({ok:true,accessToken:token},{status:201,headers:privateConversationHeaders});
}
