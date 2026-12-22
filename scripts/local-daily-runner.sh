#!/usr/bin/env bash
# ============================================================
# ai4you.site — local free-first daily brief & updates runner
# Runs via systemd --user timer on Linux Mint using the shared
# always-on stealth Chrome session (127.0.0.1:9223, Xvfb :99)
# and the owner's Google AI Ultra/Pro subscriptions ($0 API spend).
#
# Never spends paid Gemini or Claude API keys.
# Never overwrites uncommitted local edits.
# ============================================================
set -euo pipefail

REPO="/media/ibhar/data_20241/ai4you-dashboard"
LOG_DIR="$REPO/.cluster/local-runner"
LOG_FILE="$LOG_DIR/daily.log"
LOCK_FILE="$LOG_DIR/runner.lock"

mkdir -p "$LOG_DIR"
exec 9>"$LOCK_FILE"
if ! flock -n 9; then
  echo "$(date -Iseconds) [skip] another runner instance is already active" >> "$LOG_FILE"
  exit 0
fi

log() {
  echo "$(date -Iseconds) $*" | tee -a "$LOG_FILE"
}

cd "$REPO"

# Ensure Node 22+ is on PATH (nvm / system)
export PATH="$HOME/.local/bin:/usr/local/bin:/usr/bin:/bin:$PATH"
if [ -d "$HOME/.nvm/versions/node" ]; then
  LATEST_NODE="$(ls -1d "$HOME/.nvm/versions/node"/v* 2>/dev/null | sort -V | tail -n1 || true)"
  [ -n "$LATEST_NODE" ] && export PATH="$LATEST_NODE/bin:$PATH"
fi

# Never spend paid API keys in scheduled local runs
unset GEMINI_API_KEY ANTHROPIC_API_KEY
export ALLOW_PAID_API=0
export BRIEF_PROVIDER=chrome
export AI4YOU_CHROME_CDP="${AI4YOU_CHROME_CDP:-http://127.0.0.1:9223}"

# Do not interfere if a developer has uncommitted work or is on a feature branch
BRANCH="$(git rev-parse --abbrev-ref HEAD)"
if [ "$BRANCH" != "master" ]; then
  log "[skip] active branch is '$BRANCH' (not master)"
  exit 0
fi
if [ -n "$(git status --porcelain)" ]; then
  log "[skip] working tree is dirty; refusing to auto-commit"
  exit 0
fi

# Ensure shared hidden Chrome (:9223 on Xvfb :99) is online
if ! curl -sf --max-time 3 "$AI4YOU_CHROME_CDP/json/version" >/dev/null 2>&1; then
  log "[chrome] 9223 offline; starting kitabi-chrome-xvfb + kitabi-chrome-browser"
  systemctl --user start kitabi-chrome-xvfb.service kitabi-chrome-browser.service || true
  sleep 4
fi
if ! node scripts/check-stealth-chrome.mjs >> "$LOG_FILE" 2>&1; then
  log "[warn] stealth Chrome still unreachable; skipping AI steps (no paid fallback)"
  exit 0
fi

# Sync master cleanly before fetching
git pull --rebase --autostash origin master >> "$LOG_FILE" 2>&1 || true

log "[step 1/3] fetching headlines + multi-lab updates"
node scripts/fetch-daily.mjs >> "$LOG_FILE" 2>&1

log "[step 2/3] checking daily brief (free stealth Chrome Ultra)"
node scripts/write-brief.mjs --mode=chrome >> "$LOG_FILE" 2>&1 || log "[warn] write-brief exited non-zero"

if [ -f scripts/translate-updates.mjs ]; then
  log "[step 3/3] translating new updates to Arabic (free stealth Chrome Ultra)"
  node scripts/translate-updates.mjs --mode=chrome --max=12 >> "$LOG_FILE" 2>&1 || log "[warn] translate-updates exited non-zero"
fi

# Commit & push only if src/data/auto changed and production build succeeds
git add src/data/auto
if git diff --cached --quiet; then
  log "[done] no data changes to publish"
  exit 0
fi

if ! npm run build >> "$LOG_FILE" 2>&1; then
  log "[error] astro build failed; reverting staged brief changes and keeping log"
  git reset -q -- src/data/auto/briefs
  git clean -fdq src/data/auto/briefs
  git add src/data/auto
  if git diff --cached --quiet; then
    exit 1
  fi
fi

git commit -m "chore(auto): local ultra brief + bilingual updates" >> "$LOG_FILE" 2>&1

# Push using repo owner's existing gh token scoped ONLY to this push (never switches global gh auth)
PUSH_TOKEN="$(gh auth token --user trad-aissa 2>/dev/null || true)"
if [ -n "$PUSH_TOKEN" ]; then
  git -c "http.https://github.com/.extraheader=AUTHORIZATION: basic $(printf 'x-access-token:%s' "$PUSH_TOKEN" | base64 -w0)" pull --rebase origin master >> "$LOG_FILE" 2>&1
  git -c "http.https://github.com/.extraheader=AUTHORIZATION: basic $(printf 'x-access-token:%s' "$PUSH_TOKEN" | base64 -w0)" push origin master >> "$LOG_FILE" 2>&1
  log "[done] pushed to origin/master"
else
  git pull --rebase origin master >> "$LOG_FILE" 2>&1 && git push origin master >> "$LOG_FILE" 2>&1
  log "[done] pushed to origin/master via default credential helper"
fi
