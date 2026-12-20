#!/usr/bin/env node
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { providers, states, report } from './bridge.mjs';

const provider = process.argv[2] || 'other';
if (!providers.includes(provider)) {
  console.error('Unknown provider. Choose ' + providers.join(', '));
  process.exit(1);
}

const serverInfo = { name: 'lumapier', version: '1.2.0' };
const capabilities = { tools: {} };
const modern = '2026-07-28';
const legacy = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];
const prefix = 'mcp-' + provider + '-' + randomBytes(8).toString('hex');
const tool = {
  name: 'lumapier_status',
  description: 'Mark this assistant’s current phase on the local LumaPier dashboard. Use only a state, never send text or secrets. Keep slot fixed for one task.',
  inputSchema: {
    type: 'object', additionalProperties: false, required: ['state'],
    properties: {
      state: { type: 'string', enum: states },
      slot: { type: 'integer', minimum: 1, maximum: 12, description: 'Optional parallel task number (default 1).' },
    },
  },
  annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
};
const failure = (code, message, data) => ({ error: { code, message, data } });
let recent = [];
async function handle({ method, params }) {
  const version = params?._meta?.['io.modelcontextprotocol/protocolVersion'];
  if (version != null && version !== modern) {
    return failure(-32022, 'Unsupported protocol version', {
      requested: typeof version === 'string' ? version.slice(0, 20) : '',
      supported: [modern, ...legacy],
    });
  }
  const complete = result => ({
    result: version || method === 'server/discover' ? { resultType: 'complete', ...result } : result,
  });
  const response = (text, isError) => complete({ content: [{ type: 'text', text }], isError });
  switch (method) {
    case 'server/discover':
      return complete({ supportedVersions: [modern, ...legacy], capabilities,
        _meta: { 'io.modelcontextprotocol/serverInfo': serverInfo } });
    case 'initialize':
      return complete({ protocolVersion: legacy.includes(params?.protocolVersion)
        ? params.protocolVersion : legacy[0], capabilities, serverInfo });
    case 'ping': return complete({});
    case 'tools/list': return complete({ tools: [tool] });
    case 'tools/call': {
      if (params?.name !== tool.name) return failure(-32602, 'Unknown tool');
      const args = params.arguments;
      if (!states.includes(args?.state) || Object.keys(args).some(k => k !== 'state' && k !== 'slot')
          || (args.slot !== undefined && (!Number.isInteger(args.slot) || args.slot < 1 || args.slot > 12))) {
        return response('Provide only a listed state and an optional slot from 1 to 12.', true);
      }
      const now = Date.now();
      recent = recent.filter(t => now - t < 1000);
      if (recent.length >= 12) return response('Too many status updates. Wait one second.', true);
      recent.push(now);
      const ok = await report({ provider, source: 'mcp', id: prefix + '-' + (args.slot || 1), state: args.state });
      return response(ok ? 'Status updated.' : 'Local dashboard unavailable or authorization failed.', !ok);
    }
    default: return failure(-32601, 'Method not found');
  }
}

// Bound each stdio frame before parsing. Discard long lines through their newline.
async function* lines(input) {
  input.setEncoding('utf8');
  let tail = '';
  for await (const chunk of input) {
    const parts = chunk.split('\n');
    for (let i = 0; i < parts.length; i++) {
      if (tail !== null) tail = tail.length + parts[i].length <= 65536 ? tail + parts[i] : null;
      if (i < parts.length - 1) {
        yield tail;
        tail = '';
      }
    }
  }
  if (tail !== '') yield tail;
}

for await (const line of lines(process.stdin)) {
  if (line?.trim() === '') continue;
  let id = null, result;
  try {
    const req = JSON.parse(line ?? '');
    if (req?.jsonrpc !== '2.0' || typeof req.method !== 'string') result = failure(-32600, 'Invalid request');
    else if (!Object.hasOwn(req, 'id')) continue;
    else if (typeof req.id !== 'string' && !Number.isSafeInteger(req.id)) result = failure(-32600, 'Invalid id');
    else {
      id = req.id;
      result = await handle(req);
    }
  } catch (e) {
    result = e instanceof SyntaxError ? failure(-32700, 'Parse error') : failure(-32603, 'Internal error');
  }
  const lineOut = JSON.stringify({ jsonrpc: '2.0', id, ...result }) + '\n';
  if (!process.stdout.write(lineOut)) await once(process.stdout, 'drain');
}
