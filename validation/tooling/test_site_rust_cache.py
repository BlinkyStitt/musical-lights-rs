"""Release-only outputs must not masquerade as complete validation build caches."""

import os
import re
import subprocess
import tempfile
import textwrap
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


class SiteRustCacheTests(unittest.TestCase):
    def keys(self, profile):
        source = (ROOT / ".github/actions/cache-site-rust/action.yml").read_text()
        match = re.search(r"      run: \|\n(.*?)(?=    - name:)", source, re.DOTALL)
        assert match is not None
        with tempfile.TemporaryDirectory() as directory:
            output = Path(directory) / "output"
            result = subprocess.run(
                ["bash", "-c", textwrap.dedent(match[1])],
                env=dict(
                    os.environ,
                    CACHE_PROFILE=profile,
                    CACHE_EXACT="Linux-X64-nightly-locked-source",
                    CACHE_LOCKS="Linux-X64-nightly-locked-",
                    CACHE_TOOLCHAIN="Linux-X64-nightly-",
                    GITHUB_OUTPUT=str(output),
                ),
                check=False,
                capture_output=True,
                text=True,
            )
            values = (
                dict(line.split("=", 1) for line in output.read_text().splitlines())
                if output.exists()
                else {}
            )
            return result.returncode, values

    def test_release_and_validation_cache_scopes_do_not_overlap(self):
        keys = {}
        for profile in ("release", "validation"):
            with self.subTest(profile=profile):
                code, values = self.keys(profile)
                self.assertEqual(code, 0)
                self.assertTrue(values["exact"].startswith(values["locks"]))
                self.assertTrue(values["locks"].startswith(values["toolchain"]))
                keys[profile] = set(values.values())
        self.assertTrue(keys["release"].isdisjoint(keys["validation"]))

    def test_unknown_profiles_cannot_emit_fallback_keys(self):
        for profile in ("", "unknown", "release\nexact=validation-key"):
            with self.subTest(profile=profile):
                code, values = self.keys(profile)
                self.assertNotEqual(code, 0)
                self.assertEqual(values, {})


if __name__ == "__main__":
    unittest.main()
