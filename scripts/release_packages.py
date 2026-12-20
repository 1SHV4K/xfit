"""Validate the desktop installation payloads before they can enter downloads."""
from base64 import b64decode
from hashlib import sha256
import json
import re
import stat
from zipfile import ZipFile

CHROMIUM_ID = "nfhohjbdceapojmfjncmohimdpnelcnc"
FIREFOX_ID = "{c8b2c507-a6e2-4e80-9738-9ae4fe45a3b7}"
ICONS = {str(n): f"icons/icon-{n}.png" for n in (16, 32, 48, 128)}
SIGNATURES = {"META-INF/" + name for name in (
    "manifest.mf", "mozilla.sf", "mozilla.rsa", "cose.manifest", "cose.sig"
)}
FORBIDDEN = re.compile(
    rb"-----BEGIN [^-]*PRIVATE KEY-----|sourceMappingURL\s*=|apps\.googleusercontent\.com|"
    rb"drive\.appdata|\b(?:ya29\.|AIza|gh[pousr]_|github_pat_|AKIA)[\w.-]{15,}|"
    rb"\bBearer\s+[\w.-]{16,}|\b(?:client_?secret|access_?token|refresh_?token|api_?key|"
    rb"recovery_?key|private_?key|password)[\"']?\s*[:=]\s*[\"'][^\"']{6,}|"
    rb"localhost:\d{2,}|127\.0\.0\.1:\d{2,}|/tests/fixtures/", re.I,
)


def require(ok, reason):
    if not ok:
        raise ValueError(reason)


def version_key(version):
    require(isinstance(version, str) and re.fullmatch(r"(?:0|[1-9]\d{0,4})(?:\.(?:0|[1-9]\d{0,4})){2}", version),
            "Expected a numeric major.minor.patch extension version")
    key = tuple(map(int, version.split(".")))
    require(any(key) and max(key) <= 65535, "Version out of range")
    return key


def unique_keys(pairs):
    fields = dict(pairs)
    require(len(fields) == len(pairs), "Duplicate JSON field")
    return fields


def validate_manifest(m, version, target):
    require(m["name"] == "Xfit — Bookmark Manager for X" and m["version"] == version
            and m["manifest_version"] == 3, "Incorrect product, version or manifest")
    require(m["permissions"] == ["storage"] and m["content_scripts"] == [
        {"matches": ["https://x.com/*"], "js": ["content-scripts/content.js"]}
    ], "Unexpected permission or injection scope")
    require(m["icons"] == ICONS and m["action"] == {
        "default_icon": ICONS, "default_title": m["name"], "default_popup": "popup.html"
    }, "Broken toolbar entry")
    fields = set("name description manifest_version version permissions action icons background content_scripts".split())
    if target == "firefox":
        fields.add("browser_specific_settings")
        require(m["background"] == {"scripts": ["background.js"]} and
                m["browser_specific_settings"] == {"gecko": {
                    "id": FIREFOX_ID, "strict_min_version": "147.0",
                    "data_collection_permissions": {
                        "required": ["none"], "optional": ["websiteContent", "browsingActivity"]
                    }
                }}, "Firefox background, ID or permission mismatch")
    else:
        require(m["background"] == {"service_worker": "background.js"}, "Invalid worker")
        if target == "chromium":
            fields.add("key")
            digest = sha256(b64decode(m["key"], validate=True)).hexdigest()
            identity = "".join(chr(97 + int(c, 16)) for c in digest[:32])
            require(identity == CHROMIUM_ID, "Unexpected Chromium ID")
    require(set(m) == fields, "Unexpected manifest fields")


def validate_payload(files, version, target):
    validate_manifest(json.loads(files["manifest.json"], object_pairs_hook=unique_keys), version, target)
    expected = {"manifest.json", "popup.html", "library.html", "background.js",
                "content-scripts/content.js", *ICONS.values()}
    for page in ("popup", "library"):
        refs = re.findall(r'(?:href|src)="([^"]+)"', files[page + ".html"].decode())
        patterns = [f"chunks/{page}", "chunks/browser"]
        if page == "popup":
            patterns.append("assets/popup")
        for prefix in patterns:
            suffix = "css" if prefix.startswith("assets") else "js"
            matches = [ref[1:] for ref in refs if re.fullmatch(
                rf"/{prefix}-[a-zA-Z0-9_-]+\.{suffix}", ref)]
            require(len(matches) == 1, f"Invalid {prefix} reference")
            expected.update(matches)
        require(all(ref.startswith("/") and ref[1:] in expected for ref in refs), "Invalid HTML asset")
    require(set(files) == expected, "Missing or unexpected package files: " + str(set(files) ^ expected))
    for n, name in ICONS.items():
        data = files[name]
        require(data.startswith(b"\x89PNG\r\n\x1a\n") and data[16:24] == int(n).to_bytes(4, "big") * 2,
                f"Wrong icon dimensions for {name}")
    for name, data in files.items():
        require(data and not FORBIDDEN.search(data), f"Empty, sensitive or development content in {name}")


def read_archive(path, version, target, *, signed=False):
    require(not path.is_symlink() and path.stat().st_size < 16_000_000, "Invalid archive")
    files = {}
    with path.open("rb") as raw:
        raw.seek(-22, 2)
        require(raw.read(4) == b"PK\x05\x06", "Truncated ZIP or trailing data")
    with ZipFile(path) as archive:
        entries = archive.infolist()
        require(len(entries) < 40 and sum(e.file_size for e in entries) < 32_000_000,
                "Unexpected archive size")
        require(not archive.comment and min(e.header_offset for e in entries) == 0, "Unexpected ZIP metadata")
        for entry in entries:
            name = entry.filename
            require(name == entry.orig_filename and name not in files and not entry.comment
                    and not stat.S_ISLNK(entry.external_attr >> 16) and not entry.flag_bits & 1,
                    "Unsafe or duplicate ZIP entry")
            files[name] = archive.read(entry)
    if signed:
        signatures = SIGNATURES.intersection(files)
        require("META-INF/manifest.mf" in signatures and "META-INF/mozilla.rsa" in signatures,
                "Missing Mozilla signature material")
        for name in signatures:
            require(bool(files.pop(name)), "Empty signature material")
    validate_payload(files, version, target)
    return files


def read_build(directory):
    files = {}
    for path in directory.rglob("*"):
        require(not path.is_symlink(), "Symlink in build")
        if path.is_file():
            files[path.relative_to(directory).as_posix()] = path.read_bytes()
    return files


def verify_builds(out, version):
    development = read_build(out / "chrome-mv3")
    validate_payload(development, version, "development")
    for target, folder, suffix in [
        ("chromium", "chrome-mv3-unpacked", "chrome-unpacked"),
        ("firefox", "firefox-mv3", "firefox"),
    ]:
        files = read_archive(out / f"xfit-{version}-{suffix}.zip", version, target)
        require(files == read_build(out / folder), f"{target} ZIP differs from production output")
