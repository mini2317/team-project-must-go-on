# TMGO: set up teammates' AI connection in this folder (the team repository).
# Claude Code: the tmgo plugin (MCP server and team skill, project .claude/settings.json; .mcp.json and the skill file without the claude command), AGENTS.md note (added, or its block replaced when older),
# and .gitignore lines for personal settings and secrets (the GITIGNORE list in public/workspace.mjs).
# No token is written; each person signs in.
$ErrorActionPreference = 'Stop'
$base = if ($env:TMGO_BASE) { $env:TMGO_BASE } else { 'https://team-project-must-go-on.web.app' }
$skill = '.claude/skills/team-decisions'
$utf8 = New-Object System.Text.UTF8Encoding($false)
$here = Get-Location
if (Get-Command claude -ErrorAction SilentlyContinue) {
  # Claude Code: the tmgo plugin brings the MCP server and the team skill (marketplace tmgo, .claude/settings.json).
  $mcpName = 'plugin:tmgo:tmgo'
  claude plugin marketplace add "$base/marketplace.json" --scope project *> $null
  if ($LASTEXITCODE -ne 0) { claude plugin marketplace update tmgo | Out-Null }
  claude plugin install tmgo@tmgo --scope project *> $null
  if ($LASTEXITCODE -ne 0) { claude plugin update tmgo@tmgo --scope project | Out-Null }
  if ($LASTEXITCODE -ne 0) { throw 'Claude Code could not install the tmgo plugin.' }
  Write-Host 'OK Claude Code: tmgo plugin (.claude/settings.json)'
  # The plugin's MCP server is the connector in the runner file; it signs in once in the browser for chat and runner alike.
  $runnerDir = if ($env:TMGO_INSTALL_DIR) { $env:TMGO_INSTALL_DIR } else { Join-Path $HOME '.tmgo' }
  New-Item -ItemType Directory -Force $runnerDir | Out-Null
  Invoke-WebRequest "$base/tmgo-document-runner.mjs" -OutFile (Join-Path $runnerDir 'tmgo-runner.mjs') -UseBasicParsing
  Write-Host "OK Teamflow connector: $runnerDir/tmgo-runner.mjs"
} else {
  $mcpName = 'tmgo'
  if (-not (Test-Path "$skill/SKILL.md")) {
    New-Item -ItemType Directory -Force $skill | Out-Null
    Invoke-WebRequest "$base/tmgo-skill.md" -OutFile "$skill/SKILL.md" -UseBasicParsing
    Write-Host "OK skill: $skill/SKILL.md"
  }
  if (-not (Test-Path .mcp.json)) {
    [IO.File]::WriteAllText((Join-Path $here '.mcp.json'), "{`n  `"mcpServers`": {`n    `"tmgo`": { `"type`": `"http`", `"url`": `"$base/mcp`" }`n  }`n}`n", $utf8)
    Write-Host 'OK MCP: created .mcp.json'
  } elseif (-not (Select-String -Quiet -Pattern '"tmgo"' -Path .mcp.json)) {
    Write-Host "! .mcp.json exists. Add `"tmgo`": {`"type`": `"http`", `"url`": `"$base/mcp`"} under mcpServers."
  }
}

$tmp = New-TemporaryFile
Invoke-WebRequest "$base/tmgo-agents.md" -OutFile $tmp -UseBasicParsing
$note = [IO.File]::ReadAllText($tmp, $utf8)
Remove-Item $tmp
$agents = Join-Path $here 'AGENTS.md'
$text = if (Test-Path $agents) { [IO.File]::ReadAllText($agents, $utf8) } else { '' }
$block = [regex]::Match($note, '(?s)<!-- tmgo:start v(\d+) -->.*?<!-- tmgo:end -->')
$old = [regex]::Match($text, '(?s)<!-- tmgo:start(?: v(\d+))? -->.*?<!-- tmgo:end -->')
if (-not $old.Success) {
  [IO.File]::AppendAllText($agents, $note, $utf8)
  Write-Host 'OK AGENTS.md note added'
} elseif ([int]('0' + $old.Groups[1].Value) -lt [int]$block.Groups[1].Value) {
  [IO.File]::WriteAllText($agents, $text.Substring(0, $old.Index) + $block.Value + $text.Substring($old.Index + $old.Length), $utf8)
  Write-Host "OK AGENTS.md note updated to v$($block.Groups[1].Value) (outside the block unchanged)"
}

$ignore = Join-Path $here '.gitignore'
$lines = if (Test-Path $ignore) { [IO.File]::ReadAllLines($ignore, $utf8) } else { @() }
$missing = @('.claude/settings.local.json', 'CLAUDE.local.md', '.env', '.env.*', '!.env.example') | Where-Object { $lines -notcontains $_ }
if ($missing) {
  [IO.File]::AppendAllText($ignore, "`n# tmgo: personal settings and secrets stay out of Git`n" + ($missing -join "`n") + "`n", $utf8)
  Write-Host 'OK .gitignore: personal settings and secrets'
}
if ((Get-Command git -ErrorAction SilentlyContinue) -and (git rev-parse --is-inside-work-tree 2>$null)) {
  foreach ($f in @('AGENTS.md', '.claude/settings.json', '.mcp.json')) {
    git check-ignore -q $f 2>$null
    if ($LASTEXITCODE -eq 0) { Write-Host "! $f is ignored by .gitignore, so teammates will not get it." }
  }
}

Write-Host ''
if ($mcpName -eq 'plugin:tmgo:tmgo') { Write-Host 'Next: reopen Claude Code; the first time, approve the Teamflow connection in the browser.' }
else { Write-Host "Next: reopen Claude Code, open /mcp, and sign in to ${mcpName} in the browser." }
Write-Host 'Open your project in Teamflow, then ask Claude Code to verify the connection.'
Write-Host 'Commit .claude/settings.json, AGENTS.md and .gitignore so teammates only need to trust the folder and sign in.'
