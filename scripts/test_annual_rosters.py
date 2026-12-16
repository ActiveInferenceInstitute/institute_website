"""Compare the two annual SAB listings with each other and every built locale."""

from html.parser import HTMLParser
import json
from pathlib import Path
import re
import unittest


ROOT = Path(__file__).resolve().parents[1]
PAGES = ROOT / "src/content/pages/institute"
SAB = "scientific-advisory-board"


class Article(HTMLParser):
    """Read only the designated article, excluding profile cards and past cohorts."""

    def __init__(self, anchor):
        super().__init__()
        self.anchor = anchor
        self.inside = False
        self.tag = None
        self.headings = []
        self.paragraphs = []

    def handle_starttag(self, tag, attrs):
        if tag == "article":
            self.inside = dict(attrs).get("id") == self.anchor
        if self.inside and tag in ("h2", "p"):
            self.tag = tag
            self.parts = []

    def handle_data(self, data):
        if self.tag:
            self.parts.append(data)

    def handle_endtag(self, tag):
        if tag == "article":
            self.inside = False
        if tag == self.tag:
            target = self.headings if tag == "h2" else self.paragraphs
            target.append(" ".join("".join(self.parts).split()))
            self.tag = None


def read_roster(paragraphs):
    # English uses a colon. Translations enclose the same list in parentheses
    # and sometimes finish the sentence after the closing parenthesis.
    rows = []
    for text in paragraphs:
        match = re.fullmatch(r"([^:（(]+)(?::\s*(.+)\.|[（(]([^）)]+)[）)].*)", text)
        if not match:
            continue
        numbers = re.findall(r"\d+", match[1])
        if len(numbers) != 2:
            continue
        year, count = numbers
        names = (match[2] or match[3]).replace(", and ", ", ").split(", ")
        if int(count) != len(names) or len(set(names)) != len(names) or not all(names):
            raise ValueError(f"{year} reports {count} advisors but lists {len(set(names))} distinct names")
        rows.append((year, names))
    if len(rows) != 1:
        raise ValueError(f"Expected one annual roster, found {len(rows)}")
    return rows[0]


class AnnualRosterTests(unittest.TestCase):
    def test_annual_sab_across_sources_and_rendered_locales(self):
        sections = json.loads((PAGES / f"{SAB}.json").read_text(encoding="utf-8"))["sections"]
        [members] = [s for s in sections if re.fullmatch(r"Members \(\d{4}\)", s["heading"])]
        year, names = read_roster(members["body"].split("\n\n"))
        self.assertEqual(members["heading"], f"Members ({year})")

        structure = json.loads((PAGES / "structure.json").read_text(encoding="utf-8"))
        [summary] = [s for s in structure["sections"] if s["heading"] == "Scientific Advisory Board"]
        self.assertEqual(read_roster(summary["body"].split("\n\n")), (year, names))

        languages = json.loads((ROOT / "src/i18n/locales.json").read_text(encoding="utf-8"))
        for locale in languages["locales"]:
            code = locale["code"]
            base = ROOT if code == languages["defaultLocale"] else ROOT / code
            for slug, anchor in [("", SAB), (SAB, f"members-{year}")]:
                page = base / "structure" / slug / "index.html"
                with self.subTest(page=page.relative_to(ROOT)):
                    article = Article(anchor)
                    article.feed(page.read_text(encoding="utf-8"))
                    if slug == SAB:
                        self.assertEqual(len(article.headings), 1)
                        self.assertEqual(re.findall(r"\d+", article.headings[0]), [year])
                    self.assertEqual(read_roster(article.paragraphs), (year, names))

    def test_rejects_missing_duplicate_and_inconsistent_lists(self):
        row = "For 2030 there are 2 advisors: Alex One, and Kim Two."
        for paragraphs in ([], [row, row], [row.replace("2 advisors", "3 advisors")],
                           [row.replace("Kim Two", "Alex One")]):
            with self.subTest(paragraphs=paragraphs), self.assertRaises(ValueError):
                read_roster(paragraphs)

    def test_past_names_cannot_mask_an_incorrect_translation(self):
        article = Article("members-2030")
        article.feed('<article id="members-2030"><p>2030年 2名（Alex One, Lee Three）。</p></article>'
                     '<article id="archive"><p>2029年 2名（Alex One, Kim Two）。</p></article>')
        self.assertEqual(read_roster(article.paragraphs), ("2030", ["Alex One", "Lee Three"]))
        self.assertNotEqual(read_roster(article.paragraphs), ("2030", ["Alex One", "Kim Two"]))
