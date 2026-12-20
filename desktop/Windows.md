# LumaPier · 灯岬工坊 1.2.0

双击 **LumaPier.exe**。首次启动会校验并展开内置组件，无需安装 Node.js、管理员权限或登录工坊。Windows x64 使用 .NET Framework 4.8，Windows ARM64 使用 .NET Framework 4.8.1。两个版本都需要 [Microsoft Edge WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/)。如果启动时提示缺少 WebView2，请先从微软安装 Evergreen Runtime。

- 启动后默认显示真实会话。点“演示”查看五个模拟任务，“实时”切回本机。点击“接入助手”可以获得适用于本次安装的 PowerShell 命令。它们会包含本机路径，请勿公开。
- 画面右上角可开关海浪声、保存 PNG、切换置顶小窗和全屏。按 Esc 或点击恢复图标回到普通窗口。
- 右键任务栏通知区的灯塔图标可打开日志、切换显示模式、隐藏到托盘或退出。双击图标或再次启动同一个程序可恢复窗口。
- 关闭窗口会退出。只想隐藏时请用托盘菜单。应用只会停止自己启动的本机服务，已经独立运行的服务会保留。应用不会注册开机启动。
- 可以在命令行加 `--demo` 或 `--mini` 启动。演示数据不会混入本机日志。浏览器和桌面应用的显示偏好各自独立。

## 数据和移除

默认本机服务地址为 `127.0.0.1:47631`，数据目录为 `%LOCALAPPDATA%\LumaPier`。其中 `app` 保存经过校验的版本文件，`desktop-profile` 保存桌面偏好、笔记和 WebView2 缓存，`token` 和 `history.json` 由同一用户的本机工坊服务共享。个人记录不在 EXE 中。

退出工坊后即可移走 EXE。如不再需要，可移除数据目录下的 app 和 desktop-profile。删除前请先导出需要保留的笔记，并移除依赖该路径的客户端配置。保留同目录的 token 和 history.json 可继续使用网页版的令牌和历史。

接入工具和隐私细节见 [connect.md](../docs/connect.md) 和 [watch.md](../docs/watch.md)。桌面版所附组件的许可见应用目录中的 Node-LICENSE.txt、WebView2-LICENSE.txt 和 WebView2-NOTICE.txt。
