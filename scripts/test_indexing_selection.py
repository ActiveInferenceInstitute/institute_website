"""The full gate and focused export command must each exercise indexing once."""

import json
from pathlib import Path
import shlex
import unittest

ROOT = Path(__file__).resolve().parents[1]


def commands(scripts, name):
    """Expand the fail-fast npm chains used by this repository."""
    for part in scripts[name].split(" && "):
        args = shlex.split(part)
        if args[:2] == ["npm", "run"]:
            if len(args) != 3:
                raise ValueError(part)
            yield from commands(scripts, args[2])
        else:
            yield args


class IndexingSelectionTests(unittest.TestCase):
    def test_indexing_owners(self):
        scripts = json.loads((ROOT / "package.json").read_text())["scripts"]
        discovery = ["python3", "-m", "unittest", "discover", "-s", "scripts", "-p", "test_*.py"]
        focused = ["python3", "-m", "unittest", "scripts.test_indexing_controls"]
        indexing = "scripts/test_indexing.mjs"
        for gate, expected in (("check", discovery), ("check:export", focused)):
            with self.subTest(gate=gate):
                steps = list(commands(scripts, gate))
                self.assertEqual([step for step in steps if step[:3] == focused[:3]], [expected])
                files = [file for step in steps if step[:2] == ["node", "--test"] for file in step[2:]]
                self.assertEqual(files.count(indexing), 1)
                # A Node test used to start a second, hidden Python unittest run.
                for file in files:
                    self.assertNotIn("test_indexing_controls", (ROOT / file).read_text(), file)
