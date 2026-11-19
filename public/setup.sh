#!/bin/sh
# 팀플은 계속되어야 한다: 이 폴더(팀 저장소)에 팀원 AI 연결을 세팅한다.
# - Claude Code MCP 서버 tmgo (.mcp.json, 프로젝트 범위)
# - Claude Code 스킬 .claude/skills/team-decisions/SKILL.md
# - 다른 AI 도구를 위한 AGENTS.md 안내 (한 번만 덧붙임)
# 토큰은 파일에 넣지 않는다. 처음 쓸 때 브라우저에서 각자 로그인한다.
set -e
BASE=https://team-project-must-go-on.web.app
SKILL=.claude/skills/team-decisions
mkdir -p "$SKILL"
curl -fsSL "$BASE/tmgo-skill.md" -o "$SKILL/SKILL.md"
echo "✓ 스킬: $SKILL/SKILL.md"
if command -v claude >/dev/null 2>&1; then
  claude mcp remove --scope project tmgo >/dev/null 2>&1 || true
  claude mcp add --transport http --scope project tmgo "$BASE/mcp" >/dev/null
  echo "✓ MCP: .mcp.json에 tmgo"
elif [ ! -f .mcp.json ]; then
  printf '{\n  "mcpServers": {\n    "tmgo": { "type": "http", "url": "%s/mcp" }\n  }\n}\n' "$BASE" > .mcp.json
  echo "✓ MCP: .mcp.json을 만들었어요"
elif grep -q '"tmgo"' .mcp.json; then
  echo "✓ MCP: .mcp.json에 이미 tmgo가 있어요"
else
  echo "! .mcp.json이 이미 있어요. mcpServers에 \"tmgo\": {\"type\": \"http\", \"url\": \"$BASE/mcp\"}를 넣어 주세요."
fi
if ! grep -q 'tmgo:start' AGENTS.md 2>/dev/null; then
  curl -fsSL "$BASE/tmgo-agents.md" >> AGENTS.md
  echo "✓ AGENTS.md에 안내를 덧붙였어요"
fi
echo
echo "다음:"
echo "  1. claude 를 열면 tmgo 서버를 쓸지 묻습니다. 허용하고, /mcp 에서 tmgo 를 골라 로그인하세요."
echo "  2. .mcp.json, .claude/skills, AGENTS.md 를 커밋하면 팀원은 로그인만 하면 됩니다."
