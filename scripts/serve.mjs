// '서버 켜기.cmd'가 부른다. 바뀐 것이 있으면 다시 빌드하고, 같은 와이파이의 휴대폰에서도 열리게 서버를 켠다.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, readdirSync, statSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import path from 'node:path';

const APP = path.dirname(import.meta.dirname), PORT = process.env.PORT || '3000', HOME = `http://localhost:${PORT}`, NEXT = path.join(APP, 'node_modules/next/dist/bin/next');
const show = () => { if (process.env.NO_OPEN !== '1' && process.platform === 'win32') spawn('cmd', ['/c', 'start', '', HOME], { stdio: 'ignore', windowsHide: true }); };
const up = () => fetch(HOME, { signal: AbortSignal.timeout(5000) }).then(async r => ({ on: true, ours: (await r.text()).includes('댐에 걸렸水') }), () => ({ on: false, ours: false }));
/** 폴더에서 가장 늦게 바뀐 때 */
const newest = p => (!existsSync(p) ? 0 : statSync(p).isDirectory() ? Math.max(statSync(p).mtimeMs, ...readdirSync(p).map(f => newest(path.join(p, f)))) : statSync(p).mtimeMs);

const was = await up();
if (was.on) {
  console.log(was.ours ? `\n  서버가 이미 켜져 있어요. ${HOME} 을 열게요.\n  휴대폰에서 안 열리면, 먼저 켜 둔 서버를 끄고 이 파일을 다시 눌러 주세요.\n` : `\n  다른 프로그램이 ${PORT}번을 쓰고 있어요. 그 프로그램을 끄고 다시 눌러 주세요.\n`);
  if (was.ours) show();
  process.exit(was.ours ? 0 : 1);
}
if (!existsSync(NEXT)) { console.log('\n  필요한 파일이 아직 없어요. 이 폴더에서 npm install 을 먼저 한 번 해 주세요.\n'); process.exit(1); }

const done = newest(path.join(APP, '.next/BUILD_ID')), made = Math.max(...['app', 'components', 'lib', 'public', 'next.config.ts', 'package.json', '.env.local'].map(f => newest(path.join(APP, f))));
if (done < made) {
  console.log('\n  화면을 준비하고 있어요. 잠시만 기다려 주세요…\n');
  const b = spawnSync(process.execPath, [NEXT, 'build', APP], { cwd: APP, stdio: ['ignore', 'ignore', 'inherit'] });
  if (b.status !== 0) { console.log('\n  화면을 준비하지 못했어요. 위에 나온 글을 Claude에게 보여 주세요.\n'); process.exit(1); }
}

const p = spawn(process.execPath, [NEXT, 'start', APP, '-H', '0.0.0.0', '-p', PORT], { cwd: APP, stdio: ['ignore', 'ignore', 'inherit'] });
p.on('exit', c => process.exit(c ?? 0));
for (let i = 0; i < 60 && !(await up()).on; i++) await new Promise(r => setTimeout(r, 500));
const ips = Object.values(networkInterfaces()).flat().filter(a => a.family === 'IPv4' && !a.internal).map(a => a.address);
console.log(`\n  서버가 켜졌어요. 이 창을 닫으면 꺼져요.\n\n  이 PC에서 열기:   ${HOME}\n  휴대폰에서 열기:  같은 와이파이에 연결하고, 로그인 화면의 QR을 찍어 주세요.${ips.length ? '' : '\n                    (지금은 PC가 와이파이에 연결되어 있지 않아요)'}\n`);
show();
