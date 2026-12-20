import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { hookEvent } from '../src/bridge.mjs';

const bridge = fileURLToPath(new URL('../src/bridge.mjs', import.meta.url));
const mcp = fileURLToPath(new URL('../src/mcp.mjs', import.meta.url));
const token = 'for-testing-only';

async function receiver(t) {
  const events = [];
  const server = createServer(async (req, res) => {
    if (req.url !== '/api/events' || req.method !== 'POST' ||
        req.headers.authorization !== 'Bearer ' + token || req.headers['content-type'] !== 'application/json') {
      res.writeHead(401).end();
      return;
    }
    let body = '';
    req.setEncoding('utf8');
    for await (const chunk of req) body += chunk;
    events.push(JSON.parse(body));
    res.writeHead(202).end('{}');
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  return { events, env: { LUMAPIER_PORT: String(server.address().port), LUMAPIER_TOKEN: token } };
}

async function execute(argv, env, stdin = '') {
  const proc = spawn(process.execPath, argv, {
    env: { ...process.env, ...env }, stdio: 'pipe', timeout: 10000,
  });
  let out = '', err = '';
  proc.stdout.setEncoding('utf8').on('data', value => { out += value; });
  proc.stderr.setEncoding('utf8').on('data', value => { err += value; });
  proc.stdin.end(stdin);
  const [code] = await once(proc, 'close');
  return { code, out, err };
}

test('set accepts file credentials and rejects invalid input or a bad token', async t => {
  const { events, env } = await receiver(t);
  const home = await mkdtemp(join(tmpdir(), 'lumapier-test-'));
  t.after(() => rm(home, { recursive: true, force: true }));
  await writeFile(join(home, 'token'), token + '\n');
  const cmd = [bridge, 'set', 'claude', 'reading', '阅读报告', '--id', 'job-1'];
  const ok = await execute(cmd, { ...env, LUMAPIER_HOME: home, LUMAPIER_TOKEN: '' });
  assert.equal(ok.code, 0, ok.err);
  assert.deepEqual(events, [{ provider: 'claude', id: 'job-1', state: 'reading', detail: '阅读报告', source: 'cli' }]);
  for (const args of [['claude', 'unsupported'], ['any', 'idle'], ['codex', 'done', '--id', '../bad']]) {
    assert.equal((await execute([bridge, 'set', ...args], env)).code, 1);
  }
  const denied = await execute(cmd, { ...env, LUMAPIER_TOKEN: 'invalid-test-token' });
  assert.equal(denied.code, 1);
  assert.doesNotMatch(denied.err, /invalid-test-token/);
  assert.equal(events.length, 1);
});

test('run preserves argv, stdio, exit and a private event identity', async t => {
  const { events, env } = await receiver(t);
  const arg = 'private & echo "quoted" | <file> ^ %PATH% $hidden (秘密)';
  const script = 'process.stdin.pipe(process.stdout);process.stderr.write(process.argv[1]);process.exitCode=process.env.LUMAPIER_TOKEN?9:7';
  const r = await execute([bridge, 'run', 'codex', '--', process.execPath, '-e', script, arg], env, 'stdin-ok');
  assert.equal(r.code, 7);
  assert.equal(r.out, 'stdin-ok');
  assert.equal(r.err, arg);
  assert.deepEqual(events.map(e => e.state), ['working', 'error']);
  assert.match(events[0].id, /^run-/);
  assert.equal(events[0].id, events[1].id);
  assert.doesNotMatch(JSON.stringify(events), /private|hidden|stdin-ok|秘密|PATH|argv|for-testing-only/);
  assert.equal((await execute([bridge, 'run', 'codex', '--', process.execPath, '--version'], env)).code, 0);
  assert.equal(events.at(-1).state, 'done');
  assert.notEqual(events.at(-1).id, events[0].id);
});

test('reporting unavailable or command missing never manufactures a successful command', async t => {
  const { events, env } = await receiver(t);
  const missing = await execute([bridge, 'run', 'deepseek', '--', 'lumapier-bogus-program-us1'], env);
  assert.equal(missing.code, 127);
  assert.deepEqual(events.map(e => e.state), ['error']);
  const offline = await execute([bridge, 'run', 'other', '--', process.execPath, '-e', 'process.exit(42)'],
    { ...env, LUMAPIER_PORT: '0' });
  assert.equal(offline.code, 42);
  assert.equal(offline.err, '');
});

test('Windows npm shim uses the target directly and rejects arbitrary batch content',
  { skip: process.platform !== 'win32' }, async t => {
    const { events, env } = await receiver(t);
    const dir = await mkdtemp(join(tmpdir(), 'lumapier npm '));
    t.after(() => rm(dir, { recursive: true, force: true }));
    await mkdir(join(dir, 'node_modules'));
    await writeFile(join(dir, 'node_modules', 'agent.js'), 'process.stdout.write(process.argv[2])');
    const shim = join(dir, 'agent.cmd');
    await writeFile(shim, '@echo off\r\n"%_prog%" "%dp0%\\node_modules\\agent.js" %*\r\n');
    const arg = 'a & echo "sensitive" > hidden | %PATH%';
    const r = await execute([bridge, 'run', 'deepseek', '--', shim, arg], env);
    assert.equal(r.code, 0, r.err);
    assert.equal(r.out, arg);
    assert.doesNotMatch(JSON.stringify(events), /sensitive/);
    await writeFile(shim, '@echo off\r\necho unexpected\r\n');
    const denied = await execute([bridge, 'run', 'deepseek', '--', shim, arg], env);
    assert.equal(denied.code, 126);
    assert.equal(denied.out, '');
  });

test('hook emits only fixed states, never prompt, arguments, paths or raw session id', async t => {
  const { events, env } = await receiver(t);
  const payload = { session_id: 'private-session', hook_event_name: 'PreToolUse',
    tool_name: 'Edit', prompt: 'private prompt', cwd: 'private-dir', tool_input: { content: 'private' } };
  const r = await execute([bridge, 'hook', 'claude'], env, JSON.stringify(payload));
  assert.deepEqual(r, { code: 0, out: '', err: '' });
  assert.equal(events[0].state, 'writing');
  assert.match(events[0].id, /^claude-[a-f0-9]{12}$/);
  const stopped = hookEvent('claude', { ...payload, hook_event_name: 'Stop' });
  assert.equal(stopped.id, events[0].id);
  assert.equal(stopped.state, 'done');
  assert.equal(hookEvent('codex', { ...payload, hook_event_name: 'PermissionRequest' }).state, 'waiting');
  const agy = { conversationId: payload.session_id, hookEventName: 'Stop' };
  assert.equal(hookEvent('antigravity', { ...agy, fullyIdle: false }).state, 'working');
  assert.equal(hookEvent('antigravity', { ...agy, terminationReason: 'USER_CANCELED' }).state, 'idle');
  assert.equal(hookEvent('antigravity', { ...agy, terminationReason: 'ERROR' }).state, 'error');
  assert.equal(hookEvent('antigravity', { ...agy, hookEventName: 'PreToolUse', toolCall: { name: 'read_file' } }).state, 'reading');
  const gemini = await execute([bridge, 'hook', 'gemini'], env, JSON.stringify({ ...payload, hook_event_name: 'BeforeAgent' }));
  assert.deepEqual(JSON.parse(gemini.out), {});
  assert.equal(events[1].state, 'thinking');
  assert.doesNotMatch(JSON.stringify(events), /private|Edit/);
  assert.deepEqual(await execute([bridge, 'hook', 'codex'], env, '{'), { code: 0, out: '', err: '' });
});

test('hooks prints settings in each native format without reporting', async t => {
  const { events, env } = await receiver(t);
  for (const client of ['claude', 'codex', 'antigravity', 'gemini']) {
    const { out, code } = await execute([bridge, 'hooks', client], env);
    assert.equal(code, 0);
    const config = JSON.parse(out);
    const handler = config.lumapier?.PreInvocation[0] ?? (config.hooks.BeforeAgent || config.hooks.UserPromptSubmit)[0].hooks[0];
    assert.ok(handler.command.endsWith('" hook ' + client));
    assert.equal(handler.timeout, client === 'gemini' ? 2000 : 2);
    assert.ok(!out.includes(token));
  }
  const patch = await execute([bridge, 'dsh-patch'], env);
  assert.equal(patch.code, 0);
  assert.match(patch.out, /@deepseek-ai\/dsh-mcp-client/);
  assert.deepEqual(JSON.parse(patch.out.split('args: ')[1]), [mcp.replaceAll('\\', '/'), 'deepseek']);
  assert.ok(!patch.out.includes(token));
  assert.equal(events.length, 0);
});

test('stdio accepts both MCP discovery and legacy initialization, validates calls and never passes arbitrary text', async t => {
  const { events, env } = await receiver(t);
  const msg = (id, method, params = {}) => JSON.stringify({ jsonrpc: '2.0', id, method, params });
  const meta = { 'io.modelcontextprotocol/protocolVersion': '2026-07-28' };
  const call = (id, args) => msg(id, 'tools/call', { name: 'lumapier_status', arguments: args, _meta: meta });
  const lines = [
    msg(1, 'initialize', { protocolVersion: '2025-06-18' }),
    msg(undefined, 'notifications/initialized'), msg(2, 'tools/list'),
    msg(3, 'server/discover', { _meta: meta }),
    call(4, { state: 'testing' }), call(5, { state: 'done' }), call(6, { state: 'working', slot: 2 }),
    call(7, { state: 'working', detail: 'private' }), call(8, { state: 'invalid' }),
    msg(9, 'tools/call', { name: 'unknown' }), 'x'.repeat(66000), msg(10, 'ping'),
    msg(11, 'server/discover', { _meta: { 'io.modelcontextprotocol/protocolVersion': '2999-01-01' } }),
  ];
  const r = await execute([mcp, 'deepseek'], env, lines.join('\n') + '\n');
  assert.equal(r.code, 0, r.err);
  assert.equal(r.err, '');
  const replies = r.out.trim().split('\n').map(line => JSON.parse(line));
  assert.equal(replies.length, lines.length - 1);
  const get = id => replies.find(response => response.id === id);
  assert.equal(get(1).result.protocolVersion, '2025-06-18');
  assert.equal(get(2).result.tools[0].name, 'lumapier_status');
  assert.equal(get(3).result.supportedVersions[0], '2026-07-28');
  assert.equal(get(4).result.resultType, 'complete');
  assert.equal(get(4).result.isError, false);
  assert.equal(get(7).result.isError, true);
  assert.equal(get(8).result.isError, true);
  assert.equal(get(9).error.code, -32602);
  assert.equal(get(null).error.code, -32700);
  assert.deepEqual(get(10).result, {});
  assert.equal(get(11).error.code, -32022);
  assert.deepEqual(events.map(e => e.state), ['testing', 'done', 'working']);
  assert.equal(events[0].source, 'mcp');
  assert.equal(events[0].id, events[1].id);
  assert.notEqual(events[0].id, events[2].id);
  assert.doesNotMatch(r.out + JSON.stringify(events), /private|for-testing-only/);
});
