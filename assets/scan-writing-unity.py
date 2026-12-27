#!/usr/bin/env python3
"""Offline, read-only discovery of player-facing strings in a Unity Assets folder.

Only Python 3.9+ standard libraries are used. A match is evidence for review,
never a decision about approval, full build coverage, or runtime behavior.
"""

import argparse
import csv
import fnmatch
import hashlib
import io
import json
import os
import re
import sys
import xml.etree.ElementTree as ET
from collections import Counter
from pathlib import Path

TYPE = "kapsule-writing-report"
EXT = {
    ".cs": "script",
    ".unity": "scene",
    ".prefab": "prefab",
    ".uxml": "ui",
    ".asset": "config",
    ".json": "config",
    ".txt": "config",
    ".xml": "config",
    ".csv": "locale",
    ".tsv": "locale",
    ".yaml": "config",
    ".yml": "config",
    ".srt": "locale",
    ".vtt": "locale",
}
for media, suffixes in (
    ("image", "apng jpg jpeg png tga tif tiff psd webp bmp svg gif exr"),
    ("voice", "wav ogg mp3 aac aif aiff m4a flac"),
    ("runtime", "mp4 webm mov dll bundle"),
):
    for suffix in suffixes.split():
        EXT["." + suffix] = media
SOURCES = ("script", "scene", "prefab", "ui", "config", "locale", "image", "voice", "runtime", "other")
TEXT = re.compile(
    r"^(?:m_)?(?:text|localized|label|message|placeholder|prompt|title|tooltip|description|subtitle|"
    r"caption|dialogue|dialog|warning|displayname|hint|buttontext|playertext|正文|提示|描述|台词)$",
    re.IGNORECASE,
)
TEMP = re.compile(
    r"\b(?:TODO|TBD|FIXME|PLACEHOLDER|LOREM IPSUM)\b|待补|占位|临时文案|待填写", re.IGNORECASE
)
LOCALE = re.compile(r"^[a-z]{2}(?:[-_][a-zA-Z]{2,8})*$")
CONTROL = re.compile(r"[\x00-\x1f]")
MAX_FILE = 24 * 1024 * 1024
CS_TOKEN = re.compile(
    r"(?P<ignored>//[^\n]*|/\*[\s\S]*?\*/|\'(?:\\.|[^\'\\\n])*\')"
    r'|(?P<raw>\$*"{3}[\s\S]*?"{3})'
    r'|(?P<verbatim>(?:\$?@|@\$)"(?:[^"]|"")*")'
    r'|(?P<normal>\$?"(?:\\.|[^"\\\n])*")'
)
LOCALIZE = re.compile(
    r"(?:Localization\.Get|Localiz(?:e|er\.Get)|GetLocalizedString|GetString|"
    r"Kapsule(?:Text)?\.(?:Get|Text)|(?:Loc|I18n)\.(?:Get|T)|\b(?:Tr|L|T))\s*\(\s*$",
    re.IGNORECASE,
)
VISIBLE = re.compile(
    r"(?:\b(?:text|label|caption|tooltip|title|dialogue|placeholder|prompt|message|description|"
    r"heading|hint|subtitle|warning)\s*(?:\+?=)|\b(?:SetText|Show\w*|Toast|Notify|Dialog|"
    r"Say|Display\w*|Alert|SetLabel|Label|Button)\s*\()\s*$",
    re.IGNORECASE,
)
DEBUG = re.compile(
    r"(?:Debug\.(?:Log\w*|Assert)|Console\.Write\w*|Log\w*|Resources\.Load\w*|"
    r"Shader\.Find|GameObject\.Find|PlayerPrefs\.\w+)\s*\([^;]*$",
    re.IGNORECASE,
)


def digest(data):
    value = json.dumps(data, ensure_ascii=True, sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(value.encode()).hexdigest()


def label(text):
    text = str(text).strip()
    if (
        not text
        or len(text) > 240
        or CONTROL.search(text)
        or text in ("constructor", "__proto__", "prototype")
    ):
        raise ValueError("无效的工程标识、版本、范围或语言")
    return text


def field(row, *names):
    for key in names:
        value = row.get(key)
        if isinstance(value, (str, int)) and str(value).strip():
            return label(value)
    return ""


def unquote(value):
    value = value.strip()
    if value.startswith('"'):
        return json.loads(value)
    if value.startswith("'") and value.endswith("'"):
        return value[1:-1].replace("''", "'")
    if value in ("|", ">", "|-", ">-", "|+", ">+") or value.startswith(("[", "{")):
        raise ValueError("复合 YAML 字段需人工核对")
    return value


def decode_cs(token, style):
    if style == "raw":
        return token.lstrip("$")[3:-3]
    if style == "verbatim":
        return token[token.index('"') + 1 : -1].replace('""', '"')

    def convert(match):
        code = match[1]
        if code[0] in ("x", "u", "U"):
            return chr(int(code[1:], 16))
        return {
            "0": "\0",
            "n": "\n",
            "r": "\r",
            "t": "\t",
            "v": "\v",
            "b": "\b",
            "f": "\f",
            "a": "\a",
        }.get(code, code)

    value = re.sub(
        r"\\(u[\da-fA-F]{4}|U[\da-fA-F]{8}|x[\da-fA-F]{1,4}|.)", convert, token.lstrip("$")[1:-1]
    )
    # C# can spell one non-BMP character as two escaped UTF-16 code units.
    return value.encode("utf-16-le", "surrogatepass").decode("utf-16-le")


class Scanner:
    def __init__(self, args):
        self.args = args
        self.hits = []
        self.problems = []
        self.counts = Counter()
        self.files = []
        self.occurrences = Counter()
        self.path = self.source = self.anchor = ""

    def problem(self, why):
        self.problems.append({"source": self.source, "path": self.path, "reason": why})

    def add(
        self,
        text,
        kind,
        location,
        key,
        line=0,
        obj="",
        entry="",
        usage="",
        lang="",
        variant="",
        evidence="",
    ):
        text = str(text)
        if not text.strip() and kind not in ("reference", "dynamic", "free"):
            return
        if kind in ("literal", "unknown") and TEMP.search(text):
            kind = "temporary"
        language = label(lang or self.args.language)
        variant = label(variant or "default")
        stable = (self.anchor, str(location), str(key), language, variant)
        self.occurrences[stable] += 1
        fid = "hit-" + digest((stable, self.occurrences[stable]))[:32]
        self.hits.append(
            {
                "id": fid,
                "source": self.source,
                "path": self.path,
                "line": line,
                "object": str(obj),
                "field": str(key),
                "entryId": entry,
                "usageId": usage,
                "kind": kind,
                "text": text,
                "lang": language,
                "variant": variant,
                "evidence": evidence or str(location),
            }
        )

    def script(self, raw):
        # Mask comments first, preserving columns, to avoid treating disabled labels as live text.
        def mask(match):
            return re.sub(r"[^\n]", " ", match[0]) if match.lastgroup == "ignored" else match[0]

        data = CS_TOKEN.sub(mask, raw)
        lines = data.splitlines()
        occupied = set()
        line, last = 1, 0
        for match in CS_TOKEN.finditer(data):
            line += data.count("\n", last, match.start())
            last = match.start()
            if match.lastgroup == "ignored":
                continue
            token = match[0]
            text = decode_cs(token, match.lastgroup)
            before = data[max(0, match.start() - 500) : match.start()].rsplit(";", 1)[-1].strip()
            after = data[match.end() : match.end() + 100].lstrip()
            lhs = re.search(r"([\w.]+)\s*(?:\+?=|\()\s*$", before)
            key = lhs[1] if lhs else "string"
            context = lines[line - 1].strip()[:450]
            entry = ""
            if DEBUG.search(before):
                kind = "internal"
            elif LOCALIZE.search(before):
                kind = "reference"
                entry = label(text)
            elif (
                "$" in token[: token.index('"')]
                or after.startswith("+")
                or before.endswith("+")
                or re.search(
                    r"(?:string\.Format|Concat|Join|Append\w*)\s*\($|\+=$", before, re.IGNORECASE
                )
            ):
                kind = "dynamic"
            elif VISIBLE.search(before):
                kind = "literal"
            else:
                kind = "unknown"
            self.add(text, kind, "C#", key, line, entry=entry, evidence=context)
            occupied.add(line)
        for line, value in enumerate(lines, 1):
            if line in occupied:
                continue
            expression = re.search(
                r"([\w.]+\.text\s*\+?=|(?:SetText|ShowMessage|Toast)\s*\()\s*(.+)", value
            )
            if expression:
                raw_value = expression[2].split(";", 1)[0].strip()
                kind = (
                    "free"
                    if re.search(r"Generate|LLM|ChatGPT|AIResponse", raw_value, re.IGNORECASE)
                    else "dynamic"
                )
                self.add(
                    raw_value, kind, "C#", expression[1].strip(), line, evidence=value.strip()[:450]
                )
        if "/*" in CS_TOKEN.sub("", raw) or '"' in CS_TOKEN.sub("", raw):
            self.problem("存在未解析的注释、字符串或复杂插值")

    def unity(self, text):
        if not re.search(r"^(?:%YAML|--- !u!)", text, re.MULTILINE):
            raise ValueError("非文本 Unity 序列化资料或格式未知")
        segments = list(re.finditer(r"^--- !u!\d+ &(-?\d+).*?$", text, re.MULTILINE))
        names, blocks = {}, []
        for i, start in enumerate(segments):
            block = text[start.end() : segments[i + 1].start() if i + 1 < len(segments) else len(text)]
            rows = [
                (n, m[1], m[2])
                for n, line in enumerate(block.splitlines())
                if (m := re.match(r"^\s*(?:- )?([\w-]+):\s*(.*)$", line))
            ]
            fields = {k: v for _, k, v in rows}
            names[start[1]] = unquote(fields.get("m_Name", ""))
            blocks.append((start, rows, fields))
        if not blocks:
            raise ValueError("未找到可识别的序列化对象")
        base, previous = 1, 0
        for start, rows, fields in blocks:
            base += text.count("\n", previous, start.end())
            previous = start.end()
            obj = re.search(r"fileID:\s*(-?\d+)", fields.get("m_GameObject", ""))
            name = names.get(obj[1] if obj else start[1]) or start[1]
            entry = unquote(fields.get("writingEntry", ""))
            uid = unquote(fields.get("writingUsage", ""))
            for number, key, value in rows:
                if key == "m_KeyId":
                    entry = unquote(value)
                if (
                    key in ("m_Key", "m_TableEntryReference", "localizationKey", "textKey")
                    and value.strip()
                    and not value.startswith("{")
                ):
                    self.add(
                        "", "reference", start[1], key, base + number, name, label(unquote(value)), uid
                    )
                if TEXT.fullmatch(key):
                    self.add(
                        unquote(value),
                        "literal",
                        start[1],
                        key,
                        base + number,
                        name,
                        entry,
                        uid,
                        fields.get("writingLanguage", ""),
                        fields.get("writingVariant", ""),
                        "fileID " + start[1] + " · " + key,
                    )
                elif (
                    value
                    and not key.startswith("m_")
                    and not key.startswith("writing")
                    and re.search(r"[\u3400-\u9fff]", value)
                ):
                    self.add(value, "unknown", start[1], key, base + number, name)

    def config(self, obj, loc="root", line=0):
        if isinstance(obj, list):
            for i, value in enumerate(obj):
                self.config(value, loc + "/" + str(i), line)
        elif isinstance(obj, dict):
            entry = field(obj, "entryId", "writingEntry", "key", "id", "Key", "ID", "标识")
            usage = field(obj, "usageId", "writingUsage", "位置标识")
            language = field(obj, "lang", "language", "locale", "语言")
            variant = field(obj, "variant", "表达")
            place = usage or entry or loc
            for k, v in obj.items():
                if not isinstance(v, str):
                    self.config(v, loc + "/" + k, line)
                    continue
                if k in (
                    "entryId",
                    "writingEntry",
                    "key",
                    "Key",
                    "ID",
                    "id",
                    "标识",
                    "usageId",
                    "writingUsage",
                    "位置标识",
                    "lang",
                    "language",
                    "locale",
                    "语言",
                    "variant",
                    "表达",
                ):
                    continue
                pivot = LOCALE.fullmatch(k)
                if k in ("textKey", "writingId", "localizationKey"):
                    self.add("", "reference", place, k, line, loc, label(v), usage, language, variant)
                else:
                    kind = "literal" if pivot or TEXT.fullmatch(k) else "unknown"
                    self.add(
                        v, kind, place, k, line, loc, entry, usage, k if pivot else language, variant
                    )
        elif isinstance(obj, str):
            self.add(obj, "unknown", loc, "value", line)

    def xml(self, data):
        if re.search(r"<!ENTITY|<!DOCTYPE", data, re.IGNORECASE):
            raise ValueError("文档含外部声明，未解析")
        for i, el in enumerate(ET.fromstring(data).iter()):
            tag = el.tag.rsplit("}", 1)[-1]
            name = el.get("name", tag + "-" + str(i))
            for k, v in el.items():
                if TEXT.fullmatch(k):
                    self.add(
                        v,
                        "literal",
                        name,
                        k,
                        obj=tag,
                        entry=el.get("writing-entry", ""),
                        usage=el.get("writing-usage", ""),
                        evidence=name + " · " + k,
                    )
            if el.text and el.text.strip():
                self.add(
                    el.text.strip(), "literal" if TEXT.fullmatch(tag) else "unknown", name, tag, obj=tag
                )

    def scan_file(self, root, file):
        suffix = file.suffix.lower()
        self.source = EXT.get(suffix, "other")
        self.path = file.relative_to(root).as_posix()
        if self.args.include and not any(
            fnmatch.fnmatchcase(self.path, pat) for pat in self.args.include
        ):
            return
        self.counts[self.source] += 1
        self.anchor = self.path
        if file.is_symlink() or not file.is_file():
            return self.problem("未跟随符号链接或特殊文件")
        if self.source in ("image", "voice", "runtime", "other"):
            return self.problem("未解析二进制、图片、音频或未知资源，请人工核对")
        try:
            if file.stat().st_size > MAX_FILE:
                return self.problem("资源超过静态解析上限 24 MiB")
            meta = Path(str(file) + ".meta")
            if not meta.is_symlink() and meta.is_file() and meta.stat().st_size < 128 * 1024:
                guid = re.search(
                    r"^guid:\s*([\da-fA-F]{32})\s*$", meta.read_text("utf-8-sig"), re.MULTILINE
                )
                if guid:
                    self.anchor = guid[1].lower()
            data = file.read_bytes()
            self.files.append(
                {"source": self.source, "path": self.path, "digest": hashlib.sha256(data).hexdigest()}
            )
            raw = data.decode("utf-8-sig")
            if "\x00" in raw:
                raise ValueError("非文本资料")
            if suffix == ".cs":
                self.script(raw)
            elif suffix in (".unity", ".prefab", ".asset", ".yaml", ".yml"):
                self.unity(raw)
            elif suffix in (".uxml", ".xml"):
                self.xml(raw)
            elif suffix in (".tsv", ".csv"):
                table = csv.DictReader(
                    io.StringIO(raw, newline=""),
                    delimiter="," if suffix == ".csv" else "\t",
                    strict=True,
                )
                if not table.fieldnames or len(set(table.fieldnames)) != len(table.fieldnames):
                    raise ValueError("表头缺失或重复")
                for i, row in enumerate(table, 2):
                    if None in row or None in row.values():
                        raise ValueError("表格列数不一致")
                    self.config(row, str(i), i)
            elif suffix == ".json":
                self.config(json.loads(raw))
            else:
                for line, value in enumerate(raw.splitlines(), 1):
                    if not re.match(r"^(?:WEBVTT|\d+$|\d+:\d+.*-->)", value):
                        self.add(value, "unknown", str(line), "text", line)
        except (ValueError, OSError, csv.Error, ET.ParseError, RecursionError, OverflowError) as err:
            self.problem("解析失败 · " + type(err).__name__)

    def run(self, root):
        assets = root / "Assets"
        if not assets.is_dir() or assets.is_symlink():
            raise ValueError("请选择包含 Assets 文件夹的 Unity 工程目录")

        def problem(exc):
            self.source = "other"
            self.path = Path(exc.filename).relative_to(root).as_posix()
            self.problem("目录无法读取")

        for base, dirs, files in os.walk(assets, followlinks=False, onerror=problem):
            dirs.sort()
            for name in sorted(files + [n for n in dirs if (Path(base) / n).is_symlink()]):
                if not name.lower().endswith(".meta"):
                    self.scan_file(root, Path(base) / name)
        self.source = "runtime"
        self.path = ""
        self.problem("静态扫描无法核验运行时生成内容、最终排版与实机呈现")
        args = self.args
        sources = []
        for key in SOURCES:
            found = any(p["source"] == key for p in self.problems)
            status = (
                "incomplete" if found or args.include else "checked" if self.counts[key] else "empty"
            )
            sources.append({"key": key, "status": status, "count": self.counts[key]})
        report = {
            "type": TYPE,
            "version": 1,
            "engine": "Unity",
            "source": "scanner",
            "project": label(args.project),
            "revision": label(args.revision),
            "build": label(args.build) if args.build else "",
            "scope": label(args.scope),
            "partial": bool(args.include),
            "filters": args.include,
            "language": label(args.language),
            "files": self.files,
            "sources": sources,
            "problems": self.problems,
            "findings": self.hits,
        }
        report["id"] = "scan-" + digest(report)[:32]
        if args.previous:
            previous = json.loads(Path(args.previous).read_text("utf-8-sig"))
            if any(
                report[k] != previous.get(k) for k in ("type", "version", "project", "scope", "engine")
            ):
                raise ValueError("上次报告来自另一工程或检查范围")
            a = {v["id"]: v for v in previous["findings"]}
            b = {v["id"]: v for v in self.hits}
            report["changes"] = {
                "added": sorted(b.keys() - a.keys()),
                "removed": sorted(a.keys() - b.keys()),
                "changed": sorted(k for k in a.keys() & b.keys() if a[k] != b[k]),
                "previous": previous["id"],
            }
        return report


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("root", type=Path, help="Unity 工程根目录（含 Assets）")
    parser.add_argument("--project", required=True, help="稳定的游戏工程标识")
    parser.add_argument("--revision", required=True, help="本次检查的工程版本")
    parser.add_argument("--scope", default="all", help="约定的交付范围")
    parser.add_argument("--language", default="zh-CN")
    parser.add_argument("--build", default="")
    parser.add_argument(
        "--include", action="append", default=[], help="仅检查匹配的相对路径，报告标为局部"
    )
    parser.add_argument("--previous", help="可选的上次报告")
    parser.add_argument("--output", type=Path, help="新文件，必须位于游戏工程外。默认写入标准输出")
    args = parser.parse_args()
    root = args.root.resolve()
    try:
        if args.output and (args.output.resolve() == root or root in args.output.resolve().parents):
            raise ValueError("不能写入 Unity 工程，请指定工程外的新路径")
        report = Scanner(args).run(root)
        raw = json.dumps(report, ensure_ascii=False, indent=2) + "\n"
        if args.output:
            with args.output.open("x", encoding="utf-8") as output:
                output.write(raw)
        else:
            sys.stdout.buffer.write(raw.encode("utf-8"))
    except (ValueError, OSError, KeyError, TypeError, AttributeError) as err:
        parser.error(str(err))


if __name__ == "__main__":
    main()
