param([switch]$UseScan)
$ErrorActionPreference='Stop'
$side=Split-Path (Split-Path $PSScriptRoot)
if(!$env:ATRIAS_CACHE){$env:ATRIAS_CACHE=Join-Path $side '.atrias-cache'}
$cache=$env:ATRIAS_CACHE
if(![IO.Path]::IsPathFullyQualified($cache)){throw 'Use caminho absoluto para ATRIAS_CACHE'}
if(!$env:ATRIAS_ACERVO){$env:ATRIAS_ACERVO="$HOME/Documents/Projects/contos-de-atrias"}
$env:ATRIAS_ARCHIVE=Join-Path $env:ATRIAS_ACERVO 'acervo'
$dir=Join-Path $side 'content-inbox/revisao/drive'
[void][IO.Directory]::CreateDirectory($dir)
$lock=[IO.File]::Open("$dir/sync.lock",'OpenOrCreate','ReadWrite','None')
Push-Location $side
function Assert-AtriasStage([string]$step){
 if ($LASTEXITCODE -ne 0){throw "Falha em $step ($LASTEXITCODE)"}
}
function Invoke-AtriasBrowser([bool]$download){
 $script=([uri](Resolve-Path scripts/acervo/drive-scan.mjs).Path).AbsoluteUri
 $flag=$download.ToString().ToLowerInvariant()
 $log=ego-browser nodejs -e "globalThis.atrFetch=$flag; await import('$script')" 2>&1
 $success=$LASTEXITCODE -eq 0 -and ($log -match 'DRIVE_OK')
 $log | Set-Content "$dir/browser.log" -Encoding utf8NoBOM
 if(!$success){throw "Leitura do Drive incompleta. Consulte browser.log"}
}
try{
 if(!(Test-Path "$env:ATRIAS_ARCHIVE/inventario.csv") -or !(Test-Path "$dir/../fila.json")){throw 'Restaure o inventário e a fila privados antes de sincronizar'}
 if(!(Test-Path "$dir/pending.json")){
  if(!$UseScan){Invoke-AtriasBrowser $false}
  python -X utf8 scripts/acervo/drive-delta.py plan
  Assert-AtriasStage 'plano'
  $plan=Get-Content "$dir/plan.json" -Raw | ConvertFrom-Json -AsHashtable
  if($plan.fetch.Count){Invoke-AtriasBrowser $true}
  python -X utf8 scripts/acervo/drive-delta.py stage
  Assert-AtriasStage 'importação'
 }
 if(!(Test-Path "$dir/pending.json")){Write-Output 'Nenhum conteúdo novo. Zero consultas ao Jev.';return}
 python -X utf8 scripts/acervo/drive-delta.py resume
 Assert-AtriasStage 'retomada'
 [void][IO.Directory]::CreateDirectory($cache)
 $env:ATRIAS_TEXT_CACHE="$cache/acervo"
 node scripts/acervo/wiki.cjs | Set-Content "$cache/wiki-candidate.json" -Encoding utf8NoBOM
 Assert-AtriasStage 'referência'
 $wiki=Get-Content "$cache/wiki-candidate.json" -Raw|ConvertFrom-Json -AsHashtable -Depth 100
 if(!$wiki.entities.Count){throw 'Referência vazia'}
 Copy-Item "$cache/wiki-candidate.json" "$cache/wiki-local.json"
 node scripts/acervo/e5/refresh.cjs
 Assert-AtriasStage 'E5'
 python -X utf8 scripts/acervo/indexar.py
 Assert-AtriasStage 'fila'
 python -X utf8 scripts/acervo/drive-media.py
 Assert-AtriasStage 'mídias'
 node scripts/acervo/drive-review.cjs
 Assert-AtriasStage 'Jev'
 node scripts/acervo/drive-retire.cjs
 Assert-AtriasStage 'substituição no índice'
 python -X utf8 scripts/acervo/drive-delta.py finish
 Assert-AtriasStage 'confirmação'
}finally{Pop-Location;$lock.Dispose()}
