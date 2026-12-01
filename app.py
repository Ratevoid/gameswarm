# ModelScope Studio One-Click Launcher for GameSwarm (app.py)
# Launches the zero-dependency Node.js GameSwarm Harness Studio on PORT 7860.
import os
import subprocess
import sys

def main():
    port = os.environ.get("PORT", "7860")
    root = os.path.dirname(os.path.abspath(__file__))
    cmd = ["node", os.path.join(root, "src", "server.mjs"), str(port)]
    print(f"[GameSwarm Studio] Starting Model-Agnostic Game Dev Harness on port {port}...", flush=True)
    proc = subprocess.Popen(cmd, cwd=root)
    sys.exit(proc.wait())

if __name__ == "__main__":
    main()
