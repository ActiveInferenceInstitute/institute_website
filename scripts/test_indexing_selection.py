"""The full gate and focused export command must each exercise indexing once."""

import json
from pathlib import Path
import re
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

    def test_documented_gate_list_matches_the_full_gate(self):
        scripts = json.loads((ROOT / "package.json").read_text())["scripts"]
        gates = [part.removeprefix("npm run ") for part in scripts["check"].split(" && ")]
        code = re.compile(r"`(check:[\w:-]+)`")

        index = (ROOT / "INDEX.md").read_text()
        listed = re.search(r"`npm run check` runs (\d+) offline sub-gates[^:]*:(.*?)\. See", index, re.S)
        self.assertEqual((int(listed[1]), code.findall(listed[2])), (len(gates), gates))

        readme = re.search(r"`npm run check` runs all (\d+)\s+offline sub-gates", (ROOT / "README.md").read_text())
        self.assertEqual(int(readme[1]), len(gates))

        reference = (ROOT / "docs/operations/GATES_AND_VALIDATION.md").read_text()
        chain = reference.split("## Gate Chaining", 1)[1].split("```")[1]
        self.assertEqual(re.findall(r"^(check:[\w:-]+) ", chain, re.M), gates)

        # These two tables have their own order and describe check:syntax in the text above them.
        for path in ("AGENTS.md", ".agents/skills/institute-website/Workflows/RunGates.md"):
            with self.subTest(path=path):
                table = re.findall(r"^\| `(check:[\w:-]+)` \|", (ROOT / path).read_text(), re.M)
                self.assertEqual(sorted(["check:syntax", *table]), sorted(gates))
