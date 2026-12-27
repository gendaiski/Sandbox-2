"""Index verified live artifacts in PicoAgents' native run store.
Historical imports are explicitly tagged; no model call or trace is invented.
"""
import json
from datetime import datetime
from picoagents.agents import Agent
from picoagents.context import AgentContext
from picoagents.messages import UserMessage,AssistantMessage
from picoagents.types import AgentResponse,Usage
from picoagents.store import PicoStore
from codex_bridge import DATA,ARTIFACTS
async def index_artifact(record,client):
    if record.get('history_run_id'):return record['history_run_id']
    store=PicoStore(connection_string='sqlite+aiosqlite:///'+str(DATA/'picoagents.db'),runs_dir=str(DATA/'pico-runs'),eval_dir=str(DATA/'pico-eval'))
    agent=Agent(name='Codex front-end coder',instructions='Generate frontend pages using the connected model.',model_client=client)
    text=record['summary']+'\n\nGenerated HTML: '+record['url']
    context=AgentContext(messages=[UserMessage(content=record['brief'],source='user'),AssistantMessage(content=text,source=agent.name)],metadata={'source':'verified-codex-artifact','artifact_id':record['id']})
    response=AgentResponse(context=context,source=agent.name,usage=Usage(duration_ms=record['duration_ms'],llm_calls=1,tokens_input=record['usage'].get('input_tokens',0),tokens_output=record['usage'].get('output_tokens',0)),finish_reason='stop',timestamp=datetime.fromisoformat(record['created_at']))
    try:
        rid=await store.save_agent_run(agent,response,trace_id=record['id'],tags=['Live','Codex','artifact-index'])
        record['history_run_id']=rid
        (ARTIFACTS/record['id']/'artifact.json').write_text(json.dumps(record,ensure_ascii=False,indent=2),encoding='utf8')
        return rid
    finally:
        if store._engine is not None:await store._engine.dispose()
