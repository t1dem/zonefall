import hashlib
import json
import shutil
import subprocess
import sys


def test_mcp_survives_bad_input_and_leaves_the_store_unchanged(tmp_path):
    store = tmp_path / "zonefall.rl"
    shutil.copy("store/zonefall.rl", store)
    before = hashlib.sha256(store.read_bytes()).hexdigest()
    call = lambda id_, tool, **args: json.dumps(
        {"jsonrpc": "2.0", "id": id_, "method": "tools/call", "params": {"name": tool, "arguments": args}})
    lines = [
        "", "not json", "[]",
        call(1, "nope"),
        call(2, "whatif", change="minus_one", record="sendgrid.net"),
        call(3, "query", query="paths", seed="github.com", name="ab.sendgrid.net"),
        call(4, "whatif", change="plus_one", record="sendgrid.net"),
    ]
    out = subprocess.run([sys.executable, "agent/zonefall_mcp.py", str(store)], input="\n".join(lines) + "\n",
                         capture_output=True, text=True, check=True).stdout
    replies = [json.loads(line) for line in out.splitlines()]
    assert [r["error"]["code"] for r in replies[:2]] == [-32700, -32600]
    results = {r["id"]: r["result"] for r in replies[2:]}
    assert results[1]["isError"] and results[2]["isError"]
    assert json.loads(results[3]["content"][0]["text"]) == [{"path": ["github.com", "sendgrid.net", "ab.sendgrid.net"]}]
    whatif = json.loads(results[4]["content"][0]["text"])
    assert whatif["count"] == 34 and whatif["store_unchanged"]
    assert hashlib.sha256(store.read_bytes()).hexdigest() == before
