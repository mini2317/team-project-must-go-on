#!/bin/sh
# 팀고(TMGO): 이 폴더(팀 저장소)에 팀원 AI 연결을 세팅한다.
# - Claude Code: tmgo 플러그인(MCP 서버와 팀 결정 스킬, 프로젝트 범위 .claude/settings.json)
#   claude 명령이 없으면 .mcp.json과 .claude/skills/team-decisions/SKILL.md로
# - 다른 AI 도구를 위한 AGENTS.md 안내 (없으면 덧붙이고, 버전이 낮으면 블록 안만 바꿈)
# - .gitignore에 개인 설정과 비밀값 (없는 줄만 추가, public/workspace.mjs GITIGNORE와 같은 목록)
# 토큰은 파일에 넣지 않는다. 처음 쓸 때 브라우저에서 각자 로그인한다.
set -e
BASE=${TMGO_BASE:-https://team-project-must-go-on.web.app}
SKILL=.claude/skills/team-decisions
if command -v claude >/dev/null 2>&1; then
  # Claude Code: the tmgo plugin brings the MCP server and the team skill (marketplace tmgo, .claude/settings.json).
  MCP_NAME=plugin:tmgo:tmgo
  claude plugin marketplace add "$BASE/marketplace.json" --scope project >/dev/null 2>&1 || claude plugin marketplace update tmgo >/dev/null
  claude plugin install tmgo@tmgo --scope project >/dev/null 2>&1 || claude plugin update tmgo@tmgo --scope project >/dev/null
  echo "✓ Claude Code: tmgo 플러그인 (.claude/settings.json)"
  # The plugin's MCP server is the connector in the runner file; it signs in once in the browser for chat and runner alike.
  RUNNER_DIR=${TMGO_INSTALL_DIR:-$HOME/.tmgo}
  mkdir -p "$RUNNER_DIR" && curl -fsSL "$BASE/tmgo-document-runner.mjs" -o "$RUNNER_DIR/tmgo-runner.mjs"
  echo "✓ 팀플 연결 프로그램: $RUNNER_DIR/tmgo-runner.mjs"
else
  MCP_NAME=tmgo
  if [ ! -f "$SKILL/SKILL.md" ]; then
    mkdir -p "$SKILL"
    curl -fsSL "$BASE/tmgo-skill.md" -o "$SKILL/SKILL.md"
    echo "✓ 스킬: $SKILL/SKILL.md"
  fi
  if [ ! -f .mcp.json ]; then
    printf '{\n  "mcpServers": {\n    "tmgo": { "type": "http", "url": "%s/mcp" }\n  }\n}\n' "$BASE" > .mcp.json
    echo "✓ MCP: .mcp.json을 만들었어요"
  elif grep -q '"tmgo"' .mcp.json; then
    echo "✓ MCP: .mcp.json에 이미 tmgo가 있어요"
  else
    echo "! .mcp.json이 이미 있어요. mcpServers에 \"tmgo\": {\"type\": \"http\", \"url\": \"$BASE/mcp\"}를 넣어 주세요."
  fi
fi

NEW=$(mktemp)
curl -fsSL "$BASE/tmgo-agents.md" -o "$NEW"
version() { sed -n 's/.*<!-- tmgo:start v\([0-9][0-9]*\) -->.*/\1/p' "$1" | head -n 1; }
if ! grep -q '<!-- tmgo:start' AGENTS.md 2>/dev/null; then
  cat "$NEW" >> AGENTS.md
  echo "✓ AGENTS.md에 안내를 덧붙였어요"
else
  cur=$(version AGENTS.md); new=$(version "$NEW")
  if [ "${cur:-0}" -lt "$new" ]; then
    # Only the tmgo:start ~ tmgo:end block changes; tmgo:team:start and everything else stay.
    awk -v f="$NEW" 'BEGIN{while((getline l<f)>0){if(l~/<!-- tmgo:start/)p=1;if(p)b=b l "\n";if(l~/<!-- tmgo:end -->/)p=0}}
      /<!-- tmgo:start/{printf "%s",b;skip=1;next} skip{if(/<!-- tmgo:end -->/)skip=0;next} {print}' AGENTS.md > AGENTS.md.tmgo
    mv AGENTS.md.tmgo AGENTS.md
    echo "✓ AGENTS.md 안내를 v$new로 바꿨어요 (블록 밖은 그대로)"
  fi
fi
rm -f "$NEW"

added=0
for line in .claude/settings.local.json CLAUDE.local.md .env '.env.*' '!.env.example'; do
  if ! grep -qxF -- "$line" .gitignore 2>/dev/null; then
    if [ "$added" = 0 ]; then printf '\n# tmgo: 개인 설정과 비밀값은 커밋하지 않아요\n' >> .gitignore; fi
    printf '%s\n' "$line" >> .gitignore; added=1
  fi
done
if [ "$added" = 1 ]; then echo "✓ .gitignore에 개인 설정과 비밀값을 넣었어요"; fi
if command -v git >/dev/null 2>&1 && git rev-parse --is-inside-work-tree >/dev/null 2>&1; then
  for f in AGENTS.md .claude/settings.json .mcp.json; do
    if git check-ignore -q "$f"; then echo "! $f 는 .gitignore에 막혀 있어 팀원에게 공유되지 않아요."; fi
  done
fi

echo
echo "다음:"
if [ "$MCP_NAME" = plugin:tmgo:tmgo ]; then
  echo "  1. claude 를 다시 열면 처음 한 번 브라우저에 팀플 연결 승인 화면이 열려요. 연결하기를 누르세요."
else
  echo "  1. claude 를 다시 열고 /mcp 에서 $MCP_NAME 를 골라 직접 로그인하세요."
fi
echo "  2. 팀플에서 작업할 프로젝트를 연 뒤 \"팀플 연결을 확인해 줘\"라고 하세요."
echo "  3. .claude/settings.json, AGENTS.md, .gitignore 를 커밋하면 팀원은 폴더를 신뢰하고 로그인하면 됩니다."
