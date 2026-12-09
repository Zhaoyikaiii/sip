$ErrorActionPreference = "Stop"

$Repo = "Zhaoyikaiii/sip"
$InstallDir = Join-Path $env:LOCALAPPDATA "Programs\Sip"
$ExePath = Join-Path $InstallDir "Sip.exe"
$RequestedVersion = $env:SIP_VERSION

if ([string]::IsNullOrWhiteSpace($RequestedVersion)) {
    $LatestResp = Invoke-WebRequest -Uri "https://github.com/$Repo/releases/latest" -UseBasicParsing
    $FinalUri = if ($LatestResp.BaseResponse.ResponseUri) {
        $LatestResp.BaseResponse.ResponseUri.AbsoluteUri
    } elseif ($LatestResp.BaseResponse.RequestMessage) {
        $LatestResp.BaseResponse.RequestMessage.RequestUri.AbsoluteUri
    } else {
        throw "Failed to resolve latest release tag from GitHub."
    }
    $Tag = ($FinalUri.TrimEnd("/") -split "/")[-1]
    if (-not $Tag.StartsWith("v")) {
        throw "Failed to resolve latest release tag from GitHub (got: $FinalUri)."
    }
    $Version = $Tag.TrimStart("v")
} else {
    $Version = $RequestedVersion.Trim().TrimStart("v")
    $Tag = "v$Version"
}
$Asset = "Sip-$Version-Windows-x64.zip"
$BaseUrl = "https://github.com/$Repo/releases/download/$Tag"

$TmpDir = Join-Path ([System.IO.Path]::GetTempPath()) ("sip-install-" + [Guid]::NewGuid().ToString("N"))
New-Item -ItemType Directory -Path $TmpDir | Out-Null

try {
    $ZipPath = Join-Path $TmpDir $Asset
    $SumsPath = Join-Path $TmpDir "SHA256SUMS.txt"

    Write-Host "Downloading Sip $Version ($Asset)..."
    Invoke-WebRequest -Uri "$BaseUrl/$Asset" -OutFile $ZipPath
    Invoke-WebRequest -Uri "$BaseUrl/SHA256SUMS.txt" -OutFile $SumsPath

    $SumLine = Get-Content $SumsPath | Where-Object { $_ -match "\s+$([regex]::Escape($Asset))$" } | Select-Object -First 1
    if ($SumLine) {
        $Expected = ($SumLine -split "\s+")[0].ToLowerInvariant()
        $Actual = (Get-FileHash -Path $ZipPath -Algorithm SHA256).Hash.ToLowerInvariant()
        if ($Expected -ne $Actual) {
            throw "SHA-256 checksum mismatch for $Asset."
        }
        Write-Host "Verified SHA-256 checksum."
    }

    Get-Process -Name "Sip" -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
    Start-Sleep -Milliseconds 300

    New-Item -ItemType Directory -Path $InstallDir -Force | Out-Null
    Expand-Archive -Path $ZipPath -DestinationPath $InstallDir -Force
    Unblock-File -Path $ExePath -ErrorAction SilentlyContinue

    # Create a Start Menu shortcut for convenient launching.
    $StartMenu = Join-Path $env:APPDATA "Microsoft\Windows\Start Menu\Programs"
    $ShortcutPath = Join-Path $StartMenu "Sip.lnk"
    $Shell = New-Object -ComObject WScript.Shell
    $Shortcut = $Shell.CreateShortcut($ShortcutPath)
    $Shortcut.TargetPath = $ExePath
    $Shortcut.WorkingDirectory = $InstallDir
    $Shortcut.IconLocation = $ExePath
    $Shortcut.Save()

    Write-Host "Installed Sip $Version to $ExePath"
    Start-Process -FilePath $ExePath
} finally {
    Remove-Item -Path $TmpDir -Recurse -Force -ErrorAction SilentlyContinue
}
