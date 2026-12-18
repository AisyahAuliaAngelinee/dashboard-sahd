export type FireAttachment={id:string;kind:'file'|'image'|'video'|'link';name:string;path?:string;url?:string;size?:number};
export const attachmentLimit=4*1024*1024;
export function safeAttachmentLink(value:string){try{const u=new URL(value);return ['https:','http:'].includes(u.protocol)&&!u.username&&!u.password?u.href:null}catch{return null}}
export function validFireAttachments(value:unknown):value is FireAttachment[]{return Array.isArray(value)&&value.length<=20&&new Set(value.map(a=>a?.id)).size===value.length&&value.every(a=>a&&typeof a.id==='string'&&a.id.length<=100&&typeof a.name==='string'&&a.name.trim().length>0&&a.name.length<=200&&(['file','image','video'].includes(a.kind)?typeof a.path==='string'&&/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(png|jpg|webp|pdf|docx|txt|csv|mp4|webm|mov)$/i.test(a.path)&&typeof a.size==='number'&&a.size>0&&a.size<=attachmentLimit:a.kind==='link'&&typeof a.url==='string'&&a.url.length<=2000&&!!safeAttachmentLink(a.url)))}
export function attachmentFileType(bytes:Uint8Array){if(bytes[0]===137&&bytes[1]===80&&bytes[2]===78&&bytes[3]===71)return {ext:'png',mime:'image/png',kind:'image' as const};if(bytes[0]===255&&bytes[1]===216&&bytes[2]===255)return {ext:'jpg',mime:'image/jpeg',kind:'image' as const};const text=new TextDecoder().decode(bytes.slice(0,12));if(text.startsWith('RIFF')&&text.slice(8)==='WEBP')return {ext:'webp',mime:'image/webp',kind:'image' as const};if(text.startsWith('%PDF-'))return {ext:'pdf',mime:'application/pdf',kind:'file' as const};return null}

/** Upload formats accepted everywhere: PNG, JPG/JPEG, WebP, PDF and DOCX. */
export const ATTACHMENT_ACCEPT='.png,.jpg,.jpeg,.webp,.pdf,.docx';
export const ATTACHMENT_MIME=['image/png','image/jpeg','image/webp','application/pdf','application/vnd.openxmlformats-officedocument.wordprocessingml.document'];
export const ATTACHMENT_HINT='PNG, JPG, JPEG, WebP, PDF, DOCX';
export const ATTACHMENT_ERROR='Gunakan file PNG, JPG, JPEG, WebP, PDF, atau DOCX.';
/** Detects an allowed upload by its bytes (DOCX also needs the declared Word MIME type). */
export function uploadFileType(bytes:Uint8Array,declared:string){const type=attachmentFileType(bytes);if(type)return type;if(declared==='application/vnd.openxmlformats-officedocument.wordprocessingml.document'&&bytes[0]===80&&bytes[1]===75&&bytes[2]===3&&bytes[3]===4)return {ext:'docx',mime:declared,kind:'file' as const};return null}

export function videoFileType(bytes:Uint8Array){const head=new TextDecoder().decode(bytes.slice(0,12));if(head.slice(4,8)==='ftyp')return head.slice(8,12)==='qt  '?{ext:'mov',mime:'video/quicktime',kind:'video' as const}:{ext:'mp4',mime:'video/mp4',kind:'video' as const};if(bytes[0]===26&&bytes[1]===69&&bytes[2]===223&&bytes[3]===163)return {ext:'webm',mime:'video/webm',kind:'video' as const};return null}
