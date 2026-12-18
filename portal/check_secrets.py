"""Scan tracked blobs without logging matched secrets. Run from repository root."""

import re
import subprocess
import sys

patterns = [
    rb"(?im)^\s*(?:export\s+)?(?:ROBLOX_FRIENDS_KEY|ROBLOX_OPEN_CLOUD_KEY|WEBHOOK_SECRET|BOT_TOKEN|SUPABASE_SERVICE_ROLE_KEY)\s*=\s*[A-Za-z0-9._|/-]{18,}\s*$",
    rb"-----BEGIN (?:OPENSSH |RSA |EC |ENCRYPTED )?PRIVATE KEY-----",
    rb"rediss?://[^\s:/]*:[^\s@]{6,}@",
    rb"(?:gh[pousr]_|github_pat_)[a-zA-Z0-9_]{30,}",
    rb"_\|WARNING:-DO-NOT-SHARE-THIS",
    rb"\.ROBLOSECURITY=[^\s\x22\x27]{30,}",
    rb"(?<![0-9])[0-9]{6,13}:[A-Za-z0-9_-]{35}(?![A-Za-z0-9_-])",
    rb"sb_secret_[a-zA-Z0-9_-]{20,}",
    rb"eyJ[\w-]{15,}\.eyJ[\w-]{30,}\.[\w-]{25,}",
    rb"postgres(?:ql)?://[^\s:/]+:[^\s@]{6,}@",
]


def check(data):
    return any(re.search(pattern, data) for pattern in patterns)


if __name__ == "__main__":
    failed = False
    for name in subprocess.check_output(["git", "ls-files", "-z"]).split(b"\0"):
        if not name:
            continue
        blob = subprocess.check_output([b"git", "show", b":" + name])
        if check(blob):
            print("Potential secret in", name.decode(errors="replace"))
            failed = True
    sys.exit(int(failed))
