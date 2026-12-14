# Installs rife-ncnn-vulkan (MIT, https://github.com/nihui/rife-ncnn-vulkan) for the
# 2.5D workshop's direction interpolation. Runs on the local GPU through Vulkan.
# Usage (repository root):  powershell -ExecutionPolicy Bypass -File .\studio\install-rife.ps1
param([string]$Release = '20221029')
$ErrorActionPreference = 'Stop'
$data = if ($env:DOKADON_STUDIO_DATA) { $env:DOKADON_STUDIO_DATA } else { Join-Path $env:LOCALAPPDATA 'DOKADON Studio' }
$tools = Join-Path $data 'tools'
New-Item -ItemType Directory -Force -Path $tools | Out-Null
$name = "rife-ncnn-vulkan-$Release-windows"
$target = Join-Path $tools $name
if (Test-Path (Join-Path $target 'rife-ncnn-vulkan.exe')) { Write-Host "RIFE is already installed: $target"; exit 0 }
$zip = Join-Path $tools "$name.zip"
$url = "https://github.com/nihui/rife-ncnn-vulkan/releases/download/$Release/$name.zip"
Write-Host "Downloading $url (about 430 MB)"
Invoke-WebRequest -Uri $url -OutFile $zip
Expand-Archive -Path $zip -DestinationPath $tools -Force
Remove-Item $zip
$exe = Join-Path $target 'rife-ncnn-vulkan.exe'
if (-not (Test-Path $exe)) { throw "rife-ncnn-vulkan.exe was not found in $target" }
Write-Host "Installed: $exe"
Write-Host 'Restart DOKADON Studio; the 2.5D workshop shows "RIFE: 使用できます".'
