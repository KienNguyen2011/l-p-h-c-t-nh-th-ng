param(
  [Parameter(Mandatory = $true)]
  [string]$BackupFile
)

$ErrorActionPreference = 'Stop'
if ($PSScriptRoot -match '[^\x00-\x7F]') {
  throw 'Hãy ánh xạ thư mục dự án sang ổ ASCII trước: subst K: "D:\lớp học tình thương"; sau đó chạy K:\scripts\restore-k12-backup-local.ps1.'
}
$project = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
$local = Join-Path $project '.local-k12'
$backupDir = (Resolve-Path -LiteralPath (Join-Path $local 'backups')).Path
$archive = (Resolve-Path -LiteralPath $BackupFile).Path
if (-not $archive.StartsWith($backupDir + [IO.Path]::DirectorySeparatorChar,
    [StringComparison]::OrdinalIgnoreCase) -or
    [IO.Path]::GetExtension($archive) -ne '.dump') {
  throw 'Chỉ khôi phục archive .dump trong .local-k12/backups/ của dự án K12.'
}
$bin = Join-Path $local 'tools\pgsql\bin'
foreach ($name in @('initdb', 'pg_ctl', 'pg_restore', 'psql', 'createdb')) {
  if (-not (Test-Path -LiteralPath (Join-Path $bin "$name.exe"))) {
    throw "Thiếu công cụ PostgreSQL portable: $name."
  }
}
$restore = Join-Path $bin 'pg_restore.exe'
& $restore --list $archive | Out-Null
if ($LASTEXITCODE -ne 0) { throw 'Archive không đọc được.' }

$runDir = Join-Path $local ('restore-check\run-' + [DateTime]::UtcNow.ToString('yyyyMMddTHHmmssZ'))
New-Item -ItemType Directory -Path $runDir -Force | Out-Null
$cluster = Join-Path $runDir 'cluster'
$passwordFile = Join-Path $runDir 'initdb-password.txt'
$password = [Convert]::ToBase64String([Security.Cryptography.RandomNumberGenerator]::GetBytes(32))
[IO.File]::WriteAllText($passwordFile, $password + [Environment]::NewLine, [Text.UTF8Encoding]::new($false))
$started = $false
$previous = @{}
foreach ($name in @('PGHOST', 'PGPORT', 'PGUSER', 'PGPASSWORD', 'PGDATABASE')) {
  $previous[$name] = [Environment]::GetEnvironmentVariable($name)
}
try {
  & (Join-Path $bin 'initdb.exe') -D $cluster -U postgres --auth-host=scram-sha-256 `
    --auth-local=trust --pwfile $passwordFile --locale=C --encoding=UTF8 --no-instructions | Out-Null
  if ($LASTEXITCODE -ne 0) { throw 'Không khởi tạo được database local riêng.' }
  Remove-Item -LiteralPath $passwordFile

  $listener = [Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback, 0)
  $listener.Start()
  $port = $listener.LocalEndpoint.Port
  $listener.Stop()
  $serverLog = Join-Path $runDir 'postgres.log'
  & (Join-Path $bin 'pg_ctl.exe') -D $cluster -o "-h 127.0.0.1 -p $port" -l $serverLog -w start
  if ($LASTEXITCODE -ne 0) { throw 'Không mở được PostgreSQL local riêng.' }
  $started = $true
  $env:PGHOST = '127.0.0.1'
  $env:PGPORT = [string]$port
  $env:PGUSER = 'postgres'
  $env:PGPASSWORD = $password
  $env:PGDATABASE = 'k12_restore_check'

  & (Join-Path $bin 'createdb.exe') -T template0 k12_restore_check
  if ($LASTEXITCODE -ne 0) { throw 'Không tạo được database restore riêng.' }
  $prepareSql = Join-Path $PSScriptRoot 'prepare-k12-local-restore.sql'
  & (Join-Path $bin 'psql.exe') -X -v ON_ERROR_STOP=1 -f $prepareSql | Out-Null
  if ($LASTEXITCODE -ne 0) { throw 'Không chuẩn bị được vai trò/extension local.' }
  & $restore --no-owner --no-privileges --exit-on-error -d k12_restore_check $archive
  if ($LASTEXITCODE -ne 0) { throw 'Khôi phục archive trên database local thất bại.' }

  $summarySql = @'
select 'auth_users=' || (select count(*) from auth.users)
    || ' auth_identities=' || (select count(*) from auth.identities)
    || ' admin_users=' || (select count(*) from public.admin_users)
    || ' surveys=' || (select count(*) from public.student_surveys)
    || ' settings=' || (select count(*) from public.survey_settings)
    || ' foreign_keys=' || (select count(*) from pg_constraint where contype = 'f' and connamespace in
      (select oid from pg_namespace where nspname in ('auth', 'public', 'app_private')))
    || ' rls_tables=' || (select count(*) from pg_class where relrowsecurity and relnamespace in
      (select oid from pg_namespace where nspname in ('auth', 'public', 'app_private')))
    || ' policies=' || (select count(*) from pg_policies where schemaname in ('auth', 'public', 'app_private'))
    || ' app_functions=' || (select count(*) from pg_proc where pronamespace in
      (select oid from pg_namespace where nspname in ('public', 'app_private')));
'@
  $summary = $summarySql | & (Join-Path $bin 'psql.exe') -X -v ON_ERROR_STOP=1 -At
  if ($LASTEXITCODE -ne 0) { throw 'Không xác minh được các đối tượng sau restore.' }
  $invalidFk = & (Join-Path $bin 'psql.exe') -X -v ON_ERROR_STOP=1 -Atc `
    "select count(*) from pg_constraint where contype = 'f' and not convalidated"
  if ($LASTEXITCODE -ne 0 -or [int]$invalidFk -ne 0) { throw 'Khóa ngoại sau restore chưa được xác nhận.' }
  $requiredSql = @'
select (exists (select 1 from auth.users)
    and exists (select 1 from auth.identities)
    and exists (select 1 from public.admin_users)
    and exists (select 1 from public.student_surveys)
    and exists (select 1 from public.survey_settings)
    and exists (select 1 from pg_constraint where contype = 'f' and connamespace in
      (select oid from pg_namespace where nspname in ('auth', 'public', 'app_private')))
    and exists (select 1 from pg_class where relrowsecurity and relnamespace in
      (select oid from pg_namespace where nspname in ('auth', 'public', 'app_private')))
    and exists (select 1 from pg_policies where schemaname in ('auth', 'public', 'app_private'))
    and exists (select 1 from pg_proc where pronamespace in
      (select oid from pg_namespace where nspname in ('public', 'app_private'))));
'@
  $required = $requiredSql | & (Join-Path $bin 'psql.exe') -X -v ON_ERROR_STOP=1 -At
  if ($LASTEXITCODE -ne 0 -or $required.Trim() -ne 't') {
    throw 'Bản restore thiếu hàng hoặc đối tượng Auth, khảo sát, FK, RLS, policy hay function.'
  }
  Write-Output 'Restore local riêng đạt:'
  Write-Output $summary
  Write-Output 'Toàn bộ khóa ngoại đã được validate; không in dữ liệu cá nhân.'
} finally {
  if ($started) {
    & (Join-Path $bin 'pg_ctl.exe') -D $cluster -m immediate -w stop
  }
  if (Test-Path -LiteralPath $passwordFile) { Remove-Item -LiteralPath $passwordFile }
  foreach ($name in $previous.Keys) {
    [Environment]::SetEnvironmentVariable($name, $previous[$name])
  }
  $password = $null
}
