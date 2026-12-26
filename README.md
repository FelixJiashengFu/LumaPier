<p align="center">
  <a href="https://felixjiashengfu.github.io/LumaPier/?lang=en"><img src="docs/media/banner.png" width="100%" alt="LumaPier. A corgi and a cat watch a sailboat pass the lighthouse at sunset."></a>
</p>

<p align="center">
  <b>English</b> &nbsp; · &nbsp; <a href="README.zh-CN.md">简体中文</a>
</p>

<p align="center">
  <strong>A pixel-art studio where you can see what your coding agents are doing.</strong><br>
  <a href="https://felixjiashengfu.github.io/LumaPier/?lang=en">Try the interactive studio</a> &nbsp; · &nbsp;
  <a href="https://github.com/FelixJiashengFu/LumaPier/releases/latest">Download the app</a> &nbsp; · &nbsp;
  <a href="docs/integrations.md">Connect an agent</a>
</p>

<p align="center">
  <a href="https://github.com/FelixJiashengFu/LumaPier/actions/workflows/desktop.yml"><img alt="Desktop builds" src="https://github.com/FelixJiashengFu/LumaPier/actions/workflows/desktop.yml/badge.svg?branch=main"></a>
  <a href="https://github.com/FelixJiashengFu/LumaPier/releases/latest"><img alt="Latest release" src="https://img.shields.io/github/v/release/FelixJiashengFu/LumaPier?color=447a78&amp;label=release"></a>
</p>

A corgi writes code while a penguin runs tests. When a tool needs your approval, its character heads for the compass and raises an alert. You can see which session needs attention without switching between terminals.

<p align="center">
  <a href="https://felixjiashengfu.github.io/LumaPier/?lang=en"><img src="docs/media/room.gif" width="100%" alt="Five characters move between desks, a reading chair and the sofa as the harbor changes from day to sunset to night."></a>
  <br><sub>Sample sessions, with the lighting cycle sped up. Click the scene to try it.</sub>
</p>

## Coordinate workers in the studio

Open **Live → Workers → Plan** and choose **Preview plan** without a project path. Two investigations run in parallel, then a third task combines their reports. Set a Git project, engines, models and file scopes when you are ready to dispatch.

<img src="docs/media/workers-en.png" width="720" alt="The selected summary task depends on the structure and coverage reports. The offline preview shows both layers.">

Select a character to inspect reports and patches, retry a task or preview a write after review. **Research** includes offline paired measurements and a local workbench for mathematics and manuscripts. See the [guide and all 23 tools](docs/workers.md#workers-in-lumapier).

Workers is included from 1.3.0 onward. For smoother updates in busy studios, use version 1.4.1 or [run from source](#run-from-source) with Deno 2 installed. Dispatch requires Git and configured workers, can send project content to providers and may incur charges. Use trusted projects and checks. The online demo and paired viewers cannot dispatch work.

## Get LumaPier

Desktop builds include Node.js. LumaPier needs no model key. Your coding tools keep their own authentication and permissions.

| Platform | Download | First launch |
| --- | --- | --- |
| Windows | [x64 EXE](https://github.com/FelixJiashengFu/LumaPier/releases/latest/download/LumaPier-Windows-x64.exe) · [ARM64 EXE](https://github.com/FelixJiashengFu/LumaPier/releases/latest/download/LumaPier-Windows-arm64.exe) | Double-click the file. Requires [WebView2](https://developer.microsoft.com/microsoft-edge/webview2/). |
| macOS | [Apple silicon](https://github.com/FelixJiashengFu/LumaPier/releases/latest/download/LumaPier-macOS-arm64.zip) · [Intel](https://github.com/FelixJiashengFu/LumaPier/releases/latest/download/LumaPier-macOS-x64.zip) | Unzip, move LumaPier to Applications, then open it. |
| Ubuntu | [x64 DEB](https://github.com/FelixJiashengFu/LumaPier/releases/latest/download/LumaPier-Linux-x64.deb) · [ARM64 DEB](https://github.com/FelixJiashengFu/LumaPier/releases/latest/download/LumaPier-Linux-arm64.deb) | Install the package and open LumaPier from the app menu. |
| Other Linux desktops | [x64 archive](https://github.com/FelixJiashengFu/LumaPier/releases/latest/download/LumaPier-Linux-x64.tar.gz) · [ARM64 archive](https://github.com/FelixJiashengFu/LumaPier/releases/latest/download/LumaPier-Linux-arm64.tar.gz) | Extract and run `./LumaPier/LumaPier`. Chromium sandbox support is required. |
| iPhone, iPad, Android | [Open the web app](https://felixjiashengfu.github.io/LumaPier/?lang=en) | Try the demo, or [pair a computer](#use-your-phone-as-a-second-screen) for a live view. |
| Offline preview | [Single HTML file](https://github.com/FelixJiashengFu/LumaPier/releases/latest/download/LumaPier-Preview.html) | Open in a modern browser. Sample data only. |

Windows builds are unsigned. Mac builds are ad-hoc signed and have not been notarized by Apple. Your OS may show a warning or block launch. Check the [release checksums](https://github.com/FelixJiashengFu/LumaPier/releases/latest/download/SHA256SUMS.txt), or [run from source](#run-from-source).

## Read the room

Start a task in your usual client while **Live** is selected. Since 1.4.0, file notifications wake the monitor as logs change. Periodic checks cover missed writes. **Settings** shows the detection mode and last sync time. If no character appears, choose **Connect** for a local test and client-specific instructions.

<img src="docs/media/studio-en.png" width="100%" alt="Five sample sessions. Codex is writing, Claude Code is thinking, Antigravity is working, DeepSeek is testing and Gemini CLI is reading.">

| What you use | How a session appears |
| --- | --- |
| Codex, Claude Code, Antigravity, Gemini CLI | Local events by default. Add hooks for more precise transitions. |
| DeepSeek Harness, GitHub Copilot CLI, Cursor | Compatible local transcripts. Some Cursor versions need a new message after startup. |
| OpenCode, other MCP clients | Start a command through the bridge or call `lumapier_status`. |
| Google Cloud Code, custom jobs | Track a local VS Code task, process or HTTP event. A remote build can outlive the local process. |

The studio shows up to eight characters at once. Select a session in the bottom strip to bring it into view. A red panda with no name tag is simply enjoying the reading chair.

<p align="center">
  <img src="docs/media/profile-en.png" width="48%" alt="Character picker with eight original animals">
  &nbsp;
  <img src="docs/media/journal-en.png" width="48%" alt="Activity log with timestamps, sources and states">
</p>

**Select a portrait** to see what changed, give the tool a nickname or choose a character. **Activity** shows recent transitions and a private note. The clock changes the light, and the camera saves a 1536 × 864 scene without names.

## Use your phone as a second screen

<img align="right" src="docs/media/phone-en.png" width="210" alt="The studio in night mode on a narrow mobile screen">

1. Join the same trusted network on both devices. On the computer, open **Live → Settings → Pair a device** and create an invitation.
2. Open the [web app](https://felixjiashengfu.github.io/LumaPier/?lang=en) on the phone, tap **Live**, paste the invitation and create a reply.
3. Paste the reply on the computer and select **Share live**. Keep both windows open.

Exchange the codes privately within 2½ minutes. They include connection details. The phone is a read-only viewer. Tap **Disconnect** on either device to end the session.

If your network blocks direct WebRTC connections, pairing may fail. The demo works independently, including offline after the web app has cached its files.

<br clear="both">

## What stays local

<img src="docs/media/flow-en.svg" width="100%" alt="Local events feed the desktop studio. An optional direct device connection carries only a tool type, state and temporary ID.">

The service binds to `127.0.0.1:47631`. It reads recent log fragments in memory and keeps up to 400 state changes from the past 48 hours. Other processes on the computer can read live status. Keep the port private and leave secrets out of manual descriptions.

| Data | Location |
| --- | --- |
| Windows | `%LOCALAPPDATA%\LumaPier` |
| macOS | `~/Library/Application Support/LumaPier` |
| Linux | `$XDG_STATE_HOME/lumapier` or `~/.local/state/lumapier` |

Set `LUMAPIER_WATCH=0` to use explicit reports only, or `LUMAPIER_HISTORY=0` to stop writing activity history. [Integration and privacy guide →](docs/integrations.md)

## Run from source

With Node.js 24 installed, no package installation is needed for the local web interface.

```sh
git clone https://github.com/FelixJiashengFu/LumaPier.git
cd LumaPier
npm start
```

Open [the local studio](http://127.0.0.1:47631/) and use a second terminal in the project folder to try a status change without calling a model.

```sh
node src/bridge.mjs set deepseek testing "Running checks"
node src/bridge.mjs set deepseek done "Checks passed"
```

Stop the server with Ctrl+C. Run `node --test` for the test suite. See [building and testing the apps](docs/build.md) for platform-specific commands.

<p align="center"><img src="public/beacon.svg" width="36" alt=""><br><sub>LumaPier &nbsp; · &nbsp; 灯岬工坊</sub></p>
