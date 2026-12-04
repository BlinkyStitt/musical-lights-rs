#!/usr/bin/env python3
"""Install frozen upstream CLI binaries into .tools/bin (macOS or Linux)."""

import argparse
import hashlib
import os
import platform
import shutil
import subprocess
import tarfile
import tempfile
import time
from http.client import IncompleteRead
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parents[1]
NEXTEST_VERSION = "0.9.152"
NEXTEST_SHA256 = {
    "aarch64-unknown-linux-gnu": "ca1f81a5b86533eb45ab97e0064aa88e925e53aab9a698ca6331a7cad1f85f07",
    "x86_64-unknown-linux-gnu": "d039b43c3e0958441b6ad0a39c8884d018b3d2e8fb9928f209074b1100b5e17a",
    "universal-apple-darwin": "2fadf57df4243e691f088ee3bff4f4ab9af16da0c95a1db84b5cb1685e098a76",
}
GH_VERSION = "2.105.0"
GH_LINUX_SHA256 = {
    "amd64": "79e7ab5db738c48777b696e374f8b428f0647debfb424f44d2f426370407fe2f",
    "arm64": "b1278c75107423d818f1937fd92cafc9e5e9b606631568f68d7fb816f5885a02",
}

BINARYEN_VERSION = 123
BINARYEN_SHA256 = {
    "aarch64-linux": "4b6bd61ba6cd3b18c993b4657d93426c782f9b91b74be0d38018cd8be1319376",
    "x86_64-linux": "e959f2170af4c20c552e9de3a0253704d6a9d2766e8fdb88e4d6ac4bae9388fe",
    "arm64-macos": "74428be348c1a09863e7b642a1fa948cabf8ec9561052233d8288e941951725b",
    "x86_64-macos": "cc18b14d2b673d9c66bf54f31ff2b0ceb23ba5132455b893965ae2792f9e00dd",
}


def download(url: str, destination: Path) -> None:
    """Retry transient upstream failures; never replace a good file with a partial one."""
    with tempfile.TemporaryDirectory(dir=destination.parent) as directory:
        partial = Path(directory) / "download"
        for attempt in range(4):
            print(f"Downloading {url} (attempt {attempt + 1}/4)", flush=True)
            try:
                with urlopen(url, timeout=30) as response, partial.open("wb") as output:
                    shutil.copyfileobj(response, output)
                    expected = response.headers.get("Content-Length")
                if expected is not None and partial.stat().st_size != int(expected):
                    raise URLError("Incomplete download")
                partial.replace(destination)
                return
            except (URLError, TimeoutError, ConnectionError, IncompleteRead) as error:
                if isinstance(error, HTTPError) and not (
                    error.code in (408, 429) or 500 <= error.code < 600
                ):
                    raise
                if attempt == 3:
                    raise
                print(f"Transient download failure: {error}; retrying", flush=True)
                time.sleep(2**attempt)


def install_archive(url, binaries, bindir, *, sha256=None, libraries=()):
    with tempfile.TemporaryDirectory() as directory:
        archive = Path(directory) / "tools.tar.gz"
        download(url, archive)
        if sha256 is not None:
            with archive.open("rb") as stream:
                digest = hashlib.file_digest(stream, "sha256").hexdigest()
            if digest != sha256:
                raise ValueError("CLI archive checksum mismatch")
        with tarfile.open(archive) as package:
            for names, folder, mode in (
                (libraries, bindir.parent / "lib", 0o644),
                (binaries, bindir, 0o755),
            ):
                for name in names:
                    member = next(
                        m
                        for m in package.getmembers()
                        if m.isfile() and Path(m.name).name == name
                    )
                    source = package.extractfile(member)
                    if source is None:
                        raise ValueError(f"Missing file {name}")
                    folder.mkdir(parents=True, exist_ok=True)
                    path = folder / name
                    with source, path.open("wb") as destination:
                        shutil.copyfileobj(source, destination)
                    path.chmod(mode)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "group", choices=["web", "site", "demos", "esp", "ci", "rust", "nextest"]
    )
    args = parser.parse_args()
    machine = {"arm64": "aarch64", "aarch64": "aarch64", "x86_64": "x86_64"}[
        platform.machine()
    ]
    system = {"Darwin": "apple-darwin", "Linux": "unknown-linux-gnu"}[platform.system()]
    target = f"{machine}-{system}"
    bindir = ROOT / ".tools/bin"
    bindir.mkdir(parents=True, exist_ok=True)
    if args.group == "rust":
        if target != "x86_64-unknown-linux-gnu":
            parser.error("The Linux runner uses the pinned x86-64 rustup installer")
        rust_env = {
            "CARGO_HOME": os.environ.get("CARGO_HOME", str(Path.home() / ".cargo")),
            "RUSTUP_HOME": os.environ.get("RUSTUP_HOME", str(Path.home() / ".rustup")),
        }
        cargo_bin = Path(rust_env["CARGO_HOME"]) / "bin"
        with tempfile.TemporaryDirectory() as directory:
            installer = Path(directory) / "rustup-init"
            download(
                "https://static.rust-lang.org/rustup/archive/1.29.3/"
                f"{target}/rustup-init",
                installer,
            )
            with installer.open("rb") as binary:
                digest = hashlib.file_digest(binary, "sha256").hexdigest()
            if digest != (
                "b1c8cb14e30889e7e2999e6b69e62d9e9b9ffc0f4df8180564d306d9680e6c55"
            ):
                raise ValueError("Rustup installer checksum mismatch")
            installer.chmod(0o755)
            subprocess.run(
                [
                    str(installer),
                    "--default-toolchain",
                    "none",
                    "--no-modify-path",
                    "-y",
                ],
                check=True,
                env=os.environ | rust_env,
            )
        if not (cargo_bin / "rustup").is_file():
            raise ValueError("Rustup installer did not populate the CI Cargo home")
        with Path(os.environ["GITHUB_ENV"]).open("a") as variables:
            for name, value in rust_env.items():
                print(f"{name}={value}", file=variables)
        with Path(os.environ["GITHUB_PATH"]).open("a") as paths:
            print(cargo_bin, file=paths)
        return
    if args.group == "ci":
        archive_system = {"Darwin": "darwin", "Linux": "linux"}[platform.system()]
        archive_machine = {"aarch64": "arm64", "x86_64": "amd64"}[machine]
        install_archive(
            f"https://github.com/rhysd/actionlint/releases/download/v1.7.12/actionlint_1.7.12_{archive_system}_{archive_machine}.tar.gz",
            ["actionlint"],
            bindir,
        )
        install_archive(
            f"https://github.com/astral-sh/uv/releases/download/0.10.5/uv-{target}.tar.gz",
            ["uv"],
            bindir,
        )
        if archive_system == "linux":
            # The Pages planner uses gh for exact PR artifact lookup and download.
            install_archive(
                f"https://github.com/cli/cli/releases/download/v{GH_VERSION}/"
                f"gh_{GH_VERSION}_linux_{archive_machine}.tar.gz",
                ["gh"],
                bindir,
                sha256=GH_LINUX_SHA256[archive_machine],
            )
    elif args.group == "nextest":
        release = f"cargo-nextest-{NEXTEST_VERSION}"
        archive_target = (
            "universal-apple-darwin" if system == "apple-darwin" else target
        )
        install_archive(
            f"https://github.com/nextest-rs/nextest/releases/download/{release}/{release}-{archive_target}.tar.gz",
            ["cargo-nextest"],
            bindir,
            sha256=NEXTEST_SHA256[archive_target],
        )
    elif args.group == "esp":
        download(
            f"https://github.com/esp-rs/espup/releases/download/v0.17.1/espup-{target}",
            bindir / "espup",
        )
        (bindir / "espup").chmod(0o755)
        subprocess.run(
            [
                "cargo",
                "+nightly-2026-09-10",
                "install",
                "ldproxy",
                "--version",
                "0.3.5",
                "--locked",
                "--root",
                str(ROOT / ".tools"),
            ],
            check=True,
        )
    else:
        node_system = {"Darwin": "darwin", "Linux": "linux"}[platform.system()]
        node_machine = {"aarch64": "arm64", "x86_64": "x64"}[machine]
        node_name = f"node-v26.12.1-{node_system}-{node_machine}"
        with tempfile.TemporaryDirectory() as directory:
            archive = Path(directory) / "node.tar.gz"
            download(f"https://nodejs.org/dist/v26.12.1/{node_name}.tar.gz", archive)
            subprocess.run(["tar", "-xzf", str(archive), "-C", directory], check=True)
            node_directory = ROOT / ".tools/node"
            # copytree cannot replace npm and npx symlinks on reinstall.
            for binary in ("npm", "npx"):
                link = node_directory / "bin" / binary
                if link.is_symlink():
                    link.unlink()
            shutil.copytree(
                Path(directory) / node_name,
                node_directory,
                symlinks=True,
                dirs_exist_ok=True,
            )
        for binary in ["node", "npm", "npx"]:
            link = bindir / binary
            if link.is_symlink():
                link.unlink()
            link.symlink_to(Path("../node/bin") / binary)
        wasm_target = (
            "x86_64-unknown-linux-musl"
            if target == "x86_64-unknown-linux-gnu"
            else target
        )
        releases = [
            ("trunk-rs/trunk", "v0.22.0-beta.5", f"trunk-{target}.tar.gz", ["trunk"]),
            ("DioxusLabs/dioxus", "v0.8.0-alpha.1", f"dx-{target}.tar.gz", ["dx"]),
            (
                "wasm-bindgen/wasm-bindgen",
                "0.2.128",
                f"wasm-bindgen-0.2.128-{wasm_target}.tar.gz",
                ["wasm-bindgen", "wasm-bindgen-test-runner"],
            ),
        ]
        # Keep `web` as the complete local toolchain, but production website
        # CI must not depend on downloading the separate Dioxus CLI.
        if args.group == "site":
            releases = [
                release for release in releases if release[0] != "DioxusLabs/dioxus"
            ]
        elif args.group == "demos":
            releases = [
                release for release in releases if release[0] != "trunk-rs/trunk"
            ]
        for repository, tag, asset, binaries in releases:
            install_archive(
                f"https://github.com/{repository}/releases/download/{tag}/{asset}",
                binaries,
                bindir,
            )
        if args.group in ("site", "web"):
            binaryen_target = (
                f"{machine}-linux"
                if system == "unknown-linux-gnu"
                else ("arm64-macos" if machine == "aarch64" else "x86_64-macos")
            )
            release = f"version_{BINARYEN_VERSION}"
            install_archive(
                f"https://github.com/WebAssembly/binaryen/releases/download/{release}/binaryen-{release}-{binaryen_target}.tar.gz",
                ["wasm-opt"],
                bindir,
                sha256=BINARYEN_SHA256[binaryen_target],
                libraries=("libbinaryen.dylib",) if system == "apple-darwin" else (),
            )
    print(f"Add {bindir} to PATH")


if __name__ == "__main__":
    main()
