# Source this file: internal_dir prints where the internal documents live (STATUS.md, DECISIONS.md, project-files/...).
# 16/12/2026, private-repo-plan.md step 4, phase A: the helper only, no caller uses it yet.
# Order: INTERNAL_DIR, then <repo>/.internal, then the repo root. Same rule as tools/_internal.py.
internal_dir() {
  local root; root="${1:-$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)}"
  local d="${INTERNAL_DIR:-}"; d="${d#"${d%%[![:space:]]*}"}"; d="${d%"${d##*[![:space:]]}"}"
  if [ -n "$d" ]; then
    case "$d" in /*) printf '%s\n' "$d";; *) printf '%s\n' "$root/$d";; esac
  elif [ -d "$root/.internal" ]; then printf '%s\n' "$root/.internal"
  else printf '%s\n' "$root"; fi
}
