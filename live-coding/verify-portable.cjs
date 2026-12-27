const fs=require('fs'),vm=require('vm'),assert=require('assert');
for(const name of ['PicoAgents','AgentField']){
 const s=fs.readFileSync('../Deliveries/'+name+'.html','utf8');
 const scripts=[...s.matchAll(/<script(?: type="module")?>([\s\S]*?)<\/script>/gi)].map(x=>x[1]);
 assert.equal(scripts.length,3);
 new vm.Script(scripts[0]);new vm.SourceTextModule(scripts[2]);
 const nodes={},node=(id)=>nodes[id]??={style:{},clientWidth:1100,clientHeight:700,children:[],setAttribute(){},append(b){this.children.push(b)},prepend(b){this.button=b},showModal(){this.open=true},querySelector:node,focus(){}};
 const ctx={document:{querySelector:node,createElement:()=>node(Math.random()),addEventListener:(e,f)=>f()},ResizeObserver:class{observe(){}},TextDecoder,atob,setTimeout:()=>1,clearTimeout(){}};
 vm.runInNewContext(scripts[1],ctx);node('#demo-notice').button.onclick();
 assert(node('#studio').open);
 assert.equal(node('#stages').children.length,5);
 for(let i=0;i<5;i++){node('#stages').children[i].onclick();let h=node('iframe').srcdoc;assert(h.includes('<body'));if(i===3)assert(node('iframe').style.cssText.includes('390px'));for(let m of h.matchAll(/<script>([\s\S]*?)<\/script>/g))new vm.Script(m[1]);}
 node('#edit').onclick();node('textarea').value+='<!--edited-->';node('#edit').onclick();assert(node('iframe').srcdoc.endsWith('<!--edited-->'));
 console.log(name,'PASS',s.length,'unresolved assets',s.match(/\/assets\/[\w-]+\.(?:woff2?|js|css)/g)?.length||0);
}
