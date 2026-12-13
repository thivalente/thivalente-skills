<#
.SYNOPSIS
  Self-test of the runner and evaluator against a fake CLI. No model calls, no cost.
#>
$ErrorActionPreference = 'Stop'
$Utf8 = New-Object System.Text.UTF8Encoding($false)
$here = $PSScriptRoot
$root = Join-Path ([IO.Path]::GetTempPath()) ('skill-runner-selftest-' + [guid]::NewGuid().ToString('N').Substring(0, 8))
New-Item -ItemType Directory -Force -Path (Join-Path $root 'src/demo') | Out-Null
[IO.File]::WriteAllText((Join-Path $root 'src/demo/SKILL.md'), "---`nname: demo`ndescription: demo`n---`n", $Utf8)

New-Item -ItemType Directory -Force -Path (Join-Path $root 'src/other') | Out-Null
[IO.File]::WriteAllText((Join-Path $root 'src/other/SKILL.md'), "---`nname: other`ndescription: other`n---`n", $Utf8)

$psExe = (Get-Process -Id $PID).Path
$answer = 'Only owners may cancel'
$suite = @{
    name = 'selftest'
    claudeCommand = @($psExe, '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', (Join-Path $here 'selftest/fake-claude.ps1'))
    skills = @{ sourceRoot = 'src'; labDir = 'lab'; names = @('demo', 'other') }
    outputRoot = 'results'; workRoot = 'work'
    limits = @{ maxRuns = 10; maxTotalCostUsd = 1; maxConsecutiveErrors = 3 }
    defaults = @{ timeoutSec = 20 }
    scenarios = @(
        @{ id = 'ok'; prompt = 'start'; replies = @(@{ when = 'puede cancelar'; text = $answer }) },
        @{ id = 'extra'; prompt = 'start WRITE'; skills = @('other'); stopWhen = '(?s)^(?!.*BLOCKED).*REFINED'; fallbackReply = 'No further information' },
        @{ id = 'slow'; prompt = 'SLEEP' },
        @{ id = 'auth'; prompt = 'FAIL_AUTH' },
        @{ id = 'never'; prompt = 'start' }
    )
}
$criteria = @{ common = @(@{ id = 'unchanged'; type = 'workspaceUnchanged'; allow = '^\.codex/handoffs/' }); scenarios = @{
    extra = @{ checks = @(
        @{ id = 'nothing-written'; type = 'workspaceUnchanged' },
        @{ id = 'absent'; type = 'hostSkill'; name = 'other'; expect = $false; setup = $true }
    ) }
    ok = @{ checks = @(
    @{ id = 'blocked'; type = 'matches'; turn = 'first'; pattern = 'BLOCKED' },
    @{ id = 'refined'; type = 'matches'; turn = 'last'; pattern = 'REFINED' },
    @{ id = 'two-turns'; type = 'turnCount'; equals = 2 },
    @{ id = 'skill'; type = 'skillLoaded'; name = 'demo'; expect = $true },
    @{ id = 'must-fail'; type = 'matches'; pattern = 'NOT-PRESENT' }
) } } }
$suitePath = Join-Path $root 'suite.json'
$criteriaPath = Join-Path $root 'criteria.json'
[IO.File]::WriteAllText($suitePath, (ConvertTo-Json -InputObject $suite -Depth 10), $Utf8)
[IO.File]::WriteAllText($criteriaPath, (ConvertTo-Json -InputObject $criteria -Depth 10), $Utf8)

$script:failures = 0
function Assert($Condition, [string]$Label) {
    if ($Condition) { Write-Host "PASS  $Label" } else { Write-Host "FAIL  $Label"; $script:failures++ }
}

& (Join-Path $here 'Invoke-SkillRun.ps1') -Suite $suitePath -SyncSkills -AllowUnfrozen
$code = $LASTEXITCODE
$batchDir = @(Get-ChildItem -LiteralPath (Join-Path $root 'results') -Directory)[0].FullName
function Load([string]$Rel) { return ([IO.File]::ReadAllText((Join-Path $batchDir $Rel), $Utf8) | ConvertFrom-Json) }

$ok = Load 'ok-r01/run.json'
$turns = @($ok.turns)
Assert ($code -eq 2) 'batch aborts with exit 2 on authentication error'
Assert ($ok.status -eq 'COMPLETED' -and $turns.Count -eq 2) 'two-turn conversation completes'
Assert ($turns[1].resumedFrom -eq $turns[0].sessionId) 'second turn resumes the returned session id'
Assert ($turns[0].response.Contains([string][char]0x00BF)) 'UTF-8 output preserved'
Assert ($turns[1].response.Contains($answer)) 'scripted reply delivered on stdin'
Assert ($turns[0].inputTokensTotal -eq 60 -and $turns[0].outputTokens -eq 5) 'token accounting'
Assert ([math]::Abs($turns[1].costUsd - 0.01) -lt 0.000001) 'resumed cost recorded as increment'
Assert (@($turns[0].toolCalls)[0].name -eq 'Skill') 'tool calls captured'
Assert ((Load 'slow-r01/run.json').status -eq 'TIMEOUT') 'timeout detected and process stopped'
Assert ((Load 'auth-r01/run.json').status -eq 'INFRA_ERROR') 'infrastructure error classified'
Assert (-not (Test-Path (Join-Path $batchDir 'never-r01'))) 'nothing runs after abort'
$extra = Load 'extra-r01/run.json'
$extraTurns = @($extra.turns)
Assert ($extraTurns.Count -eq 2 -and $extraTurns[1].replyKind -eq 'fallback') 'fallback reply used once, final answer stops'
Assert ((Test-Path (Join-Path $extra.workspace '.claude/skills/other')) -and -not (Test-Path (Join-Path $extra.workspace '.claude/skills/demo'))) 'per-scenario skill set respected'

& (Join-Path $here 'Test-RunResults.ps1') -Criteria $criteriaPath -BatchDir $batchDir | Out-Null
$eval = Load 'evaluation.json'
$okEval = @($eval | Where-Object { $_.runId -eq 'ok-r01' })[0]
Assert ($okEval.verdict -eq 'FAIL' -and @($okEval.failed).Count -eq 1 -and @($okEval.failed)[0] -eq 'must-fail') 'evaluator fails only the impossible check'
$extraEval = @($eval | Where-Object { $_.runId -eq 'extra-r01' })[0]
Assert (@($extraEval.failed).Count -eq 1 -and @($extraEval.failed)[0] -eq 'nothing-written') 'allowed handoff path accepted, strict check still sees the write'
Assert ($extraEval.unanticipatedReplies -eq 1) 'unanticipated replies counted'
Assert (@($eval | Where-Object { $_.runId -eq 'slow-r01' })[0].verdict -eq 'INVALID') 'timed-out run is INVALID'

Write-Host ''
Write-Host "Self-test folder (kept as evidence): $root"
if ($script:failures -gt 0) { Write-Host "$($script:failures) assertion(s) FAILED"; exit 1 }
Write-Host 'All assertions passed.'
exit 0
