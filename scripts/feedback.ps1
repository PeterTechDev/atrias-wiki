# Use only the trusted Wiki origin with this account's Windows credential.
$ErrorActionPreference = 'Stop'
$keyPath = Join-Path $HOME '.codex/atrias-feedback/FEEDBACK_CODEX_KEY.dpapi'
$oldKey = $env:FEEDBACK_CODEX_KEY
$oldUrl = $env:FEEDBACK_URL
try {
    $env:FEEDBACK_CODEX_KEY = [Net.NetworkCredential]::new('',(Get-Content -LiteralPath $keyPath | ConvertTo-SecureString)).Password
    $env:FEEDBACK_URL = 'https://atrias.petersouza.dev'
    node (Join-Path $PSScriptRoot 'feedback.mjs') @args
    if ($LASTEXITCODE) { throw 'Falha na consulta da Central de Feedbacks.' }
} finally {
    $env:FEEDBACK_CODEX_KEY = $oldKey
    $env:FEEDBACK_URL = $oldUrl
}
