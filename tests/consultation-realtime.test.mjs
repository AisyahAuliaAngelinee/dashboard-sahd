import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
const source=readFileSync(new URL('../lib/consultation-realtime.ts',import.meta.url),'utf8').replace(/import ["']server-only["'];/,'');
const api=await import('data:text/javascript;base64,'+Buffer.from(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ES2022,target:ts.ScriptTarget.ES2022}}).outputText).toString('base64'));
test('realtime topics are opaque, conversation-specific and change with the server secret',()=>{
 const old=process.env.SUPABASE_SERVICE_ROLE_KEY;
 try{process.env.SUPABASE_SERVICE_ROLE_KEY='test-secret';const topic=api.consultationRealtimeTopic('conversation-one');assert.match(topic,/^consultation:[a-f0-9]{64}$/);assert.equal(topic,api.consultationRealtimeTopic('conversation-one'));assert.notEqual(topic,api.consultationRealtimeTopic('conversation-two'));process.env.SUPABASE_SERVICE_ROLE_KEY='rotated-secret';assert.notEqual(topic,api.consultationRealtimeTopic('conversation-one'));delete process.env.SUPABASE_SERVICE_ROLE_KEY;assert.equal(api.consultationRealtimeTopic('conversation-one'),null)}finally{if(old===undefined)delete process.env.SUPABASE_SERVICE_ROLE_KEY;else process.env.SUPABASE_SERVICE_ROLE_KEY=old}
});
test('broadcast sends an empty invalidation, and delivery failure cannot fail a saved message',async()=>{
 const original=global.fetch,oldKey=process.env.SUPABASE_SERVICE_ROLE_KEY,oldUrl=process.env.NEXT_PUBLIC_SUPABASE_URL;
 try{process.env.SUPABASE_SERVICE_ROLE_KEY='test-secret';process.env.NEXT_PUBLIC_SUPABASE_URL='https://example.invalid';let request;global.fetch=async(url,options)=>{request={url,...options};return new Response(null,{status:202})};await api.broadcastConsultationChange('conversation-one');const event=JSON.parse(request.body).messages[0];assert.deepEqual(event.payload,{});assert.equal(event.event,'messages-changed');assert.ok(!request.body.includes('conversation-one'));global.fetch=async()=>{throw Error('offline')};await assert.doesNotReject(api.broadcastConsultationChange('conversation-one'))}finally{global.fetch=original;if(oldKey===undefined)delete process.env.SUPABASE_SERVICE_ROLE_KEY;else process.env.SUPABASE_SERVICE_ROLE_KEY=oldKey;if(oldUrl===undefined)delete process.env.NEXT_PUBLIC_SUPABASE_URL;else process.env.NEXT_PUBLIC_SUPABASE_URL=oldUrl}
});
