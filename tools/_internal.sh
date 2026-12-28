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
# internal_path <rel> [root]: the path of one document. 25/12/2026: a relative name only; ".." or an absolute path is refused (exit 2).
internal_path() {
  local rel="${1:-}"
  case "/${rel//\\//}/" in *"/../"*) echo "internal_path: a relative path inside the documents' folder is needed, got '$rel'" >&2; return 2;; esac
  case "$rel" in ""|/*|\\*|[A-Za-z]:*) echo "internal_path: a relative path inside the documents' folder is needed, got '$rel'" >&2; return 2;; esac
  local d; if [ $# -ge 2 ]; then d="$(internal_dir "$2")"; else d="$(internal_dir)"; fi
  printf '%s/%s\n' "$d" "$rel"
}
