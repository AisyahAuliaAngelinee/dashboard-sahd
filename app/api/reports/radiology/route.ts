import {permissions} from '@/lib/access-policy';
import type {Profile} from '@/lib/portal-data';
import {uploadFileType,ATTACHMENT_ERROR} from '@/lib/fire-attachments';
import {serverClient,validOrigin,missingClientResponse} from '@/lib/supabase/server';
export async function POST(request:Request){
 if(!validOrigin(request))return Response.json({error:'Origin tidak valid.'},{status:403});
 const client=await serverClient();if(!client)return missingClientResponse();
 const {data:{user}}=await client.auth.getUser();if(!user)return Response.json({error:'Login diperlukan.'},{status:401});
 const {data:profile}=await client.from('profiles').select('division,role,job_title,access_role').eq('id',user.id).single();if(!profile||!permissions({id:user.id,name:'',division:profile.division||'',role:profile.role,position:profile.job_title,accessRole:profile.access_role,teams:[],providers:[],avatar:'',notifications:true} as Profile).medicalWrite)return Response.json({error:'Akses anggota aktif diperlukan.'},{status:403});
 try{const form=await request.formData();const file=form.get('file');if(!(file instanceof File)||file.size===0||file.size>4194304)return Response.json({error:'File maksimal 4 MB.'},{status:400});
 const bytes=Buffer.from(await file.arrayBuffer());const type=uploadFileType(new Uint8Array(bytes),file.type);if(!type||type.kind==='image'&&file.type!==type.mime)return Response.json({error:ATTACHMENT_ERROR},{status:400});const {mime,ext}=type;
 const path=`${user.id}/${crypto.randomUUID()}.${ext}`;const {error}=await client.storage.from('radiology').upload(path,bytes,{contentType:mime});if(error)return Response.json({error:'Upload gagal. Periksa bucket radiology dan migration 042.'},{status:500});const {data}=await client.storage.from('radiology').createSignedUrl(path,3600);if(!data?.signedUrl)return Response.json({error:'File diunggah tetapi preview belum tersedia.'},{status:500});return Response.json({path,url:data.signedUrl,name:file.name.slice(0,200),kind:type.kind});
 }catch{return Response.json({error:'Upload gagal. Silakan coba kembali.'},{status:500})}
}
