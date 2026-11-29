# Rotroscop-Art — teste local SEM emulador e SEM celular.
#
# Abre Chrome ou Edge com permissão de câmera auto-concedida. Como o
# endereço é localhost (contexto seguro), getUserMedia funciona sem HTTPS
# nem túnel.
#
#   -Camera fake (padrão): câmera SINTÉTICA do Chromium (padrão rolante) —
#     ideal para desenvolver o pipeline e testar determinismo.
#   -Camera real: usa a WEBCAM INTEGRADA DO LAPTOP (HD User Facing) com a
#     permissão concedida automaticamente — teste local com imagem real.
#
# Uso (com `npm run dev` rodando):
#   .\scripts\test-fake-camera.ps1 -Camera real
#   npm run test:webcam

param(
  [string]$Url = '',
  [ValidateSet('fake', 'real')]
  [string]$Camera = 'fake'
)
$ErrorActionPreference = 'Stop'

# No modo real, padrao ja fixa a webcam HD do laptop (?cam=). Sobrescreva
# com -Url se quiser outra camera ou sem o parametro.
if (-not $Url) {
  if ($Camera -eq 'real') {
    $Url = 'http://localhost:5173/?cam=HD%20User%20Facing'
  } else {
    $Url = 'http://localhost:5173'
  }
}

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
$profile = Join-Path $env:TEMP "rotroscop-$Camera-cam"
# ($args é reservada no PowerShell; usar outro nome)
$flags = @(
  "--user-data-dir=$profile",
  '--use-fake-ui-for-media-stream', # auto-permissão (evita o pop-up)
  '--window-size=390,844'
)
if ($Camera -eq 'fake') {
  $flags += '--use-fake-device-for-media-stream' # só o padrão sintético
  Write-Host "Abrindo $browser com camera SINTETICA..." -ForegroundColor Cyan
} else {
  Write-Host "Abrindo $browser com a WEBCAM REAL do laptop..." -ForegroundColor Cyan
}
$flags += $Url
Start-Process $browser -ArgumentList $flags | Out-Null
if ($Camera -eq 'fake') {
  Write-Host 'Pronto. A "camera" mostra um padrao grafico em movimento.' -ForegroundColor Green
} else {
  Write-Host 'Pronto. Clique em Iniciar camera: a webcam HD entra direto, sem pop-up.' -ForegroundColor Green
  Write-Host 'Se outra app usar a camera, o app mostra o erro "camera ocupada" (tratado).'
}
