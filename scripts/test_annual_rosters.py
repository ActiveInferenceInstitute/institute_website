"""Check dated Board appointments and advisory cohorts in every built locale."""

from collections import Counter
from html import unescape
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
    def test_2027_board_roles_and_outgoing_names_stay_in_their_dated_articles(self):
        elected = [
            "Alexander Sabine", "Alianna J. Maren", "Ana Magdalena Hurtado",
            "Andrew Blake Pashea", "Edward Ober", "Pablo Fernandez-Maquieira", "Virginia Bleu Knight",
        ]
        officers = ["Daniel Friedman", "Alexandra Mikhailova"]
        departing = ["Ann Stapleton", "Austin Cook", "Ellynne Dec", "Vladimir Baulin"]
        prior = [
            "Alexander Sabine", "Alianna J. Maren", "Ana Magdalena Hurtado", "Ann Stapleton", "Austin Cook",
            "Daniel Friedman", "Edward Ober", "Ellynne Dec", "Virginia Bleu Knight", "Vladimir Baulin",
        ]
        names = set(elected + officers + prior + departing)
        languages = json.loads((ROOT / "src/i18n/locales.json").read_text())
        for locale in languages["locales"]:
            code = locale["code"]
            base = ROOT if code == languages["defaultLocale"] else ROOT / code
            with self.subTest(locale=code):
                board = Article("directors")
                board.feed((base / "structure/board-of-directors/index.html").read_text())
                summary = Article("board-of-directors")
                summary.feed((base / "structure/index.html").read_text())
                directors, nonvoting, outgoing = board.paragraphs
                self.assertIn(directors, summary.paragraphs[-2])
                # Only compare the dated paragraphs. A person's profile card or
                # earlier appointment cannot satisfy the new term's checks.
                for text, expected in (
                    (directors, elected), (nonvoting, officers), (outgoing, departing),
                    (summary.paragraphs[-2], elected + officers), (summary.paragraphs[-1], prior + departing),
                ):
                    found = Counter({name: text.count(name) for name in names if name in text})
                    self.assertEqual(found, Counter(expected))
                for text in (directors, summary.paragraphs[-2]):
                    self.assertIn("2027", text)
                for text in (outgoing, summary.paragraphs[-1]):
                    self.assertIn("2026", text)
                if code != "en":
                    # Translated lists use ASCII or full-width parentheses.
                    for text, lists in ((directors, [elected]), (outgoing, [departing]),
                                        (summary.paragraphs[-1], [prior, departing])):
                        groups = re.findall(r"[（(]([^）)]+)[）)]", text)
                        self.assertEqual([group.split(", ") for group in groups], lists)
                else:
                    for text, roster in ((directors, elected), (summary.paragraphs[-1], prior)):
                        self.assertIn(": " + ", ".join(roster[:-1]) + ", and " + roster[-1] + ".", text)
                    self.assertIn("1 January 2027", directors)
                    self.assertIn("31 December 2026", outgoing)
                    self.assertIn("ex officio, non-voting", nonvoting)
                    self.assertIn("Daniel Friedman (President and Treasurer)", nonvoting)
                    self.assertIn("Alexandra Mikhailova (Vice-President and Secretary)", nonvoting)

    def test_board_directory_shows_the_elected_directors_in_every_locale(self):
        elected = {
            "alexander-sabine", "alianna-maren", "ana-magdalena-hurtado", "andrew-pashea",
            "bleu-knight", "ed-ober", "pablo-fernandez-maquieira",
        }
        languages = json.loads((ROOT / "src/i18n/locales.json").read_text())
        for locale in languages["locales"]:
            code = locale["code"]
            base = ROOT if code == languages["defaultLocale"] else ROOT / code
            with self.subTest(locale=code):
                html = (base / "structure/board-of-directors/index.html").read_text()
                directory = html.split('id="current-members"', 1)[1].split("</section>", 1)[0]
                cards = re.findall(r'<li class="roster-member"><a href="[^"]*#member-([^"]+)"', directory)
                self.assertEqual(Counter(cards), Counter(elected))

    def test_past_cohort_description_names_roles_and_dated_appointments(self):
        description = json.loads(
            (ROOT / "src/content/instituteos/sab_cohorts.json").read_text(encoding="utf-8")
        )["description"]
        self.assertIn("Directory roles select current profiles", description)
        self.assertIn("dated articles establish the annual appointments", description)
        self.assertIn("current cohort is not listed here", description)

    def test_past_cohorts_render_once_in_source_order_without_the_annual_article(self):
        cohorts = json.loads((ROOT / "src/content/instituteos/sab_cohorts.json").read_text())["cohorts"]
        expected = [(row["year"], [person["name"] for person in row["members"]]) for row in cohorts]
        years = [year for year, _ in expected]
        self.assertEqual(years, sorted(set(years), reverse=True))
        counts = {year: len(members) for year, members in expected}
        self.assertEqual({y: counts[y] for y in range(2022, 2027)}, {2022: 16, 2023: 15, 2024: 35, 2025: 42, 2026: 32})
        languages = json.loads((ROOT / "src/i18n/locales.json").read_text())
        for locale in languages["locales"]:
            code = locale["code"]
            base = ROOT if code == languages["defaultLocale"] else ROOT / code
            with self.subTest(locale=code):
                html = (base / "structure" / SAB / "index.html").read_text()
                [annual] = re.findall(r'<article [^>]*id="members-(\d{4})"', html)
                self.assertLess(max(years), int(annual))
                self.assertEqual(html.count('id="past-cohorts"'), 1)
                history = html.split('id="past-cohorts"', 1)[1].split("</section>", 1)[0]
                self.assertEqual(re.findall(r'id="sab-(\d{4})"', html), list(map(str, years)))
                blocks = re.findall(r'id="sab-(\d{4})">(.*?)</ul>', history, re.DOTALL)
                actual = []
                for year, block in blocks:
                    labels = re.findall(r'<li class="roster-member"><(?:span|a)[^>]*>([^<]+)</', block)
                    actual.append((int(year), list(map(unescape, labels))))
                self.assertEqual(actual, expected)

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
