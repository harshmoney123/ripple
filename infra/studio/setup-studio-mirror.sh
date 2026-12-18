#!/usr/bin/env bash
# Pair a Mac (the "Studio") with the cloud Ripple host: a launchd agent runs bin/ripple-sync two-way.
#
#   infra/studio/setup-studio-mirror.sh --session DIR --remote https://HOST [--token-stdin] [--install]
#
#   --session DIR    local session directory to mirror (created if missing)
#   --remote URL     the cloud host (https://, the RIPPLE_DOMAIN of infra/gcp)
#   --token-stdin    read the review token from stdin into the token file (0600); get it with
#                    `infra/gcp/provision.sh --apply token` or the Terraform `token_command` output
#   --token-file P   where the token lives (default ~/.config/ripple/sync.token)
#   --interval N     seconds between sync rounds (default 15)
#   --install        write ~/Library/LaunchAgents/com.ripple.sync.plist and (re)load it;
#                    without it the rendered plist is printed and nothing is changed
set -euo pipefail

HERE=$(cd "$(dirname "$0")" && pwd)
ROOT=$(cd "$HERE/../.." && pwd)
LABEL=com.ripple.sync
SESSION= REMOTE= TOKEN_STDIN=0 INSTALL=0 INTERVAL=15
TOKEN_FILE=$HOME/.config/ripple/sync.token

while [ $# -gt 0 ]; do
  case "$1" in
    --session) SESSION=$2; shift 2 ;;
    --remote) REMOTE=$2; shift 2 ;;
    --token-file) TOKEN_FILE=$2; shift 2 ;;
    --token-stdin) TOKEN_STDIN=1; shift ;;
    --interval) INTERVAL=$2; shift 2 ;;
    --install) INSTALL=1; shift ;;
    -h|--help) sed -n '2,14p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
    *) echo "unknown argument: $1" >&2; exit 2 ;;
  esac
done

die() { echo "setup-studio-mirror: $*" >&2; exit 2; }
[ -n "$SESSION" ] || die "--session is required"
[[ $REMOTE =~ ^https://[A-Za-z0-9.-]+(:[0-9]+)?/?$ ]] || die "--remote must be https://host"
[[ $INTERVAL =~ ^[0-9]+$ ]] && [ "$INTERVAL" -ge 5 ] || die "--interval must be >= 5"
BUN=$(command -v bun) || die "bun is not on PATH"

mkdir -p "$SESSION"
SESSION=$(cd "$SESSION" && pwd)
if [ "$TOKEN_STDIN" = 1 ]; then
  IFS= read -r tok || true
  [[ $tok =~ ^[0-9a-f]{32,64}$ ]] || die "token must be 32-64 lowercase hex characters"
  mkdir -p "$(dirname "$TOKEN_FILE")"
  (umask 077; printf '%s\n' "$tok" > "$TOKEN_FILE")
fi
[ -s "$TOKEN_FILE" ] || [ "$INSTALL" = 0 ] || die "no token at $TOKEN_FILE (use --token-stdin)"

LOGS=$HOME/Library/Logs
# XML-escape a value, then escape it again for the right-hand side of a sed s|||.
val() {
  local s=${1//&/&amp;}; s=${s//</&lt;}; s=${s//>/&gt;}
  s=${s//\\/\\\\}; s=${s//&/\\&}; printf '%s' "${s//|/\\|}"
}
# The example plist is the single template: swap its placeholders for this machine's values.
render() {
  sed -e "s|/path/to/ripple/bin/ripple-sync|$(val "$ROOT/bin/ripple-sync")|" \
      -e "s|/path/to/session|$(val "$SESSION")|" \
      -e "s|https://ripple.example.com|$(val "${REMOTE%/}")|" \
      -e "s|/path/to/ripple-sync.token|$(val "$TOKEN_FILE")|" \
      -e "s|<string>15</string>|<string>$INTERVAL</string>|" \
      -e "s|/path/to/bun/bin|$(val "$(dirname "$BUN")")|" \
      -e "s|/path/to/logs|$(val "$LOGS")|g" \
      "$HERE/$LABEL.plist.example"
}

if [ "$INSTALL" = 0 ]; then
  render
  echo "# dry run: add --install to write ~/Library/LaunchAgents/$LABEL.plist and load it" >&2
  exit 0
fi

# One round first, so a wrong token or host fails here instead of in a background log.
"$ROOT/bin/ripple-sync" --session "$SESSION" --remote "${REMOTE%/}" --token-file "$TOKEN_FILE" --once
PLIST=$HOME/Library/LaunchAgents/$LABEL.plist
mkdir -p "$(dirname "$PLIST")" "$LOGS"
render > "$PLIST.tmp" && mv "$PLIST.tmp" "$PLIST"
plutil -lint "$PLIST" >/dev/null
launchctl bootout "gui/$(id -u)/$LABEL" 2>/dev/null || true
launchctl bootstrap "gui/$(id -u)" "$PLIST"
echo "installed $PLIST; logs: $LOGS/ripple-sync.log"
