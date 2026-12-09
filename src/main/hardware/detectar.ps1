# Coleta dados de GPU e CPU para o LauncherVI e imprime um JSON. Só leitura.
$ErrorActionPreference = 'SilentlyContinue'

$classe = 'HKLM:\SYSTEM\CurrentControlSet\Control\Class\{4d36e968-e325-11ce-bfc1-08002be10318}'
$registro = @(Get-ChildItem $classe | Where-Object { $_.PSChildName -match '^\d{4}$' } | ForEach-Object {
  $p = Get-ItemProperty $_.PSPath
  [ordered]@{
    descricao   = $p.DriverDesc
    dispositivo = $p.MatchingDeviceId
    qwMemoria   = $p.'HardwareInformation.qwMemorySize'
    memoria     = $p.'HardwareInformation.MemorySize'
  }
})

$presentes = @(Get-CimInstance Win32_VideoController | ForEach-Object {
  [ordered]@{
    nome       = $_.Name
    pnp        = $_.PNPDeviceID
    adapterRam = $_.AdapterRAM
    driver     = $_.DriverVersion
  }
})

$avx2 = $null
try {
  Add-Type -Namespace LauncherVI -Name Cpu -MemberDefinition '[DllImport("kernel32.dll")] public static extern bool IsProcessorFeaturePresent(uint f);'
  # PF_AVX2_INSTRUCTIONS_AVAILABLE = 40
  $avx2 = [LauncherVI.Cpu]::IsProcessorFeaturePresent(40)
} catch { }

$cpu = (Get-CimInstance Win32_Processor | Select-Object -First 1).Name

ConvertTo-Json -Compress -Depth 4 -InputObject ([ordered]@{
  registro  = $registro
  presentes = $presentes
  avx2      = $avx2
  cpu       = $cpu
})
