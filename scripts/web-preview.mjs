// Shows the app in a browser for design checks: starts Expo for web and puts a small proxy in
// front that adds the two headers SQLite needs there (shared memory). Local use only.
//   node scripts/web-preview.mjs   then open http://localhost:8099
import { spawn } from 'node:child_process';
import http from 'node:http';
import net from 'node:net';

const PORT = 8099;
const EXPO_PORT = 8098;
const root = new URL('..', import.meta.url).pathname;

const expo = spawn('npx', ['expo', 'start', '--web', '--port', String(EXPO_PORT)], {
  cwd: root,
  stdio: ['ignore', 'inherit', 'inherit'],
  env: { ...process.env, BROWSER: 'none', CI: '' },
});

const server = http.createServer((request, response) => {
  const upstream = http.request(
    {
      host: 'localhost',
      port: EXPO_PORT,
      path: request.url,
      method: request.method,
      headers: request.headers,
    },
    (answer) => {
      response.writeHead(answer.statusCode ?? 502, {
        ...answer.headers,
        'cross-origin-opener-policy': 'same-origin',
        'cross-origin-embedder-policy': 'credentialless',
      });
      answer.pipe(response);
    },
  );
  upstream.on('error', () =>
    response.writeHead(502).end('Expo is still starting. Reload in a moment.'),
  );
  request.pipe(upstream);
});
// Live reload runs over web sockets.
server.on('upgrade', (request, socket, head) => {
  const upstream = net.connect(EXPO_PORT, 'localhost', () => {
    const headers = Object.entries(request.headers).map(([name, value]) => `${name}: ${value}`);
    upstream.write(`${request.method} ${request.url} HTTP/1.1\r\n${headers.join('\r\n')}\r\n\r\n`);
    upstream.write(head);
    upstream.pipe(socket).pipe(upstream);
  });
  upstream.on('error', () => socket.destroy());
  socket.on('error', () => upstream.destroy());
});
server.listen(PORT, 'localhost', () => console.log(`Preview: http://localhost:${PORT}`));

const stop = () => {
  expo.kill();
  process.exit();
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
