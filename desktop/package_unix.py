"""Build a portable app on the matching macOS or Linux machine, with pinned runtimes."""
import hashlib
import json
import os
from pathlib import Path
import platform
import plistlib
import shutil
import subprocess
import sys
from tempfile import TemporaryDirectory

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "dist"
VERSION = json.loads((ROOT / "package.json").read_text())["version"]
ELECTRON = "44.10.2"
NODE = "24.24.0"
DENO = json.loads((ROOT / "desktop/deno-runtime.json").read_text())
OS = sys.platform
ARCH = {"x86_64": "x64", "aarch64": "arm64", "arm64": "arm64"}[platform.machine().lower()]
TARGET = f"{OS}-{ARCH}"
CHECKSUMS = {
    "darwin-arm64": (
        "1ef6142549160fe8572ca989212cb5fc3efd5fade445b5ac25639bfa9408a80d",
        "a729e07b7a04780eaf657544ab0a6d6c25a64a06f835cbc4caf50d9fe4126e14"),
    "darwin-x64": (
        "846033297c88ec2f9f90cd88cf2d6fc12c52ba4a1797d230c20806dff21a21bb",
        "584e8ea7a28ae61bd74d550c23883026b6febf7c0def35588a0ff62128875272"),
    "linux-arm64": (
        "17c7e2740c397957255d2eda16f8f9042230f84ffb458400a9cc14f9e0dd6879",
        "1d72b6c0f94bed300f455af7a57c373b1b899cf6768c51176b336a200db5de31"),
    "linux-x64": (
        "d2f9319dc81d6786c684a80f63d728421761f55a27a3ae3bd373250f0f40fdca",
        "e18f625c59096773a08eabc889e41a9b44a265478ca3ad36441b66f8216dde17"),
}

def run(*args, **kwargs):
    return subprocess.run([str(x) for x in args], check=True, **kwargs)

def fetch(url, expected, target):
    run("curl", "--proto", "=https", "--proto-redir", "=https", "-fsSL", "--retry", "4",
        "--max-time", "240", "-o", target, url)
    sha = hashlib.sha256()
    with target.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            sha.update(chunk)
    if sha.hexdigest() != expected:
        raise ValueError(f"Invalid SHA-256 for {url}")

def mac_info(bundle, tmp):
    contents = bundle / "Contents"
    path = contents / "Info.plist"
    d = plistlib.loads(path.read_bytes())
    d.update(CFBundleDisplayName="LumaPier", CFBundleName="LumaPier",
             CFBundleIdentifier="io.github.felixjiashengfu.lumapier",
             CFBundleShortVersionString=VERSION, CFBundleVersion=VERSION,
             CFBundleIconFile="LumaPier.icns", LSApplicationCategoryType="public.app-category.developer-tools",
             NSHumanReadableCopyright="LumaPier")
    d.pop("CFBundleIconName", None)
    d.pop("CFBundleURLTypes", None)
    d.pop("CFBundleDocumentTypes", None)
    path.write_bytes(plistlib.dumps(d))
    icons = tmp / "LumaPier.iconset"
    icons.mkdir()
    for width in [16, 32, 128, 256, 512]:
        for multiple in [1, 2]:
            pixels = width * multiple
            suffix = "@2x" if multiple == 2 else ""
            run("sips", "-z", pixels, pixels, ROOT / "desktop/icon.png", "--out",
                icons / f"icon_{width}x{width}{suffix}.png", stdout=subprocess.DEVNULL)
    run("iconutil", "-c", "icns", icons, "-o", contents / "Resources/LumaPier.icns")
    run("codesign", "--force", "--deep", "--sign", "-", "--timestamp=none", bundle)
    run("codesign", "--verify", "--deep", "--strict", bundle)

def debian(tmp, bundle):
    # Ubuntu restricts unprivileged namespaces. Scope AppArmor's userns permission
    # to the installed executable, keeping Chromium's sandbox enabled.
    folder = tmp / "deb"
    (folder / "DEBIAN").mkdir(parents=True)
    arch = {"x64": "amd64", "arm64": "arm64"}[ARCH]
    (folder / "DEBIAN/control").write_text(
        f"Package: lumapier\nVersion: {VERSION}\nArchitecture: {arch}\n"
        "Maintainer: LumaPier <173298303+FelixJiashengFu@users.noreply.github.com>\n"
        "Section: devel\nPriority: optional\n"
        "Depends: libgtk-3-0t64 | libgtk-3-0, libnss3, libgbm1, libasound2t64 | libasound2, libxss1, libnotify4, libxtst6, xdg-utils\n"
        "Description: Pixel art desktop studio for local coding agents\n")
    for asset, destination in [
        ("desktop/linux/lumapier.apparmor", "etc/apparmor.d/lumapier"),
        ("desktop/linux/postinst", "DEBIAN/postinst"),
        ("desktop/linux/lumapier.desktop", "usr/share/applications/lumapier.desktop"),
        ("desktop/icon.png", "usr/share/icons/hicolor/1024x1024/apps/lumapier.png")]:
        (folder / destination).parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(ROOT / asset, folder / destination)
    (folder / "DEBIAN/postinst").chmod(0o755)
    shutil.copytree(bundle, folder / "opt/lumapier", symlinks=True)
    dest = OUTPUT / f"LumaPier-Linux-{ARCH}.deb"
    run("dpkg-deb", "--root-owner-group", "-Zgzip", "-z4", "--build", folder, dest)
    # The install check runs only on an ephemeral GitHub-hosted runner.
    if os.environ.get("GITHUB_ACTIONS") == "true" and "--test-installed-package" in sys.argv:
        run("sudo", "apt-get", "install", "-y", dest)
        return Path("/opt/lumapier/LumaPier")
    return bundle / "LumaPier"

def build(tmp):
    mac = OS == "darwin"
    e_hash, n_hash = CHECKSUMS[TARGET]
    electron = tmp / "electron.zip"
    node = tmp / "node.tar"
    node_name = f"node-v{NODE}-{TARGET}"
    suffix = "gz" if mac else "xz"
    fetch(f"https://github.com/electron/electron/releases/download/v{ELECTRON}/electron-v{ELECTRON}-{TARGET}.zip", e_hash, electron)
    fetch(f"https://nodejs.org/dist/v{NODE}/{node_name}.tar.{suffix}", n_hash, node)
    run("tar", "-xf", node, "-C", tmp, node_name + "/bin/node", node_name + "/LICENSE")
    unpack = tmp / "Electron"
    run("unzip", "-qo", electron, "-d", unpack)
    if mac:
        bundle = tmp / "LumaPier.app"
        (unpack / "Electron.app").rename(bundle)
        resources = bundle / "Contents/Resources"
        binary = bundle / "Contents/MacOS/Electron"
        for license_name in ["LICENSE", "LICENSES.chromium.html"]:
            shutil.copy2(unpack / license_name, resources / license_name)
    else:
        bundle = tmp / "LumaPier"
        unpack.rename(bundle)
        resources = bundle / "resources"
        binary = bundle / "LumaPier"
        (bundle / "electron").rename(binary)
    (resources / "default_app.asar").unlink(missing_ok=True)
    (resources / "node/bin").mkdir(parents=True)
    runtime = resources / "node/bin/node"
    shutil.copy2(tmp / node_name / "bin/node", runtime)
    shutil.copy2(tmp / node_name / "LICENSE", resources / "node/LICENSE")
    deno_target = ("aarch64" if ARCH == "arm64" else "x86_64") + ("-apple-darwin" if mac else "-unknown-linux-gnu")
    deno_zip = tmp / "deno.zip"
    fetch(f"https://github.com/denoland/deno/releases/download/v{DENO['version']}/deno-{deno_target}.zip",
          DENO["archives"][deno_target], deno_zip)
    fetch(f"https://raw.githubusercontent.com/denoland/deno/v{DENO['version']}/LICENSE.md",
          DENO["license"], resources / "node/Deno-LICENSE.md")
    run("unzip", "-qo", deno_zip, "deno", "-d", runtime.parent)
    deno = runtime.with_name("deno")
    deno.chmod(0o755)
    if subprocess.check_output([str(deno), "--version"], text=True).split()[1] != DENO["version"]:
        raise RuntimeError("Unexpected Deno version")
    app = resources / "app"
    app.mkdir()
    for directory in ["public", "src", "desktop/electron"]:
        for source in (ROOT / directory).iterdir():
            if source.suffix not in {".cjs", ".js", ".mjs", ".css", ".html", ".svg"}:
                continue
            dest = app / directory / source.name
            dest.parent.mkdir(exist_ok=True, parents=True)
            shutil.copy2(source, dest)
    shutil.copytree(ROOT / "src/orchestrator", app / "src/orchestrator",
                    ignore=shutil.ignore_patterns(".*", "node_modules", "*.log"))
    for f in ["desktop/icon.png", "desktop/service.mjs", "docs/watch.md", "docs/connect.md", "docs/workers.md"]:
        (app / f).parent.mkdir(exist_ok=True, parents=True)
        shutil.copy2(ROOT / f, app / f)
    (app / "package.json").write_text(json.dumps({
        "name": "lumapier", "productName": "LumaPier", "version": VERSION,
        "type": "module", "main": "desktop/electron/main.cjs", "private": True
    }))
    if mac:
        mac_info(bundle, tmp)
    if subprocess.check_output([str(runtime), "--version"], text=True).strip() != "v" + NODE:
        raise RuntimeError("Unexpected Node version")
    env = {**os.environ, "LANG": "en_US.UTF-8" if mac else "C.UTF-8"}
    for key in ["NODE_OPTIONS", "ELECTRON_RUN_AS_NODE", "NODE_PATH", "LUMAPIER_DENO"]:
        env.pop(key, None)
    OUTPUT.mkdir(exist_ok=True)
    if not mac and shutil.which("dpkg-deb"):
        binary = debian(tmp, bundle)
    args = [binary, "--self-test"]
    if not mac and not os.environ.get("DISPLAY"):
        args = ["xvfb-run", "-a", "--server-args=-screen 0 1600x1000x24"] + args
    print("Testing application window", TARGET, flush=True)
    result = subprocess.run(args, cwd=tmp, env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                            text=True, timeout=100)
    print(result.stdout)
    result.check_returncode()
    if "LUMAPIER_SELF_TEST_OK" not in result.stdout:
        raise RuntimeError("The packaged window did not complete its self-test")
    OUTPUT.mkdir(exist_ok=True)
    if mac:
        run("ditto", "-c", "-k", "--keepParent", bundle, OUTPUT / f"LumaPier-macOS-{ARCH}.zip")
    else:
        run("tar", "-czf", OUTPUT / f"LumaPier-Linux-{ARCH}.tar.gz", "-C", tmp, "LumaPier")

if __name__ == "__main__":
    with TemporaryDirectory(prefix="LumaPier build ") as work:
        build(Path(work))
