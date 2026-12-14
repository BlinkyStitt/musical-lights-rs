"""Plan affected jobs and verify content-addressed website validation artifacts."""

import argparse
import hashlib
import json
import os
import platform
import shutil
import subprocess
import tempfile
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PAYLOAD = (
    "musical-leptos/dist",
    "musical-lights-physics/pkg",
    "musical-lights-worklet/pkg",
)


BROWSER_PROJECTS = (
    "chromium",
    "chromium-permissions",
    "webkit-spectrum",
    "iphone-webkit",
)
BROWSER_GROUPS = tuple(
    {
        "name": f"software-{index}",
        "projects": " ".join(f"--project {p}" for p in BROWSER_PROJECTS),
    }
    for index in range(1, 4)
)
# Keep the diagnostic scenarios on their original case selections.
STABILITY_GROUPS = {
    "chromium-5": (BROWSER_PROJECTS[:2], slice(4, None, 10)),
    "webkit-2": (BROWSER_PROJECTS[2:], slice(1, None, 8)),
}
DEFAULT_BROWSER_CASE_MS = 7500

VALIDATORS = {
    *(f"Browser ({group['name']})" for group in BROWSER_GROUPS),
    "Site plan",
    "rust (core)",
    "loudness-reference",
    "Build website",
    "GPU browser",
    "Validated website",
    "Required website checks",
}


def git(*args, root=ROOT):
    return subprocess.check_output(["git", *args], cwd=root, text=True).strip()


def api(repository, path):
    return json.loads(
        subprocess.check_output(["gh", "api", f"repos/{repository}/{path}"], text=True)
    )


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def inputs(root=ROOT):
    """Bind artifacts to source, build recipe and platform across test containers."""
    return {
        "source_tree": git("rev-parse", "HEAD^{tree}", root=root),
        "workflow": sha(root / ".github/workflows/validate.yml"),
        "runner_os": os.environ.get("RUNNER_OS", platform.system()),
        "runner_arch": os.environ.get("RUNNER_ARCH", platform.machine()),
    }


def files(bundle):
    result = {}
    for path in sorted(bundle.rglob("*")):
        if path.is_symlink():
            raise ValueError("Artifact contains a symbolic link")
        if path.is_file() and path != bundle / "provenance.json":
            result[path.relative_to(bundle).as_posix()] = sha(path)
    return result


def verify(bundle, expected, run_id):
    manifest = json.loads((bundle / "provenance.json").read_text())
    if (
        not isinstance(manifest, dict)
        or manifest.get("schema") != 2
        or manifest.get("inputs") != expected
        or not isinstance(manifest.get("producer_image"), str)
        or not manifest["producer_image"]
    ):
        raise ValueError("Artifact source tree or build inputs do not match")
    if str(manifest.get("run_id")) != str(run_id):
        raise ValueError("Artifact producer does not match the successful run")
    actual = files(bundle)
    if actual != manifest["files"] or not actual:
        raise ValueError("Artifact digest or file inventory does not match")
    for name in actual:
        if name != "inventory.json" and not any(
            name.startswith(p + "/") for p in PAYLOAD
        ):
            raise ValueError("Artifact contains an unexpected path")
    if "inventory.json" not in actual or any(
        not any(name.startswith(p + "/") for name in actual) for p in PAYLOAD
    ):
        raise ValueError("Artifact payload is incomplete")
    return manifest


def pack(bundle, inventory, root=ROOT):
    if git("status", "--porcelain", root=root):
        raise ValueError("Cannot publish validation for a dirty source tree")
    bundle.mkdir(parents=True, exist_ok=False)
    for name in PAYLOAD:
        shutil.copytree(root / name, bundle / name)
    shutil.copyfile(inventory, bundle / "inventory.json")
    repository = os.environ["GITHUB_REPOSITORY"]
    event_path = os.environ.get("GITHUB_EVENT_PATH")
    event = json.loads(Path(event_path).read_text()) if event_path else {}
    head_repository = (
        event.get("pull_request", {})
        .get("head", {})
        .get("repo", {})
        .get("full_name", repository)
    )
    manifest = {
        "schema": 2,
        "inputs": inputs(root),
        "producer_image": os.environ.get("ImageOS", "local"),
        "run_id": os.environ["GITHUB_RUN_ID"],
        "run_attempt": int(os.environ.get("GITHUB_RUN_ATTEMPT", "1")),
        "repository": repository,
        "head_repository": head_repository,
        "source_commit": git("rev-parse", "HEAD", root=root),
        "files": files(bundle),
    }
    (bundle / "provenance.json").write_text(json.dumps(manifest, sort_keys=True))


def unpack(bundle, run_id, root=ROOT):
    verify(bundle, inputs(root), run_id)
    for name in PAYLOAD:
        destination = root / name
        if destination.exists():
            shutil.rmtree(destination)
        shutil.copytree(bundle / name, destination)


def test_specs(report):
    """Retain nested describe titles for Playwright's exact test-list format."""

    def walk(suite, titles):
        for spec in suite.get("specs", []):
            yield spec, titles
        for child in suite.get("suites", []):
            yield from walk(child, (*titles, child["title"]))

    for suite in report["suites"]:
        yield from walk(suite, ())


def test_cases(report):
    for spec, titles in test_specs(report):
        for test in spec["tests"]:
            # The JSON reporter uses the first included project's test ID
            # for a merged spec. That ID can change across browser shards.
            yield (test["projectName"], spec["file"], *titles, spec["title"]), test


def browser_cases(report):
    """Read every planned case from the compiled site's inventory."""
    seen = set()
    for identity, _ in test_cases(report):
        project, filename, *titles = identity
        if project not in BROWSER_PROJECTS:
            raise ValueError(f"Browser inventory has an unmapped project: {project}")
        if identity in seen:
            raise ValueError("Browser inventory contains a duplicate test")
        seen.add(identity)
        parts = (f"[{project}]", filename, *titles)
        if any("\n" in part or "\r" in part or "›" in part for part in parts):
            raise ValueError("Browser test cannot be represented in a test list")
        yield project, filename, " › ".join(parts)


def browser_groups(report, case_ms=None):
    """Assign the heaviest project/spec files first to the least loaded job."""
    if case_ms is None:
        case_ms = json.loads((ROOT / "validation/browser-case-ms.json").read_text())
    files = defaultdict(list)
    for project, filename, case in browser_cases(report):
        files[project, filename].append(case)
    weighted = []
    for (project, filename), cases in files.items():
        duration = case_ms.get(project, {}).get(filename, DEFAULT_BROWSER_CASE_MS)
        weighted.append((-duration * len(cases), project, filename))

    groups = {group["name"]: [] for group in BROWSER_GROUPS}
    # Include work that runs serially after a group's browser tests. Otherwise
    # equal test totals leave the software tilt collector on the critical path.
    overhead = case_ms.get("_group_overhead_ms", {})
    loads = {name: overhead.get(name, 0) for name in groups}
    for weight, project, filename in sorted(weighted):
        name = min(loads, key=loads.__getitem__)
        groups[name].extend(sorted(files[project, filename]))
        loads[name] -= weight
    for name, cases in groups.items():
        if not cases:
            raise ValueError(f"Browser group is empty: {name}")
    return groups


def browser_list(report, name):
    if name in STABILITY_GROUPS:
        projects, selection = STABILITY_GROUPS[name]
        cases = sorted(
            case for project, _, case in browser_cases(report) if project in projects
        )[selection]
        if not cases:
            raise ValueError(f"Browser group is empty: {name}")
        return cases
    return browser_groups(report)[name]


def coverage(inventory, reports):
    expected = [
        identity for identity, _ in test_cases(json.loads(inventory.read_text()))
    ]
    actual = []
    for report in reports:
        document = json.loads(report.read_text())
        if document.get("errors") or document["stats"]["unexpected"]:
            raise ValueError("Browser report contains a failure")
        for identity, test in test_cases(document):
            results = test.get("results", [])
            if len(results) != 1 or test.get("status") not in ("expected", "skipped"):
                raise ValueError("Browser test did not complete exactly once")
            if results[0]["status"] not in (test["expectedStatus"], "skipped"):
                raise ValueError(
                    "Browser test result does not match its expected status"
                )
            actual.append(identity)
    if not expected or len(expected) != len(set(expected)):
        raise ValueError("Expected test inventory is empty or contains duplicates")
    if len(actual) != len(set(actual)) or set(actual) != set(expected):
        raise ValueError("Browser shards omitted or duplicated tests")
    print(f"All {len(expected)} scheduled browser tests ran exactly once.")


def download(repository, run, directory):
    subprocess.run(
        [
            "gh",
            "run",
            "download",
            str(run["id"]),
            "--repo",
            repository,
            "--name",
            run["artifact_name"],
            "--dir",
            str(directory),
        ],
        check=True,
    )


def matches_build_attempt(repository, run, jobs, attempt, read):
    if not isinstance(attempt, int) or not 1 <= attempt <= run["run_attempt"]:
        return False
    if attempt == run["run_attempt"]:
        return True

    # GitHub copies successful jobs into partial reruns with new job IDs
    # and attempt numbers. The execution times and runner remain the same.
    original = read(
        repository, f"actions/runs/{run['id']}/attempts/{attempt}/jobs?per_page=100"
    )["jobs"]
    builds = [job for job in original if job["name"] == "Build website"]
    if len(builds) != 1 or builds[0]["conclusion"] != "success":
        return False
    effective = next(job for job in jobs if job["name"] == "Build website")
    return all(
        effective.get(field) and effective[field] == builds[0].get(field)
        for field in ("head_sha", "runner_id", "started_at", "completed_at")
    )


def reusable(repository, expected, read=api, fetch=download):
    workflow = read(repository, "actions/workflows/validate.yml")
    name = f"validated-site-{expected['source_tree']}"
    artifacts = read(repository, f"actions/artifacts?name={name}&per_page=100")[
        "artifacts"
    ]
    for artifact in artifacts:
        if artifact["expired"] or artifact["name"] != name:
            continue
        run = read(repository, f"actions/runs/{artifact['workflow_run']['id']}")
        if (
            run["head_repository"]["full_name"] != repository
            or run["path"] != ".github/workflows/validate.yml"
            or run["workflow_id"] != workflow["id"]
            or run["event"] != "pull_request"
            or run["status"] != "completed"
            or run["conclusion"] != "success"
        ):
            continue
        jobs = read(
            repository,
            f"actions/runs/{run['id']}/attempts/{run['run_attempt']}/jobs?per_page=100",
        )["jobs"]
        passed = {job["name"] for job in jobs if job["conclusion"] == "success"}
        counts = Counter(job["name"] for job in jobs)
        if not VALIDATORS.issubset(passed) or any(
            counts[name] != 1 for name in VALIDATORS
        ):
            continue
        with tempfile.TemporaryDirectory() as directory:
            try:
                fetch(repository, {**run, "artifact_name": name}, Path(directory))
                manifest = verify(Path(directory), expected, run["id"])
                if (
                    manifest["repository"] != repository
                    or manifest["head_repository"] != repository
                ):
                    raise ValueError("Artifact came from a different repository")
                commit = manifest["source_commit"]
                if (
                    not isinstance(commit, str)
                    or len(commit) != 40
                    or any(c not in "0123456789abcdef" for c in commit)
                ):
                    raise ValueError("Invalid artifact source commit")
                source = read(repository, f"git/commits/{manifest['source_commit']}")
                if (
                    not matches_build_attempt(
                        repository, run, jobs, manifest["run_attempt"], read
                    )
                    or source["tree"]["sha"] != expected["source_tree"]
                    or (
                        manifest["source_commit"] != run["head_sha"]
                        and run["head_sha"] not in {p["sha"] for p in source["parents"]}
                    )
                ):
                    raise ValueError(
                        "Artifact commit does not belong to the validated run"
                    )
            except (ValueError, KeyError, OSError, subprocess.CalledProcessError):
                print(
                    "Previous artifact is unavailable or does not match; fresh validation is required."
                )
                continue
        return str(run["id"]), str(artifact["id"])
    return "", ""


def changed_paths(event, root=ROOT):
    if os.environ.get("GITHUB_EVENT_NAME") == "workflow_dispatch":
        return None
    base = event.get("pull_request", {}).get("base", {}).get("sha") or event.get(
        "before"
    )
    if not base or base == "0" * 40:
        return None
    if len(base) != 40 or any(c not in "0123456789abcdef" for c in base):
        raise ValueError("Invalid base commit")
    exists = subprocess.run(
        ["git", "cat-file", "-e", base], cwd=root, capture_output=True, check=False
    )
    if exists.returncode:
        subprocess.run(
            ["git", "fetch", "--no-tags", "--depth=1", "origin", base],
            cwd=root,
            check=True,
        )
    return git("diff", "--name-only", "-z", base, "HEAD", root=root).split("\0")


def affected(paths, package, workflow):
    if paths is None:
        return True
    shared = (
        "musical-lights-core/",
        "validation/ci.py",
        "validation/validate.py",
        "validation/install_tools.py",
        "validation/tooling/",
        ".cargo/",
    )
    own = (package + "/", f".github/workflows/{workflow}.yml")
    if workflow == "firmware":
        own += ("validation/firmware_artifacts.py",)
        if package in (
            "musical-adafruit-sparkle-embassy",
            "musical-adafruit-sparkle-idf",
        ):
            own += (".github/actions/setup-xtensa/",)
    if workflow == "other-apps" and package != "musical-terminal":
        own += (
            "validation/demos.config.mjs",
            "validation/tests/other-apps.spec.mjs",
            "validation/browser-",
            "validation/server.mjs",
            "validation/package",
        )
    return any(
        path.startswith(shared + own)
        or path in ("Cargo.toml", "Cargo.lock")
        or ".cargo" in Path(path).parts
        or Path(path).name.startswith("rust-toolchain")
        for path in paths
    )


def site_affected(paths):
    if paths is None:
        return True
    return any(
        any(
            affected([path], package, "validate")
            for package in (
                "musical-leptos",
                "musical-lights-worklet",
                "musical-lights-physics",
            )
        )
        or (
            path.startswith("validation/")
            and path
            not in (
                "validation/demos.config.mjs",
                "validation/tests/other-apps.spec.mjs",
            )
        )
        or path.startswith("docs/audio-audit-results/")
        or path == ".github/workflows/gpu-runner-network.yml"
        for path in paths
    )


def recognition_affected(paths):
    return paths is None or any(
        path.startswith(("musical-recognition-worker/", ".cargo/"))
        or path in (".github/workflows/recognition.yml", "rust-toolchain.toml")
        for path in paths
    )


def website_required(event_name, paths):
    return event_name == "pull_request" or site_affected(paths)


def require_website_validation(needs):
    """Reuse the complete trusted PR receipt, or require every fresh validator."""
    validators = {"core", "loudness-reference", "browser", "gpu"}
    if set(needs) != {"plan", "web", *validators}:
        raise ValueError("Website validation dependencies are incomplete or unexpected")
    plan = needs["plan"]
    if plan["result"] != "success" or needs["web"]["result"] != "success":
        raise ValueError("Website plan and verified build must succeed")
    outputs = plan.get("outputs", {})
    reuse = outputs.get("reuse")
    if outputs.get("site_required") != "true" or reuse not in ("true", "false"):
        raise ValueError("Website plan omitted its validation selection")
    if reuse == "true" and not all(
        isinstance(outputs.get(key), str) and outputs[key].isdecimal()
        for key in ("run_id", "artifact_id")
    ):
        raise ValueError("Reused validation requires an identified trusted producer")
    expected = "skipped" if reuse == "true" else "success"
    for job in validators:
        if needs[job]["result"] != expected:
            raise ValueError(f"Website validator {job} must be {expected}")


def require_checks(group, needs):
    """Skipped dependencies only satisfy a gate when its selector excludes them."""
    selector, jobs = {
        "website": ("plan", {"validated": "site_required"}),
        "other-apps": ("changes", {"terminal": "terminal", "demos": "demos"}),
        "firmware": (
            "changes",
            {"firmware-tools": "firmware_tools", "rust": "rust", "esp": "esp"},
        ),
        "recognition": ("changes", {"worker": "recognition"}),
    }[group]
    if set(needs) != {selector, *jobs}:
        raise ValueError("Required check dependencies are incomplete or unexpected")
    if needs[selector]["result"] != "success":
        raise ValueError(f"Required change selector {selector} did not succeed")
    for job, flag in jobs.items():
        selected = needs[selector].get("outputs", {}).get(flag)
        if selected not in ("true", "false"):
            raise ValueError(f"Required change selector omitted {flag}")
        result = needs[job]["result"]
        if result != "success" and (selected == "true" or result != "skipped"):
            raise ValueError(f"Required check {job} did not succeed: {result}")


def output(values):
    with open(os.environ["GITHUB_OUTPUT"], "a") as stream:
        stream.writelines(
            f"{key}={str(value).lower() if isinstance(value, bool) else value}\n"
            for key, value in values.items()
        )


def main():
    parser = argparse.ArgumentParser()
    sub = parser.add_subparsers(dest="command", required=True)
    sub.add_parser("plan")
    sub.add_parser("changes")
    sub.add_parser("validation-barrier")
    p = sub.add_parser("required-checks")
    p.add_argument(
        "group", choices=("website", "other-apps", "firmware", "recognition")
    )
    p = sub.add_parser("pack")
    p.add_argument("bundle", type=Path)
    p.add_argument("inventory", type=Path)
    for command in ("unpack", "verify"):
        p = sub.add_parser(command)
        p.add_argument("bundle", type=Path)
        p.add_argument("run_id")
    p = sub.add_parser("browser-list")
    p.add_argument("inventory", type=Path)
    p.add_argument(
        "group",
        choices=[*(group["name"] for group in BROWSER_GROUPS), *STABILITY_GROUPS],
    )
    p.add_argument("destination", type=Path)
    p = sub.add_parser("coverage")
    p.add_argument("inventory", type=Path)
    p.add_argument("reports", type=Path)
    args = parser.parse_args()
    if args.command == "plan":
        event = json.loads(Path(os.environ["GITHUB_EVENT_PATH"]).read_text())
        event_name = os.environ["GITHUB_EVENT_NAME"]
        release = event_name == "push" and os.environ["GITHUB_REF"] == "refs/heads/main"
        site_required = website_required(event_name, changed_paths(event))
        run_id, artifact = (
            ("", "")
            if release or event_name == "pull_request"
            else reusable(os.environ["GITHUB_REPOSITORY"], inputs())
        )
        output(
            {
                "release": release,
                "reuse": bool(run_id),
                "site_required": site_required,
                "run_id": run_id,
                "artifact_id": artifact,
                "tree": inputs()["source_tree"],
                "browser_matrix": json.dumps({"include": BROWSER_GROUPS}),
            }
        )
        summary = (
            "No website inputs changed. Website build and tests are not required.\n"
            if not site_required
            else (
                f"Reuse verified validation from https://github.com/{os.environ['GITHUB_REPOSITORY']}/actions/runs/{run_id}.\n"
                if run_id
                else (
                    "Build and publish the merged website.\n"
                    if release
                    else "Run the complete build and validation.\n"
                )
            )
        )
        print(summary.strip())
        if os.environ.get("GITHUB_STEP_SUMMARY"):
            with open(os.environ["GITHUB_STEP_SUMMARY"], "a") as stream:
                stream.write(summary)
    elif args.command == "changes":
        paths = changed_paths(
            json.loads(Path(os.environ["GITHUB_EVENT_PATH"]).read_text())
        )
        targets = {
            "terminal": ("musical-terminal", "other-apps"),
            "demos": ("musical-dioxus", "other-apps"),
            "feather": ("musical-feather-m0", "firmware"),
            "stm32": ("musical-stm32", "firmware"),
            "esp-embassy": ("musical-adafruit-sparkle-embassy", "firmware"),
            "esp-idf": ("musical-adafruit-sparkle-idf", "firmware"),
        }
        result = {
            name: affected(paths, package, workflow)
            for name, (package, workflow) in targets.items()
        }
        result["demos"] |= affected(paths, "musical-wasm", "other-apps")
        result["recognition"] = recognition_affected(paths)
        result["firmware_tools"] = (
            any(result[name] for name in ("feather", "stm32", "esp-embassy", "esp-idf"))
            or paths is None
            or any(path.startswith("tools/firmware/") for path in paths)
        )
        for group, names in (
            ("rust", ("feather", "stm32")),
            ("esp", ("esp-embassy", "esp-idf")),
        ):
            result[group] = any(result[name] for name in names)
            result[group + "_matrix"] = json.dumps(
                {
                    "include": [
                        {"package": name, "directory": targets[name][0]}
                        for name in names
                        if result[name]
                    ]
                }
            )
        output(result)
    elif args.command == "validation-barrier":
        require_website_validation(json.loads(os.environ["CI_NEEDS"]))
        print("Complete website validation or exact trusted reuse verified.")
    elif args.command == "required-checks":
        require_checks(args.group, json.loads(os.environ["CI_NEEDS"]))
        print(f"All applicable {args.group} checks passed.")
    elif args.command == "pack":
        pack(args.bundle, args.inventory)
    elif args.command == "unpack":
        unpack(args.bundle, args.run_id)
    elif args.command == "verify":
        verify(args.bundle, inputs(), args.run_id)
    elif args.command == "browser-list":
        cases = browser_list(json.loads(args.inventory.read_text()), args.group)
        args.destination.write_text("\n".join(cases) + "\n")
    else:
        reports = sorted(args.reports.rglob("report.json"))
        if len(reports) != len(BROWSER_GROUPS):
            raise ValueError("Expected every browser group report")
        coverage(args.inventory, reports)


if __name__ == "__main__":
    main()
