import {serverClient,validOrigin} from '@/lib/supabase/server';
const uuid=(v:unknown)=>typeof v==='string'&&/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(v);
const headers={'Cache-Control':'no-store'};
export async function GET(request:Request){
 const id=new URL(request.url).searchParams.get('id');if(!uuid(id))return Response.json({error:'ID tidak valid.'},{status:400,headers});
 const c=await serverClient();if(!c||!(await c.auth.getUser()).data.user)return Response.json({error:'Login diperlukan.'},{status:401,headers});
 const access=await c.from('civilian_consultation_recipients').select('consultation_id').eq('consultation_id',id).eq('recipient_id',(await c.auth.getUser()).data.user!.id).maybeSingle();
 if(!access.data)return Response.json({error:'Percakapan tidak tersedia.'},{status:404,headers});
 const {data,error}=await c.from('consultation_messages').select('id,body,sender_kind,created_at').eq('consultation_id',id).order('created_at',{ascending:false}).order('id',{ascending:false}).limit(500);
 return error?Response.json({error:'Chat belum tersedia.'},{status:503,headers}):Response.json({messages:data.reverse().map(m=>({id:m.id,body:m.body,sender:m.sender_kind,createdAt:m.created_at}))},{headers});
}
export async function POST(request:Request){
 if(!validOrigin(request))return Response.json({error:'Origin tidak valid.'},{status:403,headers});
 const c=await serverClient();if(!c||!(await c.auth.getUser()).data.user)return Response.json({error:'Login diperlukan.'},{status:401,headers});
 const raw=await request.text();if(raw.length>12000)return Response.json({error:'Pesan terlalu panjang.'},{status:413,headers});let b;try{b=JSON.parse(raw)}catch{return Response.json({error:'Input tidak valid.'},{status:400,headers})}
 if(!uuid(b?.id)||typeof b?.body!=='string'||!b.body.trim()||b.body.length>2000)return Response.json({error:'Pesan tidak valid.'},{status:400,headers});
 const {error}=await c.rpc('send_consultation_message',{conversation_id:b.id,message_body:b.body.trim()});
 return error?Response.json({error:error.message==='Rate limit exceeded'?'Terlalu banyak pesan. Tunggu satu menit.':'Pesan gagal dikirim atau akses ditolak.'},{status:error.message==='Rate limit exceeded'?429:403,headers}):Response.json({ok:true},{status:201,headers});
}
