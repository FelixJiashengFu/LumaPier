# Live sync measurements · 实时同步实测

Run `npm run bench:sync` from a source checkout. The script creates a temporary home, a synthetic Codex log and a loopback server on a free port. It waits for the initial state, then measures from just before each file write to receipt of the corresponding Server-Sent Event (SSE). It removes the test profile on exit. No model, live credentials or running desktop app are required.

在项目目录运行 `npm run bench:sync`。脚本在临时用户目录中模拟 Codex 日志，先等待第一次连接，再测量每次写入到本机收到状态的时间。要复测旧版，可将同一份 [bench-sync.mjs](../scripts/bench-sync.mjs) 放到旧版的 `scripts/` 目录，运行 `node scripts/bench-sync.mjs`。见[监听方式与限制](watch.md)。

## Local comparison

Apple Silicon, macOS, Node.js 24.24.0, local disk, history enabled for the log benchmark. The two builds used the same scripts and input sequence. Delays between writes vary to sample different points in the old polling cycle. Numbers below are medians in milliseconds.

| Measurement | Samples per run | 1.3.0 (`f9a556b`) | 1.4.0 |
| --- | ---: | ---: | ---: |
| Append to an active log → SSE | 8 | 2,044 | 51 |
| New log in an existing watched date folder → SSE | 3 | 8,802 | 50 |
| Local worker completion → SSE | 5 | 3,455 | 68 |

The worker check used a separate temporary Git repository and Deno 2.9.9 with Hub disabled. Five sequential tasks each ran a local Node fixture for about 300 ms. The clock starts at the worker's recorded finish time. No board requests were issued while awaiting each terminal event.

## What the window receives

- In a Chromium profile with 400 journal entries, the event data for one unchanged-state heartbeat dropped from 30,195 to 209 bytes. The full state remains available on connection, history changes and resync. See [stream semantics](integrations.md#live-stream).
- With the character sheet open, four local API updates took 1,787–1,804 ms to reach the sheet before the change and 6–17 ms afterward. The sheet kept an unfinished nickname edit.
- With 80 agents and one alternating between reading and waiting, median synchronous UI handling fell from 3.9 to 0.3 ms over 50 changes. This measures the event handler, excluding display refresh.
- The paired-view check used two Chrome windows on one Mac. Both a brief local service interruption and an explicit disconnect were tested. Device-to-device network latency was not measured.

These are small synthetic checks. Upstream log buffering, OS notification delivery, the number of directories, network conditions and background browser suspension can affect results. The shared Hub uses polling. On volumes without native notifications, allow time for the four-second active check or roughly twelve-second discovery pass. The test suite checks that a new log and a subsequent update reach the stream before a normal polling interval.
