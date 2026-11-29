"""Install lxml / python-docx on first use (29/11/2026, dev-20261129112753-wzsx: the assistant's run of talk-0801.py on
the forklift refresher form 08.01 failed until a manual pip install, the cloud container does not have them).
ensure() is called before the imports in tools that need them; a second failure prints one line and exits 2."""
import importlib, importlib.util, subprocess, sys

NEED = (('lxml', 'lxml'), ('docx', 'python-docx'))


def ensure(need=NEED):
    missing = [pkg for mod, pkg in need if importlib.util.find_spec(mod) is None]
    if not missing:
        return
    r = subprocess.run([sys.executable, '-m', 'pip', 'install', '--quiet'] + missing, capture_output=True, text=True)
    importlib.invalidate_caches()
    still = [pkg for mod, pkg in need if importlib.util.find_spec(mod) is None]
    if still:
        print('missing python packages: %s (pip install %s failed: %s)' % (', '.join(still), ' '.join(still), (r.stderr or '').strip()[-200:]), file=sys.stderr)
        sys.exit(2)
