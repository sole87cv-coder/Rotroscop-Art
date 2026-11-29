# Rotroscop-Art — teste local SEM emulador e SEM celular.
#
# Abre Chrome ou Edge com câmera SINTÉTICA (padrão rolante do Chromium) e
# permissão auto-concedida. Como o endereço é localhost (contexto seguro),
# getUserMedia funciona sem HTTPS e sem túnel — ideal para desenvolver o
# pipeline do efeito (S1) e o determinismo.
#
# Uso (com `npm run dev` rodando):
#   .\scripts\test-fake-camera.ps1
#   .\scripts\test-fake-camera.ps1 -Url http://localhost:5173

param(
  [string]$Url = 'http://localhost:5173'
)
$ErrorActionPreference = 'Stop'

$candidates = @(
  'C:\Program Files\Google\Chrome\Application\chrome.exe',
  'C:\Program Files (x86)\Google\Chrome\Application\chrome.exe',
  'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe',
  'C:\Program Files\Microsoft\Edge\Application\msedge.exe'
)
$browser = $candidates | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $browser) {
  Write-Host 'ERRO: Chrome ou Edge nao encontrados nos caminhos padrao.' -ForegroundColor Red
  Write-Host 'Aponte manualmente: chrome --use-fake-device-for-media-stream'
  Write-Host '                     --use-fake-ui-for-media-stream ' + $Url
  exit 1
}

# Perfil dedicado: as flags só valem para a instância que ele cria.
$profile = Join-Path $env:TEMP 'rotroscop-fakecam'
Write-Host "Abrindo $browser com camera sintetica..." -ForegroundColor Cyan
Start-Process $browser -ArgumentList @(
  "--user-data-dir=$profile",
  '--use-fake-ui-for-media-stream',
  '--use-fake-device-for-media-stream',
  '--window-size=390,844',
  $Url
) | Out-Null
Write-Host 'Pronto. A "camera" mostra um padrao grafico em movimento.' -ForegroundColor Green
