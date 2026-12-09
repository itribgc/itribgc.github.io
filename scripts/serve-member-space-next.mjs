import http from 'node:http';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../admin/member-space-next/',import.meta.url));
const visual=process.argv.includes('--visual-only');const port=visual?8769:8768;
const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.png':'image/png'};
const server=http.createServer(async(req,res)=>{
 const url=new URL(req.url,'http://127.0.0.1');if(url.pathname==='/'){res.writeHead(302,{Location:'/admin/member-space-next/'});res.end();return;}
 if(req.method==='GET'&&url.pathname==='/admin/member-lab/versions.css'){try{const css=await readFile(new URL('../admin/member-lab/versions.css',import.meta.url));res.writeHead(200,{'Content-Type':mime['.css'],'Cache-Control':'no-store'});res.end(css);}catch{res.writeHead(404);res.end('Not found');}return;}
 if(req.method!=='GET'||!url.pathname.startsWith('/admin/member-space-next/')){res.writeHead(404);res.end();return;}
 try{const relative=decodeURIComponent(url.pathname.slice('/admin/member-space-next/'.length))||'index.html';const absolute=path.resolve(root,relative);if(!absolute.startsWith(root)||!mime[path.extname(absolute)])throw Error('Not found');let data=await readFile(absolute);if(visual&&relative==='index.html')data=data.toString().replace('</head>','<script>window.BGC_VISUAL_FIXTURE=true;</script></head>');res.writeHead(200,{'Content-Type':mime[path.extname(absolute)],'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'same-origin'});res.end(data);}catch{res.writeHead(404);res.end('Not found');}
});
server.listen(port,'127.0.0.1',()=>console.log(`${visual?'Read-only visual fixture; no wallet or API credentials':'Firebase administrator gate'}: http://127.0.0.1:${port}/admin/member-space-next/`));
server.on('error',e=>{console.error(e.message);process.exitCode=1;});
