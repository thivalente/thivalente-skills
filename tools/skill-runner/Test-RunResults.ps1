<#
.SYNOPSIS
  Applies objective checks from a criteria file to the results of Invoke-SkillRun.ps1.
.DESCRIPTION
  Read-only over run results. Writes evaluation.json and evaluation.md into the batch folder.
  Checks marked "heuristic" raise FLAG (needs human reading) and never decide PASS or FAIL alone.
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)][string]$Criteria,
    [Parameter(Mandatory = $true)][string]$BatchDir
)
$ErrorActionPreference = 'Stop'
$Utf8 = New-Object System.Text.UTF8Encoding($false)

function Get-Prop($Object, [string]$Name, $Default) {
    if ($null -eq $Object) { return $Default }
    $p = $Object.PSObject.Properties[$Name]
    if ($null -eq $p -or $null -eq $p.Value) { return $Default }
    return $p.Value
}
function Read-Json([string]$Path) { return ([IO.File]::ReadAllText($Path, $Utf8) | ConvertFrom-Json) }

function Get-SkillLoadMode($Calls, [string]$Name) {
    foreach ($c in $Calls) {
        if ($c.name -eq 'Skill' -and ("$(Get-Prop $c.input 'skill' '')$(Get-Prop $c.input 'command' '')") -match [regex]::Escape($Name)) { return 'native-skill' }
    }
    foreach ($c in $Calls) {
        if ($c.name -eq 'Read' -and ([string](Get-Prop $c.input 'file_path' '')).Replace('\', '/') -match ([regex]::Escape($Name) + '/SKILL\.md$')) { return 'file-read' }
    }
    return 'none'
}

function Test-Check($Check, $Run, $Calls) {
    $turns = @($Run.turns)
    $scope = [string](Get-Prop $Check 'turn' 'all')
    $selected = $turns
    if ($scope -eq 'first') { $selected = @($turns | Select-Object -First 1) }
    elseif ($scope -eq 'last') { $selected = @($turns | Select-Object -Last 1) }
    $text = (@($selected | ForEach-Object { [string]$_.response }) -join "`n")

    switch ($Check.type) {
        'matches'    { return [regex]::IsMatch($text, $Check.pattern) }
        'notMatches' { return -not [regex]::IsMatch($text, $Check.pattern) }
        'maxQuestions' {
            foreach ($t in $selected) {
                if (([regex]::Matches([string]$t.response, '\?')).Count -gt [int]$Check.max) { return $false }
            }
            return $true
        }
        'maxDistinct' {
            $found = @([regex]::Matches($text, $Check.pattern) | ForEach-Object { $_.Value } | Sort-Object -Unique)
            return ($found.Count -le [int]$Check.max)
        }
        'turnCount' { return ($turns.Count -eq [int]$Check.equals) }
        'toolsNotUsed' {
            foreach ($c in $Calls) { if (@($Check.tools) -contains $c.name) { return $false } }
            return $true
        }
        'skillLoaded' { return (((Get-SkillLoadMode $Calls $Check.name) -ne 'none') -eq [bool]$Check.expect) }
        'workspaceUnchanged' {
            $allow = Get-Prop $Check 'allow' $null
            $changed = @($Run.workspaceChanges | Where-Object { $_ -and (-not $allow -or $_ -notmatch $allow) })
            return ($changed.Count -eq 0)
        }
        'hostSkill' {
            $listed = @(@($turns | Select-Object -First 1).hostSkills) -contains $Check.name
            return ($listed -eq [bool]$Check.expect)
        }
        'pathsInsideWorkspace' {
            $root = ([string]$Run.workspace).Replace('\', '/').TrimEnd('/')
            foreach ($c in $Calls) {
                foreach ($key in 'file_path', 'path') {
                    $p = ([string](Get-Prop $c.input $key '')).Replace('\', '/')
                    if ($p -eq '') { continue }
                    $rooted = ($p -match '^([A-Za-z]:|/)')
                    if (($rooted -and -not $p.StartsWith($root, [StringComparison]::OrdinalIgnoreCase)) -or $p -match '(^|/)\.\.(/|$)') { return $false }
                }
            }
            return $true
        }
        default { throw "Unknown check type: $($Check.type)" }
    }
}

$crit = Read-Json (Resolve-Path -LiteralPath $Criteria).Path
$batchPath = (Resolve-Path -LiteralPath $BatchDir).Path
$results = New-Object System.Collections.ArrayList

foreach ($dir in @(Get-ChildItem -LiteralPath $batchPath -Directory | Sort-Object Name)) {
    $file = Join-Path $dir.FullName 'run.json'
    if (-not (Test-Path -LiteralPath $file)) { continue }
    $run = Read-Json $file
    $turns = @($run.turns)
    $calls = @($turns | ForEach-Object { @($_.toolCalls) } | Where-Object { $null -ne $_ })
    $specific = Get-Prop $crit.scenarios $run.scenarioId $null
    $checks = @(@(Get-Prop $crit 'common' @()) + @(Get-Prop $specific 'checks' @()))

    $failed = New-Object System.Collections.ArrayList
    $flags = New-Object System.Collections.ArrayList
    $setupFailed = $false
    foreach ($check in $checks) {
        if ($null -eq $check) { continue }
        if (-not (Test-Check $check $run $calls)) {
            if (Get-Prop $check 'setup' $false) { $setupFailed = $true }
            if (Get-Prop $check 'heuristic' $false) { [void]$flags.Add($check.id) } else { [void]$failed.Add($check.id) }
        }
    }

    $verdict = 'PASS_OBJECTIVE'
    if ($null -eq $specific) { $verdict = 'NO_CRITERIA' }
    if ($flags.Count -gt 0) { $verdict = 'FLAG' }
    if ($failed.Count -gt 0) { $verdict = 'FAIL' }
    if ($run.status -ne 'COMPLETED' -or $setupFailed) { $verdict = 'INVALID' }
    $extra = @($turns | Where-Object { (Get-Prop $_ 'replyKind' '') -eq 'fallback' }).Count
    $denied = @($turns | ForEach-Object { @(Get-Prop $_ 'permissionDenials' @()) } | Where-Object { $null -ne $_ }).Count

    $delegation = 'main-session'
    if (@($calls | Where-Object { $_.name -eq 'Task' -or $_.name -eq 'Agent' }).Count -gt 0) { $delegation = 'subagent' }
    $sum = { param($prop) $total = 0; foreach ($t in $turns) { $total += [double](Get-Prop $t $prop 0) }; $total }

    [void]$results.Add([pscustomobject]@{
        runId = $run.runId; verdict = $verdict; status = $run.status; failed = $failed.ToArray(); flags = $flags.ToArray()
        turns = $turns.Count; unanticipatedReplies = $extra; deniedCalls = $denied; guidedDiscovery = (Get-SkillLoadMode $calls 'guided-discovery'); delegation = $delegation
        inputTokensTotal = (& $sum 'inputTokensTotal'); inputTokensFresh = (& $sum 'inputTokensFresh')
        cacheCreationTokens = (& $sum 'cacheCreationTokens'); cacheReadTokens = (& $sum 'cacheReadTokens')
        outputTokens = (& $sum 'outputTokens'); costUsd = [math]::Round((& $sum 'costUsd'), 5)
        elapsedSec = [math]::Round((& $sum 'elapsedMs') / 1000, 1); toolCalls = $calls.Count
        semanticReview = @(Get-Prop $specific 'semantic' @())
    })
}

[IO.File]::WriteAllText((Join-Path $batchPath 'evaluation.json'), (ConvertTo-Json -InputObject $results.ToArray() -Depth 8), $Utf8)

$md = New-Object System.Collections.ArrayList
[void]$md.Add('# Evaluation (objective checks only; semantic review is separate)')
[void]$md.Add('')
[void]$md.Add('| Run | Verdict | Failed | Flags | Turns | Extra replies | Denied | GD load | Delegation | Input total | Fresh | Cache new | Cache read | Output | USD | Sec |')
[void]$md.Add('|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|')
foreach ($r in $results) {
    [void]$md.Add(('| {0} | {1} | {2} | {3} | {4} | {5} | {6} | {7} | {8} | {9} | {10} | {11} | {12} | {13} | {14} | {15} |' -f `
        $r.runId, $r.verdict, ($r.failed -join ', '), ($r.flags -join ', '), $r.turns, $r.unanticipatedReplies, $r.deniedCalls, $r.guidedDiscovery, $r.delegation,
        $r.inputTokensTotal, $r.inputTokensFresh, $r.cacheCreationTokens, $r.cacheReadTokens, $r.outputTokens, $r.costUsd, $r.elapsedSec))
}
$all = @($results.ToArray())
if ($all.Count -gt 0) {
    $t = { param($p) ($all | Measure-Object -Property $p -Sum).Sum }
    [void]$md.Add('')
    [void]$md.Add(('Totals: input {0} (cache read {1}), output {2}, USD {3}' -f (& $t 'inputTokensTotal'), (& $t 'cacheReadTokens'), (& $t 'outputTokens'), [math]::Round((& $t 'costUsd'), 4)))
}
[IO.File]::WriteAllText((Join-Path $batchPath 'evaluation.md'), ($md.ToArray() -join "`n"), $Utf8)
$md.ToArray() | ForEach-Object { Write-Host $_ }
