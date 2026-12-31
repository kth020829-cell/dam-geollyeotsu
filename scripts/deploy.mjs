// '인터넷에 올리기.cmd'가 부른다. 앱을 Railway(railway.com)에 올려 인터넷에서 열리게 한다. 다시 누르면 같은 주소에 새 화면을 올린다.
// 올리는 것은 SEND에 적은 것뿐이다. .env.local(키)과 .data(기록)는 올리지 않고, 키는 서버의 환경 변수로만 넣는다.
import { spawnSync } from 'node:child_process';
import { createHash, randomInt } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createInterface } from 'node:readline/promises';

const APP = path.dirname(import.meta.dirname), TOOLS = path.join(APP, '.tools'), MEMO = path.join(TOOLS, 'deploy.json'), NOTE = path.join(APP, '배포 주소.txt'), NAME = 'daecheong-debris', SERVICE = 'web', ENV = 'production';
const SEND = ['app', 'components', 'lib', 'public', 'package.json', 'package-lock.json', 'next.config.ts', 'tsconfig.json'];
const KEYS = ['LLM_BASE_URL', 'LLM_API_KEY', 'LLM_MODEL', 'DATA_GO_KR_KEY', 'DATA_GO_KR_KEY2', 'DAM_CODE'];
// Railway가 만든 올리기 도구. 내려받은 파일이 바뀌지 않았는지 sha256으로 확인한다
const CLI = { url: 'https://github.com/railwayapp/cli/releases/download/v5.91.2/railway-v5.91.2-x86_64-pc-windows-msvc.zip', sha: 'd5d704c6ee1ce0e231ecf939bcf169e1b2bc9851af9c807a94e7fb58387db49c', exe: path.join(TOOLS, 'railway-5.91.2.exe') };

const say = s => console.log(s.split('\n').map(l => (l ? `  ${l}` : l)).join('\n')), stop = s => { throw Object.assign(new Error(s), { plain: true }); };
const cmd = process.env.RAILWAY_BIN?.split('|') ?? [CLI.exe]; // RAILWAY_BIN은 시험할 때만 쓴다
const PLANS = 'https://railway.com/workspace/plans', OOPS = path.join(TOOLS, 'last-error.txt');
let work = '';
/** 도구를 부른다. show: 화면에 그대로 보여주고 담당자가 답할 수 있게 한다. input: 키처럼 명령줄에 남기지 않을 값 */
function rail(args, { show = false, input, may = false } = {}) {
  const r = spawnSync(cmd[0], [...cmd.slice(1), ...args], { cwd: work, encoding: 'utf8', input, stdio: show ? 'inherit' : ['pipe', 'pipe', 'pipe'], env: { ...process.env, RAILWAY_NO_TELEMETRY: '1' } });
  if (r.error) stop(`올리기 도구를 켜지 못했어요: ${r.error.message}`);
  if (r.status !== 0 && !may) stop(`'${args.slice(0, 2).join(' ')}' 단계에서 멈췄어요.${show ? '' : `\n${(r.stderr || r.stdout || '').trim().slice(-600)}`}`);
  return { ok: r.status === 0, out: r.stdout ?? '', err: r.stderr ?? '' };
}
const web = url => { if (process.env.NO_OPEN !== '1' && process.platform === 'win32') spawnSync('cmd', ['/c', 'start', '', url], { stdio: 'ignore', windowsHide: true }); };
const ask = async q => { const rl = createInterface({ input: process.stdin, output: process.stdout }), a = await rl.question(`  ${q}`); rl.close(); return a.trim(); };
/** 프로젝트를 만들고 ID를 돌려준다. 요금제를 아직 고르지 않은 계정이면 고를 때까지 기다린다 */
async function project() {
  for (;;) {
    const r = rail(['init', '--name', NAME, '--json'], { may: true }), t = r.err + r.out;
    if (r.ok) return json(r.out)?.id;
    if (t.includes('--workspace required')) { rail(['init', '--name', NAME], { show: true }); return json(rail(['status', '--json']).out)?.id; }
    if (!/trial has expired|select a plan/i.test(t)) stop(`프로젝트를 만들지 못했어요.\n${t.trim().slice(-600)}`);
    say(`\n아직 Railway 요금제를 고르지 않았어요. 열리는 페이지에서 무료(Free)를 고른 뒤 이 창으로 돌아와 주세요.\n${PLANS}\n`); web(PLANS);
    if (process.env.DEPLOY_YES === '1') stop('요금제를 고른 뒤 다시 해 주세요.');
    await ask('골랐으면 Enter를 눌러 주세요: ');
  }
}
const json = s => { try { return JSON.parse(s.slice(s.search(/[[{]/))); } catch { return null; } };

async function getTool() {
  if (process.env.RAILWAY_BIN || existsSync(CLI.exe)) return;
  if (process.platform !== 'win32' || process.arch !== 'x64') stop('이 파일은 64비트 Windows에서만 써요. 다른 PC에서는 railway.com 안내대로 도구를 설치해 주세요.');
  say('올리기 도구를 내려받고 있어요…');
  const zip = Buffer.from(await (await fetch(CLI.url, { signal: AbortSignal.timeout(120_000) })).arrayBuffer());
  if (createHash('sha256').update(zip).digest('hex') !== CLI.sha) stop('내려받은 도구가 원래 파일과 달라서 쓰지 않았어요. 잠시 뒤에 다시 해 주세요.');
  const box = mkdtempSync(path.join(tmpdir(), 'dam-tool-'));
  try {
    writeFileSync(path.join(box, 't.zip'), zip);
    const r = spawnSync(path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe'), ['-xf', 't.zip'], { cwd: box }), exe = files(box).find(f => /.exe$/i.test(f));
    if (r.status !== 0 || !exe) stop('도구의 압축을 풀지 못했어요.');
    cpSync(exe, CLI.exe);
  } finally { rmSync(box, { recursive: true, force: true }); }
}

/** .env.local의 값. 화면에는 이름만 보여준다 */
function readEnv() {
  const f = path.join(APP, '.env.local'); if (!existsSync(f)) return {};
  return Object.fromEntries(readFileSync(f, 'utf8').split(/\r?\n/).map(l => l.match(/^\s*([A-Z_0-9]+)\s*=\s*(.*?)\s*$/)).filter(Boolean).map(m => [m[1], m[2].replace(/^(['"])(.*)\1$/, '$2')]));
}
const files = p => (statSync(p).isDirectory() ? readdirSync(p).flatMap(f => files(path.join(p, f))) : [p]);
/** 올릴 파일만 새 폴더에 모은다. 도구는 Git 저장소가 아닌 폴더의 .gitignore를 보지 않으므로, 앱 폴더에서 바로 올리면 키와 기록도 올라간다 */
function gather(env) {
  for (const f of SEND) cpSync(path.join(APP, f), path.join(work, f), { recursive: true, filter: p => p === path.join(APP, f) || !path.basename(p).startsWith('.') });
  const hide = Object.entries(env).filter(([k, v]) => /KEY|TOKEN/.test(k) && v.length > 7).flatMap(([, v]) => [v, encodeURIComponent(v)]), all = files(work);
  const bad = all.find(f => { const t = readFileSync(f); return hide.some(v => t.includes(v)); });
  if (bad) stop(`'${path.relative(work, bad)}' 파일에 키가 적혀 있어서 올리지 않았어요. 키를 지우고 다시 해 주세요.`);
  return all.length;
}
/** 헷갈리는 글자(0, o, 1, l, i)를 뺀 여덟 글자 */
const newCode = () => Array.from({ length: 8 }, () => 'abcdefghjkmnpqrstuvwxyz23456789'[randomInt(31)]).join('');

/** 올린 주소가 정말 되는지 확인한다: 화면, 접속 코드, 기록 저장, 실측 자료 */
async function check(url, code) {
  const get = (p, o = {}) => fetch(url + p, { signal: AbortSignal.timeout(25_000), ...o }), login = c => get('/api/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: me.id, pw: me.pw, code: c }) });
  const { STAFF } = await import('../lib/staff.ts'), me = STAFF[0];
  let on = false;
  for (let i = 0; i < 45 && !on; i++) { on = await get('/').then(async r => r.ok && (await r.text()).includes('댐에 걸렸水'), () => false); if (!on) await new Promise(r => setTimeout(r, 4000)); }
  if (!on) return [['화면', false]];
  const status = r => r.then(x => x.status, () => 0), now = await get('/api/now').then(r => r.json(), () => null);
  return [['화면', true], ['틀린 접속 코드 막기', (await status(login('wrong-code'))) === 403], ['로그인과 기록 저장 공간', (await status(login(code))) === 200], ['댐 수위와 방류(실측)', now?.dam?.source === '실측'], ['날씨(실측)', !!now?.weather?.source]];
}

async function main() {
  const env = readEnv(), memo = existsSync(MEMO) ? JSON.parse(readFileSync(MEMO, 'utf8')) : {}, keep = () => writeFileSync(MEMO, JSON.stringify(memo, null, 2)), have = KEYS.filter(k => env[k]);
  say(`\n${memo.url ? `지금 주소(${memo.url})에 새 화면을 올려요.` : '이 앱을 인터넷에 올려요. 처음이면 5~10분쯤 걸려요.'}\n
하는 일
 1. Railway의 올리기 도구를 github.com에서 내려받아요(8.0MB, 처음 한 번).
 2. 브라우저에서 Railway에 로그인하고 요금제(무료는 Free)를 골라요. 약관도 직접 확인해 주세요.
 3. 앱 파일을 올려요. 이 PC의 출동기록과 인수인계는 올리지 않아요.
 4. .env.local의 값(${have.join(', ') || '없음'})을 Railway 서버에 저장해요.
 5. 누구나 열 수 있는 주소가 생겨요. 로그인하려면 접속 코드가 있어야 해요.\n`);
  if (!env.LLM_API_KEY || !env.DATA_GO_KR_KEY) say('빠진 키가 있어요. 없는 키의 기능은 저장된 값과 기본 답변으로 작동해요.\n');
  if (process.env.DEPLOY_YES !== '1') if (!/^y/i.test(await ask('계속할까요? (y를 누르고 Enter): '))) { say('\n올리지 않았어요.'); return; }

  mkdirSync(TOOLS, { recursive: true }); await getTool();
  if (!rail(['whoami'], { may: true }).ok) { say('\n브라우저에서 Railway에 로그인해 주세요. 끝나면 여기서 저절로 이어져요.\n'); rail(['login'], { show: true }); }

  if (!memo.project) {
    say('\n1/5 프로젝트를 만들어요. 다 될 때까지 이 창을 닫지 마세요.');
    memo.project = await project(); if (!memo.project) stop('만든 프로젝트를 찾지 못했어요. railway.com에서 프로젝트가 생겼는지 봐 주세요.'); keep();
  } else if (!memo.service) rail(['link', '--project', memo.project, '--environment', ENV, '--json']);
  if (!memo.service) { const made = json(rail(['add', '--service', SERVICE, '--json']).out); if (!made?.id) stop('서버 자리를 만들지 못했어요.'); memo.service = made.id; keep(); }
  const at = ['--project', memo.project, '--environment', ENV, '--service', memo.service];
  if (!memo.volume) { say('2/5 기록을 저장할 공간을 만들어요.'); const v = json(rail(['volume', ...at, 'add', '--mount-path', '/data', '--json']).out); if (!v?.id) stop('저장 공간을 만들지 못했어요.'); memo.volume = v.id; keep(); }

  say('3/5 키와 설정을 저장해요.'); memo.code ??= newCode(); keep();
  const set = { ...Object.fromEntries(have.map(k => [k, env[k]])), NEXT_PUBLIC_USE_SERVER: '1', DATA_DIR: '/data', ACCESS_CODE: memo.code, RAILPACK_NODE_VERSION: '26', NEXT_TELEMETRY_DISABLED: '1' };
  for (const [k, v] of Object.entries(set)) rail(['variable', 'set', k, '--stdin', '--skip-deploys', ...at], { input: v });
  if (!memo.url) { const d = json(rail(['domain', ...at, '--json']).out), url = d?.domain ?? d?.domains?.[0]; if (!url) stop('주소를 받지 못했어요.'); memo.url = String(url).replace(/\/+$/, ''); keep(); }

  say(`4/5 파일 ${gather(env)}개를 올리고 화면을 만들어요. 몇 분 걸려요.\n`); rail(['up', '--ci', ...at], { show: true });
  say('\n5/5 잘 열리는지 확인해요.'); const list = await check(memo.url, memo.code), link = `${memo.url}/#k=${memo.code}`;
  list.forEach(([n, ok]) => say(` ${ok ? '확인함' : '안 됨  '}  ${n}`));
  if (!list[0][1]) stop(`올렸지만 화면이 아직 안 열려요. 1~2분 뒤에 ${memo.url} 을 열어 보고, 그래도 안 되면 이 창의 글을 Claude에게 보여 주세요.`);
  writeFileSync(NOTE, `주소: ${memo.url}\r\n접속 코드: ${memo.code}\r\n코드가 들어 있는 링크: ${link}\r\n\r\n링크를 받은 사람은 누구나 로그인해 기록을 바꾸고 AI를 쓸 수 있어요. 함께 쓸 사람에게만 주세요.\r\n앱을 고친 뒤에는 '인터넷에 올리기.cmd'를 다시 누르면 같은 주소에 올라가요.\r\n그만 쓰려면 railway.com에서 '${NAME}' 프로젝트를 지우세요. 기록도 함께 지워져요.\r\n`, 'utf8');
  say(`\n다 올렸어요.\n\n주소:       ${memo.url}\n접속 코드:  ${memo.code}\n\n두 가지 모두 '배포 주소.txt'에도 적어 두었어요. 휴대폰은 로그인 화면의 QR을 찍으면 코드까지 들어가요.${list.every(l => l[1]) ? '' : `\n'안 됨'이 있으면 이 창의 글을 Claude에게 보여 주세요.`}\n`);
  rmSync(OOPS, { force: true }); web(link);
}

work = mkdtempSync(path.join(tmpdir(), 'dam-up-'));
try { await main(); } catch (e) { if (existsSync(TOOLS)) writeFileSync(OOPS, `${new Date().toISOString()}\n${e.message}\n`); say(`\n${e.plain ? e.message : `문제가 생겼어요: ${e.message}`}\n\n다시 누르면 멈춘 곳부터 이어서 해요.\n`); process.exitCode = 1; } finally { rmSync(work, { recursive: true, force: true }); }
