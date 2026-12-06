import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
const execFileAsync = promisify(execFile);

const ROOT = process.cwd();
const round = process.argv[2] || 'r01';
const outDir = path.join(ROOT, 'cook', 'stills', round);
const cmpDir = path.join(ROOT, 'cook', 'compare', round);
fs.mkdirSync(outDir, { recursive: true });
fs.mkdirSync(cmpDir, { recursive: true });

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.css': 'text/css',
};

const server = http.createServer((req, res) => {
  const urlPath = (req.url || '/').split('?')[0];
  const filePath = path.join(ROOT, urlPath === '/' ? 'index.html' : urlPath);
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    res.writeHead(404);
    res.end('Not found');
    return;
  }
  const ext = path.extname(filePath);
  res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
  fs.createReadStream(filePath).pipe(res);
});

await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const { port } = server.address();
const chrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

const shots = ['S01', 'S02', 'S03', 'S04'];
for (const shot of shots) {
  const outFile = path.join(outDir, `${shot}.png`);
  await execFileAsync(chrome, [
    '--headless=new',
    '--disable-gpu',
    '--no-sandbox',
    '--hide-scrollbars',
    '--window-size=960,540',
    `--screenshot=${outFile}`,
    `http://127.0.0.1:${port}/index.html?shot=${shot}`,
  ], { timeout: 15000 });
  console.log(`Captured ${outFile}`);
}

server.close();

// Build side-by-side comparison grid
const sbs = '/Users/ntwkkm/.gemini/config/skills/cook/scripts/side-by-side.mjs';
const refs = path.join(ROOT, 'cook', 'refs');
await execFileAsync('node', [
  sbs,
  '--out', path.join(cmpDir, 'all.jpg'),
  path.join(refs, 'R01_silksong_moss.jpg'), path.join(outDir, 'S01.png'),
  path.join(refs, 'R03_hk_dash.png'), path.join(outDir, 'S02.png'),
  path.join(refs, 'R10_ori_forest.png'), path.join(outDir, 'S03.png'),
  path.join(refs, 'R04_hk_map.png'), path.join(outDir, 'S04.png'),
]);
console.log(`Side-by-side saved: ${path.join(cmpDir, 'all.jpg')}`);
