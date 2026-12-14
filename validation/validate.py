#!/usr/bin/env python3
"""Validate each independent package from its own directory and pinned toolchain."""

import argparse
import os
import subprocess
from pathlib import Path
from types import MappingProxyType

from install_tools import BINARYEN_VERSION

ROOT = Path(__file__).resolve().parents[1]
NIGHTLY = "nightly-2026-09-10"
ESP = "esp-1.98.1.0"
PACKAGES = {
    "core": "musical-lights-core",
    "worklet": "musical-lights-worklet",
    "physics": "musical-lights-physics",
    "benchmarks": "validation/benchmarks",
    "terminal": "musical-terminal",
    "leptos": "musical-leptos",
    "dioxus": "musical-dioxus",
    "wasm": "musical-wasm",
    "feather": "musical-feather-m0",
    "stm32": "musical-stm32",
    "esp-embassy": "musical-adafruit-sparkle-embassy",
    "esp-idf": "musical-adafruit-sparkle-idf",
}


def run(args, directory):
    print(f"[{directory.name}] {' '.join(args)}", flush=True)
    subprocess.run(args, cwd=directory, check=True)


def physics_native(cargo, directory):
    run(cargo + ["nextest", "run", "--locked", "--no-fail-fast"], directory)
    run(
        cargo + ["clippy", "--locked", "--all-targets", "--", "-D", "warnings"],
        directory,
    )


def physics_wasm(cargo, directory):
    run(
        cargo
        + [
            "clippy",
            "--locked",
            "--target",
            "wasm32-unknown-unknown",
            "--",
            "-D",
            "warnings",
        ],
        directory,
    )
    run(["python3", "build.py"], directory)


PHYSICS_PHASES = MappingProxyType(
    {"physics-native": physics_native, "physics-wasm": physics_wasm}
)


def cli_version(binary, version):
    found = subprocess.check_output([binary, "--version"], text=True).strip()
    label = "dioxus" if binary == "dx" else binary
    if not found.startswith(f"{label} {version}"):
        raise RuntimeError(f"Expected {binary} {version}; found {found}")


def python_checks():
    run(["uv", "sync", "--project", "validation/loudness", "--locked"], ROOT)
    environment = ROOT / "validation/loudness/.venv/bin"
    paths = [
        "validation/validate.py",
        "validation/install_tools.py",
        "validation/ci.py",
        "validation/ci_browser.py",
        "validation/browser_archive.py",
        "validation/firmware_artifacts.py",
        "validation/generate-stars.py",
        "validation/tooling",
        "validation/loudness/validate.py",
        "validation/loudness/tones.py",
        "validation/lights",
        "musical-lights-worklet/build.py",
        "musical-lights-physics/build.py",
        "musical-leptos/publish_routes.py",
    ]
    run([str(environment / "ruff"), "check"] + paths, ROOT)
    run([str(environment / "ruff"), "format", "--check"] + paths, ROOT)
    run(
        [str(environment / "ty"), "check", "--python", str(environment / "python")]
        + paths,
        ROOT,
    )
    return environment


def build_leptos(directory):
    cli_version("trunk", "0.22.0-beta.5")
    cli_version("wasm-bindgen", "0.2.128")
    cli_version("wasm-opt", f"version {BINARYEN_VERSION}")
    run(["trunk", "build", "--locked", "--release"], directory)


def validate(name):
    if name == "site-build":
        for package in ("physics", "worklet"):
            run(["python3", "build.py"], ROOT / PACKAGES[package])
        build_leptos(ROOT / PACKAGES["leptos"])
        return
    if name == "python":
        python_checks()
        return
    if name == "firmware-tools":
        run(["uv", "sync", "--project", "tools/firmware", "--locked"], ROOT)
        run(
            [
                "uv",
                "run",
                "--project",
                "tools/firmware",
                "--locked",
                "python",
                "-m",
                "unittest",
                "discover",
                "-s",
                "tools/firmware",
                "-v",
            ],
            ROOT,
        )
        return
    if name == "browser":
        run(["npm", "ci", "--ignore-scripts"], ROOT / "validation")
        run(["npx", "playwright", "install", "chromium", "webkit"], ROOT / "validation")
        run(["npm", "test"], ROOT / "validation")
        return
    if name == "reference":
        environment = python_checks()
        run(
            [
                str(environment / "python"),
                "-m",
                "unittest",
                "discover",
                "-s",
                "validation/lights",
            ],
            ROOT,
        )
        run(
            [
                "cargo",
                f"+{NIGHTLY}",
                "build",
                "--locked",
                "--release",
                "--example",
                "loudness_trace",
                "--features",
                "std,log",
            ],
            ROOT / "musical-lights-core",
        )
        run([str(environment / "python"), "validation/loudness/validate.py"], ROOT)
        run(
            [
                str(environment / "python"),
                "validation/loudness/validate.py",
                "--oracle",
                "--cases",
                "6",
                "10",
                "13",
                "15",
                "--archive",
                ".cache/loudness/iso-532-1.zip",
                "--cache",
                ".cache/loudness-oracle",
            ],
            ROOT,
        )
        return
    package = "physics" if name in PHYSICS_PHASES else name
    directory = ROOT / PACKAGES[package]
    toolchain = ESP if name.startswith("esp-") else NIGHTLY
    cargo = ["cargo", f"+{toolchain}"]
    run(["rustc", f"+{toolchain}", "--version", "--verbose"], directory)
    run(cargo + ["fmt", "--all", "--", "--check"], directory)
    if name == "core":
        for features in [None, "std,log", "libm,log", "libm,alloc,log"]:
            flags = (
                []
                if features is None
                else ["--no-default-features", "--features", features]
            )
            run(
                cargo + ["nextest", "run", "--locked", "--no-fail-fast"] + flags,
                directory,
            )
        for features in [
            "libm",
            "libm,alloc",
            "libm,log",
            "libm,defmt,embassy",
            "libm,alloc,defmt,embassy",
            "std,alloc,log,defmt,embassy",
        ]:
            run(
                cargo
                + [
                    "clippy",
                    "--locked",
                    "--no-default-features",
                    "--features",
                    features,
                    "--",
                    "-D",
                    "warnings",
                ],
                directory,
            )
        run(
            cargo
            + [
                "clippy",
                "--locked",
                "--all-targets",
                "--features",
                "log",
                "--",
                "-D",
                "warnings",
            ],
            directory,
        )
        run(
            cargo
            + [
                "run",
                "--locked",
                "--release",
                "--example",
                "loudness_cost",
                "--features",
                "std,log",
            ],
            directory,
        )
    elif name == "benchmarks":
        run(
            cargo + ["clippy", "--locked", "--all-targets", "--", "-D", "warnings"],
            directory,
        )
        # Compile and execute each correctness-checked workload once. Statistical
        # timings belong on an idle measured host, not a shared CI runner.
        run(
            cargo + ["bench", "--locked", "--bench", "production", "--", "--test"],
            directory,
        )
    elif name == "physics" or name in PHYSICS_PHASES:
        phases = (
            PHYSICS_PHASES.values() if name == "physics" else (PHYSICS_PHASES[name],)
        )
        for phase in phases:
            phase(cargo, directory)
    elif name == "worklet":
        run(
            cargo
            + [
                "clippy",
                "--locked",
                "--target",
                "wasm32-unknown-unknown",
                "--",
                "-D",
                "warnings",
            ],
            directory,
        )
        run(["python3", "build.py"], directory)
    elif name == "terminal":
        run(
            cargo + ["nextest", "run", "--locked", "--no-fail-fast", "--lib"], directory
        )
        run(
            cargo + ["clippy", "--locked", "--all-targets", "--", "-D", "warnings"],
            directory,
        )
        run(
            cargo + ["build", "--locked", "--release", "--bins", "--examples"],
            directory,
        )
    elif name in ["leptos", "dioxus", "wasm"]:
        run(
            cargo
            + [
                "clippy",
                "--locked",
                "--target",
                "wasm32-unknown-unknown",
                "--",
                "-D",
                "warnings",
            ],
            directory,
        )
        if name == "leptos":
            run(
                cargo + ["nextest", "run", "--locked", "--no-fail-fast", "--lib"],
                directory,
            )
            run(
                cargo + ["clippy", "--locked", "--tests", "--", "-D", "warnings"],
                directory,
            )
            build_leptos(directory)
        elif name == "dioxus":
            cli_version("dx", "0.8.0-alpha.1")
            # Dioxus alpha.1 retains DWARF that its Binaryen cannot rewrite.
            run(
                [
                    "dx",
                    "build",
                    "--web",
                    "--release",
                    "--locked",
                    "--debug-symbols=false",
                ],
                directory,
            )
        else:
            run(["python3", "build.py"], directory)
    else:
        # Retain visible warnings for IDF's existing inactive sensor/pattern code.
        lint_flags = [] if name == "esp-idf" else ["--", "-D", "warnings"]
        run(cargo + ["clippy", "--locked", "--bins"] + lint_flags, directory)
        run(cargo + ["build", "--locked", "--release", "--bins"], directory)
        if name == "feather":
            run(
                cargo
                + [
                    "build",
                    "--locked",
                    "--release",
                    "--no-default-features",
                    "--features",
                    "use_semihosting",
                ],
                directory,
            )


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "packages",
        nargs="+",
        choices=[
            *PACKAGES,
            *PHYSICS_PHASES,
            "firmware-tools",
            "site-build",
            "python",
            "reference",
            "browser",
            "all",
        ],
    )
    args = parser.parse_args()
    os.environ["PATH"] = str(ROOT / ".tools/bin") + os.pathsep + os.environ["PATH"]
    for name in (
        [*PACKAGES, "firmware-tools", "reference", "browser"]
        if "all" in args.packages
        else args.packages
    ):
        validate(name)


if __name__ == "__main__":
    main()
