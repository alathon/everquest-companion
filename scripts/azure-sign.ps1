# azure-sign.ps1 — sign ONE file with Azure Artifact Signing (the service once called Trusted Signing).
#
# Called per file by scripts/azure-sign.cjs (electron-builder's win.sign hook), and only when the
# AZURE_* values are set: the release workflow, once the owner has added the six secrets. The path
# arrives as a real PowerShell PARAMETER, never as text spliced into a command string, which is why
# this script exists at all: electron-builder 25's built-in azureSignOptions path built
# `pwsh -Command "... -Files <path>"` UNQUOTED, so `EQ Legends Companion.exe` split at the first
# space and signing died with "File not found: ...\EQ" (upstream @electron/windows-sign#45).
#
# THE MODULE is ArtifactSigning and its one function Invoke-ArtifactSigning: Microsoft renamed the
# service in January 2026, and the old TrustedSigning module's Invoke-TrustedSigning took the same
# parameters. .github/workflows/community-release.yml installs it at a pinned version and checks
# Microsoft's signature on its files before the build. It needs the .NET 10 runtime, and on its
# first call it fetches its own pinned signtool and signing client from nuget.org into
# %LOCALAPPDATA%\ArtifactSigning. `-Files` is split on commas, so a path must not contain one (ours
# never do: the release folder, the frozen exe name, resources\...).
#
# Auth: the module's signing client uses DefaultAzureCredential, which reads AZURE_TENANT_ID,
# AZURE_CLIENT_ID and AZURE_CLIENT_SECRET from the environment (the build step's env).
#
# ONE SIGNATURE, SHA256, TIMESTAMPED. electron-builder.yml's `signingHashAlgorithms: [sha256]` calls
# this once per file, and signtool without /as replaces a signature rather than adding one. The
# RFC 3161 timestamp is NOT optional: Artifact Signing certificates last 3 days, and a signature
# without a timestamp stops validating when its certificate expires; with one it stays valid.
#
# A FILE ALREADY SIGNED BY SOMEONE ELSE IS LEFT ALONE. Electron's d3dcompiler_47.dll carries
# Microsoft's signature, and `signExts: [.dll]` hands it here too; signing it again would only swap
# Microsoft's name for ours. Our own files (the installer, the uninstaller, the app exe, engined.exe,
# elevate.exe) always arrive unsigned, so they are always signed.
#
# AFTERWARDS THE FILE MUST VERIFY: Valid and timestamped, or the build stops here, naming the file.
# The release workflow checks again on what ships (scripts/community/verify-signatures.ps1).
param(
  [Parameter(Mandatory = $true)][string]$Path
)
$ErrorActionPreference = 'Stop'

$before = Get-AuthenticodeSignature -LiteralPath $Path
if ($before.Status -eq 'Valid') {
  Write-Host "azure-sign: already signed by $($before.SignerCertificate.Subject); left as is: $Path"
  return
}

Import-Module ArtifactSigning
Invoke-ArtifactSigning `
  -Endpoint $env:AZURE_SIGNING_ENDPOINT `
  -CodeSigningAccountName $env:AZURE_SIGNING_ACCOUNT `
  -CertificateProfileName $env:AZURE_SIGNING_PROFILE `
  -Files $Path `
  -FileDigest SHA256 `
  -TimestampRfc3161 'http://timestamp.acs.microsoft.com' `
  -TimestampDigest SHA256

$after = Get-AuthenticodeSignature -LiteralPath $Path
if ($after.Status -ne 'Valid' -or $null -eq $after.TimeStamperCertificate) {
  throw "azure-sign: $Path is not validly signed and timestamped after signing (status $($after.Status): $($after.StatusMessage))"
}
Write-Host "azure-sign: signed $Path ($($after.SignerCertificate.Subject))"
