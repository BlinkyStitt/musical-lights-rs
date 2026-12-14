"""A cache hit can skip transfer only after checking the producer's exact bytes."""

import hashlib
import os
import re
import subprocess
import tempfile
import textwrap
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


class GpuBrowserCacheTests(unittest.TestCase):
    def test_only_verified_archive_bytes_skip_the_download(self):
        source = (ROOT / ".github/workflows/validate.yml").read_text()
        match = re.search(
            r"      - name: Verify the GPU browser cache\n.*?        run: \|\n"
            r"(.*?)(?=      - name:)",
            source,
            re.DOTALL,
        )
        assert match is not None
        script = textwrap.dedent(match[1])
        content = b"pinned browser archive bytes"
        expected = hashlib.sha256(content).hexdigest()
        for case, data, hit in (
            ("exact", content, True),
            ("corrupt", b"wrong archive", False),
            ("missing", None, False),
        ):
            with self.subTest(case=case), tempfile.TemporaryDirectory() as directory:
                root = Path(directory)
                archive = root / ".ci/gpu-browser-archive/gpu-browser-binaries.tar.gz"
                archive.parent.mkdir(parents=True)
                if data is not None:
                    archive.write_bytes(data)
                output = root / "output"
                result = subprocess.run(
                    ["bash", "-c", script],
                    cwd=root,
                    env=dict(
                        os.environ, EXPECTED_SHA=expected, GITHUB_OUTPUT=str(output)
                    ),
                    capture_output=True,
                    text=True,
                    check=True,
                )
                self.assertEqual(output.read_text().strip(), f"hit={str(hit).lower()}")
                self.assertEqual(archive.exists(), hit)
                if hit:
                    self.assertEqual(archive.read_bytes(), content)
                    self.assertIn("skip artifact download", result.stdout)
                else:
                    self.assertIn("use verified artifact fallback", result.stdout)


if __name__ == "__main__":
    unittest.main()
