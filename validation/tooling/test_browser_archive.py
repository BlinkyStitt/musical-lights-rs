"""Durable downloads must fail closed and retain verified destinations."""

import copy
import hashlib
import io
import json
import os
import tempfile
import unittest
from pathlib import Path
from typing import Any
from unittest.mock import Mock, patch

from validation import browser_archive as archive


class BrowserArchiveTests(unittest.TestCase):
    def setUp(self):
        self.blocks = dict(
            zip(archive.PARTS, (b"first", b"second", b"third", b"fourth"), strict=True)
        )
        self.data: dict[str, Any] = {
            "format": 1,
            "platform": "linux-x64",
            "image": "mcr.microsoft.com/playwright:v1.65.1-noble@sha256:" + "a" * 64,
            "archive": self.record(archive.ARCHIVE, b"".join(self.blocks.values())),
            "parts": [self.record(name, block) for name, block in self.blocks.items()],
        }

    @staticmethod
    def record(name, block):
        return {
            "name": name,
            "size": len(block),
            "sha256": hashlib.sha256(block).hexdigest(),
        }

    def response(self, url):
        return io.BytesIO(self.blocks[url.rsplit("/", 1)[1]])

    def test_committed_lock_matches_sdk_and_workflows(self):
        archive.load()

    def test_rejects_ambiguous_or_incomplete_manifests(self):
        mutations = [
            lambda d: d.update(format=True),
            lambda d: d.update(platform="linux-arm64"),
            lambda d: d.update(image=d["image"].split("@")[0]),
            lambda d: d["parts"].pop(),
            lambda d: d["parts"][0].update(name="../escape"),
            lambda d: d["parts"][0].update(size=True),
            lambda d: d["parts"][0].update(sha256="a" * 63),
            lambda d: d["archive"].update(size=d["archive"]["size"] + 1),
        ]
        for mutate in mutations:
            with self.subTest(mutate=mutate):
                data = copy.deepcopy(self.data)
                mutate(data)
                with self.assertRaises(ValueError):
                    archive.validate(data)

    def test_fetch_reassembles_parts_and_cleans_temporary_files(self):
        with tempfile.TemporaryDirectory() as directory:
            destination = Path(directory) / archive.ARCHIVE
            with patch.object(archive, "public_open", side_effect=self.response):
                archive.fetch(self.data, destination)
            self.assertEqual(destination.read_bytes(), b"".join(self.blocks.values()))
            self.assertEqual(list(Path(directory).iterdir()), [destination])

    def test_bad_part_or_whole_cannot_replace_previous_archive(self):
        for corruption in ("part", "whole", "oversize", "truncated"):
            with (
                self.subTest(corruption=corruption),
                tempfile.TemporaryDirectory() as directory,
            ):
                data = copy.deepcopy(self.data)
                if corruption == "whole":
                    data["archive"]["sha256"] = "0" * 64

                def response(url, corruption=corruption):
                    block = self.blocks[url.rsplit("/", 1)[1]]
                    if url.endswith(archive.PARTS[0]):
                        block = {
                            "part": b"wrong",
                            "oversize": b"too large",
                            "truncated": b"x",
                        }.get(corruption, block)
                    return io.BytesIO(block)

                destination = Path(directory) / archive.ARCHIVE
                destination.write_bytes(b"previous verified bytes")
                with (
                    patch.object(archive, "public_open", side_effect=response),
                    self.assertRaises(ValueError),
                ):
                    archive.fetch(data, destination)
                self.assertEqual(destination.read_bytes(), b"previous verified bytes")
                self.assertEqual(list(Path(directory).iterdir()), [destination])

    def test_only_missing_manifest_allows_bootstrap(self):
        with patch.object(archive, "public_open", side_effect=FileNotFoundError):
            self.assertFalse(archive.available(self.data))
        with patch.object(
            archive, "public_open", return_value=io.BytesIO(archive.encode(self.data))
        ):
            self.assertTrue(archive.available(self.data))
        for error in (RuntimeError("HTTP 403"), ValueError("bad redirect")):
            with (
                patch.object(archive, "public_open", side_effect=error),
                self.assertRaises(type(error)),
            ):
                archive.available(self.data)
        with (
            patch.object(archive, "public_open", return_value=io.BytesIO(b"{}")),
            self.assertRaises(ValueError),
        ):
            archive.available(self.data)

    def test_public_downloads_do_not_receive_publisher_credentials(self):
        with (
            patch.dict(os.environ, GH_TOKEN="secret", GITHUB_TOKEN="secret"),
            patch.object(archive, "build_opener") as opener,
        ):
            archive.public_open(archive.asset_url(self.data, archive.PARTS[0]))
            request = opener.return_value.open.call_args.args[0]
            self.assertIsNone(request.get_header("Authorization"))
            self.assertNotIn("secret", request.full_url)
            self.assertTrue(request.full_url.startswith("https://github.com/"))

    def test_non_main_publication_stops_before_io(self):
        for repository, ref in (
            (archive.REPOSITORY, "refs/pull/1/merge"),
            ("fork/repo", "refs/heads/main"),
        ):
            with (
                patch.dict(
                    os.environ,
                    GITHUB_REPOSITORY=repository,
                    GITHUB_REF=ref,
                    GITHUB_SHA="a" * 40,
                ),
                patch.object(archive, "gh") as gh,
            ):
                with self.assertRaises(ValueError):
                    archive.publish(self.data)
                gh.assert_not_called()

    def test_published_incomplete_archive_is_never_modified(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            folder = root / ".ci/gpu-browser-archive"
            folder.mkdir(parents=True)
            (folder / archive.ARCHIVE).write_bytes(b"".join(self.blocks.values()))
            for name, block in self.blocks.items():
                (root / name).write_bytes(block)
            with (
                patch.dict(
                    os.environ,
                    GITHUB_REPOSITORY=archive.REPOSITORY,
                    GITHUB_REF="refs/heads/main",
                    GITHUB_SHA="a" * 40,
                ),
                patch.object(archive.subprocess, "check_output", return_value="a" * 40),
                patch.object(
                    archive.subprocess, "run", return_value=Mock(returncode=0)
                ),
                patch.object(
                    archive, "gh", return_value={"id": 42, "draft": False, "assets": []}
                ) as gh,
                self.assertRaisesRegex(ValueError, "incomplete"),
            ):
                archive.publish(self.data, root)
            self.assertEqual(gh.call_count, 1)
            self.assertEqual(gh.call_args.args[0][0], "api")

    def test_api_arrays_are_decoded_for_draft_lookup(self):
        result = Mock(returncode=0, stdout="[]", stderr="")
        with patch.object(archive.subprocess, "run", return_value=result):
            self.assertEqual(archive.gh(["api", "releases"], "gh"), [])

    def test_draft_lookup_scans_all_pages_without_a_published_tag(self):
        draft = {
            "id": 42,
            "tag_name": archive.tag(self.data),
            "draft": True,
            "assets": [],
        }
        with patch.object(archive, "gh", side_effect=[None, [{}] * 100, [draft]]) as gh:
            self.assertEqual(archive.find_release(self.data, "gh"), draft)
            self.assertIn("page=2", gh.call_args.args[0][1])
        with (
            patch.object(archive, "gh", side_effect=[None, [draft, draft]]),
            self.assertRaises(ValueError),
        ):
            archive.find_release(self.data, "gh")

    def test_new_and_resumed_drafts_use_numeric_release_ids(self):
        for resume in (False, True):
            with (
                self.subTest(resume=resume),
                tempfile.TemporaryDirectory() as directory,
            ):
                root = Path(directory)
                folder = root / ".ci/gpu-browser-archive"
                folder.mkdir(parents=True)
                (folder / archive.ARCHIVE).write_bytes(b"".join(self.blocks.values()))
                for name, block in self.blocks.items():
                    (root / name).write_bytes(block)
                release: dict[str, Any] = {
                    "id": 42,
                    "tag_name": archive.tag(self.data),
                    "draft": True,
                    "assets": [],
                }
                files = {
                    record["name"]: record
                    for _, record in archive.expected_files(self.data, root)
                }
                commands = []

                def gh(
                    args,
                    executable,
                    allow_missing=False,
                    commands=commands,
                    release=release,
                    resume=resume,
                    files=files,
                ):
                    commands.append(args)
                    if args[0] == "api":
                        if "/tags/" in args[1]:
                            return None
                        if "?per_page=" in args[1]:
                            return [release] if resume else []
                        if args[1:3] == ["--method", "POST"]:
                            body = json.loads(Path(args[-1]).read_text())
                            self.assertTrue(body["draft"])
                            self.assertTrue(body["prerelease"])
                            self.assertEqual(body["make_latest"], "false")
                            self.assertEqual(body["target_commitish"], "a" * 40)
                            return release
                        self.assertTrue(args[1].endswith("/releases/42"))
                        return release
                    if args[1] == "upload":
                        name = Path(args[3]).name
                        record = files[name]
                        release["assets"].append(
                            {
                                "name": name,
                                "state": "uploaded",
                                "size": record["size"],
                                "digest": "sha256:" + record["sha256"],
                            }
                        )
                    elif args[1] == "edit":
                        self.assertEqual(len(release["assets"]), 6)
                        release["draft"] = False
                    else:
                        self.fail(f"Unexpected publication command: {args[:2]}")

                def response(url):
                    name = url.rsplit("/", 1)[1]
                    return io.BytesIO(
                        archive.encode(self.data)
                        if name == archive.INDEX
                        else self.blocks[name]
                    )

                with (
                    patch.dict(
                        os.environ,
                        GITHUB_REPOSITORY=archive.REPOSITORY,
                        GITHUB_REF="refs/heads/main",
                        GITHUB_SHA="a" * 40,
                    ),
                    patch.object(
                        archive.subprocess, "check_output", return_value="a" * 40
                    ),
                    patch.object(
                        archive.subprocess, "run", return_value=Mock(returncode=0)
                    ),
                    patch.object(archive, "gh", side_effect=gh),
                    patch.object(archive, "public_open", side_effect=response),
                ):
                    archive.publish(self.data, root)
                self.assertFalse(release["draft"])
                self.assertEqual(
                    sum(a[0:3] == ["api", "--method", "POST"] for a in commands),
                    0 if resume else 1,
                )
                self.assertEqual(
                    sum(a[0] == "api" and "/tags/" in a[1] for a in commands), 1
                )

    def test_existing_asset_mismatch_fails_verification(self):
        record = self.data["archive"]
        correct = {
            "name": record["name"],
            "size": record["size"],
            "state": "uploaded",
            "digest": "sha256:" + record["sha256"],
        }
        files = [(Path("unused"), record)]
        self.assertTrue(archive.verify_assets({"assets": [correct]}, files))
        self.assertFalse(archive.verify_assets({"assets": []}, files))
        for field, value in (
            ("state", "new"),
            ("size", 1),
            ("digest", "sha256:" + "0" * 64),
        ):
            with self.subTest(field=field), self.assertRaises(ValueError):
                archive.verify_assets(
                    {"assets": [dict(correct, **{field: value})]}, files
                )


if __name__ == "__main__":
    unittest.main()
