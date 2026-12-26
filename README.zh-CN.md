<p align="center">
  <a href="https://felixjiashengfu.github.io/LumaPier/?lang=zh"><img src="docs/media/banner.png" width="100%" alt="灯岬工坊，柯基和猫坐在栈桥边，夕阳下的小船正驶过灯塔。"></a>
</p>

<p align="center">
  <a href="README.md">English</a> &nbsp; · &nbsp; <b>简体中文</b>
</p>

<p align="center">
  <strong>灯岬工坊，把几位编程助手的进度放进同一间海边工作室。</strong><br>
  <a href="https://felixjiashengfu.github.io/LumaPier/?lang=zh">在线体验</a> &nbsp; · &nbsp;
  <a href="https://github.com/FelixJiashengFu/LumaPier/releases/latest">下载桌面版</a> &nbsp; · &nbsp;
  <a href="docs/connect.md">接入助手</a>
</p>

<p align="center">
  <a href="https://github.com/FelixJiashengFu/LumaPier/actions/workflows/desktop.yml"><img alt="桌面构建" src="https://github.com/FelixJiashengFu/LumaPier/actions/workflows/desktop.yml/badge.svg?branch=main"></a>
  <a href="https://github.com/FelixJiashengFu/LumaPier/releases/latest"><img alt="最新版本" src="https://img.shields.io/github/v/release/FelixJiashengFu/LumaPier?color=447a78&amp;label=release"></a>
</p>

柯基在写代码，企鹅在跑测试。需要你确认时，角色会走到罗盘地毯旁，头顶亮起感叹号。先看谁在等你，再回对应的终端处理。

<p align="center">
  <a href="https://felixjiashengfu.github.io/LumaPier/?lang=zh"><img src="docs/media/room.gif" width="100%" alt="五只小动物在工位、书椅和沙发之间移动，窗外的海港从白天变成黄昏和星夜。"></a>
  <br><sub>画面使用模拟会话，加快了昼夜变化。点击动图即可进入演示。</sub>
</p>

## 在工坊里调度多位助手

从 **实时 → 调度台 → 编排任务** 开始。不填路径直接点 **预演计划**，可以看到两项调查如何并行，以及汇总任务在等谁。准备好执行时，再选 Git 项目、引擎、模型和文件范围。

<img src="docs/media/workers-zh.png" width="720" alt="并行体检计划。structure 和 coverage 同时启动，summary 等待两份报告。">

点角色可以跳到 **运行与复核**，查看报告和补丁，安排返工，验收后预演写回。**研究工作台** 还支持离线配对分析、数学课题和稿件导出。详见[调度台指南和 23 个工具](docs/workers.md)。

调度台从 1.3.0 开始内置。多会话和工作日志的显示性能在 1.4.1 中有了改进。可使用新版桌面应用，或安装 Deno 2 后[从源码启动](#从源码启动)。实际派工需要 Git 和已登录的助手，可能发送项目内容并产生费用。请只使用可信项目和检查命令。手机配对和在线演示保留只读模式。

## 选择你的设备

桌面版已内置 Node.js，工坊无需模型密钥。登录、模型请求和操作授权仍由原来的客户端处理。

| 平台 | 下载 | 打开方式 |
| --- | --- | --- |
| Windows | [x64 EXE](https://github.com/FelixJiashengFu/LumaPier/releases/latest/download/LumaPier-Windows-x64.exe) · [ARM64 EXE](https://github.com/FelixJiashengFu/LumaPier/releases/latest/download/LumaPier-Windows-arm64.exe) | 双击运行。需要系统的 [WebView2](https://developer.microsoft.com/microsoft-edge/webview2/)。 |
| macOS | [Apple 芯片](https://github.com/FelixJiashengFu/LumaPier/releases/latest/download/LumaPier-macOS-arm64.zip) · [Intel 芯片](https://github.com/FelixJiashengFu/LumaPier/releases/latest/download/LumaPier-macOS-x64.zip) | 解压后把 LumaPier 移到「应用程序」并打开。 |
| Ubuntu | [x64 DEB](https://github.com/FelixJiashengFu/LumaPier/releases/latest/download/LumaPier-Linux-x64.deb) · [ARM64 DEB](https://github.com/FelixJiashengFu/LumaPier/releases/latest/download/LumaPier-Linux-arm64.deb) | 安装软件包，在应用菜单中打开。 |
| 其他 Linux 桌面 | [x64 压缩包](https://github.com/FelixJiashengFu/LumaPier/releases/latest/download/LumaPier-Linux-x64.tar.gz) · [ARM64 压缩包](https://github.com/FelixJiashengFu/LumaPier/releases/latest/download/LumaPier-Linux-arm64.tar.gz) | 解压后运行 `./LumaPier/LumaPier`，系统需支持 Chromium 沙箱。 |
| iPhone、iPad、Android | [打开网页版](https://felixjiashengfu.github.io/LumaPier/?lang=zh) | 直接体验，或[配对电脑](#用手机查看电脑上的进度)查看实时状态。 |
| 离线演示 | [独立 HTML 文件](https://github.com/FelixJiashengFu/LumaPier/releases/latest/download/LumaPier-Preview.html) | 用现代浏览器打开，只使用模拟数据。 |

Windows 版未签名。Mac 版使用本地临时签名，未经 Apple 公证。系统可能弹出警告或拦截启动。可以核对[发布文件校验值](https://github.com/FelixJiashengFu/LumaPier/releases/latest/download/SHA256SUMS.txt)，也可以[从源码启动](#从源码启动)。

## 看懂这间工坊

切到**实时**，在你常用的客户端开始一项任务。从 1.4.0 起，工坊会在收到文件变化通知后读取新状态。打开**设置**可查看监听方式和上次同步时间。文件系统漏报时，工坊会定期补查。如果没有出现角色，点**接入助手**，选择客户端，复制本机测试命令即可检查上报通道。

<img src="docs/media/studio-zh.png" width="100%" alt="实时状态示意，Codex 在编写，Claude Code 在思考，Antigravity 在执行，DeepSeek 在测试，Gemini CLI 在查阅。">

| 使用的工具 | 如何进入工坊 |
| --- | --- |
| Codex、Claude Code、Antigravity、Gemini CLI | 默认识别本地事件。可加上钩子，跟踪权限请求等阶段。 |
| DeepSeek Harness、GitHub Copilot CLI、Cursor | 从兼容的本地记录识别。部分 Cursor 版本需要在启动工坊后再发一条消息。 |
| OpenCode、其他 MCP 客户端 | 通过命令行跟踪进程，或主动调用 `lumapier_status`。 |
| Google Cloud Code、自定义脚本 | 跟踪本地 VS Code 任务、进程或 HTTP 上报。云端构建可能在本地进程退出后继续。 |

画面可同时容纳八个角色。会话更多时，点击底部列表中的头像即可调入画面。阅读角里没有名牌的小熊猫是常住客，和助手的真实状态无关。

<p align="center">
  <img src="docs/media/profile-zh.png" width="48%" alt="角色选择面板，提供八种原创动物形象">
  &nbsp;
  <img src="docs/media/journal-zh.png" width="48%" alt="工作日志显示时间、来源和状态变化">
</p>

**点击头像**查看最近的事件，给助手换昵称、选角色。**工作日志**可以回顾今天和昨天的状态变化，写下留给自己的小记。点时钟可以切换光照，点相机会保存不带名牌的 1536 × 864 场景图。

## 用手机查看电脑上的进度

<img align="right" src="docs/media/phone-zh.png" width="210" alt="手机竖屏，星夜中的海边工坊与五位助手的状态">

1. 让两台设备连入同一个可信网络。电脑端进入**实时 → 设置 → 连接另一台设备**，生成邀请码。
2. 手机打开[网页版](https://felixjiashengfu.github.io/LumaPier/?lang=zh)，点**实时**，粘贴邀请码并生成回复码。
3. 把回复码粘贴回电脑，点**开始共享**。保持两端窗口打开。

配对码包含连接信息，请在两分半钟内通过私人渠道交换。手机只读，点任一端的断开按钮即可结束。

网络隔离或浏览器的局域网访问限制可能导致 WebRTC 无法直连。网页版缓存好资源后，无网络时也可以打开演示。

<br clear="both">

## 数据留在哪里

<img src="docs/media/flow-zh.svg" width="100%" alt="本地事件进入桌面工坊，只有主动配对时，才会向查看设备发送客户端类别、状态和临时编号。">

本地服务只监听 `127.0.0.1:47631`。自动识别器在内存里处理近期日志片段，历史文件最多保留过去 48 小时的 400 次状态变化。本机的其他进程也可以查看实时状态，请不要公开转发端口，或在手工上报的说明里填写敏感信息。

| 系统 | 本机数据目录 |
| --- | --- |
| Windows | `%LOCALAPPDATA%\LumaPier` |
| macOS | `~/Library/Application Support/LumaPier` |
| Linux | `$XDG_STATE_HOME/lumapier` 或 `~/.local/state/lumapier` |

只需要主动上报时，启动前设置 `LUMAPIER_WATCH=0`。设置 `LUMAPIER_HISTORY=0` 可停止保存新历史。详见[识别范围与过期规则](docs/watch.md)和[各客户端接入示例](docs/connect.md)。

## 从源码启动

安装 Node.js 24 后运行以下命令。本地网页版不需要额外安装 npm 依赖。

```sh
git clone https://github.com/FelixJiashengFu/LumaPier.git
cd LumaPier
npm start
```

打开[本地工坊](http://127.0.0.1:47631/)，再在项目目录新开一个终端，试试下面两行。它们只向本机上报状态，不会请求模型。

```sh
node src/bridge.mjs set deepseek testing "正在检查"
node src/bridge.mjs set deepseek done "检查通过"
```

按 Ctrl+C 停止服务。运行 `node --test` 执行测试。桌面程序编译方法见[构建说明](docs/build.md)。

<p align="center"><img src="public/beacon.svg" width="36" alt=""><br><sub>LumaPier &nbsp; · &nbsp; 灯岬工坊</sub></p>
