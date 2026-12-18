import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
const source=readFileSync(new URL('../lib/report-view.ts',import.meta.url),'utf8');
const js=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ES2022}}).outputText;
const {saveReportView,loadReportView,pruneReportViews,clearReportViews,REPORT_VIEW_PREFIX,REPORT_VIEW_TTL_MS}=await import(`data:text/javascript;base64,${Buffer.from(js).toString('base64')}`);
function memory(){const map=new Map();return {get length(){return map.size},key:i=>[...map.keys()][i]??null,getItem:k=>map.has(k)?map.get(k):null,setItem:(k,v)=>map.set(k,String(v)),removeItem:k=>map.delete(k),map}}
const id='0f8fad5b-d9cb-469f-a165-70867728950e';

test('a saved report opens in the view tab with its own content',()=>{
 const store=memory();
 const url=saveReportView(store,{kind:'fire',title:'SAHD Big Fire Report',content:'LAPORAN'},id,1000);
 assert.equal(url,`/report-view?id=${id}`);
 assert.deepEqual(loadReportView(store,id,2000),{kind:'fire',title:'SAHD Big Fire Report',content:'LAPORAN',createdAt:1000});
});

test('unknown, malformed, and expired views are not shown',()=>{
 const store=memory();
 assert.equal(loadReportView(store,null),null);
 assert.equal(loadReportView(store,'../etc'),null);
 assert.equal(saveReportView(store,{kind:'other',title:'x',content:'x'},id),null);
 assert.equal(saveReportView(store,{kind:'medical',title:'x',content:'x'},'bad id!'),null);
 saveReportView(store,{kind:'medical',title:'x',content:'<p>x</p>'},id,0);
 assert.equal(loadReportView(store,id,REPORT_VIEW_TTL_MS+1),null);
 store.setItem(REPORT_VIEW_PREFIX+'aaaaaaaa','{broken');
 assert.equal(loadReportView(store,'aaaaaaaa'),null);
});

test('saving a new view removes expired and broken views but keeps other data',()=>{
 const store=memory();
 saveReportView(store,{kind:'plastic',title:'old',content:'old'},'11111111-old',0);
 store.setItem(REPORT_VIEW_PREFIX+'22222222','{broken');store.setItem('sahd-other','keep');
 saveReportView(store,{kind:'plastic',title:'new',content:'new'},id,REPORT_VIEW_TTL_MS+10);
 assert.deepEqual([...store.map.keys()].sort(),[REPORT_VIEW_PREFIX+id,'sahd-other'].sort());
 pruneReportViews(store,REPORT_VIEW_TTL_MS*3);
 assert.deepEqual([...store.map.keys()],['sahd-other']);
});
test('logout cleanup removes every report view and keeps unrelated data',()=>{
 const store=memory();store.setItem('sahd-language','id');
 saveReportView(store,{kind:'medical',title:'A',content:'<p>A</p>'},id);
 saveReportView(store,{kind:'fire',title:'B',content:'B'},'1b9d6bcd-bbfd-4b2d-9b5d-ab8dfbbd4bed');
 clearReportViews(store);
 assert.equal([...store.map.keys()].some(k=>k.startsWith(REPORT_VIEW_PREFIX)),false);
 assert.equal(store.getItem('sahd-language'),'id');
 assert.equal(loadReportView(store,id),null);
});
