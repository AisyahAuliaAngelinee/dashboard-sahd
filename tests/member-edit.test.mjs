import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import ts from 'typescript';
function load(path,deps={}){const m={exports:{}};new Function('exports','module','require',ts.transpileModule(fs.readFileSync(new URL(path,import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText)(m.exports,m,n=>deps[n]);return m.exports}
const {normalizeMemberEdit,memberEditError,assignmentUnchanged}=load('../lib/member-edit.ts',{'./member-options':load('../lib/member-options.ts')});
const payload={name:'Leopold De Montegard',role:'SAHD',division:'Medical Service',position:'Chief',teams:['Human Resource'],access:'Admin'};
test('Chief with HR assignment can receive Admin access',()=>{assert.equal(memberEditError(normalizeMemberEdit(payload),false),null)});
test('form whitespace and comma spacing normalize before assignment validation',()=>{const data=normalizeMemberEdit({...payload,role:' SAHD ',position:'Doctor Resident,Chief ',teams:['Human Resource '],access:' Admin '});assert.equal(data.position,'Doctor Resident, Chief');assert.equal(memberEditError(data,false),null)});
test('invalid access and cross-division positions remain rejected',()=>{assert.match(memberEditError(normalizeMemberEdit({...payload,access:'Superadmin'}),false),/akses/);assert.match(memberEditError(normalizeMemberEdit({...payload,position:'Captain'}),false),/jabatan/)});

test('access-only changes preserve assignments and any assignment edit uses the full edit flow',()=>{const member={name:payload.name,division:payload.division,position:payload.position,teams:payload.teams};assert.equal(assignmentUnchanged(member,member),true);assert.equal(assignmentUnchanged({...member,position:'Director'},member),false);assert.equal(assignmentUnchanged({...member,teams:[]},member),false);assert.equal(assignmentUnchanged({...member,name:'Other'},member),false)});
// The API itself, with the database calls captured.
const {mock}=await import('./helpers/typescript-hooks.mjs');
const {session,testMember,jsonRequest}=await import('./helpers/route.mjs');
const target={id:'aa5f56fb-6d36-4165-996f-e46aeab0a17d',display_name:payload.name,role:'SAHD',division:'Medical Service',job_title:'Chief',teams:['Human Resource'],access_role:'Member'};
let sent,saved;
mock('server/models/members',{findProfile:async()=>saved,manageMember:async(_,values)=>{sent=values},assignMember:async()=>{}});
const {PATCH}=await import('../app/api/members/route.ts');
const patch=(body,{actor='Superadmin',access='Member'}={})=>{sent=undefined;saved={...target,access_role:access};session.member=testMember('94a54084-416a-4dac-ab7f-955d0f35a76b',actor);return PATCH(jsonRequest('/api/members','PATCH',{id:target.id,remove:false,...body}))};
const stale={role:'Unknown',division:'Fire Department',position:'Captain',teams:[]};
const assertSavedAssignment=()=>{assert.equal(sent.role,'SAHD');assert.equal(sent.division,'Medical Service');assert.equal(sent.position,'Chief');assert.deepEqual(sent.teams,['Human Resource'])};
test('access-only API uses saved assignment rather than stale form values',async()=>{
 session.invalidated.length=0;assert.equal((await patch({...stale,accessOnly:true,access:'Admin'})).status,200);
 assert.equal(sent.access,'Admin');assertSavedAssignment();assert.deepEqual(session.invalidated,['members']);
 assert.equal((await patch({accessOnly:true,access:'Superadmin'})).status,400);assert.equal(sent,undefined);
});
test('name-only edits preserve server assignments and access despite submitted changes',async()=>{
 assert.equal((await patch({...stale,nameOnly:true,name:' Updated Character ',access:'Member'},{access:'Admin'})).status,200);
 assert.equal(sent.name,'Updated Character');assert.equal(sent.access,'Admin');assertSavedAssignment();
 assert.equal((await patch({nameOnly:true,name:' '})).status,400);assert.equal(sent,undefined);
});
test('Admin and Superadmin can grant Admin to another member without changing assignments',async()=>{
 for(const actor of ['Admin','Superadmin']){
  const edit=access=>patch({...stale,identityOnly:true,name:'Updated Name',access},{actor});
  assert.equal((await edit('Admin')).status,200);assert.equal(sent.access,'Admin');assert.equal(sent.name,'Updated Name');assertSavedAssignment();
  assert.equal((await edit('Superadmin')).status,400);assert.equal(sent,undefined);
 }
 assert.equal((await patch({identityOnly:true,name:'Updated Name',access:'Admin'},{actor:'Member'})).status,403);assert.equal(sent,undefined);
});
test('an Admin cannot change a Superadmin, and removal keeps the saved values',async()=>{
 assert.equal((await patch({remove:true},{actor:'Admin',access:'Superadmin'})).status,403);assert.equal(sent,undefined);
 assert.equal((await patch({...stale,remove:true,access:'Admin'})).status,200);assert.equal(sent.remove,true);assert.equal(sent.access,'Member');assertSavedAssignment();
});
