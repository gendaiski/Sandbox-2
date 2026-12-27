from pathlib import Path
import base64,re
root=Path(__file__).resolve().parents[1]
runtime=root.parent/'Live Coding'
def b64(p):return base64.b64encode(p.read_bytes()).decode()
for name,project,uid in [('PicoAgents','Orbit Studio','27f412396bd4404597d5bfe4f6a97001'),('AgentField','Flowboard','f69e7cde25004225a804cfddda037f95')]:
    pico=name=='PicoAgents'
    folder=root/'frontend-demos/picoagents/dist' if pico else runtime/'portable-field'
    assets=folder/'assets'
    css=next(assets.glob('index*.css')).read_text('utf8')
    js=next(assets.glob('index*.js')).read_text('utf8')
    js=js.replace("window.location.origin",'("https://demo.invalid")')
    for file in assets.iterdir():
        if file.suffix in ('.woff','.woff2'):
            css=css.replace('/assets/'+file.name,'data:font/'+file.suffix[1:]+';base64,'+b64(file))
        if file.name.startswith('layoutWorker'):
            js=js.replace('/assets/'+file.name,'data:text/javascript;base64,'+b64(file))
    adapter=(folder/'demo-adapter.js').read_text('utf8').replace('input.url,location.href','input.url,"https://demo.invalid/"').replace('if(!url.pathname.startsWith',r"url.pathname=url.pathname.replace(/^\/[A-Za-z]:\//,'/');if(!url.pathname.startsWith")
    demo=Path(__file__).with_name('walkthrough.html').read_text('utf8').replace('APPNAME',name).replace('PROJECT',project).replace('FINALSOURCE',b64(runtime/'artifacts'/uid/'index.html')).replace('FIRSTSOURCE',b64(runtime/'artifacts/42199089c4664677882c06016368c987/index.html') if pico else '')
    js=re.sub('</script',r'<\\/script',js,flags=re.I)
    out=root.parent/'Deliveries'/(name+'.html')
    out.write_text(f'<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>{name} · Portable demo</title><style>{css}</style><script>{adapter}</script></head><body><div id="root"></div>{demo}<script type="module">{js}</script></body></html>',encoding='utf8')
    print(out,out.stat().st_size)
