import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';

export const marker = 'vhouse-deployment-smoke-20261221';
export function application() {
  let checks = 0;
  return createServer((request, response) => {
    response.setHeader('Cache-Control', 'no-store');
    if (request.url === '/api/health') {
      response.writeHead(200, { 'Content-Type': 'application/json' });
      response.end(JSON.stringify({ status: 'ok', marker }));
    } else if (request.url === '/api/check' && request.method === 'POST') {
      response.writeHead(200, { 'Content-Type': 'application/json' });
      response.end(JSON.stringify({ checks: ++checks, marker }));
    } else if (request.url === '/' && request.method === 'GET') {
      response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      response.end(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Vhouse deployment check</title><style>body{font:18px/1.6 system-ui;background:#090a0c;color:#f4f4f5;max-width:680px;margin:12vh auto;padding:24px}small{color:#d5fa62}button{background:#d5fa62;color:#090a0c;padding:14px 20px;font:inherit;border:0;border-radius:8px;cursor:pointer}p{color:#b4bac4}</style><main><small>VHOUSE · DEPLOYMENT TEST</small><h1>Your application is live.</h1><p>This fresh application started without a Git repository or a vhouse project. Its website and API run together without a database or extra dependencies.</p><button id="check">Test the backend</button><p id="result" role="status">Ready to verify.</p></main><script>document.getElementById('check').onclick=async()=>{const r=document.getElementById('result');try{const response=await fetch('/api/check',{method:'POST'});const data=await response.json();if(!response.ok||data.marker!=='${marker}')throw new Error();r.textContent='Backend verified. Checks: '+data.checks;}catch{r.textContent='Backend verification failed.'}}</script></html>`);
    } else { response.writeHead(404); response.end('Not found'); }
  });
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const server = application().listen(Number(process.env.PORT ?? 8080), '0.0.0.0', () => {
    process.send?.({ port: server.address().port });
  });
}
