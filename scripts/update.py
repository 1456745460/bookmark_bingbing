#!/usr/bin/env python3
"""Parse a Netscape-exported bookmarks.html and generate assets/js/bookmarks.js."""

from __future__ import annotations

import argparse
import hashlib
import html
import json
import re
import shutil
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parents[1]
SOURCE_DIR = ROOT / "source"
SOURCE_FILE = SOURCE_DIR / "bookmarks.html"
SOURCE_JSON = SOURCE_DIR / "bookmarks.json"
PUBLIC_KEY = ROOT / "scripts" / "public_key.pem"
LOCK_SCRIPT = ROOT / "scripts" / "lock.mjs"
OUTPUT_FILE = ROOT / "assets" / "js" / "bookmarks.js"

TOKEN_RE = re.compile(
    r"(?P<folder><DT>\s*<H3\b[^>]*>(?P<folder_name>.*?)</H3>)"
    r"|(?P<link><DT>\s*<A\b(?P<link_attrs>[^>]*)>(?P<link_name>.*?)</A>)"
    r"|(?P<dl_open><DL\b[^>]*>)"
    r"|(?P<dl_close></DL>)",
    re.IGNORECASE | re.DOTALL,
)
ATTR_RE = re.compile(r'([A-Z_]+)\s*=\s*"([^"]*)"', re.IGNORECASE)
TAG_RE = re.compile(r"<[^>]+>")
PNG_RE = re.compile(r"data:image/png;base64,[A-Za-z0-9+/]+=*", re.IGNORECASE)

TITLE_SEPS = (" | ", " – ", " — ", " - ", " · ", " –", " |")


def parse_attrs(raw: str) -> dict[str, str]:
    return {key.upper(): value for key, value in ATTR_RE.findall(raw or "")}


def clean_text(raw: str) -> str:
    text = TAG_RE.sub("", raw or "")
    text = html.unescape(text)
    return re.sub(r"\s+", " ", text).strip()


def short_title(title: str, host: str) -> str:
    text = title.strip()
    if not text:
        return host or "未命名"
    for sep in TITLE_SEPS:
        if sep in text:
            left = text.split(sep, 1)[0].strip()
            if 1 < len(left) <= 32:
                text = left
                break
    if len(text) > 22:
        text = text[:21].rstrip() + "…"
    return text


def host_of(url: str) -> str:
    try:
        parsed = urlparse(url)
        return (parsed.hostname or "").lower()
    except Exception:
        return ""


def make_id(url: str) -> str:
    return hashlib.sha1(url.encode("utf-8")).hexdigest()[:12]


def parse_netscape(html_text: str) -> list[dict]:
    # offset 表示此文件夹前有多少条直属书签，可还原文件夹和链接的交错顺序。
    categories = []
    stack = []
    pending = None
    root = {"id": "root", "label": "未分类", "items": []}
    for match in TOKEN_RE.finditer(html_text):
        kind = match.lastgroup
        parent = stack[-1] if stack else root
        if kind == "folder":
            pending = clean_text(match.group("folder_name")) or "未命名文件夹"
        elif kind == "dl_open":
            if pending is None:
                stack.append(parent)
                continue
            folder = {
                "id": f"folder-{len(categories)}",
                "label": pending,
                "parentId": parent["id"],
                "offset": len(parent["items"]),
                "items": [],
            }
            categories.append(folder)
            stack.append(folder)
            pending = None
        elif kind == "dl_close":
            pending = None
            if stack:
                stack.pop()
        elif kind == "link":
            attrs = parse_attrs(match.group("link_attrs"))
            url = html.unescape(attrs.get("HREF", "")).strip()
            scheme = re.sub(r"[\s\x00-\x1f]", "", url).lower()
            if not url or scheme.startswith(("javascript:", "place:", "data:", "vbscript:")):
                continue
            title = clean_text(match.group("link_name"))
            host = host_of(url)
            add_date = attrs.get("ADD_DATE", "")
            item = {
                "id": make_id(url),
                "title": title or host or url,
                "shortTitle": short_title(title, host),
                "url": url,
                "host": host,
                "addDate": int(add_date) if add_date.isdigit() else None,
            }
            icon = attrs.get("ICON", "")
            if PNG_RE.fullmatch(icon):
                item["icon"] = icon
            parent["items"].append(item)
    if root["items"]:
        categories.insert(0, root)
    return categories


def reuse_icons(categories: list[dict]) -> None:
    # 只复用相同主机的本地 PNG，优先使用本次导出的图标。
    try:
        previous = json.loads(SOURCE_JSON.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        previous = {}
    cached = {}
    for cat in previous.get("categories", []) + categories:
        for item in cat["items"]:
            if item.get("host") and PNG_RE.fullmatch(item.get("icon", "")):
                cached[item["host"]] = item["icon"]
    for cat in categories:
        for item in cat["items"]:
            if item["host"] in cached:
                item.setdefault("icon", cached[item["host"]])


def write_encrypted(payload: dict, output: Path) -> None:
    """Hand the parsed payload to the Node locker; never write plaintext JS."""
    if not PUBLIC_KEY.is_file():
        raise FileNotFoundError(
            f"缺少公钥：{PUBLIC_KEY.relative_to(ROOT)}\n"
            "先生成密钥对：node scripts/lock.mjs keygen"
        )

    result = subprocess.run(
        ["node", str(LOCK_SCRIPT), "encrypt", "--in", "-", "--out", str(output)],
        input=json.dumps(payload, ensure_ascii=False).encode("utf-8"),
        cwd=ROOT,
        check=False,
        capture_output=True,
    )
    if result.returncode != 0:
        message = result.stderr.decode("utf-8", "replace").strip()
        raise RuntimeError(f"加密失败：{message or 'scripts/lock.mjs 退出码 ' + str(result.returncode)}")
    for line in result.stdout.decode("utf-8", "replace").splitlines():
        if line.startswith("公钥指纹"):
            print(line)


def resolve_input(path_arg: str | None) -> Path:
    if path_arg:
        candidate = Path(path_arg).expanduser().resolve()
        if not candidate.is_file():
            raise FileNotFoundError(f"找不到书签文件：{candidate}")
        return candidate
    if SOURCE_FILE.is_file():
        return SOURCE_FILE
    raise FileNotFoundError(
        "未指定书签文件，且 source/bookmarks.html 不存在。\n"
        "用法：python3 scripts/update.py /path/to/bookmarks.html"
    )


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="用浏览器导出的 bookmarks.html 更新导航数据")
    parser.add_argument("html", nargs="?", help="Netscape 格式书签 HTML（Chrome/Edge/Firefox 导出）")
    args = parser.parse_args(argv)

    src = resolve_input(args.html)
    SOURCE_DIR.mkdir(parents=True, exist_ok=True)
    text = src.read_text(encoding="utf-8", errors="replace")
    if "NETSCAPE-Bookmark-file" not in text and "<DT>" not in text:
        print("警告：文件看起来不像浏览器导出的书签 HTML。", file=sys.stderr)

    categories = parse_netscape(text)
    total = sum(len(cat["items"]) for cat in categories)
    if not total:
        print("解析结果为空，请确认导出格式为 Netscape HTML。", file=sys.stderr)
        return 1

    reuse_icons(categories)
    payload = {
        "generatedAt": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "sourceFile": SOURCE_FILE.name,
        "total": total,
        "categories": categories,
    }
    try:
        # 先在同一文件系统中生成完整密文，最后替换线上使用的数据文件。
        with TemporaryDirectory(prefix=".update-", dir=SOURCE_DIR) as temp:
            encrypted = Path(temp) / OUTPUT_FILE.name
            cache = Path(temp) / SOURCE_JSON.name
            exported = Path(temp) / SOURCE_FILE.name
            write_encrypted(payload, encrypted)
            cache.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
            cache.chmod(0o600)
            if src.resolve() != SOURCE_FILE.resolve():
                shutil.copy2(src, exported)
                exported.replace(SOURCE_FILE)
            cache.replace(SOURCE_JSON)
            encrypted.replace(OUTPUT_FILE)
    except (OSError, RuntimeError) as exc:
        print(str(exc), file=sys.stderr)
        return 1

    print(f"已更新 {payload['total']} 条书签（RSA-OAEP + AES-256-GCM 加密）")
    print(f"源文件：{SOURCE_FILE.relative_to(ROOT)}（本地保留，不提交）")
    for cat in payload["categories"]:
        print(f"  {cat['label']}: {len(cat['items'])}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
