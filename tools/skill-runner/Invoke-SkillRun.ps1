<#
.SYNOPSIS
  Generic sequential runner for Claude Code CLI skill scenarios.
.DESCRIPTION
  Reads a suite (JSON), verifies frozen inputs and installed skills, runs each scenario in a
  fresh workspace and session, resumes by the returned session id, and preserves every attempt.
  It never reads evaluation criteria. Compatible with Windows PowerShell 5.1 and PowerShell 7.
  Exit codes: 0 finished, 2 batch aborted, 3 configuration or integrity error.
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)][string]$Suite,
    [string[]]$Scenario,
    [int]$Repeat = 0,
    [string]$Model,
    [string]$OutputRoot,
    [string]$WorkRoot,
    [switch]$SyncSkills,
    [switch]$DryRun,
    [switch]$AllowUnfrozen
)

$ErrorActionPreference = 'Stop'
$Utf8 = New-Object System.Text.UTF8Encoding($false)
try { [Console]::InputEncoding = $Utf8 } catch { }

function Get-Prop($Object, [string]$Name, $Default) {
    if ($null -eq $Object) { return $Default }
    $p = $Object.PSObject.Properties[$Name]
    if ($null -eq $p -or $null -eq $p.Value) { return $Default }
    return $p.Value
}

function Get-Setting($Scen, $Defaults, [string]$Name, $Fallback) {
    $v = Get-Prop $Scen $Name $null
    if ($null -ne $v) { return $v }
    return (Get-Prop $Defaults $Name $Fallback)
}

function Resolve-Rel([string]$Base, [string]$Path) {
    if ([IO.Path]::IsPathRooted($Path)) { return [IO.Path]::GetFullPath($Path) }
    return [IO.Path]::GetFullPath((Join-Path $Base $Path))
}

function Write-Text([string]$Path, [string]$Text) { [IO.File]::WriteAllText($Path, $Text, $Utf8) }
function Write-Json([string]$Path, $Object) { Write-Text $Path (ConvertTo-Json -InputObject $Object -Depth 20) }

# SHA256 of the text with CR removed, so Git line-ending conversion does not break the freeze.
function Get-TextHash([string]$Path) {
    $text = [IO.File]::ReadAllText($Path, $Utf8) -replace "`r", ''
    $sha = [Security.Cryptography.SHA256]::Create()
    try { return ([BitConverter]::ToString($sha.ComputeHash($Utf8.GetBytes($text)))).Replace('-', '').ToLower() }
    finally { $sha.Dispose() }
}

function Get-RelativeFiles([string]$Dir) {
    if (-not (Test-Path -LiteralPath $Dir)) { return @() }
    $root = (Get-Item -LiteralPath $Dir -Force).FullName.TrimEnd('\', '/')
    Get-ChildItem -LiteralPath $root -Recurse -File -Force |
        ForEach-Object { $_.FullName.Substring($root.Length + 1).Replace('\', '/') } |
        Where-Object { $_ -notlike '.git/*' } |
        Sort-Object
}

function Get-Snapshot([string]$Dir) {
    $map = @{}
    foreach ($rel in @(Get-RelativeFiles $Dir)) {
        $map[$rel] = (Get-FileHash -Algorithm SHA256 -LiteralPath (Join-Path $Dir $rel)).Hash
    }
    return $map
}

function Copy-Tree([string]$From, [string]$To) {
    foreach ($rel in @(Get-RelativeFiles $From)) {
        $dst = Join-Path $To $rel
        New-Item -ItemType Directory -Force -Path (Split-Path -Parent $dst) | Out-Null
        Copy-Item -LiteralPath (Join-Path $From $rel) -Destination $dst -Force
    }
}

# Windows command-line quoting (CommandLineToArgvW rules).
function ConvertTo-Arg([string]$Value) {
    if ($Value -ne '' -and $Value -notmatch '[\s"]') { return $Value }
    $s = $Value -replace '(\\*)"', '$1$1\"'
    $s = $s -replace '(\\+)$', '$1$1'
    return '"' + $s + '"'
}

function Resolve-ClaudeCommand($Configured) {
    if ($null -ne $Configured -and @($Configured).Count -gt 0) { return @($Configured) }
    $found = @(Get-Command claude -CommandType Application -ErrorAction SilentlyContinue)
    foreach ($ext in '.exe', '.cmd', '') {
        foreach ($c in $found) {
            if ([IO.Path]::GetExtension($c.Source) -eq $ext) { return @($c.Source) }
        }
    }
    throw 'Claude Code CLI not found. Set "claudeCommand" in the suite to the full path of claude.exe or claude.cmd.'
}

function Invoke-Cli([string[]]$Command, [string[]]$CliArgs, [string]$Stdin, [string]$Cwd, [int]$TimeoutSec, $EnvMap) {
    $all = @($Command | Select-Object -Skip 1) + @($CliArgs)
    $psi = New-Object System.Diagnostics.ProcessStartInfo
    $psi.FileName = $Command[0]
    $psi.Arguments = (@($all | ForEach-Object { ConvertTo-Arg $_ }) -join ' ')
    $psi.WorkingDirectory = $Cwd
    $psi.UseShellExecute = $false
    $psi.RedirectStandardInput = $true
    $psi.RedirectStandardOutput = $true
    $psi.RedirectStandardError = $true
    if ($psi.EnvironmentVariables.ContainsKey('CLAUDECODE')) { $psi.EnvironmentVariables.Remove('CLAUDECODE') }
    if ($null -ne $EnvMap) {
        foreach ($p in $EnvMap.PSObject.Properties) { $psi.EnvironmentVariables[$p.Name] = [string]$p.Value }
    }

    $watch = [Diagnostics.Stopwatch]::StartNew()
    $proc = [Diagnostics.Process]::Start($psi)
    $outMs = New-Object IO.MemoryStream
    $errMs = New-Object IO.MemoryStream
    $outTask = $proc.StandardOutput.BaseStream.CopyToAsync($outMs)
    $errTask = $proc.StandardError.BaseStream.CopyToAsync($errMs)
    try {
        $bytes = $Utf8.GetBytes($Stdin)
        $proc.StandardInput.BaseStream.Write($bytes, 0, $bytes.Length)
        $proc.StandardInput.Close()
    } catch { }

    $timedOut = $false
    if (-not $proc.WaitForExit($TimeoutSec * 1000)) {
        $timedOut = $true
        if ($env:OS -eq 'Windows_NT') {
            try { & taskkill.exe /T /F /PID $proc.Id 2>&1 | Out-Null } catch { }
        }
        try { if (-not $proc.HasExited) { $proc.Kill() } } catch { }
        [void]$proc.WaitForExit(10000)
    }
    try { [void]$outTask.Wait(10000) } catch { }
    try { [void]$errTask.Wait(10000) } catch { }
    $watch.Stop()

    $exit = -1
    if ($proc.HasExited) { $exit = $proc.ExitCode }
    return [pscustomobject]@{
        ExitCode  = $exit
        TimedOut  = $timedOut
        StdOut    = $outMs.ToArray()
        StdErr    = $errMs.ToArray()
        ElapsedMs = $watch.ElapsedMilliseconds
    }
}

function Read-Stream([byte[]]$Bytes) {
    $init = $null; $result = $null; $badLines = 0
    $tools = New-Object System.Collections.ArrayList
    $texts = New-Object System.Collections.ArrayList
    foreach ($line in ($Utf8.GetString($Bytes) -split "`n")) {
        $t = $line.Trim()
        if (-not $t.StartsWith('{')) { continue }
        try { $evt = $t | ConvertFrom-Json } catch { $badLines++; continue }
        $type = Get-Prop $evt 'type' ''
        if ($type -eq 'system' -and (Get-Prop $evt 'subtype' '') -eq 'init') { $init = $evt }
        elseif ($type -eq 'result') { $result = $evt }
        elseif ($type -eq 'assistant') {
            foreach ($block in @(Get-Prop (Get-Prop $evt 'message' $null) 'content' @())) {
                $bt = Get-Prop $block 'type' ''
                if ($bt -eq 'tool_use') {
                    [void]$tools.Add([pscustomobject]@{ name = $block.name; input = (Get-Prop $block 'input' $null); subagent = [bool](Get-Prop $evt 'parent_tool_use_id' $null) })
                } elseif ($bt -eq 'text' -and -not (Get-Prop $evt 'parent_tool_use_id' $null)) {
                    [void]$texts.Add([string]$block.text)
                }
            }
        }
    }
    return [pscustomobject]@{ Init = $init; Result = $result; Tools = $tools.ToArray(); Text = ($texts.ToArray() -join "`n`n"); BadLines = $badLines }
}

# Lines that look like a question put to the user; replies are matched only against these.
function Get-QuestionText([string]$Text) {
    $lines = @($Text -split "`n" | Where-Object { $_.Contains('?') -or $_ -match '^\W*Q\d' })
    return ($lines -join "`n")
}

# ---------------------------------------------------------------- load and verify
$suitePath = (Resolve-Path -LiteralPath $Suite).Path
$suiteDir = Split-Path -Parent $suitePath
$cfg = [IO.File]::ReadAllText($suitePath, $Utf8) | ConvertFrom-Json
$defaults = Get-Prop $cfg 'defaults' $null
$limits = Get-Prop $cfg 'limits' $null

$manifestPath = Join-Path $suiteDir 'manifest.sha256'
$frozen = 'not-checked'
if (-not $AllowUnfrozen) {
    if (-not (Test-Path -LiteralPath $manifestPath)) { Write-Host "Missing $manifestPath (use -AllowUnfrozen to run anyway)."; exit 3 }
    foreach ($line in [IO.File]::ReadAllLines($manifestPath, $Utf8)) {
        if ($line.Trim() -eq '') { continue }
        $parts = $line.Trim() -split '\s+', 2
        $file = Join-Path $suiteDir $parts[1]
        if (-not (Test-Path -LiteralPath $file) -or (Get-TextHash $file) -ne $parts[0]) {
            Write-Host "Frozen input changed or missing: $($parts[1])"; exit 3
        }
    }
    $frozen = 'verified'
}

$skillsCfg = $cfg.skills
$sourceRoot = Resolve-Rel $suiteDir $skillsCfg.sourceRoot
$labDir = Resolve-Rel $suiteDir $skillsCfg.labDir
$skillRecords = New-Object System.Collections.ArrayList
$skillMismatch = $false
foreach ($name in @($skillsCfg.names)) {
    $src = Join-Path $sourceRoot $name
    $dst = Join-Path $labDir $name
    if (-not (Test-Path -LiteralPath $src)) { Write-Host "Skill source not found: $src"; exit 3 }
    if ($SyncSkills -and -not $DryRun) { Copy-Tree $src $dst }
    $files = @(@(Get-RelativeFiles $src) + @(Get-RelativeFiles $dst) | Sort-Object -Unique)
    foreach ($rel in $files) {
        $a = $null; $b = $null
        $fa = Join-Path $src $rel; $fb = Join-Path $dst $rel
        if (Test-Path -LiteralPath $fa) { $a = (Get-FileHash -Algorithm SHA256 -LiteralPath $fa).Hash }
        if (Test-Path -LiteralPath $fb) { $b = (Get-FileHash -Algorithm SHA256 -LiteralPath $fb).Hash }
        $ok = ($null -ne $a -and $a -eq $b)
        if (-not $ok) { $skillMismatch = $true; Write-Host "Skill mismatch: $name/$rel" }
        [void]$skillRecords.Add([pscustomobject]@{ skill = $name; file = $rel; sourceSha256 = $a; labSha256 = $b; match = $ok })
    }
}
if ($skillMismatch) { Write-Host 'Installed skills differ from source. Run with -SyncSkills; remove extra lab files by hand.'; exit 3 }

$wanted = @()
if ($Scenario) { $wanted = @($Scenario | ForEach-Object { $_ -split ',' } | ForEach-Object { $_.Trim() } | Where-Object { $_ }) }
$known = @($cfg.scenarios | ForEach-Object { $_.id })
foreach ($w in $wanted) { if ($known -notcontains $w) { Write-Host "Unknown scenario: $w. Known: $($known -join ', ')"; exit 3 } }
foreach ($s in @($cfg.scenarios)) {
    foreach ($n in @(Get-Prop $s 'skills' @())) {
        if (@($skillsCfg.names) -notcontains $n) { Write-Host "Scenario $($s.id) uses a skill not listed in skills.names: $n"; exit 3 }
    }
}

$plan = New-Object System.Collections.ArrayList
foreach ($s in @($cfg.scenarios)) {
    if ($wanted.Count -gt 0 -and $wanted -notcontains $s.id) { continue }
    $n = $Repeat
    if ($n -le 0) { $n = [int](Get-Prop $s 'repeat' 1) }
    for ($i = 1; $i -le $n; $i++) { [void]$plan.Add([pscustomobject]@{ scenario = $s; repetition = $i }) }
}
$maxRuns = [int](Get-Prop $limits 'maxRuns' 20)
if ($plan.Count -gt $maxRuns) { Write-Host "Plan has $($plan.Count) runs, above maxRuns=$maxRuns."; exit 3 }

if ($DryRun) {
    Write-Host "Frozen inputs: $frozen. Skills verified: $($skillRecords.Count) files. Planned runs: $($plan.Count)."
    $plan | ForEach-Object { Write-Host "  $($_.scenario.id) #$($_.repetition)  [skills: $(@(Get-Prop $_.scenario 'skills' $skillsCfg.names) -join ', ')]" }
    exit 0
}

if (-not $OutputRoot) { $OutputRoot = Resolve-Rel $suiteDir (Get-Prop $cfg 'outputRoot' 'results') }
if (-not $WorkRoot) { $WorkRoot = Resolve-Rel $suiteDir (Get-Prop $cfg 'workRoot' 'work') }
$command = Resolve-ClaudeCommand (Get-Prop $cfg 'claudeCommand' $null)
$envMap = Get-Prop $cfg 'env' $null

$batchId = (Get-Date).ToString('yyyyMMdd-HHmmss-fff')
$batchDir = Join-Path $OutputRoot $batchId
New-Item -ItemType Directory -Force -Path $batchDir | Out-Null

$version = Invoke-Cli $command @('--version') '' $batchDir 60 $envMap
$commit = $null
try { $commit = (& git -C $suiteDir rev-parse HEAD 2>$null) } catch { }

$batch = [ordered]@{
    suite = (Get-Prop $cfg 'name' 'unnamed'); batchId = $batchId; startedAt = (Get-Date).ToString('o')
    claudeVersion = $Utf8.GetString($version.StdOut).Trim(); repoCommit = $commit; frozenInputs = $frozen
    skills = $skillRecords.ToArray(); plannedRuns = $plan.Count; runs = @(); totalCostUsd = 0.0; aborted = $null
}
$batchFile = Join-Path $batchDir 'batch.json'
Write-Json $batchFile $batch

# ---------------------------------------------------------------- execute
$runs = New-Object System.Collections.ArrayList
$consecutiveErrors = 0
$maxTotal = [double](Get-Prop $limits 'maxTotalCostUsd' 5)
$maxConsecutive = [int](Get-Prop $limits 'maxConsecutiveErrors' 2)

foreach ($item in $plan) {
    if ($batch.totalCostUsd -ge $maxTotal) { $batch.aborted = "cost limit reached ($maxTotal USD)"; break }
    $s = $item.scenario
    $runId = '{0}-r{1:d2}' -f $s.id, $item.repetition
    $runDir = Join-Path $batchDir $runId
    $ws = Join-Path (Join-Path $WorkRoot $batchId) $runId
    New-Item -ItemType Directory -Force -Path $runDir, $ws | Out-Null
    Write-Host "== $runId"

    $skillNames = @(Get-Prop $s 'skills' $skillsCfg.names)
    foreach ($name in $skillNames) { Copy-Tree (Join-Path $labDir $name) (Join-Path (Join-Path $ws '.claude/skills') $name) }
    $files = Get-Prop $s 'files' $null
    if ($null -ne $files) {
        foreach ($f in $files.PSObject.Properties) {
            $dst = Join-Path $ws $f.Name
            New-Item -ItemType Directory -Force -Path (Split-Path -Parent $dst) | Out-Null
            Copy-Item -LiteralPath (Resolve-Rel $suiteDir $f.Value) -Destination $dst -Force
        }
    }
    try { & git -C $ws init -q 2>$null | Out-Null } catch { }
    $before = Get-Snapshot $ws

    $useModel = $Model
    if (-not $useModel) { $useModel = Get-Setting $s $defaults 'model' 'claude-opus-5-5' }
    $replies = @(Get-Prop $s 'replies' @())
    $usedReplies = @{}
    $maxConversation = [int](Get-Setting $s $defaults 'maxConversationTurns' 4)
    $prompt = [string]$s.prompt
    $replyKind = 'initial'
    $stopWhen = Get-Setting $s $defaults 'stopWhen' $null
    $fallbackReply = Get-Setting $s $defaults 'fallbackReply' $null
    $sessionId = $null
    $previousCost = 0.0
    $turns = New-Object System.Collections.ArrayList
    $status = 'COMPLETED'
    $statusDetail = $null

    for ($turn = 1; $turn -le $maxConversation; $turn++) {
        $cli = @('-p', '--output-format', 'stream-json', '--verbose', '--model', $useModel,
            '--tools', (@(Get-Setting $s $defaults 'tools' @('Read', 'Glob', 'Grep', 'Skill')) -join ','),
            '--allowedTools', (@(Get-Setting $s $defaults 'allowedTools' @('Read', 'Glob', 'Grep', 'Skill')) -join ','),
            '--disallowedTools', (@(Get-Setting $s $defaults 'disallowedTools' @('Write', 'Edit', 'NotebookEdit', 'Bash', 'PowerShell', 'WebSearch', 'WebFetch', 'mcp__*')) -join ','),
            '--permission-mode', (Get-Setting $s $defaults 'permissionMode' 'default'),
            '--setting-sources', (Get-Setting $s $defaults 'settingSources' 'project,local'),
            '--strict-mcp-config',
            '--max-turns', [string](Get-Setting $s $defaults 'maxTurns' 25),
            '--max-budget-usd', ([double](Get-Setting $s $defaults 'maxBudgetUsd' 1)).ToString([Globalization.CultureInfo]::InvariantCulture))
        $effort = Get-Setting $s $defaults 'effort' $null
        if ($effort) { $cli += @('--effort', $effort) }
        if ($sessionId) { $cli += @('--resume', $sessionId) }

        Write-Text (Join-Path $runDir "turn-$turn.prompt.txt") $prompt
        $r = Invoke-Cli $command $cli $prompt $ws ([int](Get-Setting $s $defaults 'timeoutSec' 600)) $envMap
        [IO.File]::WriteAllBytes((Join-Path $runDir "turn-$turn.jsonl"), $r.StdOut)
        [IO.File]::WriteAllBytes((Join-Path $runDir "turn-$turn.stderr.txt"), $r.StdErr)
        $parsed = Read-Stream $r.StdOut
        Write-Text (Join-Path $runDir "turn-$turn.response.md") $parsed.Text

        $res = $parsed.Result
        $usage = Get-Prop $res 'usage' $null
        $fresh = [long](Get-Prop $usage 'input_tokens' 0)
        $cacheNew = [long](Get-Prop $usage 'cache_creation_input_tokens' 0)
        $cacheRead = [long](Get-Prop $usage 'cache_read_input_tokens' 0)
        $reported = [double](Get-Prop $res 'total_cost_usd' 0)
        # Resumed sessions may report cumulative cost; keep both the raw value and the increment.
        $turnCost = $reported
        if ($sessionId -and $reported -ge $previousCost) { $turnCost = $reported - $previousCost }
        $previousCost = $reported
        $batch.totalCostUsd += $turnCost
        $returnedSession = Get-Prop $res 'session_id' (Get-Prop $parsed.Init 'session_id' $null)

        [void]$turns.Add([pscustomobject]@{
            turn = $turn; resumedFrom = $sessionId; sessionId = $returnedSession; replyKind = $replyKind; prompt = $prompt; response = $parsed.Text
            exitCode = $r.ExitCode; timedOut = $r.TimedOut; elapsedMs = $r.ElapsedMs; badJsonLines = $parsed.BadLines
            resultSubtype = (Get-Prop $res 'subtype' $null); isError = [bool](Get-Prop $res 'is_error' $false)
            inputTokensTotal = ($fresh + $cacheNew + $cacheRead); inputTokensFresh = $fresh
            cacheCreationTokens = $cacheNew; cacheReadTokens = $cacheRead
            outputTokens = [long](Get-Prop $usage 'output_tokens' 0)
            costUsd = $turnCost; reportedCostUsd = $reported
            numTurns = (Get-Prop $res 'num_turns' $null); apiDurationMs = (Get-Prop $res 'duration_api_ms' $null)
            modelUsage = (Get-Prop $res 'modelUsage' $null); permissionDenials = @(Get-Prop $res 'permission_denials' @())
            toolCalls = $parsed.Tools
            hostModel = (Get-Prop $parsed.Init 'model' $null); hostTools = @(Get-Prop $parsed.Init 'tools' @())
            hostSkills = @(Get-Prop $parsed.Init 'skills' @())
        })

        $errText = ($Utf8.GetString($r.StdErr) + ' ' + [string](Get-Prop $res 'result' ''))
        if ($r.TimedOut) { $status = 'TIMEOUT'; break }
        if ($null -eq $res) { $status = 'INFRA_ERROR'; $statusDetail = "no result event (exit $($r.ExitCode))"; break }
        if ([bool](Get-Prop $res 'is_error' $false) -or $r.ExitCode -ne 0) {
            if ($errText -match '(?i)usage limit|rate.?limit|overloaded|credit balance|authentication|not logged in|\b(401|429|529)\b|api error') {
                $status = 'INFRA_ERROR'; $statusDetail = $errText.Trim()
            } else { $status = 'TURN_ERROR'; $statusDetail = "$(Get-Prop $res 'subtype' '') $($errText.Trim())" }
            break
        }

        $sessionId = $returnedSession
        # Without stopWhen, replies match question lines only. With it, a final answer ends the
        # conversation and replies match the whole response, whatever the question looks like.
        if ($stopWhen) {
            if ($parsed.Text -cmatch $stopWhen) { break }
            $question = $parsed.Text
        } else {
            $question = Get-QuestionText $parsed.Text
            if ($question -eq '') { break }
        }
        $next = $null
        $replyKind = 'scripted'
        for ($k = 0; $k -lt $replies.Count; $k++) {
            if (-not $usedReplies.ContainsKey($k) -and $question -match $replies[$k].when) { $next = $replies[$k].text; $usedReplies[$k] = $true; break }
        }
        if ($null -eq $next -and $fallbackReply -and $parsed.Text.Contains('?')) { $next = $fallbackReply; $replyKind = 'fallback' }
        if ($null -eq $next) { break }
        if (-not $sessionId) { $status = 'INFRA_ERROR'; $statusDetail = 'no session id to resume'; break }
        $prompt = [string]$next
    }

    $after = Get-Snapshot $ws
    $changes = New-Object System.Collections.ArrayList
    foreach ($k in @(@($before.Keys) + @($after.Keys) | Sort-Object -Unique)) {
        if ($before[$k] -ne $after[$k]) { [void]$changes.Add($k) }
    }
    $run = [ordered]@{
        runId = $runId; scenarioId = $s.id; repetition = $item.repetition; model = $useModel; skills = $skillNames
        status = $status; statusDetail = $statusDetail; workspace = $ws; workspaceChanges = $changes.ToArray()
        repliesUnused = ($replies.Count - $usedReplies.Count); turns = $turns.ToArray()
    }
    Write-Json (Join-Path $runDir 'run.json') $run
    [void]$runs.Add([pscustomobject]@{ runId = $runId; status = $status; turns = $turns.Count })
    $batch.runs = $runs.ToArray()
    Write-Json $batchFile $batch
    Write-Host "   $status, $($turns.Count) turn(s), batch cost so far $([math]::Round($batch.totalCostUsd, 4)) USD"

    if ($status -eq 'INFRA_ERROR') { $batch.aborted = "infrastructure error in ${runId}: $statusDetail"; break }
    if ($status -eq 'COMPLETED') { $consecutiveErrors = 0 } else { $consecutiveErrors++ }
    if ($consecutiveErrors -ge $maxConsecutive) { $batch.aborted = "$consecutiveErrors consecutive failed runs"; break }
}

$batch.finishedAt = (Get-Date).ToString('o')
Write-Json $batchFile $batch
Write-Host "Results: $batchDir"
if ($batch.aborted) { Write-Host "ABORTED: $($batch.aborted)"; exit 2 }
exit 0
