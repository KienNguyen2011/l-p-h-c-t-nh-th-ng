param(
  [string]$ConnectionFile = (Join-Path $PSScriptRoot '..\.local-k12\k12-db-url.txt'),
  [ValidateSet('v2', 'v3')]
  [string]$Release = 'v2'
)

$ErrorActionPreference = 'Stop'
$projectRef = 'aefwauddlaywblmnthhg'
if (-not (Test-Path -LiteralPath $ConnectionFile)) {
  throw 'Thiếu .local-k12/k12-db-url.txt. Chỉ lưu connection string K12 tại file local bị gitignore; không gửi qua chat.'
}
$raw = [string](Get-Content -LiteralPath $ConnectionFile -Raw)
if ([string]::IsNullOrWhiteSpace($raw)) {
  throw 'Tệp connection string K12 đang rỗng.'
}
$raw = $raw.Trim()
$uri = $null
if (-not [Uri]::TryCreate($raw, [UriKind]::Absolute, [ref]$uri)) {
  throw 'Connection string PostgreSQL K12 không hợp lệ.'
}
$userInfo = [Uri]::UnescapeDataString($uri.UserInfo)
$separator = $userInfo.IndexOf(':')
if ($separator -lt 1 -or $uri.Scheme -notin @('postgresql', 'postgres') -or
    $uri.AbsolutePath.Trim('/') -ne 'postgres') {
  throw 'Connection string PostgreSQL K12 không hợp lệ.'
}
$userName = $userInfo.Substring(0, $separator)
$password = $userInfo.Substring($separator + 1)
$direct = $uri.Host -eq "db.$projectRef.supabase.co" -and $userName -eq 'postgres'
$pooler = $uri.Host.EndsWith('.pooler.supabase.com') -and $userName -eq "postgres.$projectRef"
if ((-not $direct -and -not $pooler) -or -not $password) {
  throw 'Connection string không trỏ đúng database Production K12.'
}

$backupDir = Join-Path $PSScriptRoot '..\.local-k12\backups'
New-Item -ItemType Directory -Path $backupDir -Force | Out-Null
$backupDir = (Resolve-Path -LiteralPath $backupDir).Path
$fileName = "k12-pre-$Release-" + [DateTime]::UtcNow.ToString('yyyyMMddTHHmmssZ') + '.dump'
$outputFile = Join-Path $backupDir $fileName

$names = @('PGHOST', 'PGPORT', 'PGUSER', 'PGPASSWORD', 'PGDATABASE', 'PGSSLMODE')
$previous = @{}
foreach ($name in $names) { $previous[$name] = [Environment]::GetEnvironmentVariable($name) }
try {
  $env:PGHOST = $uri.Host
  $env:PGPORT = [string]$(if ($uri.IsDefaultPort) { 5432 } else { $uri.Port })
  $env:PGUSER = $userName
  $env:PGPASSWORD = $password
  $env:PGDATABASE = 'postgres'
  $env:PGSSLMODE = 'require'

  $portableBin = Join-Path $PSScriptRoot '..\.local-k12\tools\pgsql\bin'
  $dump = Get-Command pg_dump -ErrorAction SilentlyContinue
  $restore = Get-Command pg_restore -ErrorAction SilentlyContinue
  if (-not $dump -and (Test-Path -LiteralPath (Join-Path $portableBin 'pg_dump.exe'))) {
    $dump = Join-Path $portableBin 'pg_dump.exe'
    $restore = Join-Path $portableBin 'pg_restore.exe'
  }
  if ($dump -and $restore) {
    & $dump --format=custom `
      --schema=auth --schema=public --schema=app_private --file $outputFile
    if ($LASTEXITCODE -ne 0) { throw 'pg_dump thất bại.' }
    & $restore --list $outputFile | Out-Null
    if ($LASTEXITCODE -ne 0) { throw 'Không đọc được archive backup.' }
  } else {
    & docker info --format '{{.ServerVersion}}' | Out-Null
    if ($LASTEXITCODE -ne 0) { throw 'Cần pg_dump hoặc Docker daemon đang chạy.' }
    $mount = "${backupDir}:/backup"
    $postgresImage = 'postgres:18-alpine'
    $pgVars = @('--env', 'PGHOST', '--env', 'PGPORT', '--env', 'PGUSER',
      '--env', 'PGPASSWORD', '--env', 'PGDATABASE', '--env', 'PGSSLMODE')
    & docker run --rm @pgVars --volume $mount $postgresImage pg_dump `
      --format=custom `
      --schema=auth --schema=public --schema=app_private --file "/backup/$fileName"
    if ($LASTEXITCODE -ne 0) { throw 'pg_dump trong Docker thất bại.' }
    & docker run --rm --volume $mount $postgresImage pg_restore --list "/backup/$fileName" | Out-Null
    if ($LASTEXITCODE -ne 0) { throw 'Không đọc được archive backup.' }
  }
} finally {
  foreach ($name in $names) { [Environment]::SetEnvironmentVariable($name, $previous[$name]) }
  $raw = $null
  $password = $null
}

$file = Get-Item -LiteralPath $outputFile
if ($file.Length -lt 1024) { throw 'Archive backup quá nhỏ; cần kiểm tra thủ công.' }
$hash = Get-FileHash -LiteralPath $outputFile -Algorithm SHA256
Write-Output "Backup local: $($file.FullName)"
Write-Output "Bytes: $($file.Length)"
Write-Output "SHA256: $($hash.Hash)"
Write-Output 'Archive đọc được; chỉ coi là đạt sau khi khôi phục thử trên database riêng.'
