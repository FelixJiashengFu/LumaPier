#!/usr/bin/env node
import { spawn } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { readFileSync, realpathSync, statSync } from 'node:fs';
import { request } from 'node:http';
import { constants } from 'node:os';
import { clientToken } from './local.mjs';
import { delimiter, dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { providers as clients, states as phases } from '../public/model.js';

export const providers = Object.keys(clients);
export const states = Object.keys(phases);
const entry = fileURLToPath(import.meta.url);
const executable = process.execPath.split(sep).join('/');
const help = [
  'LumaPier  ·  本地状态桥',
  '  node src/bridge.mjs run <provider> -- <program> [args...]',
  '  node src/bridge.mjs set <provider> <state> [简短说明] [--id <id>]',
  '  node src/bridge.mjs hooks <codex|claude|gemini|antigravity>  (仅生成配置)',
  '  node src/bridge.mjs hook <provider>  (从标准输入读取事件)',
  '  node src/bridge.mjs dsh-patch  (仅生成 DeepSeek Harness MCP 配置)',
  'provider  ' + providers.join(' | '),
  'state     ' + states.join(' | '),
].join('\n');

// Explicit loopback and a fresh direct socket. No user-defined URLs, redirects or proxy.
export async function report(event) {
  try {
    const port = Number(process.env.LUMAPIER_PORT || 47631);
    if (!Number.isInteger(port) || port < 1 || port > 65535) return false;
    const signal = AbortSignal.timeout(600);
    const token = await clientToken(signal);
    if (!token) return false;
    const body = JSON.stringify(event);
    return await new Promise(resolveReport => {
      const req = request({
        host: '127.0.0.1', port, method: 'POST', path: '/api/events', agent: false, signal,
        headers: {
          'Authorization': 'Bearer ' + token, 'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(body),
        },
      }, res => {
        resolveReport(res.statusCode >= 200 && res.statusCode < 300);
        res.destroy();
      });
      req.on('error', () => resolveReport(false));
      req.end(body);
    });
  } catch {
    return false;
  }
}

// .cmd launchers cannot safely consume arbitrary prompts through cmd.exe.
// Resolve known npm shims to their actual executables and keep an argv array.
function windowsProgram(command, args) {
  const explicit = /[\\/:]/.test(command);
  const dirs = explicit ? [''] : (process.env.PATH || '').split(delimiter).filter(Boolean);
  const suffixes = extname(command) ? [''] : ['.exe', '.com', '.cmd', '.bat'];
  for (const dir of dirs) {
    for (const suffix of suffixes) {
      const file = resolve(dir.replace(/^"|"$/g, ''), command + suffix);
      const stat = statSync(file, { throwIfNoEntry: false });
      if (!stat?.isFile()) continue;
      if (/\.(exe|com)$/i.test(file)) return [file, args];
      if (!/\.(cmd|bat)$/i.test(file) || stat.size > 65536) throw new Error('shim');
      const shim = readFileSync(file, 'utf8');
      const match = shim.match(/"%(?:dp0%\\|~dp0)(node_modules\\[^"\r\n%]+\.(?:[mc]?js|exe))"\s+%\*\s*$/im);
      if (match) {
        const root = join(dirname(file), 'node_modules') + sep;
        const program = resolve(dirname(file), match[1]);
        if (!program.startsWith(root)) throw new Error('shim');
        return /\.exe$/i.test(program) ? [program, args] : [process.execPath, [program, ...args]];
      }
      throw new Error('shim');
    }
  }
  throw new Error('missing');
}

async function run(provider, command, args) {
  const id = 'run-' + provider + '-' + randomBytes(8).toString('hex');
  const send = (state, detail) => report({ provider, id, state, detail, source: 'cli' });
  let child;
  try {
    const [exe, argv] = process.platform === 'win32'
      ? windowsProgram(command, args) : [command, args];
    const env = { ...process.env };
    delete env.LUMAPIER_TOKEN;
    child = spawn(exe, argv, { env, stdio: 'inherit', shell: false });
    await new Promise((ok, fail) => {
      child.once('spawn', ok);
      child.once('error', fail);
    });
  } catch (err) {
    const shim = err.message === 'shim';
    console.error(shim ? '不支持此脚本启动器。请指定 .exe 或 node 与脚本路径。' : '无法启动命令，请检查路径和权限。');
    await send('error', '命令未启动');
    return shim || err.code === 'EACCES' ? 126 : 127;
  }
  const forward = signal => {
    // Ctrl+C already reaches both processes on the shared Windows console.
    if (process.platform !== 'win32' || signal !== 'SIGINT') child.kill(signal);
  };
  process.on('SIGINT', forward);
  process.on('SIGTERM', forward);
  // Start the real command first. Serialize reports so a fast exit always wins.
  const tick = () => send('working', '命令运行中');
  let pending = tick();
  const timer = setInterval(() => { pending = pending.then(tick); }, 20000);
  const code = await new Promise(finish => {
    child.once('exit', (status, signal) => finish(status ?? 128 + (constants.signals[signal] || 1)));
  });
  clearInterval(timer);
  process.off('SIGINT', forward);
  process.off('SIGTERM', forward);
  await pending;
  await send(code === 0 ? 'done' : 'error', code === 0 ? '命令已完成' : '命令退出码 ' + code);
  return code;
}

const clientHooks = {
  codex: ['UserPromptSubmit', 'PreToolUse', 'PostToolUse', 'PermissionRequest', 'Stop', 'Interrupt'],
  claude: ['UserPromptSubmit', 'PreToolUse', 'PostToolUse', 'PostToolUseFailure', 'PermissionRequest', 'Stop', 'StopFailure', 'Interrupt'],
  gemini: ['BeforeAgent', 'BeforeTool', 'AfterTool', 'AfterAgent'],
  antigravity: ['PreInvocation', 'PreToolUse', 'PostToolUse', 'Stop'],
};

function hookSettings(provider) {
  const path = entry.split(sep).join('/');
  if (/["%$!\x60\\\r\n]/.test(path + executable)) throw new Error('此路径含有 shell 特殊字符。请移至普通目录后再生成配置。');
  const command = '"' + executable + '" "' + path + '" hook ' + provider;
  const hooks = {};
  for (const event of clientHooks[provider]) {
    const handler = { type: 'command', command, timeout: provider === 'gemini' ? 2000 : 2 };
    hooks[event] = provider === 'antigravity' && !event.endsWith('ToolUse')
      ? [handler] : [{ hooks: [handler] }];
  }
  return provider === 'antigravity' ? { lumapier: hooks } : { hooks };
}

// Discard all payload text. Tool names only select a fixed state locally.
export function hookEvent(provider, data) {
  const session = data?.session_id ?? data?.conversationId;
  if (typeof session !== 'string' || !session || session.length > 512) return;
  const id = provider + '-' + createHash('sha256').update(session).digest('hex').slice(0, 12);
  const event = data.hook_event_name ?? data.hookEventName;
  let state;
  switch (event) {
    case 'BeforeAgent': case 'UserPromptSubmit': case 'PreInvocation':
      state = 'thinking'; break;
    case 'PreToolUse': case 'BeforeTool': {
      const tool = data.tool_name ?? data.toolCall?.name;
      if (typeof tool !== 'string') return;
      if (/^(read|read_file|read_resource|glob|grep|list_directory|list_dir|search_web|websearch|webfetch|search_file_content)$/i.test(tool)) state = 'reading';
      else if (/^(edit|write|multiedit|notebookedit|edit_file|write_file|replace|apply_patch)$/i.test(tool)) state = 'writing';
      else if (/^(askuserquestion|ask_question|ask_user|request_user_input)$/i.test(tool)) state = 'waiting';
      else state = 'working';
      break;
    }
    case 'PostToolUse': case 'AfterTool':
      state = data.error || data.tool_response?.error ? 'error' : 'thinking'; break;
    case 'PermissionRequest': state = 'waiting'; break;
    case 'Interrupt': state = 'idle'; break;
    case 'PostToolUseFailure': case 'StopFailure': state = 'error'; break;
    case 'AfterAgent': case 'Stop':
      if (data.error || /^(ERROR|MAX_.*)$/.test(data.terminationReason)) state = 'error';
      else if (data.terminationReason === 'USER_CANCELED') state = 'idle';
      else state = data.fullyIdle === false ? 'working' : 'done';
      break;
    default: return;
  }
  return { provider, id, state, source: 'hook' };
}

async function hook(provider) {
  try {
    let text = '';
    process.stdin.setEncoding('utf8');
    for await (const chunk of process.stdin) {
      if (text.length <= 2 ** 20) text += chunk;
    }
    if (text.length <= 2 ** 20) {
      const event = hookEvent(provider, JSON.parse(text));
      if (event) await report(event);
    }
  } catch {
    // Never turn reporting failures into refusals, additional context or approvals.
  }
  if (provider === 'gemini') console.log('{}');
  return 0;
}

async function main([action, provider, ...args]) {
  if (!action || action === '--help' || action === '-h') {
    console.log(help);
    return 0;
  }
  if (action === 'dsh-patch' && !provider) {
    const script = join(dirname(entry), 'mcp.mjs').split(sep).join('/');
    console.log([
      '- insert:',
      '    - id: lumapier-local',
      "      name: '@deepseek-ai/dsh-mcp-client'",
      '      config:',
      '        serverName: lumapier',
      '        transport: stdio',
      '        command: ' + JSON.stringify(executable),
      '        args: ' + JSON.stringify([script, 'deepseek']),
    ].join('\n'));
    return 0;
  }
  if (!providers.includes(provider)) throw new Error(help);
  if (action === 'run' && args[0] === '--' && args[1]) return run(provider, args[1], args.slice(2));
  if (action === 'set') {
    const state = args.shift();
    const pos = args.indexOf('--id');
    const id = pos < 0 ? provider + '-manual' : args.splice(pos, 2)[1];
    const detail = args[0];
    if (!states.includes(state) || args.length > 1 || !id || !/^[a-zA-Z0-9._-]{1,64}$/.test(id)) throw new Error(help);
    if (detail && ([...detail].length > 100 || /[\x00-\x1F\x7F]/.test(detail))) {
      throw new Error('说明请使用 100 字以内的单行文本。');
    }
    if (!await report({ provider, id, state, detail, source: 'cli' })) {
      throw new Error('上报失败，请检查本地 LumaPier、端口和令牌。');
    }
    return 0;
  }
  if (!args.length && Object.hasOwn(clientHooks, provider)) {
    if (action === 'hook') return hook(provider);
    if (action === 'hooks') {
      console.log(JSON.stringify(hookSettings(provider), null, 2));
      return 0;
    }
  }
  throw new Error(help);
}

if (process.argv[1] && (resolve(process.argv[1]) === entry || (statSync(process.argv[1], { throwIfNoEntry: false })?.isFile()
    && realpathSync(process.argv[1]) === entry))) {
  try {
    process.exitCode = await main(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
