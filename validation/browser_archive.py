"""Keep pinned browser archives durable; use disposable caches only as a front."""

import argparse
import hashlib
import json
import os
import platform
import re
import subprocess
import tempfile
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import HTTPRedirectHandler, Request, build_opener

ROOT = Path(__file__).resolve().parents[1]
REPOSITORY = "BlinkyStitt/musical-lights-rs"
LOCK = Path("validation/browser-archive.json")
ARCHIVE = "gpu-browser-binaries.tar.gz"
INDEX = "gpu-browser-index.json"
PARTS = tuple(f"gpu-browser-part-{i:02}" for i in range(4))
IMAGE = re.compile(
    r"mcr\.microsoft\.com/playwright:v(\d+\.\d+\.\d+)-noble@sha256:([a-f0-9]{64})"
)
SHA = re.compile(r"[a-f0-9]{64}")
MAX_ASSET = 2 * 1024**3  # GitHub release asset limit.


def encode(data):
    return (json.dumps(data, sort_keys=True, indent=2) + "\n").encode()


def digest(path):
    with Path(path).open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def file_record(path, name):
    return {"name": name, "size": Path(path).stat().st_size, "sha256": digest(path)}


def validate(data):
    if not isinstance(data, dict) or set(data) != {
        "format",
        "platform",
        "image",
        "archive",
        "parts",
    }:
        raise ValueError("Unexpected browser archive manifest fields")
    if (
        type(data.get("format")) is not int
        or data["format"] != 1
        or data.get("platform") != "linux-x64"
    ):
        raise ValueError("Unsupported browser archive format or platform")
    if not isinstance(data.get("image"), str) or not IMAGE.fullmatch(data["image"]):
        raise ValueError("Browser image must use the pinned Noble manifest digest")
    archive, parts = data.get("archive", {}), data.get("parts", [])
    if (
        not isinstance(archive, dict)
        or not isinstance(parts, list)
        or any(not isinstance(p, dict) for p in parts)
    ):
        raise ValueError("Invalid browser archive records")
    if archive.get("name") != ARCHIVE or [p.get("name") for p in parts] != list(PARTS):
        raise ValueError("Browser archive has missing or unexpected parts")
    for record in [archive, *parts]:
        if set(record) != {"name", "size", "sha256"}:
            raise ValueError("Unexpected browser archive record fields")
        if not isinstance(record.get("sha256"), str) or not SHA.fullmatch(
            record["sha256"]
        ):
            raise ValueError("Browser archive requires exact SHA256 digests")
        if type(record.get("size")) is not int or not 0 < record["size"] < MAX_ASSET:
            raise ValueError("Invalid browser archive size")
    if sum(p["size"] for p in parts) != archive["size"]:
        raise ValueError("Browser archive part sizes do not cover the whole file")
    return data


def load(root=ROOT):
    data = validate(json.loads((root / LOCK).read_text()))
    sdk = json.loads((root / "validation/package-lock.json").read_text())
    match = IMAGE.fullmatch(data["image"])
    assert match is not None
    if sdk["packages"]["node_modules/@playwright/test"]["version"] != match[1]:
        raise ValueError("Playwright SDK and archived browser image differ")
    for name in ("validate.yml", "gpu-browser-archive.yml"):
        source = (root / ".github/workflows" / name).read_text()
        pins = set(re.findall(IMAGE.pattern, source))
        if pins != {match.groups()}:
            raise ValueError(f"Browser archive and {name} image pins differ")
    return data


def tag(data):
    match = IMAGE.fullmatch(data["image"])
    if match is None:
        raise ValueError("Invalid browser archive image")
    return f"ci-browsers-v1-linux-x64-{match[2]}-{data['archive']['sha256']}"


def asset_url(data, name):
    if name not in (*PARTS, ARCHIVE, INDEX):
        raise ValueError("Unexpected browser archive asset")
    return f"https://github.com/{REPOSITORY}/releases/download/{tag(data)}/{name}"


class HttpsRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        if not newurl.startswith("https://"):
            raise ValueError("Browser archive redirects must use HTTPS")
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def public_open(url):
    # Public asset requests never receive the publisher's GitHub token.
    request = Request(url, headers={"User-Agent": "musical-lights-browser-archive"})
    try:
        return build_opener(HttpsRedirect()).open(request, timeout=60)
    except HTTPError as error:
        if error.code == 404:
            raise FileNotFoundError(
                "Durable browser archive is not published"
            ) from None
        raise RuntimeError(
            f"Browser archive request failed (HTTP {error.code})"
        ) from None
    except URLError:
        raise RuntimeError("Browser archive connection failed") from None


def available(data):
    try:
        with public_open(asset_url(data, INDEX)) as response:
            body = response.read(65537)
    except FileNotFoundError:
        return False
    if body != encode(data):
        raise ValueError("Published browser archive manifest differs from the lock")
    return True


def download_part(data, record, path):
    size, checksum = 0, hashlib.sha256()
    with (
        public_open(asset_url(data, record["name"])) as response,
        path.open("wb") as output,
    ):
        while block := response.read(1024 * 1024):
            size += len(block)
            if size > record["size"]:
                raise ValueError("Browser archive part exceeds its locked size")
            checksum.update(block)
            output.write(block)
    if size != record["size"] or checksum.hexdigest() != record["sha256"]:
        raise ValueError("Browser archive part failed size or SHA256 verification")


def fetch(data, destination):
    validate(data)
    destination = Path(destination)
    destination.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(
        prefix="browser-archive-", dir=destination.parent
    ) as directory:
        temp = Path(directory)
        with ThreadPoolExecutor(max_workers=4) as executor:
            futures = [
                executor.submit(download_part, data, record, temp / record["name"])
                for record in data["parts"]
            ]
            for future in futures:
                future.result()
        assembled = temp / ARCHIVE
        with assembled.open("wb") as output:
            for name in PARTS:
                with (temp / name).open("rb") as part:
                    while block := part.read(1024 * 1024):
                        output.write(block)
        if file_record(assembled, ARCHIVE) != data["archive"]:
            raise ValueError(
                "Durable browser archive failed complete SHA256 verification"
            )
        assembled.replace(destination)


def package(
    root=ROOT, image=None, update_lock=False, browser_root=Path("/ms-playwright")
):
    if platform.system() != "Linux" or platform.machine() != "x86_64":
        raise ValueError("Package browser archives in the pinned Linux x64 image")
    expected = {} if update_lock else load(root)
    image = image if update_lock else expected["image"]
    match = IMAGE.fullmatch(image or "")
    if match is None:
        raise ValueError("An immutable Playwright image is required")
    sdk = json.loads((root / "validation/package-lock.json").read_text())
    if sdk["packages"]["node_modules/@playwright/test"]["version"] != match[1]:
        raise ValueError("Playwright SDK and package image differ")
    names = []
    for pattern in ("chromium-*", "chromium_headless_shell-*", "webkit-*", "ffmpeg-*"):
        paths = sorted(browser_root.glob(pattern))
        if not paths or any(
            p.is_symlink() or not (p / "INSTALLATION_COMPLETE").is_file() for p in paths
        ):
            raise ValueError("Pinned image has an incomplete browser installation")
        names.extend(p.name for p in paths)
    archive = root / ".ci/gpu-browser-archive" / ARCHIVE
    archive.parent.mkdir(parents=True, exist_ok=True)
    environment = {
        k: v
        for k, v in os.environ.items()
        if k not in ("TAR_OPTIONS", "GZIP", "POSIXLY_CORRECT")
    }
    environment["LC_ALL"] = "C"
    subprocess.run(
        [
            "tar",
            "--format=gnu",
            "--sort=name",
            "--mtime=@0",
            "--owner=0",
            "--group=0",
            "--numeric-owner",
            "--use-compress-program=gzip -n",
            "-cf",
            str(archive),
            *names,
        ],
        cwd=browser_root,
        env=environment,
        check=True,
    )
    subprocess.run(
        ["split", "-n", "4", "-d", str(archive), str(root / "gpu-browser-part-")],
        check=True,
    )
    data = validate(
        {
            "format": 1,
            "platform": "linux-x64",
            "image": image,
            "archive": file_record(archive, ARCHIVE),
            "parts": [file_record(root / name, name) for name in PARTS],
        }
    )
    if update_lock:
        (root / LOCK).write_bytes(encode(data))
    elif data != expected:
        raise ValueError("Packaged browser bytes differ from the archive lock")
    (archive.parent / INDEX).write_bytes(encode(data))
    return data


def expected_files(data, root=ROOT):
    index = root / ".ci/gpu-browser-archive" / INDEX
    index.parent.mkdir(parents=True, exist_ok=True)
    index.write_bytes(encode(data))
    return [
        (root / ".ci/gpu-browser-archive" / ARCHIVE, data["archive"]),
        *[(root / part["name"], part) for part in data["parts"]],
        (index, file_record(index, INDEX)),
    ]


def verify_assets(release, files):
    records = {asset["name"]: asset for asset in release.get("assets", [])}
    for _, expected in files:
        actual = records.get(expected["name"])
        if actual is None:
            return False
        if (
            actual.get("state") != "uploaded"
            or actual.get("size") != expected["size"]
            or actual.get("digest") != "sha256:" + expected["sha256"]
        ):
            raise ValueError(
                "Existing durable archive asset differs; it will not be overwritten"
            )
    return True


def gh(args, executable, allow_missing=False):
    result = subprocess.run(
        [str(executable), *args], capture_output=True, text=True, check=False
    )
    if result.returncode:
        if allow_missing and "HTTP 404" in result.stderr:
            return None
        status = re.search(r"HTTP (\d{3})", result.stderr)
        detail = f" (HTTP {status[1]})" if status else ""
        raise RuntimeError(f"GitHub archive {args[0]} operation failed{detail}")
    return (
        json.loads(result.stdout)
        if result.stdout.lstrip().startswith(("{", "["))
        else result.stdout
    )


def find_release(data, executable):
    base = f"repos/{REPOSITORY}/releases"
    release = gh(["api", f"{base}/tags/{tag(data)}"], executable, allow_missing=True)
    if release is not None:
        return release
    # A draft can have a tag_name without a published Git tag. The tag endpoint
    # returns 404 for that draft; authenticated release listings include it.
    matches, page = [], 1
    while True:
        releases = gh(["api", f"{base}?per_page=100&page={page}"], executable)
        if not isinstance(releases, list):
            raise TypeError("Unexpected GitHub release listing")
        matches.extend(
            r
            for r in releases
            if isinstance(r, dict) and r.get("tag_name") == tag(data)
        )
        if len(releases) < 100:
            break
        page += 1
    if len(matches) > 1:
        raise ValueError("Multiple archive releases exist; publication stopped")
    return matches[0] if matches else None


def publish(data, root=ROOT):
    validate(data)
    source = os.environ.get("GITHUB_SHA", "")
    if (
        os.environ.get("GITHUB_REF") != "refs/heads/main"
        or os.environ.get("GITHUB_REPOSITORY") != REPOSITORY
        or not re.fullmatch(r"[a-f0-9]{40}", source)
    ):
        raise ValueError(
            "Durable archive publication requires the repository's main event"
        )
    head = subprocess.check_output(
        ["git", "-c", f"safe.directory={root}", "rev-parse", "HEAD"],
        cwd=root,
        text=True,
    ).strip()
    if head != source:
        raise ValueError("Publisher checkout differs from the event revision")
    clean = subprocess.run(
        ["git", "-c", f"safe.directory={root}", "diff", "--quiet", "HEAD"],
        cwd=root,
        check=False,
    )
    if clean.returncode:
        raise ValueError("Publisher source tree differs from the event revision")
    files = expected_files(data, root)
    for path, record in files:
        if file_record(path, record["name"]) != record:
            raise ValueError("Publisher files differ from the archive lock")
    executable = root / ".tools/bin/gh"
    release = find_release(data, executable)
    if release is None:
        request = root / ".ci/browser-archive-release.json"
        request.write_bytes(
            encode(
                {
                    "tag_name": tag(data),
                    "target_commitish": source,
                    "name": "CI Playwright browser archive "
                    + data["archive"]["sha256"][:12],
                    "body": f"Reusable CI Playwright browser archive.\n\nImage: `{data['image']}`\n\nSHA256: `{data['archive']['sha256']}`\n\nSource: `{source}`\n",
                    "draft": True,
                    "prerelease": True,
                    "make_latest": "false",
                }
            )
        )
        # Retain the numeric ID returned by creation. A draft cannot reliably
        # be retrieved through the published-tag endpoint before publication.
        release = gh(
            [
                "api",
                "--method",
                "POST",
                f"repos/{REPOSITORY}/releases",
                "--input",
                str(request),
            ],
            executable,
        )
    if not isinstance(release, dict) or type(release.get("draft")) is not bool:
        raise ValueError("Unexpected GitHub release metadata")
    if type(release.get("id")) is not int or release["id"] <= 0:
        raise ValueError("GitHub archive release is missing its numeric ID")
    endpoint = f"repos/{REPOSITORY}/releases/{release['id']}"
    if not release["draft"]:
        if not verify_assets(release, files):
            raise ValueError(
                "Published archive is incomplete; no existing assets were changed"
            )
    else:
        assets = {asset["name"]: asset for asset in release.get("assets", [])}
        for path, record in files:
            if record["name"] in assets:
                verify_assets({"assets": [assets[record["name"]]]}, [(path, record)])
            else:
                gh(
                    ["release", "upload", tag(data), str(path), "--repo", REPOSITORY],
                    executable,
                )
        release = gh(["api", endpoint], executable)
        if not verify_assets(release, files):
            raise ValueError("Draft archive is incomplete; publication stopped")
        gh(
            [
                "release",
                "edit",
                tag(data),
                "--repo",
                REPOSITORY,
                "--draft=false",
                "--prerelease",
                "--latest=false",
            ],
            executable,
        )
    for attempt in range(6):
        if available(data):
            break
        if attempt == 5:
            raise ValueError("Published archive manifest is not readable")
        time.sleep(5)
    with tempfile.TemporaryDirectory(
        prefix="archive-readback-", dir=root / ".ci"
    ) as directory:
        fetch(data, Path(directory) / ARCHIVE)
    return asset_url(data, ARCHIVE)


def outputs(values):
    path = os.environ.get("GITHUB_OUTPUT")
    if path:
        with open(path, "a") as stream:
            stream.writelines(f"{key}={value}\n" for key, value in values.items())


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "command", choices=("identity", "available", "package", "fetch", "publish")
    )
    parser.add_argument("--update-lock", action="store_true")
    parser.add_argument("--image")
    args = parser.parse_args()
    if args.command == "package":
        data = package(image=args.image, update_lock=args.update_lock)
    else:
        data = load()
    if args.command in ("identity", "package"):
        outputs(
            {
                "archive_sha": data["archive"]["sha256"],
                "image": data["image"],
                "tag": tag(data),
            }
        )
        print(f"Pinned browser archive: {data['archive']['sha256']}")
    elif args.command == "available":
        ready = available(data)
        outputs({"durable": str(ready).lower()})
        print("Durable browser archive: " + ("ready" if ready else "not yet published"))
    elif args.command == "fetch":
        fetch(data, ROOT / ".ci/gpu-browser-archive" / ARCHIVE)
        print("Durable browser archive: all four parts and complete SHA256 verified")
    elif args.command == "publish":
        print("Durable browser archive verified: " + publish(data))


if __name__ == "__main__":
    main()
