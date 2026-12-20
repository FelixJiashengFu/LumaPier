<p align="center"><img src="docs/media/banner.png" width="100%" alt="LumaPier"></p>

# LumaPier · 灯岬工坊

把本机编程助手的工作状态放进一间海边工作室。看谁在写代码、谁在查资料、谁还需要确认。无需为工坊提供模型密钥，也无需安装 npm 依赖。

![灯岬工坊的五个模拟会话](docs/studio.png)

## Windows 桌面版

下载 **LumaPier.exe** 后双击运行。独立窗口提供托盘菜单、置顶小窗和全屏显示。桌面版已内置 Node.js，首次启动会在本机应用数据目录内展开组件。详见 [Windows 使用说明](desktop/Windows.md)。

从源码构建需要 Windows x64、.NET Framework 4.8 和微软 WebView2 Runtime。在项目目录使用 PowerShell 运行下列命令。脚本会获取锁定版本的 WebView2 SDK、Node.js 24.24.0 x64 及其许可，校验文件后编译。目标文件已存在时请指定另一条输出路径。

```powershell
.\desktop\build.ps1 -Output .\desktop\build\LumaPier.exe
Start-Process -FilePath .\desktop\build\LumaPier.exe -ArgumentList '--self-test' -WindowStyle Hidden -Wait
```

自测会在当前目录新建 LumaPier-check 开头的隔离目录，不读取本机助手会话。检查其中的 passed.txt 和界面截图。自测目录只供本机检查，不应放进发行包。

## 打开工坊

1. 使用 Node.js 24，最低要求为 20。部分旧版本缺少读取 DeepSeek 压缩日志所需的 Zstandard 支持。
2. 在 Windows 上双击 **Start.cmd**。也可以在项目目录运行 `npm start`，浏览器会打开 [实时工坊](http://127.0.0.1:47631/)。只想启动服务可运行 `npm run serve`。
3. 在自己的助手中开始一项任务。新日志通常在 12 秒内被发现，已发现的活跃会话约每 4 秒更新。没有新会话时可切换到 [演示模式](http://127.0.0.1:47631/?demo=1) 熟悉操作。
4. 在 Windows 上双击 **Stop.cmd**，或在服务的终端按 Ctrl+C。macOS 和 Linux 也可以运行 `node src/stop.mjs`。关闭网页不会停止服务。

这是状态看板。模型调用、授权、计费、文件修改和实际任务都由原来的客户端负责。工坊不会向模型发送提示，也不会替你确认权限请求。

## 接入方式

| 客户端 | 默认识别 | 还可使用 |
| --- | --- | --- |
| Codex、Claude Code | 近期本地会话事件 | 钩子、MCP、命令行 |
| Antigravity | 桌面版、CLI 和 IDE 写出的本地事件 | 钩子、MCP、agy 命令行 |
| DeepSeek | DeepSeek Harness、dsh 的本地任务或会话日志 | dsh 配置生成、MCP、命令行 |
| Gemini CLI | 本地会话事件 | 钩子、MCP、命令行 |
| GitHub Copilot CLI | 本地会话事件 | 命令行、VS Code 中的 MCP |
| Cursor | 部分版本仅识别启动后追加的记录 | MCP |
| OpenCode | 需主动接入 | 命令行、MCP |
| Google Cloud Code | 需主动接入 | VS Code 本地任务 |
| 其他应用和私有脚本 | 需主动接入 | 本地 HTTP 接口、命令行、标准输入输出 MCP |

点击右上角 **接入助手**，选择客户端即可复制适合当前位置的命令。接入配置只会显示或复制，需要自行合并至客户端。普通网页聊天、远程运行的任务以及客户端没有写出的事件无法自动识别。配置命令中会带有本机路径，请不要把个人配置上传到公共仓库。

用下面两条命令检查本地状态通道。它们在同一个工位上更新状态，不会启动 DeepSeek 或消耗模型额度。

```powershell
node src/bridge.mjs set deepseek testing "检查连接"
node src/bridge.mjs set deepseek done "检查完成"
```

- [读取哪些本机记录，何时显示空闲](docs/watch.md)
- [逐个客户端的配置、命令行、钩子、MCP 和 HTTP 示例](docs/connect.md)

## 在工坊里

- **点击角色或头像** 查看来源、最近一次事件时间和状态说明。可为每种客户端设置昵称和外观。同一工具的并行会话会用不同标记区分。
- **8 个角色** 会在电脑桌、沙发、阅读角、机柜和罗盘地毯之间移动。没有名牌的常驻小熊猫是装饰。超过 8 个会话时，横向滚动下方列表，点选可把对应会话调到画面中。
- **点时钟** 切换晴昼、暮色、星夜或跟随本地时间。默认显示暮色。齿轮菜单可更改工坊名称、隐藏名牌和减少动画。
- **右上角** 可开启本机合成的海浪声、下载不含名牌的场景 PNG、打开小窗或切换全屏。支持文档画中画的浏览器可使用置顶小窗，其他浏览器尝试独立弹窗。
- **工作日志** 按本地日期显示今天和昨天的状态变化。完成次数按进入完成状态的事件计数。可以写一则保存在当前浏览器的小记。
- **演示** 只在前端生成模拟活动，不会混入真实日志。切换到演示时，本地服务仍在记录真实活动。独立版 `LumaPier-Preview.html` 无需运行服务，仅展示模拟场景。

## 数据和边界

服务只绑定本机回环地址，网页资源、画面和音效均在本地生成。自动识别器会在内存中解析近期日志片段，向页面输出预设状态和会话短哈希。手工事件的名称、说明和标识也会被本机页面看到，请勿填写秘密。状态读取面向同一计算机的用户和进程，不要把这个端口转发到公网或多人共享环境。

主动上报和停止服务需要本地令牌。数据目录下的 `token` 文件用于本机授权。`history.json` 只保存时间、客户端、状态和来源。运行期间只保留 48 小时内最近的 400 次变化。停止期间不会自动清理磁盘，下一次开启历史记录时重新清理。

| 系统 | 默认数据目录 |
| --- | --- |
| Windows | `%LOCALAPPDATA%\LumaPier` |
| macOS | `~/Library/Application Support/LumaPier` |
| Linux | `$XDG_STATE_HOME/lumapier` 或 `~/.local/state/lumapier` |

可在启动前用环境变量 `LUMAPIER_WATCH=0` 关闭本地日志读取，用 `LUMAPIER_HISTORY=0` 禁止历史落盘。已经写入的文件不会因此删除。要清理本机记录，请先停止工坊，再移除数据目录中的历史文件。角色昵称、光照偏好和小记可通过浏览器的站点数据设置清除。

自定义目录、端口或令牌时，服务、命令行和客户端必须使用相同的 `LUMAPIER_HOME`、`LUMAPIER_PORT` 和 `LUMAPIER_TOKEN`。多个来源报告同一个任务时，只有相同客户端和相同会话标识的事件会合并。进程跟踪、MCP 和自动识别可以产生独立角色。

## 维护

```sh
node --test
node src/preview.mjs LumaPier-Preview.html
```

测试使用本地临时目录、合成会话和随机端口。预览构建只打包公开的前端文件，目标文件已存在时会停止。场景在 `public/room.js`、`public/harbor.js` 和 `public/furniture.js`，角色在 `public/pals.js`，动线在 `public/scene.js`。数据入口、状态合并和日志识别分别在 `src/server.mjs`、`src/ledger.mjs` 和 `src/watch.mjs`。
