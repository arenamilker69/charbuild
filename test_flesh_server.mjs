import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import { spawn } from 'node:child_process';

// pick a free port at runtime so leftover sandbox servers never collide
const net = await import('node:net');
const port = await new Promise((resolve, reject) => {
  const probe = net.createServer();
  probe.listen(0, '127.0.0.1', () => { const assigned = probe.address().port; probe.close(() => resolve(assigned)); });
  probe.on('error', reject);
});
const fleshPath = 'flesh.json';
const backup = fs.readFileSync(fleshPath, 'utf8');
const request = (method, path, body) => new Promise((resolve, reject) => {
  const data = body === undefined ? null : JSON.stringify(body);
  const req = http.request(`http://127.0.0.1:${port}${path}`, {
    method, headers: data ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) } : {}
  }, res => {
    let raw = '';
    res.on('data', chunk => { raw += chunk; });
    res.on('end', () => {
      let parsed = null;
      try { parsed = raw ? JSON.parse(raw) : null; } catch { parsed = raw; }
      resolve({ status: res.statusCode, body: parsed });
    });
  });
  req.on('error', reject);
  if (data) req.write(data);
  req.end();
});

const server = spawn('python3', ['-u', 'serve_skeleton_studio.py', String(port), '127.0.0.1'], { stdio: ['ignore', 'pipe', 'pipe'] });
server.stderr.on('data', chunk => process.stderr.write(`[server] ${chunk}`));
await new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error('server startup timed out')), 10000);
  const ready = () => { clearTimeout(timer); resolve(); };
  server.stdout.on('data', chunk => {
    if (String(chunk).includes('Serving Skeleton Studio')) setTimeout(ready, 600);
    else process.stdout.write(`[server] ${chunk}`);
  });
  server.on('error', reject);
  server.on('exit', code => { if (code) reject(new Error(`server exited ${code}`)); });
});
try {
  const initial = await request('GET', '/api/flesh');
  assert.equal(initial.status, 200);
  assert.ok(initial.body.flesh === null || typeof initial.body.flesh === 'object');

  const payload = { flesh: { male: { points: [{ id: 1, bone: 'Head', local: [0, 0.5, 0], pair: null }], edges: [], nextId: 2 }, female: { points: [], edges: [], nextId: 1 } } };
  const posted = await request('POST', '/api/flesh', payload);
  assert.equal(posted.status, 200);
  assert.equal(posted.body.ok, true);
  assert.ok(fs.readFileSync(fleshPath, 'utf8').includes('SkeletonFitFlesh'));

  const readBack = await request('GET', '/api/flesh');
  assert.deepEqual(readBack.body.flesh, payload.flesh);

  const bad = await request('POST', '/api/flesh', { nope: true });
  assert.equal(bad.status, 400);
  const missingFile = await request('GET', '/api/nope.txt');
  assert.equal(missingFile.status, 404);
} finally {
  fs.writeFileSync(fleshPath, backup);
  server.kill('SIGTERM');
}
console.log('Flesh persistence server test passed!');
