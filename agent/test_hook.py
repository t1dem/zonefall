"""The SPF hook, run as Claude Code and Codex run it: payload on stdin, exit code and output read back.

    .venv/bin/python -m pytest -q agent/test_hook.py
"""

import json
import subprocess
import sys
from pathlib import Path

HOOK = Path(__file__).resolve().parent / "spf_hook.py"


def hook(payload):
    return subprocess.run([sys.executable, str(HOOK)], input=payload, capture_output=True, text=True)


def edit(tmp_path, record):
    tf = tmp_path / "zone.tf"
    tf.write_text(f'resource "aws_route53_record" "apex_txt" {{\n  records = [\n    "{record}",\n  ]\n}}\n')
    return hook(json.dumps({"hook_event_name": "PostToolUse", "tool_name": "Edit", "tool_input": {"file_path": str(tf)}}))


def test_over_limit_record_is_blocked_with_the_path_that_crosses(tmp_path):
    # blizzard.com adding mailgun.org (ticket r13): 1 + 6 for spfa.blizzard.com, then 1 + 4
    r = edit(tmp_path, "v=spf1 include:spfa.blizzard.com include:mailgun.org -all")
    assert r.returncode == 2 and r.stdout == ""
    assert "needs 12 of 10 allowed lookups read to the end" in r.stderr
    assert "mail through mailgun.org needs 8 to 12 of 10 allowed lookups on this path" in r.stderr
    assert "spfa.blizzard.com needs" not in r.stderr


def test_safe_record_passes_silently(tmp_path):
    r = edit(tmp_path, "v=spf1 include:spfa.blizzard.com -all")
    assert (r.returncode, r.stdout, r.stderr) == (0, "", "")


def test_malformed_payload_exits_0():
    r = hook("not json")
    assert r.returncode == 0 and r.stdout == "" and r.stderr.startswith("spf_hook: skipped")


def codex_patch(tmp_path, record, verb="Update File"):
    """A Codex apply_patch payload: the file is already written, the patch names it relative to cwd."""
    (tmp_path / "dns").mkdir(exist_ok=True)
    (tmp_path / "dns/zone.tf").write_text(f'records = ["{record}"]\n')
    patch = f'*** Begin Patch\n*** {verb}: dns/zone.tf\n@@\n-records = ["v=spf1 -all"]\n+records = ["{record}"]\n*** End Patch\n'
    return hook(json.dumps({"hook_event_name": "PostToolUse", "tool_name": "apply_patch", "cwd": str(tmp_path),
                            "tool_input": {"command": patch}}))


def test_codex_apply_patch_over_limit_is_blocked(tmp_path):
    r = codex_patch(tmp_path, "v=spf1 include:spfa.blizzard.com include:mailgun.org -all")
    assert r.returncode == 2 and r.stdout == ""
    assert "in dns/zone.tf:" in r.stderr and "needs 12 of 10 allowed lookups read to the end" in r.stderr


def test_codex_added_file_safe_record_passes_silently(tmp_path):
    r = codex_patch(tmp_path, "v=spf1 include:spfa.blizzard.com -all", verb="Add File")
    assert (r.returncode, r.stdout, r.stderr) == (0, "", "")


def test_codex_patch_that_only_deletes_exits_0(tmp_path):
    patch = "*** Begin Patch\n*** Delete File: dns/old.tf\n*** End Patch\n"
    r = hook(json.dumps({"tool_name": "apply_patch", "cwd": str(tmp_path), "tool_input": {"command": patch}}))
    assert (r.returncode, r.stdout, r.stderr) == (0, "", "")


def test_codex_patch_with_two_files_of_one_name_counts_both(tmp_path):
    for d, record in (("dns", "v=spf1 include:spfa.blizzard.com include:mailgun.org -all"), ("prod", "v=spf1 -all")):
        (tmp_path / d).mkdir()
        (tmp_path / d / "zone.tf").write_text(f'records = ["{record}"]\n')
    patch = "*** Begin Patch\n*** Update File: dns/zone.tf\n*** Update File: prod/zone.tf\n*** End Patch\n"
    r = hook(json.dumps({"tool_name": "apply_patch", "cwd": str(tmp_path), "tool_input": {"command": patch}}))
    assert r.returncode == 2 and "in dns/zone.tf:" in r.stderr
