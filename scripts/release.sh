#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

version=$(node -p 'require("./extension/manifest.json").version')
[[ $version =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || { echo "Invalid version: $version" >&2; exit 1; }
tag="v$version"
archive="chatgpt-quota-guard-$tag.zip"
notes="releases/$tag.md"
repo=AghDoo/chatgpt-quota-guard
mode=${1:-package}

files=(guard.js i18n.js notice.js manifest.json popup.html popup.js _locales/{en,zh_TW,zh_CN}/messages.json)
case "$mode" in
  package) ;;
  draft)
    [[ -s $notes ]] || { echo "Missing $notes" >&2; exit 1; }
    commit=$(git rev-parse HEAD)
    git diff --quiet HEAD -- || { echo "Commit tracked changes first." >&2; exit 1; }
    git ls-files --error-unmatch "$notes" LICENSE README.md "${files[@]/#/extension/}" >/dev/null
    ;;
  *) echo "Usage: $0 [package|draft]" >&2; exit 2 ;;
esac

# Build a new ZIP each time so stale entries cannot survive a rebuild.
tmp=$(mktemp -d)
trap 'rm -rf -- "$tmp"' EXIT
zip -qX "$tmp/$archive" LICENSE README.md
(cd extension && zip -qX "$tmp/$archive" "${files[@]}")
unzip -tq "$tmp/$archive"
mv "$tmp/$archive" "$archive"
echo "$archive"

if [[ $mode == draft ]]; then
  unzip -q "$archive" -d "$tmp/extension"
  QUOTA_GUARD_EXTENSION_DIR="$tmp/extension" npm test
  git diff --quiet "$commit" -- || { echo "Files changed during packaging." >&2; exit 1; }
  gh release create "$tag" "$archive" --repo "$repo" --draft --target "$commit" \
    --title "$tag — ChatGPT Quota Guard" --notes-file "$notes"
fi
