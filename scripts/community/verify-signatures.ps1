# verify-signatures.ps1 — is everything a player runs from this installer validly signed?
#
#   pwsh -NoProfile -File scripts/community/verify-signatures.ps1 -Installer <everquest-companion-ce-Setup-X.exe>
#
# The release workflow runs it after the build whenever the AZURE_* secrets exist. It is the only
# thing that would notice a release that came out unsigned: app-builder-lib counts every file the
# custom hook returns from as signed. Run it by hand on a downloaded installer to check a release.
# Needs 7-Zip (GitHub's Windows runners have it): 7z on PATH, or in Program Files\7-Zip.
#
# It reads what SHIPS, not win-unpacked. 7-Zip opens the NSIS installer, which holds the uninstaller
# (after the build it exists nowhere else) and the app archive, app-64.7z, which is opened in turn.
#   - Required: the installer, the uninstaller, the app exe, engined.exe and elevate.exe, each Valid
#     (Windows trusts the chain), timestamped (Artifact Signing certificates last 3 days, and an
#     untimestamped signature dies with its certificate), and all signed by ONE subject, printed.
#   - Every other .exe, .dll and .node in the app must be Valid too, by any signer: Electron's
#     d3dcompiler_47.dll keeps Microsoft's signature.
# Any miss is printed as STOP and the script fails.
param(
  [Parameter(Mandatory = $true)][string]$Installer
)
$ErrorActionPreference = 'Stop'

# The frozen exe name: electron-builder.yml executableName, check-release-identity.mts FROZEN_EXE.
$exeName = 'EQ Legends Companion TEST'

$sevenZip = Get-Command 7z -ErrorAction SilentlyContinue | Select-Object -First 1 -ExpandProperty Source
if (-not $sevenZip) { $sevenZip = Join-Path $env:ProgramFiles '7-Zip\7z.exe' }
if (-not (Test-Path -LiteralPath $sevenZip)) { throw 'verify-signatures: 7-Zip is needed to open the installer (7z on PATH, or Program Files\7-Zip)' }
$Installer = (Resolve-Path -LiteralPath $Installer).Path

$work = New-Item -ItemType Directory -Path (Join-Path ([IO.Path]::GetTempPath()) "eqc-verify-$([guid]::NewGuid().ToString('N'))")
try {
  $outer = Join-Path $work.FullName 'installer'
  & $sevenZip x -y "-o$outer" $Installer | Out-Null
  if ($LASTEXITCODE -ne 0) { throw "verify-signatures: 7-Zip could not open $Installer (exit $LASTEXITCODE)" }
  # Single quotes: $PLUGINSDIR is NSIS's folder name, not a PowerShell variable.
  $archive = Join-Path $outer '$PLUGINSDIR\app-64.7z'
  if (-not (Test-Path -LiteralPath $archive)) { throw "verify-signatures: no app-64.7z inside $Installer" }
  $app = Join-Path $work.FullName 'app'
  & $sevenZip x -y "-o$app" $archive | Out-Null
  if ($LASTEXITCODE -ne 0) { throw "verify-signatures: 7-Zip could not open app-64.7z (exit $LASTEXITCODE)" }
  $app = (Get-Item -LiteralPath $app).FullName
  $uninstallers = @(Get-ChildItem -LiteralPath $outer -Recurse -File -Filter "Uninstall $exeName.exe")

  $problems = [System.Collections.Generic.List[string]]::new()
  $subjects = [System.Collections.Generic.HashSet[string]]::new()
  if ($uninstallers.Count -ne 1) { $problems.Add("expected one 'Uninstall $exeName.exe' inside the installer, found $($uninstallers.Count)") }

  # Paths inside the app, relative to its root; the sweep below skips these.
  $requiredInApp = [ordered]@{
    'app exe' = "$exeName.exe"
    'engine'  = 'resources\engine\engined.exe'
    'elevate' = 'resources\elevate.exe'
  }
  $required = [ordered]@{ 'installer' = $Installer }
  if ($uninstallers.Count -eq 1) { $required['uninstaller'] = $uninstallers[0].FullName }
  foreach ($name in $requiredInApp.Keys) { $required[$name] = Join-Path $app $requiredInApp[$name] }

  foreach ($name in $required.Keys) {
    $file = $required[$name]
    if (-not (Test-Path -LiteralPath $file)) { $problems.Add("$name is missing: $file"); continue }
    $sig = Get-AuthenticodeSignature -LiteralPath $file
    Write-Host ('{0,-12} {1,-12} {2}' -f $name, $sig.Status, $sig.SignerCertificate.Subject)
    # NotSigned's own message talks about running scripts; the others (UnknownError for an
    # untrusted chain, HashMismatch) say something worth reading.
    if ($sig.Status -eq 'NotSigned') { $problems.Add("$name is not signed: $file") }
    elseif ($sig.Status -ne 'Valid') { $problems.Add("$name is $($sig.Status): $($sig.StatusMessage)") }
    elseif ($null -eq $sig.TimeStamperCertificate) { $problems.Add("$name is signed but not timestamped") }
    else { [void]$subjects.Add($sig.SignerCertificate.Subject) }
  }
  if ($subjects.Count -gt 1) { $problems.Add("the required files have more than one signer: $($subjects -join ' | ')") }

  $skip = @($requiredInApp.Values)
  foreach ($item in Get-ChildItem -LiteralPath $app -Recurse -File -Include *.exe, *.dll, *.node) {
    $relative = $item.FullName.Substring($app.Length + 1)
    if ($skip -contains $relative) { continue }
    $sig = Get-AuthenticodeSignature -LiteralPath $item.FullName
    Write-Host ('{0,-12} {1,-12} {2}' -f 'app file', $sig.Status, "$relative  $($sig.SignerCertificate.Subject)")
    if ($sig.Status -ne 'Valid') { $problems.Add("$relative is $($sig.Status)") }
  }

  if ($problems.Count -gt 0) {
    foreach ($p in $problems) { Write-Host "STOP: $p" }
    throw "verify-signatures: $($problems.Count) problem(s) in $Installer"
  }
  Write-Host "signatures: OK, every file valid and timestamped; signer $($subjects -join '')"
} finally {
  Remove-Item -LiteralPath $work.FullName -Recurse -Force -ErrorAction SilentlyContinue
}
