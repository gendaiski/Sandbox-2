import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
async function demo(name){
 const store=new Map();
 const ctx=vm.createContext({console,URL,Response,EventTarget,Event,setTimeout,location:{href:'https://demo.example/'},document:{addEventListener(){}},localStorage:{getItem:k=>store.get(k)||null,setItem:(k,v)=>store.set(k,v)}});
 ctx.window=ctx;ctx.fetch=()=>{throw Error('Unexpected real network request')};
 vm.runInContext(await readFile(new URL(`./${name}/public/demo-adapter.js`,import.meta.url),'utf8'),ctx);
 return async(path,method='GET',body)=>ctx.fetch(path,{method,body:body===undefined?undefined:JSON.stringify(body)});
}
test('PicoAgents: native entity/session/history contracts and simulated SSE completion',async()=>{
 const api=await demo('picoagents');
 const entities=await (await api('/api/entities')).json();assert.equal(entities.length,3);
 const stream=await api('/api/entities/demo-research/run/stream','POST',{session_id:'demo-session-1',messages:[{role:'user',content:'Demo test message'}]});assert.match(await stream.text(),/Demo result/);
 const history=await (await api('/api/runs/demo-run-1/data')).json();assert.equal(history.response.messages.at(-2).content,'Demo test message');
 const workflow=await api('/api/entities/demo-workflow/run/stream','POST',{task:'Demo supplier intake'});assert.match(await workflow.text(),/workflow_completed/);
 assert.equal((await api('/api/eval/datasets','POST',{})).status,501);
 assert.equal((await api('/api/unimplemented')).status,501);
});
test('AgentField: three case states agree across lists, details and native DAG',async()=>{
 const api=await demo('agentfield');
 const list=await(await api('/api/ui/v2/workflow-runs')).json();assert.equal(list.runs.length,3);
 for(const run of list.runs){
  const detail=await(await api(`/api/ui/v2/workflow-runs/${run.run_id}`)).json();
  const dag=await(await api(`/api/ui/v1/workflows/${run.run_id}/dag`)).json();
  assert.equal(detail.run.status,run.status);assert.equal(dag.timeline[0].status,run.status);assert.equal(dag.timeline.length,3);
 }
 const output=await(await api('/api/v1/execute/demo-intake.extract','POST',{input:{demo:true}})).json();assert.equal(output.run_id,'demo-run-1');assert.equal(output.result.demo,true);
 const discovery=await(await api('/api/ui/v1/ard')).json();assert.equal(discovery.config.enabled,false);assert.deepEqual(discovery.imports,[]);
 assert.equal((await api('/api/ui/v1/ard/settings','PUT',{})).status,501);
 assert.equal((await api('/api/ui/v1/packages/install','POST',{})).status,501);
 assert.equal((await api('/api/unimplemented')).status,501);
});
