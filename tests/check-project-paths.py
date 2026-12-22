"""Rehearse URLs from clean sources in a disposable copy. No changes to the site."""

from pathlib import Path
import tempfile, subprocess, sys, shutil, os, hashlib

source = Path(__file__).resolve().parents[1]


def sha(file):
    return hashlib.sha256(file.read_bytes()).hexdigest()


def tree(path):
    return {f.relative_to(path): sha(f) for f in path.rglob("*") if f.is_file()}


with tempfile.TemporaryDirectory(dir=source.parent) as work:
    dest = Path(work) / "project"
    shutil.copytree(
        source,
        dest,
        ignore=shutil.ignore_patterns(
            "docs", "offline", "generated-files.json", ".git", ".openai", "__pycache__"
        ),
    )
    env = os.environ.copy()
    for url in ["https://author.github.io/course/guide", "https://example.org/", None]:
        if url:
            env["PAGES_BASE_URL"] = url
        else:
            env.pop("PAGES_BASE_URL", None)
        for cmd in [
            [sys.executable, "build.py"],
            [sys.executable, "tests/validate.py"],
            [sys.executable, "tests/seo_checks.py"],
            ["node", "tests/reader.cjs"],
        ]:
            subprocess.run(cmd, cwd=dest, env=env, check=True)
    assert tree(dest / "docs") == tree(source / "docs")
    # Earlier readers may still exist locally. Compare every fresh output with its counterpart.
    fresh = tree(dest / "offline")
    assert len(fresh) == 1
    assert all(sha(source / "offline" / name) == digest for name, digest in fresh.items())
    print("Subdirectory and custom-domain rehearsals passed. Clean rebuild is byte-identical.")
