// '깃허브에 올리기.cmd'가 부른다. 이 폴더의 코드를 GitHub 레포에 올린다. 다시 누르면 바뀐 것만 더 올린다.
// .gitignore에 적힌 것(키, 기록, 접속 코드)은 빠지고, 올리기 직전에 키가 섞였는지 한 번 더 검사한다. 힘으로 덮어쓰기(force push)는 하지 않는다.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { createInterface } from 'node:readline/promises';

const APP = path.dirname(import.meta.dirname), TOOLS = path.join(APP, '.tools'), OOPS = path.join(TOOLS, 'github-error.txt'), NAME = 'daecheong-debris', ABOUT = '대청댐 부유물, 어디부터 치울지 알려 주는 웹 서비스';
const FIRST = '댐에 걸렸水: 대청댐 부유물 관리 웹 서비스\n\nCo-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>\n';
// 이 이름이 하나라도 섞이면 올리지 않는다
const NEVER = /(^|\/)(\.env(?!\.example$)[^/]*|\.data|\.tools|\.railway|node_modules|\.next|배포 주소\.txt|API 키\.txt|SEIAX[^/]*)(\/|$)/;

const say = s => console.log(s.split('\n').map(l => (l ? `  ${l}` : l)).join('\n')), stop = s => { throw Object.assign(new Error(s), { plain: true }); };
const auto = process.env.GITHUB_YES; // 시험할 때만 쓴다: 'private'나 'public'
const ask = async q => { const rl = createInterface({ input: process.stdin, output: process.stdout }), a = await rl.question(`  ${q}`); rl.close(); return a.trim(); };
const web = url => { if (process.env.NO_OPEN !== '1' && process.platform === 'win32') spawnSync('cmd', ['/c', 'start', '', url], { stdio: 'ignore', windowsHide: true }); };

/** git과 gh를 찾는다: 이 PC에 설치된 것, 없으면 OpenCode 앱에 들어 있는 것 */
function find(name, env, inside) {
  if (process.env[env]) return process.env[env].split('|');
  const r = spawnSync(process.platform === 'win32' ? 'where' : 'which', [name], { encoding: 'utf8' }), hit = r.status === 0 && r.stdout.split(/\r?\n/)[0].trim();
  if (hit) return [hit];
  const box = path.join(process.env.APPDATA ?? '', 'ai.opencode.desktop', 'offline-tools');
  const dir = existsSync(box) && readdirSync(box).filter(d => d.startsWith(`${name}-`)).sort().reverse().map(d => path.join(box, d, inside)).find(f => existsSync(f));
  return dir ? [dir] : stop(`${name} 프로그램이 없어요. ${name === 'gh' ? 'https://cli.github.com' : 'https://git-scm.com'} 에서 설치한 뒤 다시 눌러 주세요.`);
}
let GIT, GH, env;
function run(bin, args, { show = false, may = false, input } = {}) {
  const r = spawnSync(bin[0], [...bin.slice(1), ...args], { cwd: APP, encoding: 'utf8', input, maxBuffer: 1e8, env, stdio: show ? 'inherit' : ['pipe', 'pipe', 'pipe'] });
  if (r.error) stop(`도구를 켜지 못했어요: ${r.error.message}`);
  if (r.status !== 0 && !may) stop(`'${args.filter(a => !a.startsWith('-')).slice(0, 2).join(' ')}' 단계에서 멈췄어요.${show ? '' : `\n${(r.stderr || r.stdout || '').trim().slice(-600)}`}`);
  return { ok: r.status === 0, out: r.stdout ?? '', err: r.stderr ?? '' };
}
const git = (args, o) => run(GIT, ['-c', 'core.quotepath=false', ...args], o), gh = (args, o) => run(GH, args, o);
const read = f => (existsSync(f) ? readFileSync(f, 'utf8') : '');

/** 올리면 안 되는 값: .env.local의 키, 접속 코드, 로그인 서명 값 */
function secrets() {
  const keys = read(path.join(APP, '.env.local')).split(/\r?\n/).map(l => l.match(/^\s*([A-Z_0-9]+)\s*=\s*(.*?)\s*$/)).filter(m => m && /KEY|TOKEN|CODE|SECRET/.test(m[1]) && m[1] !== 'DAM_CODE').map(m => m[2].replace(/^(['"])(.*)\1$/, '$2'));
  const memo = read(path.join(TOOLS, 'deploy.json')), code = memo && JSON.parse(memo).code;
  return [...keys, code, read(path.join(APP, '.data', 'secret')).trim()].filter(v => v && v.length > 5).flatMap(v => [v, encodeURIComponent(v)]);
}
/** 올릴 파일을 고르고 검사한다. 문제가 있으면 아무것도 올리지 않는다 */
function gather() {
  git(['add', '-A']);
  const list = git(['ls-files', '-z']).out.split('\0').filter(Boolean), hide = secrets();
  const bad = list.find(f => NEVER.test(f)) ?? list.find(f => { const t = existsSync(path.join(APP, f)) && readFileSync(path.join(APP, f)); return t && hide.some(v => t.includes(v)); });
  if (bad) { git(['reset', '-q'], { may: true }); stop(`'${bad}' 파일에 키나 접속 코드가 있어서 올리지 않았어요. 이 창의 글을 Claude에게 보여 주세요.`); }
  return list;
}

async function main() {
  GIT = find('git', 'GIT_BIN', 'cmd\\git.exe'); GH = find('gh', 'GH_BIN', 'bin\\gh.exe'); mkdirSync(TOOLS, { recursive: true });
  // git 설정은 이 PC 전체가 아니라 .tools 안에만 남긴다
  env = { ...process.env, PATH: `${path.dirname(GIT[0])}${path.delimiter}${process.env.PATH ?? process.env.Path}`, GIT_CONFIG_GLOBAL: path.join(TOOLS, 'gitconfig'), GIT_TERMINAL_PROMPT: '0', GH_NO_UPDATE_NOTIFIER: '1' }; delete env.Path;
  const again = existsSync(path.join(APP, '.git')) && git(['config', '--get', 'remote.origin.url'], { may: true }).out.trim();
  say(`\n${again ? `바뀐 것을 ${again.replace(/\.git$/, '')} 에 올려요.` : '이 프로젝트를 GitHub 레포로 올려요. 1~2분쯤 걸려요.'}\n
하는 일
 1. 브라우저에서 GitHub에 로그인해요(처음 한 번). 계정이 없으면 먼저 만들어 주세요.
 2. 코드, 소개 글(README), 화면 사진을 올려요.
 3. API 키, 접속 코드, 출동기록과 인수인계는 올리지 않아요.\n`);
  if (!auto && !/^y/i.test(await ask('계속할까요? (y를 누르고 Enter): '))) { say('\n올리지 않았어요.'); return; }

  if (!gh(['auth', 'status', '--hostname', 'github.com'], { may: true }).ok) {
    say('\nGitHub에 로그인해 주세요. 영어로 물으면 이렇게 하면 돼요.\n - Authenticate Git ...? → Enter\n - Press Enter to open ... → Enter. 열린 페이지에 여덟 글자 코드(XXXX-XXXX)를 붙여 넣어요. 이미 복사되어 있어요.\n');
    gh(['auth', 'login', '--hostname', 'github.com', '--git-protocol', 'https', '--web', '--clipboard'], { show: true });
  }
  const me = JSON.parse(gh(['api', 'user']).out), login = me.login;

  let repo = again && again.match(/github\.com\/(.+?)(\.git)?$/)?.[1], open = false;
  if (!repo) {
    let name = NAME;
    if (!auto) {
      say(`\n${login} 계정에 올려요.`);
      name = (await ask(`레포 이름(영어, 그냥 Enter를 누르면 ${NAME}): `)) || NAME;
      say('\n누가 볼 수 있게 할까요? 나중에 GitHub에서 바꿀 수 있어요.\n 1. 나만 보기(비공개)\n 2. 누구나 보기(공개). K-water 로고와 방울이도 함께 공개돼요.');
      open = (await ask('번호(그냥 Enter를 누르면 1): ')) === '2';
    } else open = auto === 'public';
    if (!/^[A-Za-z0-9._-]{1,100}$/.test(name)) stop('레포 이름에는 영어, 숫자, -, _, . 만 쓸 수 있어요.');
    repo = `${login}/${name}`;
    if (gh(['api', `repos/${repo}`], { may: true }).ok) stop(`${repo} 레포가 이미 있어요. 다시 눌러서 다른 이름을 적어 주세요.`);
  }

  say('\n1/3 올릴 파일을 고르고 검사해요.');
  if (!existsSync(path.join(APP, '.git'))) git(['init', '-q', '-b', 'main']);
  for (const [k, v] of [['user.name', login], ['user.email', `${me.id}+${login}@users.noreply.github.com`], ['core.autocrlf', 'false']]) git(['config', k, v]); // 진짜 메일 주소 대신 GitHub이 주는 가림 주소를 쓴다
  const list = gather(), born = git(['rev-parse', '--verify', '-q', 'HEAD'], { may: true }).ok;
  if (!git(['diff', '--cached', '--quiet'], { may: true }).ok) git(['commit', '-q', '-F', '-'], { input: born ? `앱 고침 (${new Date().toLocaleString('sv-SE', { timeZone: 'Asia/Seoul' }).slice(0, 16)})\n` : FIRST });
  say(`파일 ${list.length}개에 키와 접속 코드가 없는 것을 확인했어요.`);

  if (!again) { say(`2/3 ${open ? '공개' : '비공개'} 레포를 만들어요.`); gh(['repo', 'create', repo, open ? '--public' : '--private', '--description', ABOUT]); git(['remote', 'add', 'origin', `https://github.com/${repo}.git`]); }
  say('3/3 올려요.');
  const helper = `!'${GH[0].replaceAll('\\', '/')}' auth git-credential`, up = git(['-c', 'credential.helper=', '-c', `credential.helper=${helper}`, 'push', '-u', 'origin', 'main'], { may: true });
  if (!up.ok) stop(/rejected|non-fast-forward|fetch first/.test(up.err) ? 'GitHub에서 따로 고친 것이 있어서 올리지 않았어요. 덮어쓰지 않으려고 멈췄으니 이 창의 글을 Claude에게 보여 주세요.' : `올리지 못했어요.\n${up.err.trim().slice(-600)}`);

  const info = JSON.parse(gh(['api', `repos/${repo}`]).out), there = JSON.parse(gh(['api', `repos/${repo}/git/trees/main?recursive=1`]).out).tree.filter(t => t.type === 'blob').map(t => t.path), url = `https://github.com/${repo}`;
  const same = there.length === list.length && !there.some(f => NEVER.test(f));
  say(`\n ${same ? '확인함' : '안 됨  '}  GitHub에 있는 파일 ${there.length}개, 키 파일 없음\n 확인함  ${info.private ? '나만 볼 수 있음(비공개)' : '누구나 볼 수 있음(공개)'}\n\n다 올렸어요.\n\n주소: ${url}\n\n앱을 고친 뒤 다시 누르면 바뀐 것만 올라가요.${info.private ? `\n다른 사람에게 보여 주려면 ${url}/settings/access 에서 초대하세요.` : ''}\n`);
  rmSync(OOPS, { force: true }); web(url);
}

try { await main(); } catch (e) { if (existsSync(TOOLS)) writeFileSync(OOPS, `${new Date().toISOString()}\n${e.message}\n`); say(`\n${e.plain ? e.message : `문제가 생겼어요: ${e.message}`}\n\n다시 누르면 멈춘 곳부터 이어서 해요.\n`); process.exitCode = 1; }
