"""Build and stage desktop releases. Never publish or edit a live browser profile."""
import argparse
from datetime import datetime, timezone
import fcntl
from hashlib import sha256
import json
import os
from pathlib import Path
import shutil
import subprocess
from tempfile import TemporaryDirectory

from firefox_install import install
from release_packages import (CHROMIUM_ID, FIREFOX_ID, read_archive, require,
                              unique_keys, verify_builds, version_key)

ROOT = Path(__file__).resolve().parents[1]
WEB = ROOT.parent / "xfit-web_app"
EXT = ROOT / "apps/extension"
PRIVATE = ROOT / "build/releases"


def run(*args, cwd=ROOT, env=None):
    print("+", *args, flush=True)
    subprocess.run(args, cwd=cwd, env=env, check=True)


def write_json(path, data):
    path.write_text(json.dumps(data, indent=2) + "\n", encoding="utf8")


def stats(path):
    return {"sizeBytes": path.stat().st_size, "sha256": sha256(path.read_bytes()).hexdigest()}


def metadata(downloads, version, date):
    folder = downloads / ("v" + version)
    chromium = folder / f"xfit-{version}-chrome-unpacked.zip"
    firefox = folder / f"xfit-{version}-firefox.xpi"

    def download(path):
        return {"available": True, "path": "/downloads/" + path.relative_to(downloads).as_posix(),
                **stats(path)}

    return {
        "version": version, "releasedAt": date,
        "chromium": {
            "extensionId": CHROMIUM_ID, "format": "unpacked-zip",
            "browsers": ["Chrome", "Edge", "Brave"],
            "tested": ["Chrome", "Brave"], "unverified": ["Opera", "Vivaldi"],
            **download(chromium),
        },
        "firefox": {
            "extensionId": FIREFOX_ID, "format": "signed-xpi",
            "browsers": ["Firefox"], "minimumVersion": "147.0",
            **(download(firefox) if firefox.exists() else
               {"available": False, "path": None, "sizeBytes": None, "sha256": None}),
        },
    }


def check_catalog(directory, *, built_site=False):
    catalog = directory / "releases.json"
    if not directory.exists() or not any(directory.iterdir()):
        return []
    data = json.loads(catalog.read_bytes(), object_pairs_hook=unique_keys)
    releases = data["releases"]
    versions = [r["version"] for r in releases]
    require(versions and versions == sorted(set(versions), key=version_key, reverse=True)
            and data["latest"] == versions[0] and data["schemaVersion"] == 1,
            "Invalid release index")
    expected = {catalog}
    if built_site:
        expected.add(directory / "index.html")
    for release in releases:
        version = release["version"]
        date = release["releasedAt"]
        require(datetime.fromisoformat(date.replace("Z", "+00:00")).tzinfo is not None,
                "Invalid release date")
        require(release == metadata(directory, version, date), f"Metadata mismatch for {version}")
        expected.add(directory / ("v" + version))
        for target in ("chromium", "firefox"):
            if release[target]["available"]:
                expected.add(directory.parent / release[target]["path"].lstrip("/"))
    require(set(directory.rglob("*")) == expected, "Unindexed file in downloads")
    return releases


def stage_release(downloads, out, version, signed=None):
    releases = check_catalog(downloads)
    old = next((r for r in releases if r["version"] == version), None)
    folder = downloads / ("v" + version)
    folder.mkdir(parents=True, exist_ok=True)
    chromium = out / f"xfit-{version}-chrome-unpacked.zip"
    if old:
        require(stats(chromium) == stats(folder / chromium.name),
                "Chromium release already exists with different bytes. Bump the extension version.")
    else:
        shutil.copyfile(chromium, folder / chromium.name)
    if signed:
        destination = folder / f"xfit-{version}-firefox.xpi"
        if destination.exists():
            require(stats(destination) == stats(signed), "Refusing to replace an existing XPI")
        else:
            shutil.copyfile(signed, destination)
    date = old["releasedAt"] if old else datetime.now(timezone.utc).isoformat(timespec="seconds")
    current = metadata(downloads, version, date)
    releases = [current] + [r for r in releases if r["version"] != version]
    releases.sort(key=lambda r: version_key(r["version"]), reverse=True)
    write_json(downloads / "releases.json",
               {"schemaVersion": 1, "latest": releases[0]["version"], "releases": releases})
    check_catalog(downloads)
    return current


def verify_site(stage):
    dist = stage / "dist"
    for page in ("index", "404", "privacy/index", "support/index", "help/index",
                 "changelog/index", "about/index", "terms/index"):
        require("Xfit" in (dist / (page + ".html")).read_text(), "Missing website page " + page)
    for asset in ("_headers", "robots.txt", "sitemap.xml", "favicon.svg", "share.png"):
        require((dist / asset).stat().st_size, "Missing website asset " + asset)
    require((dist / "downloads/releases.json").read_bytes() ==
            (stage / "public/downloads/releases.json").read_bytes(), "Website release index mismatch")
    check_catalog(dist / "downloads", built_site=True)
    for path in dist.rglob("*"):
        require(not path.is_symlink(), "Symlink in site output")
        if path.suffix.lower() in (".zip", ".xpi"):
            require(path.is_relative_to(dist / "downloads"), "Unlisted archive in site output")


def commit(changes):
    # All builds, installer checks and website validation finish before this point.
    # Keep the old directories beside their replacements until every rename succeeds.
    undo = []
    try:
        for source, dest in changes:
            backup = source.with_name(source.name + ".previous")
            if dest.exists():
                dest.rename(backup)
                undo.append((backup, dest))
            source.rename(dest)
            undo.append((dest, source))
    except BaseException:
        for source, dest in reversed(undo):
            source.rename(dest)
        raise


def prepare_site(stage):
    for name in ("package.json", "astro.config.mjs", "tsconfig.json"):
        shutil.copyfile(WEB / name, stage / name)
    for name in ("src", "public"):
        source = WEB / name
        require(not source.is_symlink() and not any(p.is_symlink() for p in source.rglob("*")),
                "Unexpected website symlink")
        shutil.copytree(source, stage / name)
    (stage / "node_modules").symlink_to(WEB / "node_modules", target_is_directory=True)


def release(options, work, site):
    version = json.loads((EXT / "package.json").read_text())["version"]
    version_key(version)
    print("Xfit", version, "(dry run)" if options.dry_run else "", flush=True)
    out = work / "output"
    env = {**os.environ, "XFIT_RELEASE_OUTPUT": str(out)}
    run("pnpm", "typecheck")
    run("pnpm", "test")
    run("python3", "-B", "tests/release_checks.py")
    # WXT regenerates a tsconfig whose exclude list embeds the output path.
    tsconfig = EXT / ".wxt/tsconfig.json"
    default_config = tsconfig.read_bytes()
    try:
        run("pnpm", "build", env=env)
        run("pnpm", "--filter", "extension", "package:desktop", env=env)
    finally:
        tsconfig.write_bytes(default_config)
    verify_builds(out, version)
    firefox = out / f"xfit-{version}-firefox.zip"
    unsigned = read_archive(firefox, version, "firefox")
    signing = work / "signing"
    signing.mkdir()
    shutil.copyfile(firefox, signing / firefox.name)
    write_json(signing / "signing.json", {"version": version, "filename": firefox.name, **stats(firefox)})
    private = PRIVATE / ("v" + version)
    if private.exists():
        for file in signing.iterdir():
            require((private / file.name).read_bytes() == file.read_bytes(),
                    "Signing package changed. Bump the extension version.")

    prepare_site(site)
    public = site / "public/downloads"
    signed = None
    if options.firefox_xpi:
        signed = work / "signed.xpi"
        shutil.copyfile(options.firefox_xpi, signed)
        require(read_archive(signed, version, "firefox", signed=True) == unsigned,
                "Signed XPI payload differs from this Firefox build")
        install(signed, FIREFOX_ID, signed=True)
    else:
        install(firefox, FIREFOX_ID, signed=False)
    current = stage_release(public, out, version, signed)
    install_dir = work / "install"
    for name, content in read_archive(site / "public" / current["chromium"]["path"].lstrip("/"),
                                      version, "chromium").items():
        path = install_dir / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(content)
    run("node", "tests/release-install.mjs", str(install_dir), CHROMIUM_ID, version)
    run("node", "tests/browser.mjs", env={**os.environ, "TEST_BUILD": "production",
                                          "XFIT_TEST_INSTALL": str(install_dir)})
    run(str(site / "node_modules/.bin/astro"), "build", cwd=site)
    verify_site(site)
    if not options.dry_run:
        changes = []
        if not private.exists():
            PRIVATE.mkdir(parents=True, exist_ok=True)
            changes.append((signing, private))
        changes.extend([(public, WEB / "public/downloads"), (site / "dist", WEB / "dist")])
        commit(changes)
    print(json.dumps({"release": current, "privateSigningZip": {**stats(firefox),
                      "path": str(private / firefox.name)}}, indent=2))
    print("Dry run verified. No release written." if options.dry_run else "Local release verified.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--dry-run", action="store_true")
    parser.add_argument("--firefox-xpi", type=Path, help="Mozilla-signed XPI for this exact version")
    args = parser.parse_args()
    # A directory lock leaves no stale lock file when the process exits.
    fd = os.open(ROOT, os.O_RDONLY)
    try:
        fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
        with TemporaryDirectory(prefix=".xfit-", dir=ROOT) as tmp, \
             TemporaryDirectory(prefix=".xfit-", dir=WEB) as web:
            release(args, Path(tmp), Path(web))
    finally:
        os.close(fd)
