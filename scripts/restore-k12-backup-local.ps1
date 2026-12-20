param(
  [Parameter(Mandatory = $true)]
  [string]$BackupFile,
  [switch]$TestV2Migrations,
  [switch]$TestV3Migrations
)

$ErrorActionPreference = 'Stop'
if ($TestV2Migrations -and $TestV3Migrations) {
  throw 'Chỉ chọn một bộ migration để dry-run.'
}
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

  & (Join-Path $bin 'createdb.exe') -h 127.0.0.1 -p $port -U postgres -T template0 k12_restore_check
  if ($LASTEXITCODE -ne 0) { throw 'Không tạo được database restore riêng.' }
  $prepareSql = Join-Path $PSScriptRoot 'prepare-k12-local-restore.sql'
  & (Join-Path $bin 'psql.exe') -X -h 127.0.0.1 -p $port -U postgres -d k12_restore_check -v ON_ERROR_STOP=1 -f $prepareSql | Out-Null
  if ($LASTEXITCODE -ne 0) { throw 'Không chuẩn bị được vai trò/extension local.' }
  $restoreErrorLog = Join-Path $runDir 'pg-restore-errors.log'
  & $restore --no-owner --no-privileges --exit-on-error -h 127.0.0.1 -p $port -U postgres -d k12_restore_check $archive 2> $restoreErrorLog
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
  $fingerprintSql = Join-Path $PSScriptRoot 'verify-k12-v1-fingerprint.sql'
  $fingerprint = & (Join-Path $bin 'psql.exe') -X -qAtf $fingerprintSql
  if ($LASTEXITCODE -ne 0 -or [string]::IsNullOrWhiteSpace($fingerprint)) {
    throw 'Không tạo được fingerprint sau restore.'
  }
  [IO.File]::WriteAllText((Join-Path $runDir 'fingerprint.json'),
    $fingerprint.Trim() + [Environment]::NewLine, [Text.UTF8Encoding]::new($false))
  Write-Output 'Restore local riêng đạt:'
  Write-Output $summary
  Write-Output 'Toàn bộ khóa ngoại đã được validate; không in dữ liệu cá nhân.'
  if ($TestV2Migrations) {
    $before = $fingerprint.Trim() | ConvertFrom-Json
    $target = & (Join-Path $bin 'psql.exe') -X -h 127.0.0.1 -p $port -U postgres -d k12_restore_check -qAtc `
      "select current_database() = 'k12_restore_check' and host(inet_server_addr()) = '127.0.0.1'"
    if ($LASTEXITCODE -ne 0 -or $target.Trim() -ne 't') {
      throw 'Dry-run migration chỉ được chạy trên k12_restore_check tại 127.0.0.1.'
    }
    $migrations = @(
      '20261130000001_student_management_v2.sql',
      '20261208000002_student_username_auth.sql',
      '20261209000003_student_link_nonce.sql'
    )
    foreach ($fileName in $migrations) {
      $migration = Join-Path $project "supabase\migrations\$fileName"
      $migrationLog = Join-Path $runDir ($fileName + '.log')
      & (Join-Path $bin 'psql.exe') -X -h 127.0.0.1 -p $port -U postgres -d k12_restore_check -v ON_ERROR_STOP=1 -f $migration > $migrationLog 2>&1
      if ($LASTEXITCODE -ne 0) { throw "Migration V2 local thất bại: $fileName. Log chỉ ở thư mục local." }
    }
    $afterRaw = & (Join-Path $bin 'psql.exe') -X -qAtf $fingerprintSql
    if ($LASTEXITCODE -ne 0) { throw 'Không xác minh được dữ liệu V1 sau migration local.' }
    $after = $afterRaw.Trim() | ConvertFrom-Json
    if (($before.rows -join ',') -cne ($after.rows -join ',')) {
      throw 'Số hàng V1/Auth thay đổi sau migration local.'
    }
    for ($i = 0; $i -lt $before.data.Count; $i++) {
      if ($before.data[$i] -cne $after.data[$i]) {
        throw "Dữ liệu V1/Auth thay đổi sau migration local tại nhóm $i."
      }
    }
    $v2Sql = @'
select jsonb_build_object(
  'tables', to_regclass('public.student_profiles') is not null
    and to_regclass('public.learning_goals') is not null
    and to_regclass('public.learning_sessions') is not null
    and to_regclass('public.topic_progress') is not null
    and to_regclass('public.teacher_notes') is not null,
  'username_column', exists (select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'student_profiles' and column_name = 'username'),
  'rls_tables', (select count(*) from pg_class
    where oid in ('public.student_profiles'::regclass, 'public.learning_goals'::regclass,
      'public.learning_sessions'::regclass, 'public.topic_progress'::regclass,
      'public.teacher_notes'::regclass) and relrowsecurity),
  'policies', (select count(*) from pg_policies where schemaname = 'public'
    and tablename in ('student_profiles', 'learning_goals', 'learning_sessions',
      'topic_progress', 'teacher_notes')),
  'access_function', to_regprocedure('public.student_access_state()') is not null,
  'account_function', to_regprocedure('public.server_prepare_student_account(uuid,text,boolean)') is not null
)::text;
'@
    $v2Raw = $v2Sql | & (Join-Path $bin 'psql.exe') -X -v ON_ERROR_STOP=1 -At
    if ($LASTEXITCODE -ne 0) { throw 'Không kiểm tra được schema V2 local.' }
    $v2 = $v2Raw.Trim() | ConvertFrom-Json
    if (-not $v2.tables -or -not $v2.username_column -or $v2.rls_tables -ne 5 -or
        $v2.policies -lt 10 -or -not $v2.access_function -or -not $v2.account_function) {
      throw 'Schema/RLS/function V2 sau migration local chưa đạt.'
    }
    [IO.File]::WriteAllText((Join-Path $runDir 'v2-dry-run.json'),
      ($v2 | ConvertTo-Json -Compress) + [Environment]::NewLine,
      [Text.UTF8Encoding]::new($false))
    Write-Output 'Dry-run ba migration V2 trên bản sao local đạt; hash dữ liệu V1/Auth giữ nguyên.'
  }
  if ($TestV3Migrations) {
    $target = & (Join-Path $bin 'psql.exe') -X -h 127.0.0.1 -p $port -U postgres -d k12_restore_check -qAtc `
      "select current_database() = 'k12_restore_check' and host(inet_server_addr()) = '127.0.0.1'"
    if ($LASTEXITCODE -ne 0 -or $target.Trim() -ne 't') {
      throw 'Dry-run V3 chỉ được chạy trên k12_restore_check tại 127.0.0.1.'
    }
    $dataSql = Join-Path $PSScriptRoot 'verify-k12-v2-data.sql'
    $beforeData = & (Join-Path $bin 'psql.exe') -X -qAtf $dataSql
    if ($LASTEXITCODE -ne 0 -or [string]::IsNullOrWhiteSpace($beforeData)) {
      throw 'Không tạo được fingerprint V1/V2 trước dry-run.'
    }
    [IO.File]::WriteAllText((Join-Path $runDir 'v2-data-fingerprint.json'),
      $beforeData.Trim() + [Environment]::NewLine, [Text.UTF8Encoding]::new($false))
    $migrations = @(
      '20261209000004_learning_platform.sql',
      '20261209000005_learning_exercises.sql',
      '20261209000006_lesson_progress.sql',
      '20261209000007_true_false_questions.sql',
      '20261209000008_learning_package_approval.sql',
      '20261209000009_quiz_kind.sql',
      '20261209000010_exercise_response_type.sql'
    )
    foreach ($fileName in $migrations) {
      $migration = Join-Path $project "supabase\migrations\$fileName"
      $migrationLog = Join-Path $runDir ($fileName + '.log')
      & (Join-Path $bin 'psql.exe') -X -h 127.0.0.1 -p $port -U postgres -d k12_restore_check `
        -v ON_ERROR_STOP=1 -f $migration > $migrationLog 2>&1
      if ($LASTEXITCODE -ne 0) { throw "Migration V3 local thất bại: $fileName. Log chỉ ở thư mục local." }
      $afterData = & (Join-Path $bin 'psql.exe') -X -qAtf $dataSql
      if ($LASTEXITCODE -ne 0 -or $afterData.Trim() -cne $beforeData.Trim()) {
        throw "Dữ liệu V1/V2 thay đổi sau migration local: $fileName."
      }
      $health = & (Join-Path $bin 'psql.exe') -X -qAtc @'
select (select count(*) from pg_constraint where contype='f' and not convalidated) = 0
   and (select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace
     where n.nspname='public' and c.relkind='r'
       and (c.relname like 'learning_%' or c.relname in ('lesson_progress','student_mistakes','flashcard_reviews'))
       and not c.relrowsecurity) = 0;
'@
      if ($LASTEXITCODE -ne 0 -or $health.Trim() -ne 't') {
        throw "FK hoặc RLS sau migration local chưa đạt: $fileName."
      }
      Write-Output "Dry-run $fileName đạt: hash V1/V2, FK và RLS giữ đúng."
    }
    $v3Count = & (Join-Path $bin 'psql.exe') -X -qAtc @'
select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace
where n.nspname='public' and c.relkind='r'
  and (c.relname like 'learning_%' or c.relname in ('lesson_progress','student_mistakes','flashcard_reviews'));
'@
    if ($LASTEXITCODE -ne 0 -or [int]$v3Count -ne 19) {
      throw 'Số bảng học tập sau dry-run không đúng 19 (gồm 2 bảng V2).'
    }
    Write-Output 'Dry-run bảy migration V3 trên bản sao local đạt; 17 bảng V3 bật RLS, dữ liệu V1/V2 không đổi.'
  }
} finally {
  $stopped = -not $started
  if ($started) {
    & (Join-Path $bin 'pg_ctl.exe') -D $cluster -m immediate -w stop
    $stopped = ($LASTEXITCODE -eq 0)
  }
  if (Test-Path -LiteralPath $passwordFile) { Remove-Item -LiteralPath $passwordFile }
  $expected = [IO.Path]::GetFullPath((Join-Path $local 'restore-check')).TrimEnd('\') + '\'
  $actual = [IO.Path]::GetFullPath($runDir)
  if ($stopped -and $actual.StartsWith($expected, [StringComparison]::OrdinalIgnoreCase) -and
      (Test-Path -LiteralPath $cluster) -and
      -not (Test-Path -LiteralPath (Join-Path $cluster 'postmaster.pid'))) {
    Remove-Item -LiteralPath $cluster -Recurse -Force
  }
  foreach ($name in $previous.Keys) {
    [Environment]::SetEnvironmentVariable($name, $previous[$name])
  }
  $password = $null
}
