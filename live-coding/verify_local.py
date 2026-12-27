"""Functional checks for an already running live service; no model call is made."""
import json,urllib.request,urllib.error

def get(port,path):
    return json.loads(urllib.request.urlopen(f'http://127.0.0.1:{port}'+path,timeout=10).read())
health=get(18861,'/api/health');assert health['status']=='healthy' and health['entities_count']==1
assert health['persistence_enabled']
for port in [18861,18862]:
    status=get(port,'/_live/status');assert status['provider']=='Codex subscription'
    html=urllib.request.urlopen(f'http://127.0.0.1:{port}').read().decode();assert '/live-client.js' in html and '/demo-adapter.js' not in html
    req=urllib.request.Request(f'http://127.0.0.1:{port}/api/sessions',data=b'{}',headers={'Origin':'https://example.com','Content-Type':'application/json'},method='POST')
    try:urllib.request.urlopen(req);raise AssertionError('Cross-origin write unexpectedly accepted')
    except urllib.error.HTTPError as e:assert e.code==403
pico_runs=get(18861,'/api/runs');assert len(pico_runs)>=2
sessions=get(18861,'/api/sessions');assert sessions
messages=get(18861,'/api/sessions/'+sessions[0]['id']+'/messages')['messages'];assert any(m.get('role')=='assistant' and m.get('content') for m in messages)
runs=get(18862,'/api/ui/v2/workflow-runs')['runs']
for r in runs:
    if r['status']!='succeeded':continue
    dag=get(18862,'/api/ui/v1/workflows/'+r['run_id']+'/dag')
    assert dag['total_nodes']>=2
    ids={x['execution_id'] for x in dag['timeline']}
    assert all(x.get('parent_execution_id') is None or x['parent_execution_id'] in ids for x in dag['timeline'])
print('PASS: real SDK health, original frontends, persistence, local-origin restriction, and recorded run graph relationships')
