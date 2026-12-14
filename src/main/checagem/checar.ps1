# Coleta o estado do PC para a checagem do LauncherVI e imprime um JSON. Só leitura.
# Pastas a conferir (disco SSD ou HD) chegam em $env:LVI_PASTAS, uma por linha.
$ErrorActionPreference = 'SilentlyContinue'
[Console]::OutputEncoding = [Text.Encoding]::UTF8

# Valores de uma chave do registro como { nome: valor } (REG_MULTI_SZ vira lista).
# Lido pelo .NET e não pelo `reg query`, que escreve na página de código OEM e estraga acentos.
function Ler-Chave([string]$caminho) {
  $r = [ordered]@{}
  $k = Get-Item -LiteralPath $caminho
  if ($k) { foreach ($n in $k.GetValueNames()) { $r[$n] = $k.GetValue($n) } }
  $r
}

$mm = Ler-Chave 'HKLM:\SYSTEM\CurrentControlSet\Control\Session Manager\Memory Management'
$gd = Ler-Chave 'HKLM:\SYSTEM\CurrentControlSet\Control\GraphicsDrivers'
$dvr = Ler-Chave 'HKCU:\Software\Microsoft\Windows\CurrentVersion\GameDVR'
$gcs = Ler-Chave 'HKCU:\System\GameConfigStore'
$pref = Ler-Chave 'HKCU:\Software\Microsoft\DirectX\UserGpuPreferences'

$os = Get-CimInstance Win32_OperatingSystem
$procs = @(Get-CimInstance Win32_Processor)
$mem = @(Get-CimInstance Win32_PhysicalMemory)
$cs = Get-CimInstance Win32_ComputerSystem

$videos = @(Get-CimInstance Win32_VideoController | ForEach-Object {
  [ordered]@{
    nome   = $_.Name
    versao = $_.DriverVersion
    data   = if ($_.DriverDate) { $_.DriverDate.ToString('yyyy-MM-dd') } else { $null }
  }
})

$fisicos = @(Get-PhysicalDisk)
# Volume que não dá para ligar a um disco (ex.: Espaços de Armazenamento): se todos são SSD, é SSD.
$todosSsd = $fisicos.Count -gt 0 -and -not ($fisicos | Where-Object { $_.MediaType -ne 'SSD' -and $_.BusType -ne 'NVMe' })
$discos = @()
foreach ($pasta in @(($env:LVI_PASTAS -split "`n") | Where-Object { $_ })) {
  $letra = $pasta.Substring(0, 1)
  $tipo = $null
  $part = Get-Partition -DriveLetter $letra | Select-Object -First 1
  if ($part) {
    $fis = $fisicos | Where-Object { $_.DeviceId -eq [string]$part.DiskNumber } | Select-Object -First 1
    if ($fis) { $tipo = [string]$fis.MediaType; if ($fis.BusType -eq 'NVMe') { $tipo = 'SSD' } }
  }
  if (-not $tipo -and $todosSsd) { $tipo = 'SSD' }
  $discos += [ordered]@{ pasta = $pasta; tipo = $tipo }
}

ConvertTo-Json -Compress -Depth 4 -InputObject ([ordered]@{
  pagingFiles      = @($mm['PagingFiles'])
  existingPageFiles = @($mm['ExistingPageFiles'])
  automatica       = $cs.AutomaticManagedPagefile
  commitKb         = $os.TotalVirtualMemorySize
  hwSchMode        = $gd['HwSchMode']
  appCapture       = $dvr['AppCaptureEnabled']
  historico        = $dvr['HistoricalCaptureEnabled']
  gameDvr          = $gcs['GameDVR_Enabled']
  gpuPreferencias  = $pref
  energia          = (powercfg /getactivescheme) -join "`n"
  nucleos          = ($procs | Measure-Object -Property NumberOfCores -Sum).Sum
  threads          = ($procs | Measure-Object -Property NumberOfLogicalProcessors -Sum).Sum
  processos        = @(Get-Process | ForEach-Object { $_.ProcessName } | Sort-Object -Unique)
  videos           = $videos
  ramMts           = ($mem | Select-Object -First 1).Speed
  ramConfiguradaMts = ($mem | Select-Object -First 1).ConfiguredClockSpeed
  discos           = $discos
})
