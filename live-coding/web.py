import re
from fastapi import Request, HTTPException
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse, Response
from codex_bridge import HERE,REPO,ARTIFACTS,STATUS,history
async def local_only(request,call_next):
    host=request.headers.get('host','').split(':')[0]
    if host not in ['127.0.0.1','localhost']:return JSONResponse({'detail':'Local access only'},403)
    if request.method not in ['GET','HEAD','OPTIONS']:
        origin=request.headers.get('origin')
        if origin and origin not in ['http://127.0.0.1:18861','http://localhost:18861','http://127.0.0.1:18862','http://localhost:18862']:return JSONResponse({'detail':'Origin not allowed'},403)
    return await call_next(request)
def attach_frontend(app,system):
    dist=REPO/'frontend-demos'/system/'dist'
    @app.get('/live-client.js')
    async def client():return FileResponse(HERE/'live-client.js',media_type='text/javascript')
    @app.get('/_live/status')
    async def status():return {**STATUS[system],'system':system,'artifacts':history(system)}
    @app.get('/_live/source/{rid}')
    async def source(rid:str):
        if not re.fullmatch(r'[a-f0-9]{32}',rid) or not (ARTIFACTS/rid/'index.html').exists():raise HTTPException(404)
        return Response((ARTIFACTS/rid/'index.html').read_text(encoding='utf8'),media_type='text/plain')
    @app.get('/_live/download/{rid}')
    async def download(rid:str):
        if not re.fullmatch(r'[a-f0-9]{32}',rid) or not (ARTIFACTS/rid/'index.html').exists():raise HTTPException(404)
        return FileResponse(ARTIFACTS/rid/'index.html',filename=system+'-generated-page.html',media_type='text/html')
    @app.get('/{path:path}')
    async def frontend(path:str):
        f=(dist/path).resolve()
        if not f.is_relative_to(dist.resolve()):raise HTTPException(404)
        if f.is_file() and f.name!='index.html':return FileResponse(f)
        text=(dist/'index.html').read_text(encoding='utf8').replace('<script src="/demo-adapter.js"></script>','')
        return HTMLResponse(text.replace('</head>','<script src="/live-client.js" defer></script></head>'))
    app.middleware('http')(local_only)
