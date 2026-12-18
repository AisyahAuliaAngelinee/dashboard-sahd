import {serverClient,validOrigin} from '@/lib/supabase/server';
import {requestProfile} from '@/lib/server-access';
import {attachmentLimit,uploadFileType,ATTACHMENT_ERROR} from '@/lib/fire-attachments';
export async function POST(request:Request){
 if(!validOrigin(request))return Response.json({error:'Origin tidak valid.'},{status:403});const client=await serverClient(),user=client?(await client.auth.getUser()).data.user:null;if(!client||!user)return Response.json({error:'Login diperlukan.'},{status:401});const profile=await requestProfile(client,user.id);if(!profile)return Response.json({error:'Akses ditolak.'},{status:403});
 const form=await request.formData().catch(()=>null),file=form?.get('file');if(!(file instanceof File)||!file.size||file.size>attachmentLimit)return Response.json({error:'File maksimal 4 MB.'},{status:400});const bytes=new Uint8Array(await file.arrayBuffer());const type=uploadFileType(bytes,file.type);
 if(!type)return Response.json({error:ATTACHMENT_ERROR},{status:400});const path=`${user.id}/${crypto.randomUUID()}.${type.ext}`;const {error}=await client.storage.from('plastic-attachments').upload(path,bytes,{contentType:type.mime});if(error)return Response.json({error:'Upload gagal. Periksa migration 027 dan koneksi storage.'},{status:500});const {data}=await client.storage.from('plastic-attachments').createSignedUrl(path,3600);return Response.json({attachment:{id:crypto.randomUUID(),name:file.name.slice(0,200),kind:type.kind,path,size:file.size,url:data?.signedUrl}})
}
