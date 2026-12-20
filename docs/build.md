# Build LumaPier

[English overview](../README.md) · [中文介绍](../README.zh-CN.md) · [Build matrix](../.github/workflows/desktop.yml)

Start with Node.js 24. The web service, bridge and test suite use only built-in modules. Desktop builds download pinned runtime archives and verify SHA-256 digests. Build outputs go in `dist/` or the build directory specified on the command line. Use a clean checkout for packaging.

## Bundled worker runtime

The six desktop builds include Node.js 24.24.0 and Deno 2.9.9. The packagers verify the platform archives with SHA-256 before bundling. See [runtime hashes](../desktop/deno-runtime.json) and [engine provenance](../src/orchestrator/UPSTREAM.md). Desktop smoke tests run a two-layer offline plan in the actual window. They use a temporary state directory and leave the normal Hub alone.

To run all integration tests from source, install Git 2.38+ and Deno 2.9.9. Set `LUMAPIER_DENO` to an absolute path if necessary. On Linux x64, CI runs the engine tests with the same pinned Deno. The isolated fixture uses a local Node process in real Git worktrees. It exercises failed review, recovery, restart, integration, exact-commit acceptance, preview, writeback and cleanup. No provider account is needed. The local monitor works without Deno. See [Workers](workers.md#workers-in-lumapier) for controls and lifecycle.

## Local server

```sh
node --test
npm start
```

Use `npm run serve` to run without opening a browser. In a second terminal, try `node src/bridge.mjs run other -- node --test`. Stop with Ctrl+C or `node src/stop.mjs`. See the [integration guide](integrations.md) for data sources and opt-out settings.

Run `npm run bench:sync` to [measure file-to-stream latency](sync.md) with temporary logs. The benchmark needs no credentials or running studio.

## Windows

Use PowerShell on a Windows system with .NET Framework 4.8 and the WebView2 Runtime. For ARM64, use Windows 11 with .NET Framework 4.8.1 and a recent .NET SDK for Roslyn. The architecture must match the machine running the smoke test.

```powershell
./desktop/build.ps1 -Arch x64 -Output dist/LumaPier-Windows-x64.exe
$exe = (Resolve-Path dist/LumaPier-Windows-x64.exe).Path
$p = Start-Process -FilePath $exe -ArgumentList '--self-test' -WindowStyle Hidden -Wait -PassThru
$p.ExitCode
```

For an Arm device, substitute `arm64` for both instances of `x64`. The test runs in a new `LumaPier-check-*` folder. It exercises a separate port, sample events, WebView2, the mini window, full screen and a PNG export. A successful run writes `passed.txt`. The builder refuses to overwrite an existing EXE.

<details>
<summary>Example captures from the Windows smoke test</summary>

![Full studio with sample sessions](desktop.png)

![Always-on-top mini window](mini.png)

</details>

## macOS and Linux

Run on the target architecture with Python 3, curl, unzip, tar and Node.js. The build includes a local Electron runtime and an independent Node runtime for external integrations.

```sh
python3 desktop/package_unix.py
```

- **macOS** requires a graphical login session and the command-line developer tools. The script verifies the ad-hoc app signature, opens a hidden test window and creates a ZIP. The app has no Developer ID signature or Apple notarization.
- **Linux** requires a desktop environment or Xvfb and the native libraries listed in [the build workflow](../.github/workflows/desktop.yml). A tarball needs a system that permits Chromium's sandbox. On Ubuntu 24.04 use the DEB, which provides a desktop entry and an [AppArmor rule](../desktop/linux/lumapier.apparmor) limited to the installed executable under `/opt/lumapier`. The GitHub-hosted Linux jobs install this package in their temporary VM and run its self-test. A local build never installs system packages.

The self-test uses simulated events in a disposable profile. It checks service startup, the local bridge, the live screen, demo mode, PNG export and mini-view restoration. It prints `LUMAPIER_SELF_TEST_OK` on success. External model requests are unnecessary.

## Offline file and hosted companion

```sh
node src/preview.mjs LumaPier-Preview.html
node web/build.mjs
```

The first command produces an offline demo without pairing. The second writes the five-file companion to `dist/site`. Use HTTPS or localhost for the service worker. For example, run `python3 -m http.server 8080 --bind 127.0.0.1 --directory dist/site` and open [the client](http://127.0.0.1:8080/).

To check pairing, open the local studio and the companion in separate browser windows. Create an invitation in the studio and an answer in the companion. Return the answer and confirm sharing. Run `node src/bridge.mjs set other testing` in another terminal. Verify the companion sees a testing character and that disconnecting restores the demo.

The page starts with sample data. It never calls the computer's loopback API. Pairing uses a manual WebRTC data channel with no configured STUN or TURN servers. Only enumerated tool types, states and temporary sequence numbers are sent. Pairing codes can contain local addresses and session credentials. Exchange them privately and only between trusted devices. An isolated Wi-Fi network, VPN, unsupported browser or a suspended phone tab can prevent or interrupt pairing.

## Verification

Desktop and Pages jobs are separate. A manual run of the Desktop workflow on the main branch prepares a **draft** only after all targets pass. Compare the SHA-256 for the asset you downloaded with its entry in the release file `SHA256SUMS.txt`.

```powershell
Get-FileHash .\LumaPier-Windows-x64.exe -Algorithm SHA256
```

```sh
shasum -a 256 LumaPier-macOS-arm64.zip
sha256sum LumaPier-Linux-x64.deb
```
