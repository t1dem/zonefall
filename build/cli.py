"""Run a named query through the relate CLI, the same way a judge would from the shell."""

import json
import subprocess
from pathlib import Path

STORE = "store/zonefall.rl"


def statement(name):
    return Path(f"queries/{name}.cypher").read_text()


def rows(query, **params):
    return run(statement(query), **params)


def run(text, **params):
    args = ["relate", "--database", STORE, "--read-only", "--mode", "envelope", "--max-rows", "0"]
    for key, value in params.items():
        # JSON-encode every value: a bare 1password.com starts like a number and the CLI rejects it.
        args += ["--param", f"{key}={json.dumps(value)}"]
    out = subprocess.run([*args, text], check=True, capture_output=True, text=True).stdout
    return json.loads(out)["rows"]
