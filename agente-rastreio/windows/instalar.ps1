# Instalação do agente de rastreio (PowerShell como Administrador, uma vez por notebook).
# Copie o comando pronto em Gestão360 > Patrimônio > Rastreio > Instalar nos notebooks.
param(
  [Parameter(Mandatory)][string]$ProjectId,
  [Parameter(Mandatory)][string]$ApiKey,
  [Parameter(Mandatory)][string]$Dono,
  [Parameter(Mandatory)][string]$Token,
  [string]$Patrimonio = ''
)
$ErrorActionPreference = 'Stop'
if (-not ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
  throw 'Abra o PowerShell como Administrador e execute de novo.'
}
$destino = Join-Path $env:ProgramData 'RastreioVita'
New-Item -ItemType Directory -Force -Path $destino | Out-Null
Copy-Item (Join-Path $PSScriptRoot 'agente.ps1') $destino -Force

$serie = (Get-CimInstance Win32_BIOS).SerialNumber -replace '[^A-Za-z0-9]', ''
$id = (($env:COMPUTERNAME + '-' + $serie) -replace '[^A-Za-z0-9\-]', '').ToLower()
@{ projectId = $ProjectId; apiKey = $ApiKey; dono = $Dono; token = $Token; deviceId = $id; patrimonio = $Patrimonio } | ConvertTo-Json | Set-Content (Join-Path $destino 'config.json')
icacls (Join-Path $destino 'config.json') /inheritance:r /grant:r 'SYSTEM:F' 'Administrators:F' | Out-Null   # só sistema e administradores leem o token

$acao = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$destino\agente.ps1`""
$gatilho = New-ScheduledTaskTrigger -AtStartup
$gatilho.Repetition = (New-ScheduledTaskTrigger -Once -At (Get-Date) -RepetitionInterval (New-TimeSpan -Minutes 2)).Repetition
$conf = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Minutes 2)
Register-ScheduledTask -TaskName 'RastreioVita' -Action $acao -Trigger $gatilho -Settings $conf -User 'SYSTEM' -RunLevel Highest -Force | Out-Null
Start-ScheduledTask -TaskName 'RastreioVita'
Write-Host "Instalado como '$id' (patrimônio: $Patrimonio). Em poucos minutos ele aparece em Patrimônio > Rastreio."
