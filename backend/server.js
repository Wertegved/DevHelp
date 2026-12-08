// Optional minimal proxy: keeps GROQ_API_KEY on the server and also serves ../frontend.
// Run: GROQ_API_KEY=xxx node server.js   then open http://localhost:8787
const http=require('http'),fs=require('fs'),path=require('path');
const KEY=process.env.GROQ_API_KEY,PORT=process.env.PORT||8787,FE=path.join(__dirname,'..','frontend');
const MIME={'.html':'text/html','.css':'text/css','.js':'text/javascript'};
http.createServer(async(req,res)=>{
 res.setHeader('Access-Control-Allow-Origin',process.env.ALLOW_ORIGIN||'*');res.setHeader('Access-Control-Allow-Headers','Content-Type');
 if(req.method==='OPTIONS'){res.writeHead(204);return res.end()}
 if(req.method==='POST'&&req.url==='/api/chat'){
  if(!KEY){res.writeHead(500);return res.end('{"error":"GROQ_API_KEY not set"}')}
  let b='';for await(const c of req){b+=c;if(b.length>2e5){res.writeHead(413);return res.end()}}
  try{const r=await fetch('https://api.groq.com/openai/v1/chat/completions',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+KEY},body:b});
   res.writeHead(r.status,{'Content-Type':'application/json'});return res.end(await r.text())}catch(e){res.writeHead(502);return res.end('{"error":"proxy failed"}')}}
 const f=path.join(FE,req.url==='/'?'index.html':decodeURIComponent(req.url.split('?')[0]));
 if(!f.startsWith(FE)){res.writeHead(403);return res.end()}
 fs.readFile(f,(e,d)=>{if(e){res.writeHead(404);return res.end('Not found')}res.writeHead(200,{'Content-Type':MIME[path.extname(f)]||'application/octet-stream'});res.end(d)});
}).listen(PORT,()=>console.log('DevHelp running at http://localhost:'+PORT));
