"""Shared pipeline state for Blender (Python) steps.

Same file and schema as common/state.mjs: assets-src/.pipeline-state.json, version 1.
Every write is read-modify-write of one key followed by an atomic temp-file + os.replace,
so an interrupted run never leaves a half-written state file.

Import from a Blender script like this (no .pyc files are written into the tracked folder):

    import sys, os
    sys.dont_write_bytecode = True
    sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    from common import state
"""

import hashlib
import json
import os
import sys
import time
from datetime import datetime, timezone

sys.dont_write_bytecode = True

HERE = os.path.dirname(os.path.abspath(__file__))
PIPELINES_DIR = os.path.dirname(HERE)
ASSETS_SRC = os.path.dirname(PIPELINES_DIR)
REPO_ROOT = os.path.dirname(ASSETS_SRC)
STATE_PATH = os.path.join(ASSETS_SRC, ".pipeline-state.json")
RAW_DIR = os.path.join(ASSETS_SRC, "raw")
LOGS_DIR = os.path.join(ASSETS_SRC, "logs")
SPECS_DIR = os.path.join(PIPELINES_DIR, "specs")

STATE_VERSION = 1


def now_iso():
    now = datetime.now(timezone.utc)
    return now.strftime("%Y-%m-%dT%H:%M:%S.") + f"{now.microsecond // 1000:03d}Z"


def rel(path):
    return os.path.relpath(os.path.abspath(path), REPO_ROOT).replace(os.sep, "/")


def abspath(repo_relative):
    return os.path.normpath(os.path.join(REPO_ROOT, repo_relative))


def log(msg):
    print(f"[pipeline] {msg}", flush=True)


def load_state():
    if not os.path.exists(STATE_PATH):
        return {"version": STATE_VERSION, "updatedAt": None, "tools": {}, "steps": {}}
    with open(STATE_PATH, "r", encoding="utf-8") as fh:
        data = json.load(fh)
    if data.get("version") != STATE_VERSION:
        raise RuntimeError(f"State file version {data.get('version')} != {STATE_VERSION}: {STATE_PATH}")
    data.setdefault("steps", {})
    data.setdefault("tools", {})
    return data


def _write_atomic(path, text):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    tmp = f"{path}.{os.getpid()}.tmp"
    with open(tmp, "w", encoding="utf-8", newline="\n") as fh:
        fh.write(text)
    for attempt in range(6):
        try:
            os.replace(tmp, path)
            return
        except PermissionError:
            if attempt == 5:
                try:
                    os.remove(tmp)
                except OSError:
                    pass
                raise
            time.sleep(0.1 * (attempt + 1))


def update_state(fn):
    state = load_state()
    fn(state)
    state["updatedAt"] = now_iso()
    _write_atomic(STATE_PATH, json.dumps(state, indent=2) + "\n")
    return state


def get_entry(key):
    return load_state()["steps"].get(key)


def set_entry(key, patch):
    def _apply(s):
        entry = dict(s["steps"].get(key) or {})
        entry.update(patch)
        s["steps"][key] = entry
    return update_state(_apply)


def mark_running(key, inputs_hash):
    set_entry(key, {"status": "running", "inputsHash": inputs_hash, "startedAt": now_iso(),
                    "finishedAt": None, "error": None})


def mark_done(key, inputs_hash, outputs=None, manifests=None, info=None):
    set_entry(key, {"status": "done", "inputsHash": inputs_hash, "outputs": outputs or {},
                    "manifests": manifests or [], "info": info or {}, "finishedAt": now_iso(),
                    "error": None})


def mark_failed(key, error):
    set_entry(key, {"status": "failed", "error": str(error)[:2000], "finishedAt": now_iso()})


# ---------- hashing ----------

def sha256_file(path, chunk=1 << 20):
    h = hashlib.sha256()
    with open(path, "rb") as fh:
        while True:
            block = fh.read(chunk)
            if not block:
                break
            h.update(block)
    return h.hexdigest()


def sha256_text(text):
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def inputs_hash(files, params=None):
    """Same algorithm as state.mjs inputsHash(): sorted 'relpath=sha' lines + params JSON."""
    params = params or {}
    parts = []
    for f in sorted(files, key=lambda p: rel(p)):
        if not os.path.exists(f):
            parts.append(f"{rel(f)}=missing")
        else:
            parts.append(f"{rel(f)}={sha256_file(f)}")
    # Flat params with primitive values only, so this matches JSON.stringify in state.mjs.
    parts.append("params=" + json.dumps({k: params[k] for k in sorted(params)},
                                        separators=(",", ":"), ensure_ascii=False))
    return "sha256:" + sha256_text("\n".join(parts))


def describe_output(path):
    st = os.stat(path)
    return {"sha256": sha256_file(path), "size": st.st_size, "mtimeMs": round(st.st_mtime * 1000)}


def output_matches(repo_relative, desc):
    path = abspath(repo_relative)
    if not os.path.exists(path):
        return False
    st = os.stat(path)
    if st.st_size != desc.get("size"):
        return False
    if round(st.st_mtime * 1000) == desc.get("mtimeMs"):
        return True
    return sha256_file(path) == desc.get("sha256")


def manifest_fingerprint(manifest_repo_relative, root):
    path = abspath(manifest_repo_relative)
    if not os.path.exists(path):
        return None
    with open(path, "r", encoding="utf-8") as fh:
        files_list = json.load(fh).get("files", [])
    files = 0
    total = 0
    for rp in files_list:
        p = os.path.join(root, rp)
        if os.path.exists(p):
            files += 1
            total += os.path.getsize(p)
    return {"files": files, "bytes": total}


def entry_is_fresh(entry, expected_inputs_hash):
    if not entry or entry.get("status") != "done" or entry.get("inputsHash") != expected_inputs_hash:
        return False
    for p, desc in (entry.get("outputs") or {}).items():
        if not output_matches(p, desc):
            return False
    for m in entry.get("manifests") or []:
        fp = manifest_fingerprint(m["manifest"], m["root"])
        if not fp or fp["files"] != m["files"] or fp["bytes"] != m["bytes"]:
            return False
    return True


def script_args(argv=None):
    """Arguments after Blender's '--' separator, as a dict of --key value pairs."""
    argv = sys.argv if argv is None else argv
    rest = argv[argv.index("--") + 1:] if "--" in argv else []
    out = {}
    i = 0
    while i < len(rest):
        tok = rest[i]
        if tok.startswith("--"):
            key = tok[2:]
            if i + 1 < len(rest) and not rest[i + 1].startswith("--"):
                out[key] = rest[i + 1]
                i += 2
                continue
            out[key] = True
        i += 1
    return out


def read_json(path):
    with open(path, "r", encoding="utf-8") as fh:
        return json.load(fh)


def write_json(path, data):
    _write_atomic(path, json.dumps(data, indent=2) + "\n")
