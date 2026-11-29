# Schnell-Deploy nach Vercel Production
$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot
vercel --prod --yes
Write-Host ""
Write-Host "Live:"
Write-Host "  https://mathe-hub-coral.vercel.app"
Write-Host "  https://mathe-hub-nu.vercel.app"
