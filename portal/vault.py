"""Offline-only backup. Run outside Render. No public export endpoint."""

from getpass import getpass
from io import BytesIO
from pathlib import Path
import os
import re
import subprocess
import sys
import zipfile

import httpx
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.scrypt import Scrypt

PROJECT = "umlrvqmaflwpjsunshoz"
MAGIC = b"CHRP01"
OBJECT = r"[0-9]+/[a-f0-9]{36}\.jpg"
MAX = 128 * 1024**2


def cipher(secret, salt):
    return AESGCM(
        Scrypt(salt=salt, length=32, n=2**16, r=8, p=1).derive(secret.encode())
    )


def seal(raw, secret):
    salt, nonce = os.urandom(16), os.urandom(12)
    return MAGIC + salt + nonce + cipher(secret, salt).encrypt(nonce, raw, MAGIC)


def unseal(blob, secret):
    if not blob.startswith(MAGIC):
        raise ValueError("format")
    return cipher(secret, blob[6:22]).decrypt(blob[22:34], blob[34:], MAGIC)


def validate(raw):
    with zipfile.ZipFile(BytesIO(raw)) as z:
        if z.testzip() or not z.read("eh.dump").startswith(b"PGDMP"):
            raise ValueError("dump")
        if not all(
            name in z.read("rpc.sql") for name in (b"eh_api", b"eh_roster_sample")
        ):
            raise ValueError("RPC")
        for path in z.namelist():
            if path not in ("eh.dump", "rpc.sql") and not re.fullmatch(
                "eh-evidence/" + OBJECT, path
            ):
                raise ValueError("path")
        return len(z.namelist()) - 2


def collect():
    host = os.environ["PGHOST"]
    if host != "db." + PROJECT + ".supabase.co" and not re.fullmatch(
        r"aws-[0-9]+-[a-z0-9-]+\.pooler\.supabase\.com", host
    ):
        raise ValueError("host")
    env = dict(
        os.environ,
        PGSSLMODE="verify-full",
        PGDATABASE="postgres",
        PGPORT="5432",
        PGUSER="postgres." + PROJECT if "pooler" in host else "postgres",
        PGPASSWORD=getpass("Пароль базы: "),
    )

    def run(*args):
        return subprocess.check_output(args, env=env)

    def query(stmt):
        return run("psql", "-XAtw", "-v", "ON_ERROR_STOP=1", "-c", stmt)

    data = BytesIO()
    with zipfile.ZipFile(data, "w") as z:
        z.writestr("eh.dump", run("pg_dump", "-w", "-Fc", "--schema=eh", "--no-owner"))
        rpc = query("""select pg_get_functiondef(oid)||';' from pg_proc where pronamespace='public'::regnamespace
        and proname in ('eh_api','eh_roster_sample')""")
        z.writestr(
            "rpc.sql",
            rpc
            + b"""
REVOKE ALL ON FUNCTION public.eh_api(bigint,text,jsonb),public.eh_roster_sample(jsonb) FROM public,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.eh_api(bigint,text,jsonb),public.eh_roster_sample(jsonb) TO service_role;
""",
        )
        names = (
            query(
                "select name from storage.objects where bucket_id='eh-evidence' order by name"
            )
            .decode()
            .splitlines()
        )
        key = getpass("Серверный ключ Storage: ")
        headers = {"apikey": key}
        if key.startswith("eyJ"):
            headers["Authorization"] = "Bearer " + key
        with httpx.Client(timeout=40, trust_env=False, headers=headers) as client:
            for name in names:
                if not re.fullmatch(OBJECT, name):
                    raise ValueError("unexpected evidence name")
                url = f"https://{PROJECT}.supabase.co/storage/v1/object/authenticated/eh-evidence/{name}"
                image = client.get(url).raise_for_status().content
                if not image.startswith(b"\xff\xd8") or data.tell() + len(image) > MAX:
                    raise ValueError("size or format")
                z.writestr("eh-evidence/" + name, image)
    if len(data.getvalue()) > MAX:
        raise ValueError("archive size limit")
    return data.getvalue()


def main():
    mode, filename = sys.argv[1:]
    path = Path(filename).resolve()
    if Path(__file__).parent.resolve() in path.parents or path.suffix != ".chrp":
        raise ValueError("choose a .chrp path outside portal")
    secret = getpass("Пароль архива: ")
    if mode == "save":
        if len(secret) < 16 or getpass("Повторите пароль: ") != secret:
            raise ValueError("password")
        blob = seal(collect(), secret)
        count = validate(unseal(blob, secret))
        with path.open("xb") as f:
            f.write(blob)
        validate(unseal(path.read_bytes(), secret))
    elif mode in ("verify", "unpack"):
        raw = unseal(path.read_bytes(), secret)
        count = validate(raw)
        if mode == "unpack":
            target = path.with_suffix(".recovery")
            target.mkdir(mode=0o700)
            with zipfile.ZipFile(BytesIO(raw)) as z:
                z.extractall(target)
    else:
        raise ValueError("command")
    print("Архив проверен. Файлов доказательств:", count)


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        sys.exit(
            "Операция не завершена. Проверьте BACKUP.md и параметры. "
            + type(exc).__name__
        )
