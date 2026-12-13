<#
.SYNOPSIS
    AnalogHub PostgreSQL Recovery Script for Windows PowerShell.
.DESCRIPTION
    Downloads the requested (or latest) PostgreSQL custom dump + .sha256 from MinIO backup bucket,
    verifies SHA-256 integrity, restores via pg_restore --clean --if-exists, and validates flyway_schema_history.
.EXAMPLE
    .\scripts\ops\restore-postgres.ps1
    .\scripts\ops\restore-postgres.ps1 -DumpObjectKey "postgres/2026-12-09/analoghub-2026-12-09_020000.dump"
#>
param(
    [string]$DumpObjectKey = "",
    [string]$PostgresHost = $(if ($env:POSTGRES_HOST) { $env:POSTGRES_HOST } else { "localhost" }),
    [string]$PostgresPort = $(if ($env:POSTGRES_PORT) { $env:POSTGRES_PORT } else { "5432" }),
    [string]$PostgresDb = $(if ($env:POSTGRES_DB) { $env:POSTGRES_DB } else { "analoghub" }),
    [string]$PostgresUser = $(if ($env:POSTGRES_USER) { $env:POSTGRES_USER } else { "analoghub" }),
    [string]$PostgresPassword = $(if ($env:POSTGRES_PASSWORD) { $env:POSTGRES_PASSWORD } else { "analoghub_dev_pass" }),
    [string]$MinioEndpoint = $(if ($env:STORAGE_ENDPOINT) { $env:STORAGE_ENDPOINT } else { "http://localhost:9000" }),
    [string]$MinioAccessKey = $(if ($env:STORAGE_ACCESS_KEY) { $env:STORAGE_ACCESS_KEY } else { "minioadmin" }),
    [string]$MinioSecretKey = $(if ($env:STORAGE_SECRET_KEY) { $env:STORAGE_SECRET_KEY } else { "minioadmin123" }),
    [string]$BackupBucket = $(if ($env:BACKUP_BUCKET_NAME) { $env:BACKUP_BUCKET_NAME } else { "analoghub-backups" })
)

$ErrorActionPreference = "Stop"
$env:PGPASSWORD = $PostgresPassword

$WorkDir = Join-Path ([System.IO.Path]::GetTempPath()) ("analoghub-pg-restore-" + [System.Guid]::NewGuid().ToString("N"))
New-Item -ItemType Directory -Path $WorkDir -Force | Out-Null

try {
    mc alias set local $MinioEndpoint $MinioAccessKey $MinioSecretKey --api S3v4 | Out-Null

    if ([string]::IsNullOrWhiteSpace($DumpObjectKey)) {
        Write-Host "[restore-postgres] Resolving latest backup from $BackupBucket/meta/last-backup.json..."
        $MetaPath = Join-Path $WorkDir "last-backup.json"
        mc cp --quiet "local/$BackupBucket/meta/last-backup.json" $MetaPath
        $Meta = Get-Content $MetaPath -Raw | ConvertFrom-Json
        $DumpObjectKey = $Meta.dumpFile
        if ([string]::IsNullOrWhiteSpace($DumpObjectKey)) {
            throw "Could not resolve dumpFile from meta/last-backup.json"
        }
    }

    $FileName = Split-Path $DumpObjectKey -Leaf
    $DumpPath = Join-Path $WorkDir $FileName
    $ShaPath = "$DumpPath.sha256"

    Write-Host "[restore-postgres] Downloading $BackupBucket/$DumpObjectKey..."
    mc cp --quiet "local/$BackupBucket/$DumpObjectKey" $DumpPath
    mc cp --quiet "local/$BackupBucket/$DumpObjectKey.sha256" $ShaPath

    Write-Host "[restore-postgres] Verifying SHA-256 checksum..."
    $ExpectedSha = ((Get-Content $ShaPath -Raw).Trim() -split "\s+")[0].ToLowerInvariant()
    $ActualSha = (Get-FileHash -Path $DumpPath -Algorithm SHA256).Hash.ToLowerInvariant()
    if ($ExpectedSha -ne $ActualSha) {
        throw "SHA-256 checksum mismatch! Expected=$ExpectedSha Actual=$ActualSha"
    }
    Write-Host "[restore-postgres] Checksum verified: $ActualSha"

    Write-Host "[restore-postgres] Restoring into $PostgresDb ($PostgresHost`:$PostgresPort)..."
    & pg_restore --host=$PostgresHost --port=$PostgresPort --username=$PostgresUser --dbname=$PostgresDb --clean --if-exists --no-owner --no-privileges $DumpPath
    if ($LASTEXITCODE -ne 0) {
        throw "pg_restore exited with code $LASTEXITCODE"
    }

    Write-Host "[restore-postgres] Verifying flyway_schema_history..."
    & psql --host=$PostgresHost --port=$PostgresPort --username=$PostgresUser --dbname=$PostgresDb -c "SELECT installed_rank, version, description, success FROM flyway_schema_history ORDER BY installed_rank DESC LIMIT 5;"
    $FailedCount = (& psql -t -A --host=$PostgresHost --port=$PostgresPort --username=$PostgresUser --dbname=$PostgresDb -c "SELECT COUNT(*) FROM flyway_schema_history WHERE success = false;").Trim()
    if ($FailedCount -ne "0") {
        throw "Detected $FailedCount failed Flyway migration rows after restore!"
    }

    Write-Host "[restore-postgres] PostgreSQL restore & Flyway verification PASSED 100%." -ForegroundColor Green
}
finally {
    Remove-Item -Path $WorkDir -Recurse -Force -ErrorAction SilentlyContinue
}
