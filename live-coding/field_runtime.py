import asyncio,json,re,time,uuid
from fastapi import FastAPI,Request,HTTPException
from fastapi.responses import JSONResponse
from agentfield import Agent
from codex_bridge import DATA,NOW,STATUS,LOCK,generate_page
RUN_FILE=DATA/'agentfield-runs.json'
try:
    stored=json.loads(RUN_FILE.read_text(encoding='utf8'));RUNS=stored['runs'];STEPS=stored['steps']
except (OSError,ValueError,KeyError):RUNS={};STEPS={}
def persist():RUN_FILE.write_text(json.dumps({'runs':RUNS,'steps':STEPS},ensure_ascii=False,default=str),encoding='utf8')
agent=Agent(node_id='codex-coder',agentfield_server='http://127.0.0.1:18862',version='1.0.0',description='Local Codex-powered frontend coding reasoners',enable_did=False,vc_enabled=False)
async def capture_event(payload):
    eid=payload['execution_id'];old=STEPS.get(eid,{})
    STEPS[eid]={**old,**payload,'started_at':old.get('started_at',NOW()),'updated_at':NOW()}
    if payload.get('status') in ['succeeded','failed']:STEPS[eid]['completed_at']=NOW()
agent.workflow_handler.fire_and_forget_update=capture_event
@agent.reasoner(tags=['coding','live','Codex'])
async def generate_frontend(brief:str)->dict:
    """Generate or revise actual frontend HTML through the signed-in Codex model."""
    return await generate_page('agentfield',brief)
@agent.reasoner(tags=['coding','entrypoint','live','Codex'])
async def build_page(brief:str)->dict:
    """Build a real frontend page through a child reasoner and save its HTML artifact."""
    return await generate_frontend(brief)
app=FastAPI(title='AgentField local live coding adapter')
INPUT={'type':'object','properties':{'brief':{'type':'string','description':'Describe a frontend page to build or changes to the latest generated page.'}},'required':['brief']}
def node():return {'id':'codex-coder','base_url':'http://127.0.0.1:18862','version':'1.0.0','health_status':'active','lifecycle_status':'ready','reasoner_count':1,'skill_count':0,'session_count':0,'last_heartbeat':NOW(),'reasoners':[{'id':'build_page','name':'Codex frontend builder','description':'Real AgentField reasoner, powered by Codex','input_schema':INPUT,'output_schema':{'type':'object'},'tags':['Live','Codex']}],'skills':[],'sessions':[],'deployment_type':'persistent'}
def reasoner():return {'reasoner_id':'codex-coder.build_page','id':'codex-coder.build_page','name':'Codex frontend builder','description':'Build and revise real HTML through the AgentField SDK and connected Codex model.','node_id':'codex-coder','node_status':'active','node_version':'1.0.0','input_schema':INPUT,'output_schema':{'type':'object'},'tags':['Live','Codex'],'memory_config':{'auto_inject':[],'cache_results':False},'total_runs':len(RUNS),'success_rate':100,'last_updated':NOW()}
def timeline(run):
    return [{'execution_id':x['execution_id'],'parent_execution_id':x.get('parent_execution_id') if x.get('parent_execution_id') in run.get('step_ids',[]) else None,'agent_node_id':'codex-coder','reasoner_id':x.get('reasoner_id','build_page'),'status':x['status'],'started_at':x['started_at'],'completed_at':x.get('completed_at'),'duration_ms':x.get('duration_ms',0),'workflow_depth':1 if x.get('parent_execution_id') in run.get('step_ids',[]) else 0} for x in STEPS.values() if x['execution_id'] in run.get('step_ids',[])]
def record(run):
    steps=timeline(run);root=next((x for x in steps if not x.get('parent_execution_id')),steps[0] if steps else {})
    return {**run,'workflow_id':run['run_id'],'root_execution_id':root.get('execution_id',run['run_id']),'root_execution_status':run['status'],'root_reasoner':'codex-coder.build_page','agent_id':'codex-coder','total_executions':max(1,len(steps)),'max_depth':1,'terminal':run['status'] in ['succeeded','failed'],'run_metadata':{'display_name':run['display_name'],'labels':['Live','Codex']},'status_counts':{run['status']:max(1,len(steps))}}
@app.api_route('/api/{path:path}',methods=['GET','POST','PUT','DELETE'])
async def api(path:str,request:Request):
    p=re.sub(r'^/ui/v[12]','','/'+path);parts=p.split('/');rid=parts[2] if len(parts)>2 else '';body=await request.json() if request.method in ['POST','PUT'] else {}
    if p.startswith('/v1/execute/') and request.method=='POST':
        brief=(body.get('input') or body.get('input_data') or body).get('brief','')
        if not isinstance(brief,str) or not brief.strip():return JSONResponse({'message':'Enter a brief in the input JSON.'},400)
        runid=uuid.uuid4().hex;run={'run_id':runid,'status':'running','display_name':'Live · Frontend build','started_at':NOW(),'updated_at':NOW(),'input_data':{'brief':brief},'session_id':'live-coding','actor_id':'local-owner'};RUNS[runid]=run;before=set(STEPS);started=time.monotonic()
        try:
            result=await build_page(brief);await asyncio.sleep(.2)
            run['step_ids']=[eid for eid in STEPS if eid not in before]
            for eid in run['step_ids']:
                x=STEPS[eid]
                if x.get('reasoner_id')=='build_page':run.update(sdk_run_id=x.get('run_id'),sdk_workflow_id=x.get('workflow_id'))
            run.update(status='succeeded',completed_at=NOW(),updated_at=NOW(),duration_ms=int((time.monotonic()-started)*1000),output_data=result);persist()
            return {'execution_id':runid,'run_id':runid,'workflow_id':runid,'status':'succeeded','result':result,'duration_ms':run['duration_ms']}
        except Exception as e:
            run.update(status='failed',error_message=str(e),updated_at=NOW(),duration_ms=int((time.monotonic()-started)*1000));persist();STATUS['agentfield'].update(phase='Failed',error=str(e));return JSONResponse({'message':str(e)},500)
    if p=='/dashboard/summary':return {'agents':{'running':1,'total':1},'executions':{'today':len(RUNS),'yesterday':0},'success_rate':100,'packages':{'available':0,'installed':0}}
    if p in ['/nodes','/nodes/summary']:return {'nodes':[node()],'count':1}
    if p.startswith('/nodes/'):
        if p.endswith('/logs'):return {'entries':[]}
        if p.endswith('/status'):return {'status':'active','health_status':'ready','lifecycle_status':'ready','health_score':100,'last_seen':NOW()}
        return node()
    if p=='/llm/health':return {'enabled':False,'healthy':False,'endpoints':[]}
    if p=='/queue/status':return {'enabled':False,'agents':[],'total_running':sum(r['status']=='running' for r in RUNS.values()),'max_per_agent':1}
    if p=='/triggers/metrics':return {'total':0,'events_received':0,'executions_triggered':0}
    if p in ['/reasoners','/reasoners/all']:return {'reasoners':[reasoner()],'total':1,'online_count':1,'offline_count':0,'nodes_count':1}
    if p.startswith('/reasoners/'):
        if p.endswith('/history') or p.endswith('/executions'):return {'executions':[dict(record(r),execution_id=r['run_id']) for r in reversed(list(RUNS.values()))],'total':len(RUNS)}
        if p.endswith('/templates'):return []
        return reasoner()
    if p=='/workflow-runs':return {'runs':[record(r) for r in reversed(list(RUNS.values()))],'total_count':len(RUNS),'page':1,'page_size':50,'has_more':False}
    if p.startswith('/workflow-runs/'):
        run=RUNS.get(rid)
        if not run:raise HTTPException(404)
        return {'run':dict(record(run),root_workflow_id=rid,total_steps=len(timeline(run)),completed_steps=len(timeline(run)) if run['status']=='succeeded' else 0,created_at=run['started_at']),'executions':timeline(run)}
    if p.startswith('/workflows/') and p.endswith('/dag'):
        run=RUNS.get(rid)
        if not run:raise HTTPException(404)
        return {'root_workflow_id':rid,'workflow_status':run['status'],'workflow_name':run['display_name'],'session_id':'live-coding','actor_id':'local-owner','total_nodes':len(timeline(run)),'max_depth':1,'timeline':timeline(run),'mode':'lightweight','unique_agent_node_ids':['codex-coder'],'webhook_summary':{'steps_with_webhook':0,'total_deliveries':0,'failed_deliveries':0},'webhook_failures':[],'run_metadata':record(run)['run_metadata']}
    if p=='/executions/filter-options':return {'agents':['codex-coder'],'statuses':['running','succeeded','failed'],'workflows':list(RUNS),'sessions':['live-coding'],'actors':['local-owner']}
    if p=='/executions/recent':return {'activities':[],'executions':[],'total':0}
    if p.startswith('/executions/'):
        if p.endswith('/logs'):return {'entries':[]}
        if p.endswith('/notes'):return {'notes':[],'total':0}
        x=STEPS.get(rid);run=next((r for r in RUNS.values() if x and rid in r.get('step_ids',[])),RUNS.get(rid))
        if run:return {**(x or {}),'execution_id':rid,'workflow_id':run['run_id'],'root_workflow_id':run['run_id'],'agent_node_id':'codex-coder','reasoner_id':(x or {}).get('reasoner_id','build_page'),'status':(x or run)['status'],'workflow_depth':1 if x and x.get('parent_execution_id') else 0,'input_data':run['input_data'],'output_data':run.get('output_data'),'error_message':run.get('error_message'),'duration_ms':run.get('duration_ms',0),'notes':[],'webhook_events':[],'created_at':run['started_at'],'started_at':run['started_at']}
    if p=='/ard':return {'config':{'enabled':False,'locked':{}},'state':{'settings':{},'publications':{},'imports':[],'bindings':{},'registries':[]},'summary':{'catalog_published':False,'published_reasoners':0,'published_skills':0,'imported_resources':0,'callable_external_resources':0,'catalog_url':''},'publications':[],'catalog':{'entries':[]},'imports':[],'registries':[]}
    return JSONResponse({'message':'This local live adapter supports coding, runs and artifacts. This control needs the full upstream control plane.'},501)
