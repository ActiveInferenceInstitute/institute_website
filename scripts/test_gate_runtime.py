from pathlib import Path
import json
import os
import platform
import shutil
import subprocess
import sys
import tempfile
import unittest


ROOT = Path(__file__).resolve().parents[1]


class GateRuntimeTests(unittest.TestCase):
    def test_runtime_reports_match_and_rejects_python_path_drift(self):
        with tempfile.TemporaryDirectory() as temporary:
            fixture = Path(temporary)
            (fixture / "scripts").mkdir()
            for name in ("run.sh", "scripts/gates.mjs", "scripts/check_local_runtime.mjs"):
                shutil.copy2(ROOT / name, fixture / name)

            python = Path(sys.executable).resolve()
            (fixture / "bin").mkdir()
            (fixture / "bin/python3").symlink_to(python)
            env = {**os.environ, "PATH": str(fixture / "bin") + os.pathsep + os.environ["PATH"]}
            node = subprocess.check_output(["node", "-p", "process.versions.node"], text=True).strip()
            (fixture / ".node-version").write_text(node + "\n")

            for expected, status in ((platform.python_version(), 0), ("0.0.0", 1)):
                with self.subTest(expected=expected):
                    (fixture / ".python-version").write_text(expected + "\n")
                    result = subprocess.run([str(fixture / "run.sh"), "runtime"], env=env, capture_output=True, text=True)
                    self.assertEqual(result.returncode, status, result.stderr)
                    receipt = json.loads(result.stdout)
                    self.assertEqual(receipt["matches"], status == 0)
                    self.assertEqual(receipt["node"]["actual"], node)
                    self.assertEqual(receipt["python"]["expected"], expected)
                    self.assertEqual(receipt["python"]["actual"], platform.python_version())
                    self.assertEqual(Path(receipt["python"]["executable"]).resolve(), python)
