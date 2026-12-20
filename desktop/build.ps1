# Build with 64-bit PowerShell on Windows 10/11. The only compiler needed is in .NET Framework.
[CmdletBinding()]
param(
    [string]$BuildDir = (Join-Path $PSScriptRoot 'build'),
    [ValidateSet('x64','arm64')][string]$Arch = 'x64',
    [string]$NodeExe,
    [string]$Output
)
$ErrorActionPreference='Stop'
$BuildDir=[IO.Path]::GetFullPath($BuildDir)
$nodeHash='48D1892809AC34D21AED7B21B3FBF6D6A4273B34A6637215E02F2D8FCEFCB38E'
if ($Arch -eq 'arm64') { $nodeHash='D195496FD982B3EB399836039A4E94A110C887AA500D33AC3E4C0A4F347DE096' }
if (!$NodeExe) {
    $existing=Get-Command node.exe -ErrorAction SilentlyContinue
    if ($existing -and (Get-FileHash -LiteralPath $existing.Source -Algorithm SHA256).Hash -eq $nodeHash) {
        $NodeExe=$existing.Source
    } else { $NodeExe=Join-Path $BuildDir "node-$Arch.exe" }
} else { $NodeExe=(Resolve-Path -LiteralPath $NodeExe -ErrorAction Stop).Path }
$project=Split-Path -Parent $PSScriptRoot
if (!$Output) { $Output=Join-Path $BuildDir 'LumaPier.exe' }
$Output=[IO.Path]::GetFullPath($Output)
if (Test-Path -LiteralPath $Output) {throw "Choose a new output path. File exists: $Output"}
New-Item -ItemType Directory -Force -Path $BuildDir,(Split-Path -Parent $Output) | Out-Null
Add-Type -AssemblyName System.IO.Compression.FileSystem
Add-Type -AssemblyName System.IO.Compression
$version='1.0.4402.50'
$webview=Join-Path $BuildDir 'webview2.nupkg'
$nodeLicense=Join-Path $BuildDir 'node-LICENSE.txt'
function Get-LumaPierDependency([string]$Url,[string]$Path,[string]$Digest){
    if (!(Test-Path -LiteralPath $Path)){
        Invoke-WebRequest -Uri $Url -OutFile $Path -UseBasicParsing -TimeoutSec 90
    }
    if ((Get-FileHash -LiteralPath $Path -Algorithm SHA256).Hash -ne $Digest){throw "Unexpected SHA-256: $Path"}
}
Get-LumaPierDependency "https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/$version/microsoft.web.webview2.$version.nupkg" $webview 'CE932A5FC2E49A050839434EEC3D31F8FF0B7CB8E2FFCC79CB541B256F4B1F2B'
Get-LumaPierDependency 'https://raw.githubusercontent.com/nodejs/node/v24.24.0/LICENSE' $nodeLicense '0D3371E921EA91519C5FB046F169EB2FB3AC3A9CEE53D06A7E87604425DC491B'
Get-LumaPierDependency "https://nodejs.org/dist/v24.24.0/win-$Arch/node.exe" $NodeExe $nodeHash
$stage=Join-Path $BuildDir ('stage-'+[Guid]::NewGuid().ToString('N').Substring(0,8))
$sdk=Join-Path $stage 'sdk'
[IO.Compression.ZipFile]::ExtractToDirectory($webview,$sdk)
$core=Join-Path $sdk 'lib\net462\Microsoft.Web.WebView2.Core.dll'
$forms=Join-Path $sdk 'lib\net462\Microsoft.Web.WebView2.WinForms.dll'
$compiler=Join-Path $env:SystemRoot 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
$target=if ($Arch -eq 'arm64') { 'anycpu' } else { 'x64' }
$appManifest=Join-Path $PSScriptRoot 'app.manifest'
if ($Arch -eq 'arm64') {
    $xml=[IO.File]::ReadAllText($appManifest).Replace('processorArchitecture="amd64"','processorArchitecture="arm64"')
    $appManifest=Join-Path $stage 'app.manifest'
    [IO.File]::WriteAllText($appManifest,$xml,[Text.UTF8Encoding]::new($false))
}
$flags=@('/nologo',"/platform:$target",'/optimize+','/debug-','/codepage:65001','/r:System.Windows.Forms.dll','/r:System.Drawing.dll','/r:System.Core.dll')
$shell=Join-Path $stage 'LumaPier.Windows.dll'
& $compiler @flags /target:library /r:System.Web.Extensions.dll "/r:$core" "/r:$forms" "/out:$shell" "$PSScriptRoot\Studio.cs" "$PSScriptRoot\SelfCheck.cs"
if ($LASTEXITCODE) {throw 'Window build failed'}
$files=[ordered]@{
    'app.ico'=Join-Path $PSScriptRoot 'app.ico'
    'desktop/service.mjs'=Join-Path $PSScriptRoot 'service.mjs'
    'LumaPier.Windows.dll'=$shell
    'Microsoft.Web.WebView2.Core.dll'=$core
    'Microsoft.Web.WebView2.WinForms.dll'=$forms
    'WebView2Loader.dll'=Join-Path $sdk "runtimes\win-$Arch\native\WebView2Loader.dll"
    'docs/WebView2-LICENSE.txt'=Join-Path $sdk 'LICENSE.txt'
    'docs/WebView2-NOTICE.txt'=Join-Path $sdk 'NOTICE.txt'
    'docs/Node-LICENSE.txt'=$nodeLicense
    'docs/connect.md'=Join-Path $project 'docs\connect.md'
    'docs/watch.md'=Join-Path $project 'docs\watch.md'
    'docs/Windows.md'=Join-Path $PSScriptRoot 'Windows.md'
    'package.json'=Join-Path $project 'package.json'
    'node.exe'=$NodeExe
}
foreach($file in Get-ChildItem -LiteralPath (Join-Path $project 'public') -File){
    if ($file.Extension -in '.html','.js','.css','.svg') { $files["public/$($file.Name)"]=$file.FullName }
}
foreach($name in 'bridge','ledger','local','mcp','server','watch'){
    $files["src/$name.mjs"]=Join-Path $project "src\$name.mjs"
}
$archive=Join-Path $stage 'studio.zip'
$list=Join-Path $stage 'studio.files'
$manifest=[Collections.Generic.List[string]]::new()
$zip=[IO.Compression.ZipFile]::Open($archive,[IO.Compression.ZipArchiveMode]::Create)
try {
    foreach($row in $files.GetEnumerator()){
        $digest=(Get-FileHash -LiteralPath $row.Value -Algorithm SHA256).Hash.ToLowerInvariant()
        $manifest.Add("$digest $($row.Key)")
        [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip,$row.Value,$row.Key,[IO.Compression.CompressionLevel]::Optimal) | Out-Null
    }
} finally { $zip.Dispose() }
[IO.File]::WriteAllLines($list,$manifest,[Text.UTF8Encoding]::new($false))
$exe=Join-Path $stage 'LumaPier.exe'
& $compiler @flags /target:winexe /r:System.IO.Compression.dll "/win32manifest:$appManifest" "/win32icon:$PSScriptRoot\app.ico" "/resource:$archive,studio.zip" "/resource:$list,studio.files" "/out:$exe" "$PSScriptRoot\Bootstrap.cs"
if ($LASTEXITCODE) {throw 'Executable build failed'}
[IO.File]::Copy($exe,$Output,$false)
Get-Item -LiteralPath $Output | Select-Object Name,Length,FullName
Get-FileHash -LiteralPath $Output -Algorithm SHA256
