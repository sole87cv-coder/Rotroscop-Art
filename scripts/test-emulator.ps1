# Rotroscop-Art — abre o app no emulador Android local.
#
# Uso (com `npm run dev` rodando em outro terminal):
#   .\scripts\test-emulator.ps1                    # AVD padrão, porta 5173
#   .\scripts\test-emulator.ps1 -Avd MeuAvd -Screenshot
#
# Como funciona:
#   1. Localiza adb.exe (PATH, ANDROID_HOME, %LOCALAPPDATA%\Android\Sdk,
#      .local-build\android-sdk deste projeto).
#   2. Se nenhum emulador estiver ligado, inicia o AVD com emulator.exe.
#   3. Espera o boot (sys.boot_completed) com timeout.
#   4. `adb reverse tcp:PORT tcp:PORT` — liga o localhost DO EMULADOR ao
#      dev server do PC. Assim, dentro do emulador, http://localhost:PORT é
#      contexto SEGURO e a câmera (getUserMedia) funciona sem HTTPS nem
#      túnel. A câmera do emulador é virtual (padrão animado) ou webcam do
#      PC, configurável no AVD. (forward = host→device; reverse = device→host)
#   5. Abre o Chrome do emulador no app.
#   6. -Screenshot: salva captura em tmp/emulator-screenshot.png.

param(
  [string]$Avd = 'BlobTrackEmulator',
  [int]$Port = 5173,
  [switch]$Screenshot
)
$ErrorActionPreference = 'Stop'

function Find-AdbTool([string]$exeName) {
  $cmd = Get-Command $exeName -ErrorAction SilentlyContinue
  if ($cmd) { return $cmd.Source }
  $roots = @($env:ANDROID_HOME, $env:ANDROID_SDK_ROOT,
    "$env:LOCALAPPDATA\Android\Sdk",
    (Join-Path $PSScriptRoot '..\.local-build\android-sdk')) |
    Where-Object { $_ -and (Test-Path $_) }
  foreach ($r in $roots) {
    foreach ($sub in 'platform-tools', 'emulator') {
      $p = Join-Path $r "$sub\$exeName"
      if (Test-Path $p) { return $p }
    }
  }
  return $null
}

$adb = Find-AdbTool 'adb.exe'
if (-not $adb) {
  Write-Host 'ERRO: adb.exe nao encontrado.' -ForegroundColor Red
  Write-Host 'Instale o Android SDK (Android Studio) ou as platform-tools:'
  Write-Host '  https://developer.android.com/tools/releases/platform-tools'
  Write-Host 'Depois defina ANDROID_HOME ou adicione ao PATH.'
  exit 1
}

# 1) Emulador já online?
$online = & $adb devices | Select-String -Pattern '\bdevice\b' |
  Where-Object { $_ -notmatch 'List of devices' }
if (-not $online) {
  $emu = Find-AdbTool 'emulator.exe'
  if (-not $emu) {
    Write-Host "ERRO: emulador desligado e emulator.exe nao encontrado para iniciar '$Avd'." -ForegroundColor Red
    exit 1
  }
  Write-Host "Iniciando AVD '$Avd'..." -ForegroundColor Cyan
  Start-Process $emu -ArgumentList @('-avd', $Avd, '-no-boot-anim') | Out-Null
}

# 2) Espera o boot (até 180 s)
Write-Host 'Aguardando dispositivo...' -ForegroundColor Cyan
& $adb wait-for-device | Out-Null
$deadline = (Get-Date).AddSeconds(180)
while ((Get-Date) -lt $deadline) {
  $boot = & $adb shell getprop sys.boot_completed 2>$null
  if (($boot | Out-String).Trim() -eq '1') { break }
  Start-Sleep -Seconds 2
}
if (($boot | Out-String).Trim() -ne '1') {
  Write-Host 'ERRO: timeout de boot (180 s).' -ForegroundColor Red
  exit 1
}
Write-Host 'Dispositivo pronto.' -ForegroundColor Green

# 3) localhost do emulador -> dev server do PC (contexto seguro p/ camera)
& $adb reverse tcp:$Port tcp:$Port | Out-Null

# 4) Abre o app no navegador do emulador
$open = "http://localhost:$Port"
Write-Host "Abrindo $open no emulador..." -ForegroundColor Cyan
& $adb shell am start -a android.intent.action.VIEW -d $open | Out-Null
if ($LASTEXITCODE -ne 0 -or $true) {
  # alguns AVDs sem Chrome exigem o componente explícito
  & $adb shell am start -n com.android.chrome/com.google.android.apps.chrome.Main `
    -d $open 2>$null | Out-Null
}

# 5) Screenshot opcional
# (não usar `exec-out ... > arquivo` no PowerShell: ele re-codifica bytes
# como texto e corrompe o PNG. gravar no aparelho e puxar é o caminho seguro)
if ($Screenshot) {
  $out = Join-Path $PSScriptRoot '..\tmp'
  New-Item -ItemType Directory -Force -Path $out | Out-Null
  $png = Join-Path $out 'emulator-screenshot.png'
  & $adb shell screencap -p /sdcard/rotroscop-screen.png | Out-Null
  & $adb pull /sdcard/rotroscop-screen.png $png | Out-Null
  & $adb shell rm /sdcard/rotroscop-screen.png | Out-Null
  Write-Host "Captura salva em $png" -ForegroundColor Green
}

Write-Host 'Pronto. O app esta em http://localhost:' + $Port + ' DENTRO do emulador.' -ForegroundColor Green
