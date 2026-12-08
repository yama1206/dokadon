param([switch]$ReusePython)

$ErrorActionPreference = 'Stop'
$studioPython = (Get-Command python.exe).Source
if (-not $ReusePython) {
    $studioData = Join-Path $env:LOCALAPPDATA 'DOKADON Studio'
    $studioEnv = Join-Path $studioData 'python'
    if (-not (Test-Path (Join-Path $studioEnv 'Scripts/python.exe'))) {
        & $studioPython -m venv $studioEnv
        if ($LASTEXITCODE) { throw 'Studio専用のPython環境を作成できませんでした。' }
    }
    $studioPython = Join-Path $studioEnv 'Scripts/python.exe'
    & $studioPython -m pip install -r (Join-Path $PSScriptRoot 'requirements.txt')
    if ($LASTEXITCODE) { throw 'Studioの依存ライブラリを導入できませんでした。' }
}
& $studioPython -c 'import PIL,numpy,scipy,trimesh,skimage,fast_simplification'
if ($LASTEXITCODE) { throw 'Studioに必要なライブラリが見つかりません。' }

$desktop = [Environment]::GetFolderPath('DesktopDirectory')
$shortcutPath = Join-Path $desktop 'DOKADON Studio.lnk'
$shell = New-Object -ComObject WScript.Shell
$shortcut = $shell.CreateShortcut($shortcutPath)
$shortcut.TargetPath = Join-Path (Split-Path $studioPython) 'pythonw.exe'
$shortcut.Arguments = '"' + (Join-Path $PSScriptRoot 'launcher.py') + '"'
$shortcut.WorkingDirectory = $PSScriptRoot
$shortcut.Description = 'DOKADON Studioを起動'
$shortcut.Save()
Write-Output $shortcutPath
