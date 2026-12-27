/* Demo-only transport boundary. All application API/SSE requests remain in this browser. */
(function(){
'use strict';
const key='standalone-demo-state-v1',now=()=>new Date().toISOString(),json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json'}});
window.__DEMO__={requests:[],unavailable:[],simulated:true};
const originalFetch=window.fetch.bind(window);
window.fetch=async function(input,options={}){
const url=new URL(typeof input==='string'?input:input.url,location.href);
if(!url.pathname.startsWith('/api/')&&url.pathname!=='/health')return originalFetch(input,options);
const method=options.method||'GET';let body={};try{body=options.body?JSON.parse(options.body):{}}catch{}
window.__DEMO__.requests.push({path:url.pathname,method});
try{const result=await window.demoApi(url,method,body);if(result!==undefined)return result instanceof Response?result:json(result)}catch(e){console.error('Demo adapter failure',url.pathname,e);return json({message:'Demo adapter error: '+e.message},500)}
window.__DEMO__.unavailable.push(url.pathname);
return json({message:'Demo: this operation requires the real backend and is unavailable in this frontend-only demo.',detail:'Demo: backend not connected.'},501);
};
class DemoEventSource extends EventTarget{static CONNECTING=0;static OPEN=1;static CLOSED=2;constructor(url){super();this.url=String(url);this.readyState=1;this.withCredentials=false;setTimeout(()=>{if(this.readyState===1){const e=new Event('open');this.onopen?.(e);this.dispatchEvent(e)}},0)}close(){this.readyState=2}}
window.EventSource=DemoEventSource;
document.addEventListener('DOMContentLoaded',()=>{
const responsive=document.createElement('style');responsive.textContent=`
@media(max-width:767px){
 #root>div{height:calc(100dvh - 112px)!important;min-height:400px}
 #root aside{position:fixed;top:56px;bottom:112px;height:auto!important;z-index:40;box-shadow:8px 0 24px #0003}
 #root aside[data-state=collapsed]{display:none}
 #root main>header{position:relative;z-index:41;min-width:0}
 #root main>header nav{min-width:0;overflow:hidden}
 #root main>header button[title$='debug panel']{display:none}
 #root main [title^='Drag to resize'],#root main [title^='Drag to resize']+div{display:none}
}
`;document.head.append(responsive);

const bar=document.createElement('div');bar.id='demo-notice';bar.setAttribute('role','note');
bar.style.cssText='position:fixed;bottom:0;left:0;right:0;z-index:99990;background:#17202d;color:#f4f7fc;padding:7px 16px;font:13px/1.4 system-ui;display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:6px 12px;border-top:1px solid #526075';
bar.innerHTML='<strong>Demo</strong><span>Sample data · simulated actions · no real agents or backend</span><button id="demo-scope" style="background:transparent;color:inherit;border:1px solid #7d8da5;border-radius:5px;padding:3px 9px;cursor:pointer">Demo details</button>';
document.body.append(bar);document.body.style.paddingBottom='42px';
bar.querySelector('button').onclick=()=>{const d=document.createElement('dialog');d.style.cssText='max-width:580px;width:calc(100% - 30px);border:1px solid #708198;border-radius:12px;background:#17202d;color:#f4f7fc;padding:24px;font:15px/1.6 system-ui';const title=document.createElement('h2');title.textContent='Frontend-only Demo';const text=document.createElement('p');text.textContent='Original upstream interface with browser-local sample records. Lists, filtering, navigation, detail inspection and supported demo actions are functional. Executions replay authored results; no model, tool, webhook or agent is contacted. Authentication, installation, infrastructure, cryptographic verification and live integrations require the real backend. Do not enter credentials or private material.';const unknown=document.createElement('p');unknown.textContent='Backend-only routes encountered: '+([...new Set(window.__DEMO__.unavailable)].join(', ')||'none on the screens visited');const close=document.createElement('button');close.textContent='Close';close.style.cssText='padding:6px 14px;background:#d9e6fa;color:#17202d;border:0;border-radius:5px';close.onclick=()=>{d.close();d.remove()};d.append(title,text,unknown,close);document.body.append(d);d.showModal()};
});
window.DemoTransport={now,json};
})();

(function(){
const {now,json}=DemoTransport,t=now(),key='picoagents-standalone-demo-v2';
const entities=[
{id:'demo-research',name:'Demo · Research assistant',description:'Demo case: compare three support-platform approaches using a supplied fictional brief.',type:'agent',model:'Demo offline replay',memory_type:'InMemory',source:'memory',has_env:false,tools:['compare_options','summarize_brief'],instructions:'Demo: compare trade-offs from supplied sample material; no external sources are contacted.',example_tasks:['Demo: compare build, buy and hybrid options for a support knowledge base.']},
{id:'demo-review',name:'Demo · Release review team',description:'Demo case: an author and reviewer refine a product release checklist.',type:'orchestrator',model:'Demo offline replay',orchestrator_type:'round_robin',agents:['Demo Author','Demo Reviewer'],termination_conditions:['Demo: stop after review'],source:'memory',has_env:false,tools:[],example_tasks:['Demo: review a release checklist for a fictional customer portal.']},
{id:'demo-workflow',name:'Demo · Intake workflow',description:'Demo case: validate, classify and report on a fictional request.',type:'workflow',steps:['validate','classify','report'],start_step:'validate',input_schema:{type:'object',properties:{task:{type:'string',description:'Demo request'}},required:['task']},source:'memory',has_env:false,tools:[],example_tasks:['Demo: classify a fictional supplier onboarding request.']}
];
const replies=[
'Demo result — Support platform comparison\n\nBuild: greatest control, highest maintenance. Buy: fastest rollout, recurring cost. Hybrid: retain the content store and use a managed search interface.\n\nDemo recommendation: pilot the hybrid option with ten sample articles. This is an authored example, not live research.',
'Demo result — Release review\n\nAuthor: confirm scope, rollback plan and support coverage.\nReviewer: add an accessibility check, a failed-payment test and named escalation owners.\n\nDemo decision: release after those three checks pass. No real review agents were executed.',
'Demo result — Supplier intake\n\n1. Validate: all required fictional fields are present.\n2. Classify: supplier onboarding / standard priority.\n3. Report: route the demo request to operations and record a follow-up date.\n\nThis workflow is simulated in your browser.'
];
let state;try{state=JSON.parse(localStorage.getItem(key))}catch{}
state??={sessions:entities.map((e,i)=>({id:'demo-session-'+(i+1),entity_id:e.id,entity_type:e.type,created_at:t,last_activity:t,message_count:2,messages:[{role:'user',source:'Demo user',content:e.example_tasks[0],timestamp:t},{role:'assistant',source:e.name,content:replies[i],timestamp:t}]}))};
const save=()=>{try{localStorage.setItem(key,JSON.stringify(state))}catch{}};
const usage={duration_ms:0,llm_calls:0,tokens_input:0,tokens_output:0,tool_calls:0,memory_operations:0,cost_estimate:0};
const runs=()=>entities.map((e,i)=>({id:'demo-run-'+(i+1),run_type:e.type,agent_name:e.name,model:'Demo offline replay',status:'completed',finish_reason:'Demo replay; not executed',task_input:e.example_tasks[0],...usage,tags:['Demo'],created_at:t,data:{request:{task:e.example_tasks[0]},response:{messages:state.sessions.find(s=>s.entity_id===e.id)?.messages||[],usage},events:[]}}));
window.demoApi=async(u,m,b)=>{
const p=u.pathname;
if(m!=='GET'&&!((p==='/api/sessions'&&m==='POST')||(p.startsWith('/api/sessions/')&&m==='DELETE')||(p.endsWith('/run/stream')&&m==='POST')||(p==='/api/cache/clear'&&m==='POST')))return undefined;
if(p==='/api/health')return {status:'healthy',version:'Demo · original PicoAgents UI',entities_count:3,entities_dir:'Demo browser fixtures',persistence_enabled:true,mcp_available:false};
if(p==='/api/entities')return entities;
if(p==='/api/stats')return {entities:{total:3,by_type:{agents:1,orchestrators:1,workflows:1}},sessions:{total_sessions:state.sessions.length,total_messages:state.sessions.reduce((n,s)=>n+s.messages.length,0)}};
if(p==='/api/sessions'){if(m==='POST'){const s={id:'demo-session-'+Date.now(),entity_id:b.entity_id,entity_type:b.entity_type,created_at:now(),last_activity:now(),message_count:0,messages:[]};state.sessions.unshift(s);save();return s}return state.sessions.filter(s=>!u.searchParams.get('entity_id')||s.entity_id===u.searchParams.get('entity_id'))}
if(p.startsWith('/api/sessions/')){const id=p.split('/')[3],s=state.sessions.find(s=>s.id===id);if(m==='DELETE'){state.sessions=state.sessions.filter(s=>s.id!==id);save();return {status:'deleted',session_id:id}}if(!s)return json({detail:'Demo session not found'},404);return p.endsWith('/messages')?{session_id:id,messages:s.messages}:s}
if(p.endsWith('/run/stream')){const e=entities.find(e=>e.id===p.split('/')[3]);if(!e)return json({detail:'Demo entity not found'},404);let s=state.sessions.find(s=>s.id===b.session_id);if(!s){s={id:'demo-session-'+Date.now(),entity_id:e.id,entity_type:e.type,created_at:now(),messages:[]};state.sessions.unshift(s)}const user={role:'user',source:'Demo user',content:typeof b.messages?.at(-1)?.content==='string'?b.messages.at(-1).content:typeof b.task==='string'?b.task:JSON.stringify(b.task||b.input||b),timestamp:now()},assistant={role:'assistant',source:e.name,content:replies[entities.indexOf(e)],timestamp:now(),usage};s.messages.push(user,assistant);s.last_activity=now();s.message_count=s.messages.length;save();const replay=e.type==='workflow'?[{event_type:'workflow_started',workflow_id:e.id,timestamp:now()},...e.steps.flatMap(step_id=>[{event_type:'step_started',workflow_id:e.id,step_id,timestamp:now()},{event_type:'step_completed',workflow_id:e.id,step_id,output_data:{demo:true,status:'complete'},timestamp:now()}]),{event_type:'workflow_completed',workflow_id:e.id,timestamp:now(),execution:{step_executions:e.steps.map(step_id=>({step_id,output:{demo:true,summary:replies[2]}}))}}]:[assistant,{messages:[assistant],usage,metadata:{demo:true}}];const events=replay.map(event=>'data: '+JSON.stringify({session_id:s.id,timestamp:now(),event})+'\n\n');return new Response(events.join(''),{headers:{'Content-Type':'text/event-stream'}})}
if(p.startsWith('/api/entities/')&&m==='DELETE')return json({detail:'Demo: source fixtures are retained. Entity deletion requires the real backend.'},501);
if(p.startsWith('/api/entities/'))return entities.find(e=>e.id===p.split('/')[3])||json({detail:'Demo entity not found'},404);
if(p==='/api/runs')return runs();
if(p.startsWith('/api/runs/')){const r=runs().find(r=>r.id===p.split('/')[3]);return p.endsWith('/data')?r?.data:r||json({detail:'Demo run not found'},404)}
if(p==='/api/mcp/servers'&&m==='GET')return [];
if(p==='/api/eval/datasets')return [{id:'demo-release-checks',name:'Demo · Release checks',version:'1.0',description:'Demo: three fictional quality checks',source:'user',categories:['Demo'],task_count:3,created_at:t,updated_at:t}];
if(p==='/api/eval/targets')return [{id:'demo-target',name:'Demo research assistant',target_type:'picoagent',entity_id:entities[0].id,description:'Demo offline target',config:{}}];
if(p.startsWith('/api/eval/')&&m==='GET')return [];
if(p==='/api/cache/clear')return {status:'cache_cleared',message:'Demo local cache reset only'};
};
})();