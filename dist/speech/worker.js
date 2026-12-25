
(async()=>{
 let pending=null;
 onmessage=e=>pending=e.data;
 const [{default:cli},zip]=await Promise.all([import('./espeak-ng.js'),fetch('engine.bin')]);
 const mod=await WebAssembly.compile(await new Response(zip.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
 async function render({id,v,p,s,t}){
  try{
   const voice=v&&v.includes('+')?v:'en+'+(v||'m3');
   const engine=await cli({arguments:['-v',voice,'-p',''+p,'-s',''+s,'-w','line.wav',t],instantiateWasm(imports,done){let instance=new WebAssembly.Instance(mod,imports);done(instance,mod);return instance.exports}});
   const data=engine.FS.readFile('line.wav').buffer;postMessage({id,data},[data])
  }catch{postMessage({id,error:true})}
 }
 onmessage=e=>render(e.data);if(pending)render(pending)
})().catch(()=>postMessage({error:true}))
