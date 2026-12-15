"""Offline integration checks with a Chromium browser and a small userscript API fixture."""

import json
import os
import unittest
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
BUNDLE = ROOT / "userscripts" / "all.user.js"
SCRIPTS = [*ROOT.glob("*.js"), *sorted(p for p in BUNDLE.parent.glob("*.user.js") if p != BUNDLE)]
HTML = """<!DOCTYPE html><meta charset="utf-8"><title>Example page</title>
<style>body {height:3000px} #pane {height:65px;overflow:auto} #pane div {height:1300px}</style>
<p id="phrase">C++ &amp; 世界</p><div id="banner">Banner</div>
<div id="pane"><div>Article</div></div>
<div id="search"><div class="g"><a href="https://example.org/a"><h3>Result one</h3></a></div></div>
<table><thead><tr><th>Name</th><th>Price</th></tr></thead>
<tbody><tr><td>Tea</td><td>12</td></tr><tr><td>Tea, green</td><td>2</td></tr>
<tr><td>Coffee</td><td>7</td></tr></tbody></table>
<main><div contenteditable="true" role="textbox"></div></main>
<video></video><img alt="Example" src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='120' height='80'/%3E">
"""
BOOT = """() => {
    const attach = Element.prototype.attachShadow;
    Element.prototype.attachShadow = function (init) {
        return attach.call(this, this.dataset.desk ? {mode: 'open'} : init);
    };
    window.commands = {};
    window.tabs = [];
    window.store = {};
    window.GM_getValue = (key, fallback) => store[key] ?? fallback;
    window.GM_setValue = (key, value) => store[key] = value;
    window.GM_registerMenuCommand = (name, action) => commands[name] = action;
    window.GM_setClipboard = text => window.copied = text;
    window.GM_openInTab = (url, options) => tabs.push({url, options});
    window.GM_addStyle = css => {
        const style = document.createElement('style');
        style.textContent = css;
        document.head.append(style);
        return style;
    };
}"""


class Userscripts(unittest.TestCase):
    scripts = SCRIPTS

    @classmethod
    def setUpClass(cls):
        cls.pw = sync_playwright().start()
        cls.browser = cls.pw.chromium.launch(executable_path=os.getenv("CHROMIUM"))

    @classmethod
    def tearDownClass(cls):
        cls.browser.close()
        cls.pw.stop()

    def setUp(self):
        self.page = self.browser.new_page()
        self.page.set_default_timeout(2500)
        self.errors = []
        self.page.on("pageerror", lambda error: self.errors.append(str(error)))
        self.page.route("**/*", lambda route: route.fulfill(content_type="text/html", body=HTML))

    def tearDown(self):
        self.page.close()
        self.assertEqual(self.errors, [])

    def load(self, url="https://example.net/find?q=old+query&utm_source=x", storage=None):
        self.page.goto(url)
        self.page.evaluate(BOOT)
        self.page.evaluate("values => Object.assign(store, values)", storage or {})
        for path in self.scripts:
            self.page.evaluate("js => (0,eval)(js)", path.read_text())

    def launch(self, letter):
        self.page.keyboard.press(f"Alt+Shift+{letter}")
        self.page.locator("dialog[open]").wait_for()

    def button(self, name):
        return self.page.get_by_role("button", name=name, exact=True)

    def close(self):
        self.page.keyboard.press("Escape")
        self.page.locator("dialog[open]").wait_for(state="detached")

    def state(self, name):
        return self.page.evaluate("tool => JSON.parse(store[`desk:${tool}:1`]).data", name)

    def upload(self, name, path, content):
        with self.page.expect_file_chooser() as chooser:
            self.button(name).click()
        chooser.value.set_files({"name": path, "mimeType": "text/plain", "buffer": content})

    def test_legacy_search_groups_dedup_and_encoding(self):
        site = {"name": "First", "url": "https://one.org/?q={search}"}
        second = {"name": "Second", "url": "https://two.org/?q={searchtermPlus}"}
        self.load(storage={"mws-sites-v6-groups": json.dumps({"1": [site], "2": [site, second]}),
                           "mws-sites-v7-group-names": json.dumps({"1": "One", "2": "Two"})})
        self.launch("s")
        self.button("Two").click()
        self.page.get_by_placeholder("Search or type !alias …").fill("C++ & 四")
        self.button("Search · 2 ↵").click()
        self.assertEqual(self.page.evaluate("tabs.map(t=>t.url)"), [
            "https://one.org/?q=C%2B%2B%20%26%20%E5%9B%9B",
            "https://two.org/?q=C%2B%2B+%26+%E5%9B%9B"])
        self.assertEqual(len(self.state("search")["groups"]), 9)

    def test_restore_quick_add_and_alias(self):
        self.load()
        self.launch("s")
        self.button("Manage").click()
        backup = {"siteGroups": {"1": []}, "groupNames": {"1": "Restored"}}
        self.upload("Import", "backup.json", json.dumps(backup).encode())
        self.button("Replace").click()
        self.assertEqual(self.state("search")["groups"][0]["name"], "Restored")
        self.launch("s")
        self.button("Quick add").click()
        self.page.get_by_placeholder("Alias · e.g. yt").fill("find")
        self.button("Save site").click()
        self.page.get_by_placeholder("Search or type !alias …").fill("!find green")
        self.page.keyboard.press("Enter")
        self.assertIn("q=green", self.page.evaluate("tabs.at(-1).url"))

    def test_invalid_import_and_search_preferences(self):
        self.load()
        before = self.state("search")
        self.launch("s")
        self.button("Manage").click()
        invalid = {"siteGroups": {"1": [{"name": "Broken", "url": "invalid{searchterm}"}]}, "groupNames": {"1": "Broken"}}
        self.upload("Import", "invalid.json", json.dumps(invalid).encode())
        self.page.get_by_text("Import failed:", exact=False).wait_for()
        self.assertEqual(self.state("search"), before)
        self.button("Search options").click()
        self.page.get_by_label("Keep last 50 searches locally").check()
        self.button("Save").click()
        self.page.get_by_placeholder("Search or type !alias …").fill("café")
        self.page.keyboard.press("Enter")
        self.launch("s")
        self.button("History").click()
        self.button("Toggle favorite").click()
        self.button("Clear unstarred").click()
        self.assertEqual(self.state("search")["favorites"], ["café"])
        self.close()
        self.page.locator("#phrase").click(click_count=3)
        self.page.keyboard.press("Alt+Shift+1")
        self.assertEqual(self.page.evaluate("tabs.at(-1).url"), "https://www.google.com/search?q=C%2B%2B%20%26%20%E4%B8%96%E7%95%8C")

    def test_shortcuts_and_site_exclusions(self):
        self.load()
        self.launch("s")
        self.button("Preferences").click()
        self.page.get_by_placeholder("Press a key combination").press("Alt+Shift+y")
        self.page.get_by_label("Compact").check()
        self.page.get_by_label("Remember position").check()
        self.button("Save").click()
        self.launch("y")
        self.assertTrue(self.page.locator("[data-desk=search] .desk.dense").count())
        self.button("Preferences").click()
        self.page.get_by_placeholder("No exclusions").fill("example.net")
        self.button("Save").click()
        self.load(storage=self.page.evaluate("store"))
        self.page.keyboard.press("Alt+Shift+y")
        self.assertFalse(self.page.locator("dialog").count())
        self.assertTrue(self.page.evaluate("'Multi Search · Preferences' in commands"))

    def test_palette_cleaner_and_clipboard(self):
        self.load()
        self.launch("p")
        self.page.get_by_placeholder("Find a tool…").fill("clean")
        self.page.keyboard.press("Enter")
        self.button("Copy URL").click()
        self.assertEqual(self.page.evaluate("copied"), "https://example.net/find?q=old+query")
        self.close()
        self.page.locator("#phrase").click(click_count=3)
        self.button("Save").click()
        self.button("Save").click()
        self.button("Copy").click()
        self.assertEqual(self.page.evaluate("copied"), "C++ & 世界")
        self.assertEqual(self.state("shelf")["items"][0]["text"], "C++ & 世界")

    def test_table_sort_filter_and_csv(self):
        self.load()
        self.launch("t")
        self.page.get_by_placeholder("Filter visible rows").fill("Tea")
        self.button("Price").click()
        self.button("Copy column").click()
        self.assertEqual(self.page.evaluate("copied"), "2\n12")
        with self.page.expect_download() as download:
            self.button("Export CSV").click()
        self.assertEqual(download.value.path().read_text(encoding="utf-8-sig"),
                         '"Name","Price"\n"Tea, green","2"\n"Tea","12"')

    def test_notes_highlights_and_customization(self):
        self.load()
        self.launch("n")
        self.button("+ Note").click()
        self.page.get_by_placeholder("Private note or task").fill("<b>literal</b>")
        self.button("Save").click()
        self.assertEqual(self.page.locator("dialog p").inner_text(), "<b>literal</b>")
        self.close()
        self.launch("h")
        self.page.locator("dialog textarea").fill("C++, 世界")
        self.button("Apply").click()
        self.assertEqual(self.page.evaluate("CSS.highlights.get('desk-key-0').size"), 1)
        self.button("Clear highlights").click()
        self.launch("e")
        self.button("Pick element").click()
        self.page.locator("#banner").click()
        self.page.get_by_label("Hide this element").check()
        self.button("Apply to this site").click()
        self.assertFalse(self.page.locator("#banner").is_visible())
        self.button("Undo last rule").click()
        self.assertTrue(self.page.locator("#banner").is_visible())

    def test_auto_scroll_in_nested_pane(self):
        self.load()
        self.page.keyboard.press("Alt+Shift+a")
        self.button("Scroll options").click()
        self.button("Pick a pane").click()
        self.page.locator("#pane").click()
        self.button("Start").click()
        self.page.wait_for_function("document.querySelector('#pane').scrollTop > 5")
        self.page.keyboard.press("ArrowDown")
        self.assertTrue(self.button("Start").is_visible())

    def test_workspace_and_converter(self):
        self.load()
        self.launch("w")
        self.button("+ Workspace").click()
        self.page.get_by_placeholder("Workspace name").fill("My pages")
        self.button("Save").click()
        self.button("+ Add page").click()
        self.button("Save").click()
        self.button("Open · 1").click()
        self.assertEqual(self.page.evaluate("tabs[0].url"), self.page.url)
        self.launch("u")
        self.page.locator("dialog select").first.select_option("Temperature")
        self.page.get_by_placeholder("Amount").fill("100")
        self.button("Copy result").click()
        self.assertEqual(self.page.evaluate("copied"), "212 °F")
        self.page.locator("dialog select").first.select_option("Time")
        self.page.get_by_role("combobox", name="From", exact=True).select_option("America/New_York")
        self.page.get_by_role("combobox", name="To", exact=True).select_option("UTC")
        self.page.locator('dialog input[type=datetime-local]').fill("2025-07-01T08:00")
        self.assertIn("12:00", self.page.locator("dialog .preview").inner_text())

    def test_media(self):
        self.load()
        self.launch("i")
        self.button("Rotate").click()
        self.assertIn("rotate(90deg)", self.page.locator("dialog img").evaluate("e=>e.style.transform"))
        self.close()
        self.page.evaluate("document.querySelector('video').currentTime=32")
        self.launch("v")
        self.button("+ Mark now").click()
        self.page.get_by_placeholder("Moment name").fill("Start")
        self.button("Save").click()
        self.page.evaluate("document.querySelector('video').currentTime=0")
        self.button("00:00:32").click()
        self.assertEqual(self.page.evaluate("document.querySelector('video').currentTime"), 32)

    def test_discord_import_and_insertion(self):
        self.load("https://discord.com/channels/1/2")
        self.launch("d")
        self.upload("Import text", "discord_prompts.txt", (ROOT / "discord_prompts.txt").read_bytes())
        self.button("Import").click()
        self.assertGreater(len(self.state("discord")["templates"]), 100)
        self.page.get_by_placeholder("Search templates").fill("Loving the energy")
        self.button("Insert").first.click()
        self.assertIn("Loving the energy", self.page.locator("[contenteditable]").inner_text())

    def test_search_result_filter(self):
        self.load("https://www.google.com/search?q=tea")
        self.launch("r")
        self.button("Hide example.org").click()
        self.button("Apply").click()
        self.assertFalse(self.page.locator("#search a").is_visible())


class AllInOne(Userscripts):
    scripts = [BUNDLE]


if __name__ == "__main__":
    unittest.main()
