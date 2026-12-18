import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
const load=async path=>import('data:text/javascript;base64,'+Buffer.from(ts.transpileModule(readFileSync(new URL(path,import.meta.url),'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ES2022}}).outputText).toString('base64'));
const {validateCivilianConsultation,consultationSpecialties,civilianConsultationStatus}=await load('../lib/civilian-consultation.ts');
const {validAssignment}=await load('../lib/member-options.ts');
const now=new Date('2026-12-12T00:00:00Z');
const input={name:'Civilian Example',specialty:'Psychiatry',date:'2026-12-12',time:'08:00',discordUsername:'civilian.example',complaint:'Konsultasi karakter RP'};
test('civilian appointment requires all six public fields and a recognized specialty',()=>{
 assert.equal(validateCivilianConsultation(input,now),null);
 for(const field of Object.keys(input)){assert.ok(validateCivilianConsultation({...input,[field]:''},now),field);assert.ok(validateCivilianConsultation({...input,[field]:null},now),field)}
 assert.ok(validateCivilianConsultation({...input,specialty:'Admin'},now));
 assert.ok(validateCivilianConsultation({...input,discordUsername:'Invalid Name#1234'},now));
 assert.ok(validateCivilianConsultation({...input,complaint:'x'.repeat(5001)},now));
});
test('WIB appointment validation rejects past, invalid, and excessive future dates',()=>{
 for(const patch of [{time:'06:59'},{time:'07:00'},{time:'24:00'},{date:'2027-02-30'},{date:'2028-01-01'}])assert.ok(validateCivilianConsultation({...input,...patch},now));
 assert.equal(validateCivilianConsultation({...input,time:'07:01'},now),null);
});
test('every public specialty can be assigned to Medical Service and never Fire Department',()=>{
 for(const s of consultationSpecialties){assert.equal(validAssignment('SAHD','Medical Service',`Doctor Attending, ${s}`,[]),true);assert.equal(validAssignment('SAHD','Fire Department',s,[]),false)}
});
test('Discord usernames accept unique handles and reject display names and consecutive dots',()=>{
 for(const username of ['gp.doctor','doctor_42','ab','a'.repeat(32)])assert.equal(validateCivilianConsultation({...input,discordUsername:username},now),null);
 for(const username of ['A Doctor','doctor#1234','a','a'.repeat(33),'doctor..name','<script>'])assert.ok(validateCivilianConsultation({...input,discordUsername:username},now));
});
test('appointment status follows manual completion and the 24-hour WIB auto-complete deadline',()=>{
 const row={completed_at:null,appointment_date:'2026-12-12',appointment_time:'08:00:00'};
 const deadline=Date.parse('2026-12-13T01:00:00Z'); // 2026-12-13 08:00 WIB
 assert.equal(civilianConsultationStatus(row,deadline-1),'Pending');
 assert.equal(civilianConsultationStatus(row,deadline),'Completed');
 assert.equal(civilianConsultationStatus({...row,appointment_time:'08:00'},deadline),'Completed');
 assert.equal(civilianConsultationStatus({...row,completed_at:'2026-12-12T02:00:00Z'},deadline-86400000),'Completed');
 assert.equal(civilianConsultationStatus({...row,appointment_time:''},deadline),'Pending');
});
