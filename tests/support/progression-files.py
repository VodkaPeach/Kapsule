"""Read the optional PG_FILES downloads using independent parsers and renderers."""

import csv
import io
import json
from pathlib import Path
import re
import subprocess
import sys
import tempfile
import zipfile

import jsonschema
from lxml import etree, html
import mistune
import openpyxl
from PIL import Image, ImageChops, ImageStat


def tables(folder):
    with (folder / "沉船打捞.csv").open(encoding="utf-8-sig", newline="") as source:
        header, *records = csv.reader(source)
    sheet = openpyxl.load_workbook(folder / "沉船打捞.xlsx").active
    assert list(sheet.values) == [tuple(row) for row in [header, *records]]
    assert sheet.freeze_panes == "A2" and sheet.auto_filter.ref == f"A1:L{len(records) + 1}"
    assert not any(cell.data_type == "f" for row in sheet for cell in row)
    assert any("自行制造" in r and "废金属 × 10块" in r for r in records)
    assert any("走查报告" in r and "补足材料并制造" in r and "废金属 8 → 0" in "".join(r) for r in records)
    assert any("检查" in r and "待解析" in "".join(r) for r in records)

    parse = mistune.create_markdown(plugins=["table"])
    doc = html.fromstring(parse((folder / "沉船打捞.md").read_text(encoding="utf-8")))
    assert not doc.xpath("//script|//img")
    rows = []
    for table in doc.xpath("//table"):
        section = table.getprevious().text_content()
        assert [cell.text_content() for cell in table.xpath("thead/tr/th")] == header[1:]
        for row in table.xpath("tbody/tr"):
            rows.append([section] + [cell.text_content() for cell in row])
    assert rows == records
    levels = openpyxl.load_workbook(folder / "区间.xlsx").active.values
    assert [int(r[3]) for r in levels if r[0] == "等级体系"] == list(range(20, 51))
    print("PASS CSV, XLSX, Markdown", len(records), "rows", len(header), "columns", len(doc.xpath("//table")), "sections")


def rules(folder):
    def load(path):
        return json.loads(path.read_text(encoding="utf-8"))

    schema = load(Path(__file__).resolve().parents[2] / "docs/ai/workspace.schema.json")
    validator = jsonschema.Draft202012Validator(schema)
    full = load(folder / "沉船打捞.progression.json")
    part = load(folder / "区间.progression.json")
    validator.validate(full)
    validator.validate(part)
    assert (part["growthScope"]["from"], part["growthScope"]["to"]) == (20, 50)
    formula = load(folder / "公式.progression.engine.json")
    numeric = load(folder / "沉船打捞.progression.engine.json")
    assert not validator.is_valid(numeric)
    assert numeric["type"] == "kapsule-progression-engine" and numeric["values"] == "levels"
    assert formula["values"] == "formula"
    ids = [r["id"] for r in full["growthItems"]]
    assert len(ids) == 9 and [r["id"] for r in numeric["growthItems"]] == ids
    curve = formula["growthCurves"][0]
    assert curve["kind"] == "linear"
    values = [curve["base"] + i * curve["step"] for i in range(100)]
    assert numeric["growthCurves"][0]["values"] == values
    assert numeric["growthTracks"][0]["levelValues"] == {str(i + 2): n for i, n in enumerate(values)}
    assert not {"growthRuns", "growthVersions", "growthPresets", "growthProfiles"} & numeric.keys()
    assert numeric["growthSettlements"][0]["amount"] == 25 and numeric["growthResets"][0]["scope"] == "all"

    doc = html.fromstring((folder / "沉船打捞.html").read_text(encoding="utf-8"))
    assert not doc.xpath("//*[@src or @href]") and doc.xpath('//meta[@http-equiv="Content-Security-Policy"]')
    book = json.loads(doc.get_element_by_id("data").text)
    assert {n["id"] for group in book["groups"] for n in group["nodes"]} == set(ids)
    assert len(book["walk"]["growthPlans"]) == 3
    print("PASS editable and engine JSON, HTML, 100 XP levels, matching IDs and rules")


def drawings(folder):
    graphic = etree.parse(folder / "沉船打捞.svg").getroot()
    assert graphic.tag.endswith("}svg") and not graphic.xpath('//*[local-name()="script"]')
    labels = "".join(graphic.itertext())
    assert all(text in labels for text in ["获得切割器", "废金属 × 10块", "撤离"])
    count = len(graphic)
    assert count > 1 and int(graphic.get("height")) == count * 1600
    with Image.open(folder / "研究.png") as png:
        assert png.size == (2400, 1600)
        png.verify()
    pdf = folder / "沉船打捞.pdf"
    info = subprocess.check_output(["pdfinfo", pdf], text=True)
    assert int(re.search(r"Pages:\s+(\d+)", info)[1]) == count
    assert re.search(r"JavaScript:\s+no", info)
    worst = 0
    with tempfile.TemporaryDirectory(dir=folder) as tmp, zipfile.ZipFile(folder / "沉船打捞.zip") as archive:
        assert len(archive.namelist()) == count and archive.testzip() is None
        subprocess.run(["pdftoppm", "-scale-to", "900", "-png", pdf, Path(tmp) / "page"], check=True)
        pages = sorted(Path(tmp).glob("page-*.png"))
        assert len(pages) == count
        for i, page in enumerate(pages, 1):
            png = Image.open(io.BytesIO(archive.read(f"growth-{i:03}.png"))).convert("RGB")
            proof = Image.open(page).convert("RGB")
            assert png.size == (2400, 1600) and proof.size == (900, 600)
            assert max(ImageStat.Stat(proof).stddev) > 12, page
            diff = ImageChops.difference(proof, png.resize(proof.size))
            worst = max(worst, *ImageStat.Stat(diff).mean)
            assert worst < 10, (page, worst)
    print("PASS SVG, PDF and PNG", count, "sheets, worst mean channel difference", round(worst, 3))


if __name__ == "__main__":
    if not __debug__ or len(sys.argv) != 2:
        raise SystemExit("Run python3 tests/support/progression-files.py PG_FILES_DIRECTORY without -O")
    root = Path(sys.argv[1])
    tables(root)
    rules(root)
    drawings(root)
