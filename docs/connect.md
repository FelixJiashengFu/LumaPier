# 将助手接到 LumaPier

要从工坊直接派工，请看[调度台指南](workers.md)。下文的上报接口只传递状态，不授权执行任务。

使用桌面版时，可以直接点「接入助手」生成带内置运行环境路径的命令。下面的终端示例面向从源码启动的用户。手机和平板的配对方法见[中文主页](../README.zh-CN.md#用手机查看电脑上的进度)。

先在工坊目录双击 `Start.cmd` 或运行 `npm start`。保持服务运行，再开一个终端执行下面的命令。示例均从工坊根目录出发。要在另一个代码库里工作，把 `src/bridge.mjs` 换成工坊中该文件的绝对路径，工作目录保持在自己的代码库。

## 先做一次本地测试

```powershell
node src/bridge.mjs set deepseek testing "检查本地连接" --id demo1
node src/bridge.mjs set deepseek done "检查结束" --id demo1
```

相同客户端与编号会更新同一位角色。这个测试只向本机报告两个状态，无需 API 密钥，也不会请求模型。终端可以不输出文字，命令成功时退出码为 0。

| 使用情境 | 建议方式 | 识别范围 |
| --- | --- | --- |
| 已在本机正常使用助手 | [自动识别](watch.md) | 读取受支持的近期日志。网页和远程会话可能没有本地记录 |
| 希望看到工具调用、等待确认和回合结束 | 客户端钩子 | Codex、Claude Code、Antigravity、Gemini CLI 主动发出的事件 |
| 长时间的命令、脚本、构建或测试 | `run` | 子进程开始、定时心跳、退出码 |
| 工具需要主动标记某个工作阶段 | MCP、`set` 或 HTTP | 仅在主动调用时更新 |
| Google Cloud Code 项目 | [VS Code 任务](#google-cloud-code-与自定义任务) | 自己配置的本地命令，不能追踪扩展内部或云端的每一次操作 |

同一任务尽量选一种接入方式。自动识别与钩子在会话编号相同时可以合并。`run` 负责显示进程，MCP 负责显示主动上报的工作，这两者各自有独立编号，和日志一起使用可能出现多个角色。只使用主动上报时可在启动服务前设置 `LUMAPIER_WATCH=0`。

## 用命令行跟踪进程

下列命令分别适用于已安装对应工具的终端。按需选择一行。最后一行用于演示普通脚本。`--` 后面的程序和参数按原样传入，原程序的登录、权限、网络请求和计费规则不变。

```powershell
node src/bridge.mjs run codex -- codex
node src/bridge.mjs run claude -- claude
node src/bridge.mjs run antigravity -- agy
node src/bridge.mjs run deepseek -- dsh --profile headless "运行项目测试并总结"
node src/bridge.mjs run gemini -- gemini
node src/bridge.mjs run opencode -- opencode
node src/bridge.mjs run copilot -- copilot
node src/bridge.mjs run other -- node --test
```

进程存活期间每 20 秒更新一次，等待用户输入也算运行中。长期开着的交互式 CLI 或 `dsh web` 建议采用自动识别或钩子。子进程结束后，退出码 0 显示完成，非零显示需要检查。报告服务不可达时，命令仍会执行。命令内容和标准输出不会进入报告。

Windows 支持普通 `.exe`、`.com` 及常见的 npm `.cmd` 启动器。状态桥直接调用 npm 的 JavaScript 或可执行文件入口，不把参数拼成 shell 命令。其他批处理和 PowerShell 脚本可改用明确的解释器入口，例如 `node src/bridge.mjs run other -- pwsh -File build.ps1`。只运行自己信任的程序和脚本。

## 让客户端在关键阶段自动上报

先运行一条命令查看配置。生成器使用本机脚本绝对路径，只打印 JSON，不写入客户端配置。移动工坊目录后要重新生成。

| 客户端 | 生成命令 | 合并到以下位置之一 |
| --- | --- | --- |
| [Codex](https://learn.chatgpt.com/docs/hooks) | `node src/bridge.mjs hooks codex` | `~/.codex/hooks.json` 或可信项目内的 `.codex/hooks.json` |
| [Claude Code](https://code.claude.com/docs/en/hooks) | `node src/bridge.mjs hooks claude` | `~/.claude/settings.json` 或项目内的 `.claude/settings.local.json` |
| [Antigravity App、CLI、IDE](https://antigravity.google/docs/hooks/) | `node src/bridge.mjs hooks antigravity` | `~/.gemini/config/hooks.json` 或可信项目内的 `.agents/hooks.json` |
| [Gemini CLI](https://geminicli.com/docs/hooks/reference/) | `node src/bridge.mjs hooks gemini` | `~/.gemini/settings.json` 或项目内的 `.gemini/settings.json` |

1. 先备份原配置。已有 `hooks` 时，在同一事件的数组末尾追加生成的项。Antigravity 使用独立的顶层 `lumapier` 属性。请保留原有规则，不要重复添加同一组。
2. 在客户端中重新加载配置或启动新会话。Codex 需要在 `/hooks` 或桌面设置中检查并信任新增的定义。较旧版本如不支持 `Interrupt` 或 `StopFailure`，可只保留已支持的事件。
3. 在会话中使用一次读取文件或修改文件的工具。观察工作阶段变化。要撤销，删掉刚才加入的处理器，重新加载即可。

钩子会在短暂的本地进程中读取客户端传来的 JSON。上报只包含客户端、会话编号的短哈希、状态和来源。大于约一百万字符的输入会跳过。钩子不回传权限决策，不修改工具参数。上报失败不阻断客户端工作。即使在本机，也不要将带有个人绝对路径的配置提交到共享仓库。

## 让助手通过 MCP 主动上报

这是本地 stdio 工具。连接成功会出现 `lumapier_status`，连接动作本身不会创建角色。可以请助手“开始处理时报告 working，开始测试时报告 testing，交付时报告 done”。客户端可能在工具名前加前缀。

工具参数示例为 `{"state":"testing","slot":1}`。`state` 必填。`slot` 为可选的 1 到 12 的整数，同一个 MCP 进程内的并行任务请使用不同编号。每个进程默认使用 1，重启进程会分配新的标识。没有任意文本参数。

### Codex、Claude Code、Antigravity

以下 PowerShell 命令会更改对应客户端的 MCP 配置。先检查是否已有同名服务，然后仅执行需要的行。Claude 的 `local` 作用域跟当前项目关联，在工坊目录取到脚本路径后，可切换到希望启用的项目再运行 `claude mcp add`。

```powershell
$mcp = (Resolve-Path ./src/mcp.mjs).Path
codex mcp add lumapier -- node "$mcp" codex
claude mcp add --scope local lumapier -- node "$mcp" claude
agy mcp add lumapier node "$mcp" antigravity
```

检查时分别使用 `codex mcp list`、`claude mcp list`、`agy mcp list`。移除时使用同一客户端的 `mcp remove lumapier`，并保持原来的作用域和项目。可查阅 [Codex MCP](https://developers.openai.com/codex/mcp/)、[Claude Code MCP](https://code.claude.com/docs/en/mcp) 和 [Antigravity MCP](https://antigravity.google/docs/mcp/)。

### DeepSeek Harness

`dsh-patch` 生成包含本机脚本路径的可选 YAML 配置。下面的 PowerShell 示例先在临时目录创建一个独立文件。第二行只写配置，第三行使用该文件启动单次任务，按正常 DeepSeek 配置请求模型。后续不带 `--patch` 启动就不加载这份配置。

```powershell
$patch = Join-Path ([IO.Path]::GetTempPath()) ("lumapier-" + [guid]::NewGuid() + ".yml")
node src/bridge.mjs dsh-patch | Set-Content -LiteralPath $patch -Encoding utf8
dsh --profile headless --patch "$patch" "请调用 lumapier_status 将状态设为 testing，运行测试，然后报告 done 或 error"
```

适用于带 `@deepseek-ai/dsh-mcp-client` 的 [DeepSeek Harness CLI](https://github.com/deepseek-ai/deepseek-harness/blob/master/apps/cli/README.md)。各版本的插件格式可能不同，见 [MCP 客户端说明](https://github.com/deepseek-ai/deepseek-harness/blob/master/packages/mcp/mcp-client/README.md)。其他使用 DeepSeek 模型的应用可从宿主接入。单纯在浏览器打开聊天网页不会自动向工坊报告状态。

### Cursor、Gemini CLI、VS Code 和 OpenCode

将下列示例路径换成实际绝对路径。使用 `mcpServers` 的 [Cursor 客户端](https://cursor.com/docs/context/mcp) 可将条目合并到 `.cursor/mcp.json`。Gemini CLI 可在 `settings.json` 使用相同结构，把 `cursor` 换成 `gemini`。

```json
{
  "mcpServers": {
    "lumapier": {
      "command": "node",
      "args": ["C:/Tools/LumaPier/src/mcp.mjs", "cursor"]
    }
  }
}
```

[VS Code 与 GitHub Copilot](https://code.visualstudio.com/docs/agent-customization/mcp-servers) 的 `.vscode/mcp.json` 使用 `servers`。只有具备 MCP 功能的本机代理才能调用该工具。

```json
{
  "servers": {
    "lumapier": {
      "type": "stdio",
      "command": "node",
      "args": ["C:/Tools/LumaPier/src/mcp.mjs", "copilot"]
    }
  }
}
```

[OpenCode](https://opencode.ai/docs/mcp-servers/) 支持本地 MCP。可以通过客户端的 MCP 添加向导提供命令 `node`，参数依次为 `mcp.mjs` 的绝对路径和 `opencode`。不同主版本的 JSON 配置层级有变化，使用本机 `opencode mcp add --help` 核对。

## Google Cloud Code 与自定义任务

[Google Cloud Code](https://docs.cloud.google.com/code/docs/vscode/overview) 是 IDE 扩展。可在 [VS Code 的任务](https://code.visualstudio.com/docs/debugtest/tasks) 里把自己的本地构建、测试或开发命令交给状态桥。下面的 `.vscode/tasks.json` 示例运行当前工作区的 Node 测试。将路径替换为自己的工坊位置，按需替换 `--` 后的命令和参数，再通过“任务 → 运行任务”执行。已有 `tasks` 时只追加一个任务对象。

```json
{
  "version": "2.0.0",
  "tasks": [
    {
      "label": "Cloud Code · 本地测试",
      "type": "process",
      "command": "node",
      "args": ["C:/Tools/LumaPier/src/bridge.mjs", "run", "cloudcode", "--", "node", "--test"],
      "problemMatcher": []
    }
  ]
}
```

工坊不登录 Google Cloud，不读取扩展内部对话。云端已经提交的任务可能在本地进程退出后继续运行。

## 脚本与 API

- 客户端标识可选 `codex`、`claude`、`antigravity`、`deepseek`、`gemini`、`cursor`、`copilot`、`opencode`、`cloudcode`、`other`。
- 状态可选 `thinking`、`reading`、`writing`、`working`、`testing`、`waiting`、`idle`、`done`、`error`。
- `set` 的 `--id` 只使用 1 到 64 个英文字母、数字、点、下划线或短横线。省略时，同一客户端使用固定的手工编号。避免使用系统心跳保留的 `run-` 前缀。
- `detail` 是不超过 100 字的可选说明，`name` 是不超过 28 字的可选显示名。它们会显示在本机页面，请勿写入真实会话编号、命令、文件路径、密钥或私有内容。

HTTP 客户端向 `http://127.0.0.1:47631/api/events` 发送 JSON。令牌位于本机数据目录中的 `token` 文件。服务与客户端可共同设置 `LUMAPIER_HOME`、`LUMAPIER_PORT`、`LUMAPIER_TOKEN`。使用自定义设置时，需要确保启动助手的进程也能读取这些设置。默认配置的 Windows PowerShell 示例只发送一条固定的本地状态。

```powershell
$token = (Get-Content -LiteralPath (Join-Path $env:LOCALAPPDATA 'LumaPier/token') -Raw).Trim()
$event = @{provider='other'; id='build-1'; state='testing'} | ConvertTo-Json -Compress
Invoke-RestMethod -Uri 'http://127.0.0.1:47631/api/events' -Method Post -ContentType 'application/json' -Headers @{Authorization="Bearer $token"} -Body $event
```

无法连接时，先确认当前浏览器能打开工坊，再尝试文首的 `set`。如客户端从沙箱、WSL、SSH 远端或容器启动，`127.0.0.1` 和用户目录可能与工坊不同。建议在运行工坊的本机执行状态桥，避免把令牌保存到仓库或把端口公开到网络。
