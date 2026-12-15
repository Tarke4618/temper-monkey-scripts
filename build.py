"""Build self-contained userscripts with no runtime dependencies."""

import argparse
import json
import sys
import zipfile
from pathlib import Path
from textwrap import indent

ROOT = Path(__file__).resolve().parent
SRC = ROOT / "src"
BUNDLE_URL = "https://raw.githubusercontent.com/Tarke4618/temper-monkey-scripts/main/userscripts/all.user.js"
ORIGINALS = {
    "search": ("Multi-search.js", "Multi-search", "19.0"),
    "scroll": ("Auto_scroll_with_gui.js", "Auto Scroll with Dropdown GUI", "3.0"),
    "discord": ("Discord_level_up.js", "Discord Auto Typer with Collapsible UI", "9.0"),
}
TOOLS = {
    "search": ("Multi Search", "S", "Search multiple custom groups and sites from one compact launcher."),
    "scroll": ("Smart Auto Scroll", "A", "Smooth, adjustable scrolling for pages and individual panes."),
    "discord": ("Discord Assistant", "D", "Prepare replies, organize templates and remember channel follow-ups."),
    "selection": ("Selection Toolbar", "X", "Act on selected text with a customizable floating toolbar."),
    "shelf": ("Clipboard Shelf", "C", "Save, pin and copy selected snippets in local folders."),
    "clean": ("Smart Link Cleaner", "L", "Preview and copy clean links as URLs, titles or Markdown."),
    "notes": ("Website Notes", "N", "Keep private page and site checklists with reminders."),
    "highlight": ("Multi-Keyword Highlighter", "H", "Find multiple terms in color, navigate hits and save keyword sets."),
    "results": ("Search Results Enhancer", "R", "Filter domains, mark opened results and save useful matches."),
    "video": ("Video Bookmarks", "V", "Name, save and revisit moments in HTML5 videos."),
    "images": ("Image Viewer Plus", "I", "Browse, pan, rotate and inspect images on the page."),
    "workspaces": ("Website Workspaces", "W", "Save and launch ordered collections of websites."),
    "convert": ("Unit & Time Converter", "U", "Convert selected measurements, times and currencies."),
    "customize": ("Website Customizer", "E", "Pick page elements to hide or restyle with reversible site rules."),
    "tables": ("Smart Table Tools", "T", "Filter, sort, total, copy and export HTML tables."),
    "palette": ("Command Palette", "P", "Find and open installed tools on this page."),
}


def read(name):
    return (SRC / name).read_text(encoding="utf8").strip()


def tool_config(key):
    title, shortcut, _ = TOOLS[key]
    return json.dumps(dict(id=key, title=title, key=shortcut))


def tool_source(key):
    source = read(f"tools/{key}.js")
    if key == "palette":
        catalog = {k: v[:2] for k, v in TOOLS.items() if k != key}
        source = "const catalog = " + json.dumps(catalog, indent=4) + ";\n\n" + source
    return source


def build_body(keys):
    parts = [read("core.js").replace("/* CSS */", read("style.css"))]
    if any(k in keys for k in ("scroll", "customize")):
        parts.append(read("picker.js"))
    if any(k in keys for k in ("discord", "notes")):
        parts.append(read("reminders.js"))
    if len(keys) == 1:
        key = keys[0]
        parts.insert(0, f"const tool = {tool_config(key)};")
        parts.append(tool_source(key))
    else:
        # Share the core code, but create fresh bindings and a storage key per tool.
        cases = []
        for key in keys:
            source = indent(tool_source(key), "        ")
            cases.append(f"    case '{key}': {{\n{source}\n        break;\n    }}")
        parts.append("switch (tool.id) {\n" + "\n".join(cases) + "\n}")
    body = "\n\n".join(parts)
    if "openTab(" in body:
        body += "\n\n" + read("open.js")
    if "copyText(" in body:
        body += "\n\n" + read("copy.js")
    if len(keys) == 1:
        return body
    configs = ",\n    ".join(tool_config(k) for k in keys)
    return f"""function startTool(tool) {{
{indent(body, '    ')}
}}

for (const tool of [
    {configs}
]) {{
    try {{ startTool(tool); }}
    catch (error) {{ console.error(`Could not start ${{tool.title}}`, error); }}
}}"""


def build(key):
    if key == "all":
        name, version = "Browser Tools — All in One", "1.0.0"
        description = "Install all browser tools together. Press Alt+Shift+P to open the Command Palette."
        body = build_body(list(TOOLS))
    else:
        title, _, description = TOOLS[key]
        _, name, version = ORIGINALS.get(key, (None, title, "1.0"))
        body = build_body([key])
    grants = ["GM_getValue", "GM_setValue", "GM_registerMenuCommand"]
    for api in ("GM_openInTab", "GM_setClipboard", "GM_xmlhttpRequest", "GM_addStyle"):
        if api in body:
            grants.append(api)
    match = "https://discord.com/channels/*" if key == "discord" else "*://*/*"
    metadata = [
        ("name", name), ("namespace", "http://tampermonkey.net/"),
        ("version", version), ("description", description), ("author", "sanju"),
        ("match", match), ("noframes", ""), ("run-at", "document-end"),
        *(("grant", g) for g in grants),
    ]
    if "GM_xmlhttpRequest" in grants:
        metadata.append(("connect", "api.frankfurter.dev"))
    if key == "all":
        metadata.extend([("downloadURL", BUNDLE_URL), ("updateURL", BUNDLE_URL)])
    header = "\n".join(f"// @{tag:<13}{value}".rstrip() for tag, value in metadata)
    return f"""// ==UserScript==
{header}
// ==/UserScript==

// Generated by build.py from src/ — edit the sources, then rebuild.
(() => {{
'use strict';
if (window.top !== window.self) return;
{body}
}})();
"""


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, help="Write every tool as an installable .user.js here")
    parser.add_argument("--zip", type=Path, help="Also package the installable scripts in a ZIP archive")
    parser.add_argument("--check", action="store_true", help="Check generated files without writing")
    args = parser.parse_args()
    stale = []
    # Keep the optional folder/ZIP of individual scripts free of duplicate installs.
    for key in (list(TOOLS) if args.out else [*TOOLS, "all"]):
        target = (args.out or ROOT / "userscripts") / f"{key}.user.js"
        if key in ORIGINALS and not args.out:
            target = ROOT / ORIGINALS[key][0]
        output = build(key)
        if target.exists() and target.read_text(encoding="utf8") == output:
            continue
        if args.check:
            stale.append(str(target))
        else:
            target.parent.mkdir(exist_ok=True, parents=True)
            target.write_text(output, encoding="utf8")
    if stale:
        sys.exit("Rebuild with python3 build.py: " + ", ".join(stale))
    if args.zip and not args.check:
        args.zip.parent.mkdir(exist_ok=True, parents=True)
        with zipfile.ZipFile(args.zip, "w", compression=zipfile.ZIP_DEFLATED) as bundle:
            for key in TOOLS:
                bundle.writestr(f"{key}.user.js", build(key))


if __name__ == "__main__":
    main()
