const port=Number(process.env.PORT || 43188); const shared=new Map();
function handle(req,res,name) {
  if(name==="config.js") {res.writeHead(200,{"Content-Type":"text/javascript"}).end('export const DB="", HINT_BOARD="/board";');return true}
  if(!/^board\/[a-z]{2}\.json$/.test(name))return false;
  res.setHeader("Content-Type","application/json");res.setHeader("Cache-Control","no-store");
  if(req.method==="GET")res.end(JSON.stringify(shared.get(name)||[]));
  else if(req.method==="POST"&&req.headers.origin==="http://127.0.0.1:"+port&&+req.headers['content-length']<=1024){
    let raw='';req.setEncoding('utf8');req.on('data',s=>raw+=s);req.on('end',()=>{
      let x;try{x=JSON.parse(raw)}catch{}
      if(typeof x!=='string'||!x.trim()||x.length>140)return res.writeHead(400).end();
      const a=shared.get(name)||[];if(!a.includes(x))a.push(x);shared.set(name,a);res.end('{}');
    });
  }else res.writeHead(403).end();
  return true;
}
const http=require("node:http"),fs=require("node:fs"),path=require("node:path");
const root=path.resolve(__dirname,"..");
const mime={js:'text/javascript',html:'text/html',css:'text/css',svg:'image/svg+xml',woff2:'font/woff2',png:'image/png',webp:'image/webp',webmanifest:'application/manifest+json',json:'application/json'};
http.createServer((req,res)=>{
const name=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html';
if(handle(req,res,name))return;const type=mime[path.extname(name).slice(1)];
if(!type||!/^((flags|fonts|icons|data|players|vendor)\/)?[a-z0-9_/-]+[.][a-z0-9]+$/i.test(name))return res.writeHead(404).end();
fs.readFile(path.join(root,name),(err,data)=>err?res.writeHead(404).end():res.writeHead(200,{'Content-Type':type,'Cache-Control':'no-store'}).end(data))
}).listen(port,'127.0.0.1',()=>console.log('http://127.0.0.1:'+port+'/?test#settings'))
