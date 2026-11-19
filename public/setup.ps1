# Team Project Must Go On: set up teammates' AI connection in this folder (the team repository).
# MCP server tmgo (.mcp.json, project scope), Claude Code skill, AGENTS.md note. No token is written; each person signs in.
$ErrorActionPreference = 'Stop'
$base = 'https://team-project-must-go-on.web.app'
$skill = '.claude/skills/team-decisions'
$utf8 = New-Object System.Text.UTF8Encoding($false)
New-Item -ItemType Directory -Force $skill | Out-Null
Invoke-WebRequest "$base/tmgo-skill.md" -OutFile "$skill/SKILL.md" -UseBasicParsing
Write-Host "OK skill: $skill/SKILL.md"
if (Get-Command claude -ErrorAction SilentlyContinue) {
  try { claude mcp remove --scope project tmgo *> $null } catch {}
  claude mcp add --transport http --scope project tmgo "$base/mcp" | Out-Null
  Write-Host 'OK MCP: tmgo in .mcp.json'
} elseif (-not (Test-Path .mcp.json)) {
  [IO.File]::WriteAllText((Join-Path (Get-Location) '.mcp.json'), "{`n  `"mcpServers`": {`n    `"tmgo`": { `"type`": `"http`", `"url`": `"$base/mcp`" }`n  }`n}`n", $utf8)
  Write-Host 'OK MCP: created .mcp.json'
} elseif (-not (Select-String -Quiet -Pattern '"tmgo"' -Path .mcp.json)) {
  Write-Host "! .mcp.json exists. Add `"tmgo`": {`"type`": `"http`", `"url`": `"$base/mcp`"} under mcpServers."
}
if (-not ((Test-Path AGENTS.md) -and (Select-String -Quiet -Pattern 'tmgo:start' -Path AGENTS.md))) {
  $tmp = New-TemporaryFile
  Invoke-WebRequest "$base/tmgo-agents.md" -OutFile $tmp -UseBasicParsing
  [IO.File]::AppendAllText((Join-Path (Get-Location) 'AGENTS.md'), [IO.File]::ReadAllText($tmp, $utf8), $utf8)
  Remove-Item $tmp
  Write-Host 'OK AGENTS.md note added'
}
Write-Host ''
Write-Host 'Next: open claude, allow the tmgo server, then /mcp -> tmgo -> sign in in the browser.'
Write-Host 'Commit .mcp.json, .claude/skills and AGENTS.md so teammates only need to sign in.'
