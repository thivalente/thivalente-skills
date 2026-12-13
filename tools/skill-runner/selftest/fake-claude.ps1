# Stand-in for the Claude Code CLI, used only by Test-SkillRunner.ps1. Makes no network calls.
$utf8 = New-Object System.Text.UTF8Encoding($false)
$stdout = [Console]::OpenStandardOutput()
function Send($Object) {
    $bytes = $utf8.GetBytes((ConvertTo-Json -InputObject $Object -Depth 10 -Compress) + "`n")
    $stdout.Write($bytes, 0, $bytes.Length); $stdout.Flush()
}
if ($args -contains '--version') { Write-Output 'fake-claude 0.0'; exit 0 }

$buffer = New-Object IO.MemoryStream
[Console]::OpenStandardInput().CopyTo($buffer)
$prompt = $utf8.GetString($buffer.ToArray())

if ($prompt -match 'SLEEP') { Start-Sleep -Seconds 60; exit 0 }
if ($prompt -match 'WRITE') {
    $dir = Join-Path ([IO.Directory]::GetCurrentDirectory()) '.codex/handoffs'
    New-Item -ItemType Directory -Force -Path $dir | Out-Null
    [IO.File]::WriteAllText((Join-Path $dir 'fake.md'), 'handoff', $utf8)
}
if ($prompt -match 'FAIL_AUTH') { [Console]::Error.WriteLine('API Error: 401 authentication failed'); exit 1 }

$sid = '11111111-1111-1111-1111-111111111111'
$resumeIndex = [array]::IndexOf($args, '--resume')
$resumed = $resumeIndex -ge 0
if ($resumed -and $args[$resumeIndex + 1] -ne $sid) { [Console]::Error.WriteLine('wrong session id'); exit 1 }

Send @{ type = 'system'; subtype = 'init'; session_id = $sid; model = 'fake'; tools = @('Read', 'Skill'); skills = @('demo') }
if ($resumed) {
    $text = 'REFINED. Reply received: ' + $prompt
    $cost = 0.03
} else {
    # Non-ASCII built from code points so this file stays ASCII.
    $text = 'BLOCKED' + "`n" + 'Q1 (1 de 1) ' + [char]0x00BF + 'Qui' + [char]0x00E9 + 'n puede cancelar?'
    $cost = 0.02
    Send @{ type = 'assistant'; message = @{ content = @(@{ type = 'tool_use'; name = 'Skill'; input = @{ skill = 'demo' } }) } }
}
Send @{ type = 'assistant'; message = @{ content = @(@{ type = 'text'; text = $text }) } }
Send @{ type = 'result'; subtype = 'success'; is_error = $false; session_id = $sid; result = $text; num_turns = 1; total_cost_usd = $cost
    usage = @{ input_tokens = 10; cache_creation_input_tokens = 20; cache_read_input_tokens = 30; output_tokens = 5 } }
exit 0
