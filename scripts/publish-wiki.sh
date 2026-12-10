#!/usr/bin/env bash
#
# Publish docs/wiki to the GitHub wiki of this repository.
#
# GitHub wikis live in a separate repository (<owner>/<repo>.wiki.git) and must be
# initialised once from the web UI ("Wiki -> Create the first page") before the
# remote exists. After that, this script is the whole workflow.
#
#   ./scripts/publish-wiki.sh          # dry run, prints what would change
#   ./scripts/publish-wiki.sh --push   # commit and push
#
set -euo pipefail

SRC_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)/docs/wiki"
REMOTE_URL="$(git -C "$SRC_DIR/../.." config --get remote.origin.url)"
PUSH=0
[ "${1:-}" = "--push" ] && PUSH=1

# https://github.com/owner/repo(.git)  ->  owner/repo
SLUG="$(printf '%s' "$REMOTE_URL" | sed -E 's#^.*github\.com[:/]##; s#\.git$##')"
# A private repository's wiki needs credentials: export GITHUB_TOKEN to authenticate.
if [ -n "${GITHUB_TOKEN:-}" ]; then
  WIKI_URL="https://x-access-token:${GITHUB_TOKEN}@github.com/${SLUG}.wiki.git"
else
  WIKI_URL="https://github.com/${SLUG}.wiki.git"
fi
export GIT_TERMINAL_PROMPT=0

WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

echo "wiki:   https://github.com/${SLUG}.wiki.git"
echo "source: $SRC_DIR"

if git clone --quiet "$WIKI_URL" "$WORK/wiki" 2>/dev/null; then
  echo "cloned existing wiki"
else
  echo "wiki repository not found — initialise it once from the web UI, then re-run." >&2
  exit 1
fi

# Pages are the file names themselves; links use page names without the suffix.
for f in "$SRC_DIR"/*.md; do
  name="$(basename "$f")"
  [ "$name" = "README.md" ] && continue
  # 1. Page links lose the .md suffix (wiki routing).
  # 2. Repo-relative links become absolute, because wiki pages live in a different repo.
  sed -E \
    -e 's|\]\(([A-Za-z0-9_-]+)\.md(#[^)]*)?\)|](\1\2)|g' \
    -e "s|\]\(\.\./\.\./|](https://github.com/${SLUG}/blob/main/|g" \
    "$f" > "$WORK/wiki/$name"
done

cd "$WORK/wiki"
if [ -z "$(git status --porcelain)" ]; then
  echo "already up to date"
  exit 0
fi

git status --short
git add -A
git -c user.name="$(git config --get user.name || echo kova)" \
    -c user.email="$(git config --get user.email || echo kova@localhost)" \
    commit --quiet -m "docs: sync wiki from docs/wiki"

if [ "$PUSH" -eq 1 ]; then
  git push --quiet origin HEAD
  echo "pushed"
else
  echo "dry run — re-run with --push to publish"
fi
