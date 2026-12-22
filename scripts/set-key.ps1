# Puts a provider's key into the settings of the live web app on Azure. Run it yourself, with
# PowerShell 7 and signed in to Azure, as its own process:
#
#     pwsh -NoProfile -File scripts/set-key.ps1 Resend
#     pwsh -NoProfile -File scripts/set-key.ps1 Google
#
# The key is typed or pasted at a hidden prompt. It reaches the Azure CLI through a pipe, so it is
# never on screen, on disk, in a command line or in shell history. Saving it restarts the app: do
# not run this during a deploy, and do not deploy in the 5 minutes after it.

param(
    [Parameter(Mandatory = $true, Position = 0)]
    [ValidateSet('Resend', 'Google')]
    [string]$Provider
)

$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $false
$OutputEncoding = [System.Text.UTF8Encoding]::new($false)

$group = 'didsheeat'
$app = 'didsheeat'
# Google documents no form for its secret, so any 20 or more of these characters are taken.
$providers = @{
    Resend = @{ setting = 'RESEND_API_KEY'; what = 'Resend API key'; shape = '\Are_[A-Za-z0-9_]+\z'; form = 'which starts with re_' }
    Google = @{ setting = 'GOOGLE_CLIENT_SECRET'; what = 'Google client secret'; shape = '\A[A-Za-z0-9_-]{20,}\z'; form = 'which is 20 or more letters, digits, - and _' }
}
$setting = $providers[$Provider].setting
$what = $providers[$Provider].what
$key_shape = $providers[$Provider].shape

# On Windows az is a .cmd file, which an AutoRun line in the registry can break, so its python.exe
# is started directly. That is all the .cmd file does.
$az = (Get-Command az -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1).Source
if (-not $az) { throw 'The Azure CLI (az) is not on the PATH. Nothing was changed.' }
$az_start = @()
if ($IsWindows) {
    $az = Join-Path (Split-Path (Split-Path $az)) 'python.exe'
    if (-not (Test-Path $az)) { throw "The Azure CLI has no $az. Nothing was changed." }
    $az_start = @('-IBm', 'azure.cli')
    $env:AZ_INSTALLER = 'MSI'
}

& $az @az_start account show --output none
if ($LASTEXITCODE -ne 0) { throw 'Sign in to Azure first, with: az login. Nothing was changed.' }

$typed = Read-Host -Prompt "$what (hidden)" -AsSecureString
try {
    $key = [System.Net.NetworkCredential]::new('', $typed).Password.Trim()
    if (-not $key) { throw "The $what was empty. Nothing was changed." }
    if ($key -cnotmatch $key_shape) {
        throw "That does not look like a $what, $($providers[$Provider].form). Nothing was changed."
    }

    Write-Host "Saving $setting on the web app $app..."
    # "@-" makes az read the settings from its input. What az says is dropped, since an error could
    # quote what it read, and --output none keeps it from printing the settings back.
    "{`"$setting`":`"$key`"}" |
        & $az @az_start webapp config appsettings set --resource-group $group --name $app --settings '@-' --output none *> $null
    $exit_code = $LASTEXITCODE
} finally {
    $key = $null
    $typed.Dispose()
}
if ($exit_code -ne 0) {
    throw "az could not save $setting (exit code $exit_code). Its message is withheld, since it could hold the key."
}

$names = & $az @az_start webapp config appsettings list --resource-group $group --name $app --query '[].name' --output tsv
if ($LASTEXITCODE -ne 0) { throw "$setting was saved, but the settings could not be listed." }
if ($names -cnotcontains $setting) { throw "az reported success, but $setting is not on the web app." }

Write-Host "Saved. The web app $app now has these settings (names only):"
$names | Sort-Object | ForEach-Object { Write-Host "  $_" }
Write-Host 'The app is restarting. Do not deploy for 5 minutes.'
