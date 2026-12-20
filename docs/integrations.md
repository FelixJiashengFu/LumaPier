# Connect an agent to LumaPier

See [Workers](workers.md#workers-in-lumapier) to dispatch tasks. The reporting interfaces below only transmit status.

[Overview](../README.md) · [中文接入指南](connect.md) · [本机会话识别](watch.md)

Open the desktop app, select **Live**, and start a task in your usual client. If a character appears, you can skip setup. For explicit updates, select **Connect**, choose your client, and copy the command under **Test**. Run it on the same computer. The character should show **Done**. This checks the reporting channel without calling a model.

The desktop app generates commands using its bundled Node.js runtime. The examples below assume a source checkout with Node.js 24. Run `npm start` and open a second terminal in the project root.

## Choose a connection

| Client | Provider ID | Automatic detection | Optional integration |
| --- | --- | --- | --- |
| Codex | `codex` | Local session events | Hooks, MCP |
| Claude Code | `claude` | Project transcripts | Hooks, MCP |
| Antigravity | `antigravity` | App, IDE and CLI transcripts | Hooks, MCP |
| DeepSeek Harness | `deepseek` | Run logs and dsh sessions | MCP patch |
| Gemini CLI | `gemini` | Local chat records | Hooks, MCP |
| GitHub Copilot | `copilot` | CLI events | MCP in VS Code |
| Cursor | `cursor` | Local agent transcripts | MCP |
| OpenCode | `opencode` | — | CLI, MCP |
| Google Cloud Code | `cloudcode` | — | VS Code tasks |
| Custom scripts | `other` | — | CLI, HTTP, MCP |

In 1.4.0, LumaPier watches up to 128 known directories without recursion. It groups writes for 32 ms from the first notification, then reads the latest recognizable state. Active logs are also checked every four seconds and directories are rediscovered about every 12 seconds. These checks cover unsupported volumes, missing client roots and lost notifications. See [local sync measurements](sync.md). It monitors up to 12 recent sessions. Browser chats and remote tasks need a local reporting channel. Timestamp-free Cursor transcripts require a new entry after detection. Compressed dsh logs require Node.js with Zstandard support.

## Track a command or report a phase

```sh
node src/bridge.mjs run other -- node --test
node src/bridge.mjs set other testing "Running checks" --id build-1
node src/bridge.mjs set other done --id build-1
```

The first command runs a process, reports every 20 seconds and preserves its exit code. A process waiting for input still counts as running. Use the last two commands to update one character from a script. Reuse the same provider and ID throughout the task.

**Google Cloud Code.** Choose **Connect → Google Cloud Code → Local task**. Append the generated object to the `tasks` array in `.vscode/tasks.json`. Replace the arguments after `--` and run the task in VS Code. Tracking ends when the local process exits, even if a cloud build continues.

## Generate hooks

Use hooks to report tool use, approval requests and turn completion when your client supports those events.

```sh
node src/bridge.mjs hooks codex
```

Replace `codex` with `claude`, `antigravity` or `gemini` as needed. The generator prints JSON. Back up the settings file shown under **Connect → Hooks** and merge the new handlers into existing event arrays. Antigravity uses a separate top-level `lumapier` entry. Reload your client, review any trust prompts, then try reading a file. Regenerate the configuration if the app moves.

## Report through MCP

Select **Connect → MCP** for your client's configuration. For manual setup, register a local stdio server with the Node.js executable as its command. Pass the absolute path to `src/mcp.mjs` and the provider ID as separate arguments.

Ask the agent to call `lumapier_status` with `{"state":"testing","slot":1}`. The first call creates a character. Keep the same slot for each task. Slots 1–12 support parallel tasks within a single server process.

**DeepSeek Harness.** Run `node src/bridge.mjs dsh-patch` and save the YAML output to a new file. Add `--patch <file>` to your usual dsh command. This requires the `@deepseek-ai/dsh-mcp-client` plugin. Running a model task uses your normal provider credentials and billing.

## Send an HTTP event

Send a JSON body of at most 4,096 bytes to the loopback endpoint. Read the bearer token from the `token` file in the [local data directory](../README.md) or use your configured `LUMAPIER_TOKEN`.

```http
POST /api/events HTTP/1.1
Host: 127.0.0.1:47631
Authorization: Bearer <token>
Content-Type: application/json
Content-Length: 53

{"provider":"other","id":"build-1","state":"testing"}
```

Use 1–64 ASCII letters, digits, dots, underscores or hyphens for IDs. States are `thinking`, `reading`, `writing`, `working`, `testing`, `waiting`, `idle`, `done` and `error`.

## Live stream

`GET /api/state` and `GET /api/stream` retain full snapshots. The studio opts into `GET /api/stream?compact=1`. The first frame on every connection includes the full journal. On later frames, retain the previous journal if `history` is absent and replace it whenever present, including an empty array. Slow readers can receive the latest full state in place of intermediate frames. Use the stream for current state. For an audit trail, keep the original event log.

**Settings** shows the last received state time and whether any native directory subscriptions are active. Keepalives do not advance that clock. If the local service drops while the WebRTC channel stays open, sharing can resume within 15 seconds. The viewer clears stale activity while waiting. Pair again if the channel closes or the grace period expires.

## Troubleshooting and privacy

- **Missing updates.** Check `http://127.0.0.1:47631/health` and rerun **Test**. Match `LUMAPIER_PORT`, `LUMAPIER_HOME` and any token override across processes. Containers, WSL and SSH may use different loopback interfaces or home directories.
- **Duplicate characters.** Hooks and logs merge when session IDs match. Process tracking and MCP assign separate IDs. Choose one method per task.
- **Idle too soon.** Quiet log sessions become idle after three minutes, or five while waiting, and disappear after six. Completed log sessions remain for three minutes. Explicit work updates become idle after five minutes of silence, or 80 seconds for wrapped processes. Explicit reports expire after eight minutes, except errors (15 minutes) and requests awaiting input (30 minutes).
- **Privacy.** Keep the port local. Other local processes can read live status. Avoid secrets in IDs, names and descriptions. History keeps only time, provider, source and state for up to 400 changes over 48 hours. Set `LUMAPIER_WATCH=0` to disable log scanning or `LUMAPIER_HISTORY=0` to disable history writes before starting the service.
