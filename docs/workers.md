# LumaPier · 工人调度台

[English](#workers-in-lumapier) · [中文主页](../README.zh-CN.md) · [Worker Orchestrator 0.12.0](https://github.com/FelixJiashengFu/worker-orchestrator/tree/abc23a86f32d5e671a38a78483743b14ff48767f)

## 第一次使用

使用 1.3.0 或更新的桌面构建，或在仓库根目录用 Node.js 24 和 Deno 2.9.9 运行 `npm start`。已有 1.2.0 实例时，请先退出旧版，避免新窗口以只读方式连接旧服务。用命令行单独启动 `npm run serve` 时，请打开终端显示的私有链接。仅输入端口地址可以查看工坊，无法控制调度。

1. 进入 **实时 → 调度台 → 编排任务**。选择默认的并行体检。项目路径可留空。按 **预演计划**，确认第一层有 `structure` 和 `coverage`，第二层的 `summary` 依赖两份报告。预演无需模型、账号或 Git 仓库。
2. 需要执行时，填写可信 Git 项目的绝对路径。项目需要至少一个提交，建议使用 Git 2.38 或更新版本。在 **全部工具 → 本机引擎** 里执行 `engines` 即可查看安装情况。请另行完成各 CLI 的登录。模型可留空以使用引擎默认值。
3. 逐项修改任务说明、上游依赖和文件范围。默认模板从 HEAD 开始，不包含未提交改动。选择工作副本会包含未提交改动。自定义 JSON 支持导入完整派工参数，保留引擎限额、重试策略所需的配置和远程选项。文本草稿仅在当前页面存活，需要长期保留时复制 JSON。
4. 重新预演，核对涉及的文件、风险和复核要求。确认派工后，工人会在独立的 Git 工作树里执行任务。关闭调度台可以看到小动物上工。点头像，再点 **在调度台查看任务** 查看实际进度。
5. 在 **运行与复核** 中查看用量、报告、补丁、越界文件数和检查结果。需要返工时，写下具体反馈。连续相同失败可用高级参数中的 `recovery.evidence` 和 `recovery.change` 说明新证据与调整。未上报的用量不会被当作零费用。

1.4.0 的本机调度引擎在状态变化时通知工坊。舞台只接收匿名状态，调度台再通过授权接口获取任务详情。独立 Hub 仍定期查询。切回窗口时会刷新进度，任务本身不会因重连而重发。

## 从补丁到写回

- **必须复核** 要求所有直接复核者通过本次改动。作者重试后旧的复核结论会失效。只写 PASS 缺少证据时无法放行。
- **集成改动** 在独立集成工作树中合并分支。冲突处理后，在全部工具中用 `integrate` 的 `continue` 或 `abort` 处理。**最终验收** 开启或被风险策略要求时，先独立复核，再用可信的 CI 和运行命令验证同一个集成提交。
- **预演写回** 列出受影响的文件。**写回项目** 会再次预演，核对后才执行。检查可能留下的冲突和未提交改动，再决定如何提交。清理会删除工作树与任务分支。强制清理、删除日志和取消云端会话可能不可恢复。

## 研究和完整工具集

在 **研究工作台** 粘贴带表头的 CSV 或从 Excel 复制制表符分隔的表格。首两列为 `caseId`、`baseline`，其后可放 1–3 个方案，最多 1000 组。选择方向后点 **离线分析**。内置模拟数据的方案 A 平均耗时从 15 秒降到 12 秒，5 组改善、1 组退步。这个结果仅描述样例。

**打开完整工作台** 会在本机系统浏览器中打开同一调度引擎的私有页面，支持研究设计、文献与数据、数学课题、配对实验、稿件和复现包。**高级面板** 可以查看工人细节并调整下次执行的设置。链接请勿分享。

**全部工具** 从正在运行的引擎加载参数定义。选择工具后编辑 JSON，检查运行编号和路径。以下 23 项与上游同版本，详细参数见[工具手册](https://github.com/FelixJiashengFu/worker-orchestrator/blob/abc23a86f32d5e671a38a78483743b14ff48767f/docs/reference.md)。

| 工作 | 工具 |
| --- | --- |
| 环境与会话 | `engines` · `quota` · `sessions` · `cloud` |
| 编排与跟踪 | `compose` · `plan` · `dispatch` · `status` · `wait` · `result` · `retry` · `cancel` |
| 审查与交付 | `insights` · `integrate` · `acceptance` · `land` · `cleanup` |
| 复盘与科研 | `retrospective` · `lessons` · `compare` · `research` · `sources` · `math` |

## 权限和数据

本机调度使用单独的启动凭证。事件上报令牌、配对端和公开演示均无派工权限。浏览器清除初始地址片段，普通浏览器窗口在标签页会话中保存凭证以便刷新。请保管好私有链接，勿转发本机端口。确认操作时请核对实际参数以及可能继承的检查命令。工人的输出仅供复核，勿直接执行其中的命令。

调度引擎以当前用户权限运行，工作树不会隔离系统权限。代码、提示和报告可能发送到所选服务商，模型与云端服务可能计费。默认模板请求开启沙箱，实际执行取决于引擎。额度探测、公开检索、付费成员回合和云端服务需单独启用或授权。Token 上限只约束尚未启动的任务，运行中及未报告的消耗仍可能超出上限。

工坊工作日志只记录时间、状态、来源和助手类型。调度引擎会另外保留含任务说明、报告、路径及补丁的运行数据，默认目录为 `~/.deepseek-harness`，可用 `DS_WORKERS_HOME` 指定。关闭工坊的日志或监控不会清理调度数据。共享面板打开后，本机其他进程也可能读到运行摘要。调度界面展示最近 50 次未清理运行，舞台照常显示最多 8 个角色。使用相同目录的其他宿主仍拥有各自正在进行的任务。

关闭调度台或网页不会停止工人。退出持有服务的应用或停止服务会中止其本地活动，重新打开后查看中断状态并按需返工。跨窗口持续执行时，可预先启动同版本 Hub。在项目根目录执行 `deno run -A --no-config src/orchestrator/server/main.ts --hub`，再启动工坊和其他客户端。关闭工坊不会关闭独立 Hub。远程任务的停止状态请在提供商处确认。

## Workers in LumaPier

From 1.4.0, the local engine signals changes to the studio over private stdio. The stage receives only anonymous states. The authorized board refreshes details on stage changes and when the window becomes visible. A shared Hub still uses polling. Reconnects retry reads only.

Use a 1.3.0 or newer desktop build or run `npm start` with Node.js 24 and Deno 2.9.9. Quit older instances first. For `npm run serve`, use the private control link from the terminal. A window sharing another instance's port is a monitor. Keep the launch URL and workbench links private.

1. Choose **Live → Workers → Plan → Preview plan**. Leave the repository blank. The offline example starts two investigations together and waits for both before summarizing. No CLI sign-in or provider call is needed.
2. For real work choose a trusted Git project with a commit, use Git 2.38+ and sign in to the desired CLIs. Check availability with **All tools → engines**. Set task prompts, engines, optional models, dependencies, file scopes and limits. The starter uses HEAD and requests a sandbox. Working copy mode includes uncommitted edits. Copy the editable JSON to keep a draft across reloads.
3. Preview again and review the dispatch parameters. Each worker receives a separate worktree. Select its portrait in the studio to jump to **Runs & review**. Review reports and patches before integrating. Retry invalidates outdated reviews. With acceptance required, audit the integrated revision and run independent trusted CI and smoke checks on the same commit.
4. Preview the write, check the confirmation and apply. Inspect uncommitted edits and possible conflicts in the project before cleanup. Force cleanup may discard unlanded work. Review inherited commands and treat all worker output as untrusted.
5. Use **Research** to compare paired CSV or TSV data locally. Paste a header with `caseId,baseline,A` and up to two more candidate columns. Open the full private workbench in your browser for study design, mathematics and manuscript exports. **All tools** exposes the 23 tools listed above with their live input schemas. The original [reference](https://github.com/FelixJiashengFu/worker-orchestrator/blob/abc23a86f32d5e671a38a78483743b14ff48767f/docs/reference.md) covers custom engines, ACP and cloud opt-ins.

Worker Orchestrator runs as your OS user. Git worktrees share system permissions. Providers can receive code, prompts and reports, and may charge for calls. Token caps only stop future launches. Storage under `~/.deepseek-harness` or `DS_WORKERS_HOME` includes prompts, reports and patches independently of LumaPier history. Pairing transmits temporary numbers, provider categories and phases only. Other local processes can read activity and the optional panel summary. Keep loopback ports private.

Closing the board leaves workers running. Quitting the owning service interrupts its local workers. Reopen the board to retry. For shared execution start `deno run -A --no-config src/orchestrator/server/main.ts --hub` before starting clients, all using the same version and state directory. Check remote sessions separately. For a standalone MCP host, use the same command without `--hub`. LumaPier's original status-only MCP entry point remains separate.
