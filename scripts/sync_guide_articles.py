"""Project a reviewed, visible Guide capture into structured reading material.

See data/README.md. Work only from the public outline and per-view projections.
Never copy the raw captures, formula definitions, signed images or row objects.
"""
import argparse
import json
import re
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "data/guide-articles.json"
EMAIL = re.compile(r"[\w.+-]+@[\w.-]+\.[\w-]+")
TOKEN = re.compile(r'<formula id="([^"]+)">(.*?)</formula>|(!?)\[([^\]]*)\]\((https?://[^\s()]+(?:\([^()]*\)[^\s()]*)*)\)|https?://[^\s<>\]]+', re.S)
BLOCK = re.compile(r'<block id="([^"]+)"[^>]*>((?:(?!<block ).)*?)</block>', re.S)
PUBLIC_HOSTS = {"doi.org", "github.com", "arxiv.org", "youtu.be", "youtube.com", "zenodo.org",
                "mdpi.com", "readthedocs.io"}
BAD = re.compile(r"coda\.io|docs\.superhuman\.com|/blobs/|[?&](token|key|auth|sig|pwd|t)=|(?:grid|canvas|section)-[\w-]{10}|(?:^|\s)ref\{", re.I)
EXCLUDE = {"Row","Sync account","Synced","Row url","Citation check","Abstract","Date Added","Tag key",
           "Contact","Contacts","Email","Image","ORCID","Partner Logo","Token","Link target"}
FIELDS = set("""Work|Type|Year|Program|Category|Program/Project|Description|Impact Enabled by Support|Model|What it shows|States|File|Name|Guide page|License|Focus Area|Challenge and risk|Related directions|Question|Stage|Key Actions|Outcomes|Group|Direction|Method|Intended outputs|Expected effect|Related focus areas|Event|Start (US Pacific time)|End (US Pacific time)|Repeats|Support Level|Example Task/Result|Task Category|Task|Item #|Title|Source Link|Authors|Venue / Journal|Peer Reviewed?|Open Access?|Domain Category|Sponsorship level|Benefits|Position|Starting date|Livestreams|Overview|Project page|Type of project|Project title|One sentence description|Public page|Open to participation|Synchronous meetings|Implementation|Good for|Language|In GNN|GNN examples|Works|Docs|Code|Paper|Full name|Description for site|Website|Affiliations|URL|Module|What it covers|What the GNN program does|Works with|Status|Answer|Domain|Resources|Papers|Recordings|Covers|Topic|Kind|Domain page|Public resources|Partner Description|Link|Partnership description|Dates|Contribution sought|Details|More information""".split("|"))


def read(path):
    return json.loads(path.read_text(encoding="utf8"))


def clean(s):
    s = re.sub(r'\[([^\]]*)\]\(mailto:[^)]*\)', r'\1', str(s), flags=re.I)
    s = EMAIL.sub(lambda m: "Institute contact" if m[0].lower()=="blanket@activeinference.institute" else "the contact listed in the interactive guide", str(s))
    # Preserve the scientific terms in the original article and paper titles.
    s = re.sub(r'(?i)(?<!global )(?<!neuronal )\bworkspaces?\b', 'project materials', s)
    s = s.replace("on the AII discord as well work with the tool ", "on the Institute Discord and use a collaborative editor.")
    s = s.replace(" similar con coda.io", "")
    s = re.sub(r'(?i)\bcoda\.io\b', 'the collaborative editor', s)
    s = re.sub(r'(?i)\bcoda\b' , 'the guide', s)
    # Distinguish bibliographic pagination from retired site page references.
    s = s.replace("Volume 50, 2024, Pages 4-6, ISSN", "Volume 50, 2024, pp. 4–6, ISSN")
    s = s.replace("MIT Press, 2022, pages 296, £35.00", "MIT Press, 2022, 296 pp., £35.00")
    return s.replace("\u200b", "").replace("\ufeff", "")


def project(folder):
    guide = read(ROOT / "data/guide-pages.json")
    pages = {p["number"]: p for p in guide["pages"]}
    maps = read(folder / "maps.json")
    if list(pages) != [p["num"] for p in maps] or len(pages) != guide["count"]:
        raise ValueError("Visible outline does not match the reviewed page list")
    keys = {p[k][-6:]: p["num"] for p in maps for k in ("canvasUri","pageUri")}
    sources = {x["url"].rstrip("/"): x["id"] for x in read(ROOT / "src/content/live-sources.json")["sources"]
               if x.get("ok") and not BAD.search(x["url"])}
    captures = {n: read(folder / "in" / f"{n}.json") for n in pages}
    headings = {}
    for p in maps:
        n = p["num"]
        if p["title"] != pages[n]["title"] or p["subtitle"] != pages[n]["description"] or captures[n]["pageUri"] != p["pageUri"]:
            raise ValueError(f"Stale or mismatched capture {n}")
        headings[n] = {key[-6:]: (idx, clean(body.lstrip("# ").split("<")[0]).strip())
                       for idx, (key, body) in enumerate(BLOCK.findall(captures[n]["content"]), 1)
                       if re.match(r"^#{1,4} ", body)}

    def link(label, url):
        label = clean(label) if label and not re.match(r"(?:https?:|mailto:)", label) else ""
        if not isinstance(url, str) or not url.startswith("https://"):
            return label
        dest = urlsplit(url)
        match = re.search(r'_su([\w-]{6})', dest.path)
        n = None
        if dest.hostname in ("coda.io","docs.superhuman.com") and "/_do5M5iYau8H/" in dest.path and match:
            n = keys.get(match[1])
        if dest.hostname == "guide.activeinference.institute" and dest.path.rsplit("-", 1)[-1].isdigit():
            n = int(dest.path.rsplit("-",1)[-1])
        if n in pages:
            section = headings[n].get(dest.fragment[-6:])
            label = label or (section[1] if section else "") or clean(pages[n]["title"])
            return {"label": label, "page": n, **({"heading": section[0]} if section else {})}
        if BAD.search(url) or dest.username or dest.port or EMAIL.search(url):
            return label or "Open the interactive guide"
        host = dest.hostname or ""
        if url.rstrip("/") in sources:
            return {"label": label or host, "source": sources[url.rstrip("/")]}
        if any(host == x or host.endswith("." + x) for x in PUBLIC_HOSTS) and len(url) <= 500:
            if host.endswith("doi.org") and not re.match(r"/10\.\d{4,9}/",dest.path):
                return label or "Source in the interactive guide"
            return {"label": label or (dest.path[1:] if host.endswith("doi.org") else host), "url": url}
        return label or "Source in the interactive guide"

    def parts(s, formulas=None):
        fragments = []
        pos = 0
        for m in TOKEN.finditer(s):
            if m.start() > pos:
                fragments.append(clean(s[pos:m.start()]))
            fid, caption, image, label, url = m.groups()
            if fid:
                v = (formulas or {}).get(fid)
                if isinstance(v, dict) and v.get("type") in ("slate","urlref","embed"):
                    fragments.extend(values(v))
                else:
                    fragments.extend(parts(caption))
            elif image:
                if label.strip() and not re.fullmatch(r"(?i)(?:image|picture|screenshot)[^ ]*\.(png|jpg|jpeg)",label.strip()):
                    fragments.append("Illustration · " + clean(label))
            elif url:
                fragments.append(link(label, url))
            else:
                raw = m[0].rstrip(".,;:)")
                fragments.extend([link("", raw), m[0][len(raw):]])
            pos = m.end()
        fragments.append(clean(s[pos:]))
        return [v for v in fragments if v != ""]

    def values(v):
        if v is None:
            return []
        if isinstance(v, list):
            return [x for i, item in enumerate(v) for x in ([" · "] if i else []) + values(item)]
        if isinstance(v, bool):
            return ["Yes" if v else "No"]
        if not isinstance(v, dict):
            return parts(str(v))
        typ = v.get("type")
        if typ == "slate":
            return values(v["root"]["children"])
        if "children" in v:
            return [x for sub in v["children"] for x in values(sub)]
        if "text" in v:
            return parts(v["text"])
        if typ == "embed":
            return ["Interactive material is available in the original guide."]
        if typ == "urlref":
            return [link(v.get("name",""), v.get("url"))]
        if typ == "objref" and v.get("refType") == "canvas":
            n = keys.get(v["objectId"][-6:])
            return [{"label": clean(pages[n]["title"]), "page": n}] if n in pages else []
        if typ == "num":
            return [str(v["scalar"])]
        if typ == "dt":
            return [v.get("input","")]
        return parts(str(v.get("name") or ""))

    pool = []
    row_index = {}
    articles = []
    for n, capture in captures.items():
        formulas = {x["formulaUri"].split("/")[-1]: x.get("value") for x in capture.get("formulas",[])}
        tables = {}
        for j, table in enumerate(capture["tables"]):
            key = table["tableUri"].split("/")[-1]
            if len(table["views"]) != 1:
                raise ValueError(f"Check the public views on {n}")
            if n == 179 and table["name"] == "AII Settings":
                tables[key] = {"kind":"facts"}
                continue
            public = read(folder / "tables" / f"{n}-{j}-0.json")
            view = table["views"][0]
            columns = {c["columnId"]: c["name"] for c in table["columns"]}
            allowed = [columns[k] for k in view["orderedColumnIds"] if k not in view["hiddenColumnIds"]
                       and columns[k] in FIELDS - EXCLUDE]
            if public["cols"] != allowed or not allowed or public["name"] != table["name"]:
                raise ValueError(f"Review visible columns of {n} / {j}")
            ids = []
            for row in public["rows"]:
                if len(row) != len(allowed):
                    raise ValueError("Column count changed")
                cells = [values(v) for v in row]
                token = json.dumps(cells, sort_keys=True)
                if token not in row_index:
                    row_index[token] = len(pool)
                    pool.append(cells)
                ids.append(row_index[token])
            if len(ids) != table["rowCount"] and not (n == 171 and view["sharedFilter"] and len(ids) == public.get("visibleCount")):
                raise ValueError(f"Incomplete view on {n}")
            tables[key] = {"kind":"table","name":clean(public["name"]), "columns":allowed, "rows":ids}
        blocks = []
        for i,(key,raw) in enumerate(BLOCK.findall(capture["content"]),1):
            if key in tables:
                blocks.append(tables.pop(key))
                continue
            if key.startswith(("grid-","table-")):
                raise ValueError(f"Unknown view on {n}")
            if raw.startswith("```"):
                code = raw.partition("\n")[2].removesuffix("```").strip()
                blocks.append({"kind":"code","text":clean(code)})
                continue
            raw = raw.strip()
            raw = re.sub(r"!\[(.*?)\]\(https://coda\.io/blobs/[^)]+\)", lambda m: "Illustration · " + m[1].replace("\\", "") if not re.fullmatch(r"(?i)(?:image|picture|screenshot)[^ ]*\.(png|jpg|jpeg)",m[1]) else "", raw)
            if n == 161:
                raw = "Browse the linked notes in Obsidian through the interactive guide. The parent page explains how to use the collection."
            if n in (234,235,236,237,238,239,240,241) and "open it in its own tab" in raw:
                raw = "Open the interactive guide to use the embedded document. Access to member material may require sign-in." if "sign in" in raw else "Open the interactive guide to use the embedded document and follow its links."
            if n in (234,235,236,237,238,239,240,241) and any(f'id="{fid}"' in raw and isinstance(v,dict) and v.get("type")=="embed" for fid,v in formulas.items()):
                continue
            if not raw or raw in ("---","|||"):
                continue
            heading = re.match(r"^#{1,4} ",raw)
            items = parts(raw[heading.end():] if heading else raw, formulas)
            if n in (11,12,154,157):
                items = [next(iter(capture["tables"]))["name"] if x == "Open the interactive guide" else x for x in items]
            if items and any(isinstance(x,dict) or x.strip() for x in items):
                blocks.append({"kind":"heading","index":i,"items":items} if heading else {"kind":"text","items":items})
        # The public original contains an embed. Give readers an independent way
        # into its subject using the corresponding public project or course.
        context = {
            161: ("Choose a concept in the linked notes, compare its definition with the Ontology and check the paper cited in the note. ",159),
            234: ("Compare a term’s definition, examples and translations using the same English entry. For model notation, follow the project’s link to Generalized Notation Notation. ",103),
            235: ("Active Blockference combines cadCAD and Active Inference to model complex systems. Start with the project documentation and follow an example from an individual agent to a collective outcome. ",116),
            236: ("Search by session title to compare a transcript with the original recording. The public project lists the repository, processing tools and recording archive. ",102),
            237: ("The 2023 introductory course explores how cultural landscapes can be studied with Active Inference. The course page links the syllabus and recordings in sequence. ",114),
            238: ("Chris Fields taught this six-session course in 2023. Follow the discussion of quantum information and physical interaction alongside the recorded lectures. ",112),
            239: ("The 2022 study examined a historical sample of papers about Active Inference and the Free Energy Principle. Use the published analysis to interpret the vocabulary in this dataset. ",111),
            240: ("Compare an embodied model with observations of a robot. The field reviews below connect the choice of model to the evidence a research team can collect. ",84),
            241: ("To follow the group’s work in Julia, start with one model and an observation, then examine how the observation changes the inferred state. The learning group lists worked examples and meeting information. ",113),
        }
        if n in context:
            intro, parent = context[n]
            blocks.insert(0, {"kind":"text","items":[intro, {"label":pages[parent]["title"],"page":parent}]})
        # Operational details can change independently of a reading edition.
        # Keep the function of each office, with the current record one click away.
        if n in (79, 90, 233):
            history = False
            reviewed = []
            for block in blocks:
                items = block.get("items", [])
                first = items[0] if items and isinstance(items[0], str) else ""
                if n == 79 and block["kind"] == "heading":
                    history = first == "Previous officers"
                    if history:
                        reviewed.extend([block, {"kind":"text","items":["Open the interactive guide", " for current and previous appointments and dates of service."]}])
                        continue
                if history:
                    continue
                if n == 79 and re.match(r"^- \*\*(President|Vice-President|Secretary|Treasurer)\*\*", first):
                    if len(items) < 5 or not str(items[4]).startswith(") "):
                        raise ValueError("Check the public role description")
                    block["items"] = [first, items[4][2].upper() + items[4][3:], *items[5:]]
                if n == 90 and first.startswith("**For your records**"):
                    block["items"] = ["**For your records** · ", items[1], ". ", "Open the interactive guide", " for tax and mailing details."]
                if n == 233 and first.startswith("- **Legal name and EIN**"):
                    block["items"] = ["- **Legal name** · ", items[1], ". ", "Open the interactive guide", " for current registration details."]
                if n == 233 and first.startswith("- **Officers**"):
                    block["items"] = ["- **Officers** · See ", {"label":"roles and duties", "page":79}, " and the interactive guide for current appointments."]
                reviewed.append(block)
            blocks = reviewed
        if tables or not blocks:
            raise ValueError(f"Missing content or unplaced table on {n}")
        articles.append({"number":n,"blocks":blocks})
    return {"edition":guide["exportedAt"],"articles":articles,"rows":pool}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("capture",type=Path)
    parser.add_argument("--check",action="store_true")
    args = parser.parse_args()
    result = project(args.capture)
    # One line per article and per shared row keeps updates reviewable.
    dump = lambda v: json.dumps(v,ensure_ascii=False,separators=(",",":"))
    text = '{"edition":'+dump(result["edition"])+',"articles":[\n'+',\n'.join(map(dump,result["articles"]))+'],\n"rows":[\n'+',\n'.join(map(dump,result["rows"]))+']}\n'
    if BAD.search(text) or EMAIL.search(text):
        raise ValueError("Review a restricted address or identifier")
    if args.check:
        if OUT.read_text(encoding="utf8") != text:
            raise ValueError("Article data is stale")
    else:
        OUT.write_text(text,encoding="utf8")
    print(len(result["articles"]), "articles,", len(result["rows"]), "distinct rows")


if __name__ == "__main__":
    main()
