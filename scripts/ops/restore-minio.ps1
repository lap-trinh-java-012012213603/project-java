<#
.SYNOPSIS
    AnalogHub MinIO Scan Archive Recovery Script for Windows PowerShell.
.DESCRIPTION
    Restores either the full analoghub-media bucket or a specific film roll (matching rolls/{rollId}/)
    from the analoghub-backups/media/ mirror.
.EXAMPLE
    .\scripts\ops\restore-minio.ps1
    .\scripts\ops\restore-minio.ps1 -RollId "550e8400-e29b-41d4-a716-446655440000"
    .\scripts\ops\restore-minio.ps1 -Prefix "private/tenants/lab-1/orders/ord-1/rolls/roll-1/"
#>
param(
    [string]$RollId = "",
    [string]$Prefix = "",
    [string]$MinioEndpoint = $(if ($env:STORAGE_ENDPOINT) { $env:STORAGE_ENDPOINT } else { "http://localhost:9000" }),
    [string]$MinioAccessKey = $(if ($env:STORAGE_ACCESS_KEY) { $env:STORAGE_ACCESS_KEY } else { "minioadmin" }),
    [string]$MinioSecretKey = $(if ($env:STORAGE_SECRET_KEY) { $env:STORAGE_SECRET_KEY } else { "minioadmin123" }),
    [string]$MediaBucket = $(if ($env:STORAGE_BUCKET_NAME) { $env:STORAGE_BUCKET_NAME } else { "analoghub-media" }),
    [string]$BackupBucket = $(if ($env:BACKUP_BUCKET_NAME) { $env:BACKUP_BUCKET_NAME } else { "analoghub-backups" })
)

$ErrorActionPreference = "Stop"

mc alias set local $MinioEndpoint $MinioAccessKey $MinioSecretKey --api S3v4 | Out-Null
mc mb --ignore-existing "local/$MediaBucket" | Out-Null

if (-not [string]::IsNullOrWhiteSpace($Prefix)) {
    $CleanPrefix = $Prefix.TrimStart("/")
    Write-Host "[restore-minio] Restoring prefix '$CleanPrefix' from $BackupBucket/media/ -> $MediaBucket/..."
    mc mirror --preserve --overwrite "local/$BackupBucket/media/$CleanPrefix" "local/$MediaBucket/$CleanPrefix"
    Write-Host "[restore-minio] Prefix restore completed." -ForegroundColor Green
    exit 0
}

if (-not [string]::IsNullOrWhiteSpace($RollId)) {
    Write-Host "[restore-minio] Searching backup archive for RollId='$RollId' (rolls/$RollId/)..."
    $Matched = mc find "local/$BackupBucket/media" --path "*rolls/$RollId/*"
    if (-not $Matched -or $Matched.Count -eq 0) {
        throw "No backup objects found matching rolls/$RollId/ in $BackupBucket/media"
    }
    $RestoredCount = 0
    $BasePrefix = "local/$BackupBucket/media/"
    foreach ($Item in $Matched) {
        if ([string]::IsNullOrWhiteSpace($Item)) { continue }
        $RelKey = $Item.Substring($BasePrefix.Length)
        mc cp --quiet $Item "local/$MediaBucket/$RelKey"
        $RestoredCount++
    }
    Write-Host "[restore-minio] Restored $RestoredCount object(s) for RollId='$RollId' into '$MediaBucket'." -ForegroundColor Green
    exit 0
}

Write-Host "[restore-minio] Restoring ENTIRE media bucket from $BackupBucket/media -> $MediaBucket..."
mc mirror --preserve --overwrite "local/$BackupBucket/media" "local/$MediaBucket"
Write-Host "[restore-minio] Full MinIO scan archive restore completed." -ForegroundColor Green
