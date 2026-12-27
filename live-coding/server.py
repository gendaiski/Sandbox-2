import asyncio,re
from fastapi import FastAPI,HTTPException
from fastapi.responses import HTMLResponse
from picoagents.agents import Agent
from picoagents.webui._server import PicoAgentsWebUIServer
import uvicorn
from codex_bridge import ARTIFACTS,DATA,CodexPicoClient
from picoagents.store import PicoStore
from web import attach_frontend
from session_store import LocalSessionStore
from field_runtime import app as field_app
class LivePicoServer(PicoAgentsWebUIServer):
    def _mount_frontend(self,app):attach_frontend(app,'picoagents')
server=LivePicoServer(enable_cors=False)
server.session_manager.store=LocalSessionStore(str(DATA/'pico-sessions'))
server._store=PicoStore(connection_string='sqlite+aiosqlite:///'+str(DATA/'picoagents.db'),runs_dir=str(DATA/'pico-runs'),eval_dir=str(DATA/'pico-eval'))
server.registry.register_entity('codex-front-end',Agent(name='Codex front-end coder',description='Real PicoAgents coding agent powered by your existing Codex subscription connection.',instructions='Build or revise a frontend page from the user brief using the connected model. Explain the delivered artifact concisely.',model_client=CodexPicoClient(),max_iterations=2,example_tasks=['Build a modern SaaS landing page for Orbit, a fictional team planning app. Include a hero, three features, pricing, FAQ, responsive navigation and working buttons. Use indigo accents.','Revise the latest page: use a dark theme and orange accent, keep the content, and improve the mobile navigation.']))
pico_app=server.create_app()
attach_frontend(field_app,'agentfield')
artifacts=FastAPI()
@artifacts.get('/{rid}/index.html')
async def generated(rid:str):
    if not re.fullmatch(r'[a-f0-9]{32}',rid) or not (ARTIFACTS/rid/'index.html').exists():raise HTTPException(404)
    return HTMLResponse((ARTIFACTS/rid/'index.html').read_text(encoding='utf8'),headers={'Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data:; font-src data:; connect-src 'none'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'",'X-Content-Type-Options':'nosniff'})
async def main():
    await asyncio.gather(*(uvicorn.Server(uvicorn.Config(app,host='127.0.0.1',port=port,log_level='warning')).serve() for app,port in [(pico_app,18861),(field_app,18862),(artifacts,18873)]))
if __name__=='__main__':asyncio.run(main())
