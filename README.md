# Browser tools for Tampermonkey and Violentmonkey

[![Install all 16 scripts](assets/install-all.svg)](https://raw.githubusercontent.com/Tarke4618/temper-monkey-scripts/main/userscripts/all.user.js)

Click the button and confirm **Install** in Tampermonkey or Violentmonkey. All 15 tools and the Command Palette install as **one userscript**. Reload your tabs and press **Alt + Shift + P** to find a tool.

**Switching from individual scripts?** Export any settings you want to keep, disable the individual copies, then import each backup in the matching tool’s preferences. The bundle has its own storage.

## Install or upgrade individual tools

1. In Tampermonkey or Violentmonkey, create a script, replace the entire editor contents with one of the linked files below, and save. For an existing script, replace its contents **in the same editor entry** to keep its storage. For a `.user.js` on GitHub, opening its **Raw** link also starts installation in supported managers.
2. Reload the page you want to use it on. Open the tool with its shortcut or from the userscript manager's menu. On Chromium, enable **Allow User Scripts** for the extension if required.
3. Use **⚙ Preferences** to set your shortcut, theme, accent, opacity, compact layout, motion, remembered position and site filters. Drag the header to move the panel. **Esc** closes it.

To build an installable folder and ZIP of all 16 files from a checkout, run:

```sh
python3 build.py --out dist --zip dist/browser-tools.zip
```

The archive contains individual `.user.js` files. Extract it to choose which tools to install. The three upgrades keep their old metadata names for compatibility.

## Tools and shortcuts

Each letter below uses **Alt + Shift**. Shortcuts can be changed independently. Press Backspace in the shortcut field to disable one.

| Key | Script | How to use it |
| --- | --- | --- |
| P | [Command Palette](userscripts/palette.user.js) | Search installed tools, navigate with ↑ / ↓ and open with Enter. Recent tools appear first. |
| S | [Multi Search v19](Multi-search.js) | Search a selection or typed phrase across any combination of sites and groups. |
| A | [Smart Auto Scroll v3](Auto_scroll_with_gui.js) | Show the draggable controller. Press the shortcut again to start or pause. Use **⋯** for direction, pane picker, timer and speed presets. |
| D | [Discord Assistant v9](Discord_level_up.js) | On Discord channel pages, search, favorite, preview and insert templates. Save channel links, notes and follow-ups. |
| X | [Selection Toolbar](userscripts/selection.user.js) | Choose actions for selected text. Copy, search, translate, define, change case or send to an installed companion tool. |
| C | [Clipboard Shelf](userscripts/shelf.user.js) | Save selected or pasted snippets, organize by folder, star, search, set expiry and copy. |
| L | [Smart Link Cleaner](userscripts/clean.user.js) | Preview a cleaned page, selected URL or last right-clicked link. Save per-domain rules and copy plain text or Markdown. |
| N | [Website Notes](userscripts/notes.user.js) | Add notes and checklist items to one page or an entire domain. Filter open tasks, set colors and schedule reminders. |
| H | [Multi-Keyword Highlighter](userscripts/highlight.user.js) | Enter comma-separated phrases, save named sets and jump between color-coded matches. Optionally run on this site. |
| R | [Search Results Enhancer](userscripts/results.user.js) | Hide or highlight domains, save results, switch engines or opt into marking opened links on Google, Bing, DuckDuckGo and Brave Search. |
| V | [Video Bookmarks](userscripts/video.user.js) | Pick an HTML5 video, save a named timestamp, then click the time to return to that moment. |
| I | [Image Viewer Plus](userscripts/images.user.js) | Open the gallery or Alt-click an image. Drag to pan, use the wheel to zoom, arrows to browse, R to rotate and 0 to reset. |
| W | [Website Workspaces](userscripts/workspaces.user.js) | Build ordered groups of pages. Open a subset or use Alt + 1–9 **inside the panel** to launch a workspace. |
| U | [Unit & Time Converter](userscripts/convert.user.js) | Select a value like `12 mi`, `72 °F` or `16:30 UTC`. Choose target units, time zones or currency, and save defaults. |
| E | [Website Customizer](userscripts/customize.user.js) | Pick a page element to hide or change its size, width or background. Toggle, edit or undo rules per site. |
| T | [Smart Table Tools](userscripts/tables.user.js) | Filter a copy of an HTML table, sort by clicking headers, total a numeric column, copy it or export filtered rows to CSV. |

## Multi Search

- **First run:** a new installation starts with Google. Click **+** for presets or **Manage → + Group** to build your own. Assign a number to a group for quick access. Pin a group with **☆** or drag entries to reorder them.
- **Search:** select one or more group chips. Uncheck individual sites just for this search. The button counts unique destinations. **Alt + 1–9** inside the panel picks one numbered group. Enter opens the results.
- **Instant search:** select page text and press **Alt + Shift + 1–9**. With no selection, the shortcut opens that group. **Manage → Search options** controls the modifier, tab confirmation threshold, foreground opening, compact view, optional local history and per-site default groups.
- **Quick add:** search on a website, then press **Alt + Shift + 0**. Check the detected template or enter the original phrase and click **Detect**. Test it, choose a group and save. Add an alias such as `yt` to search only that site with `!yt jazz`.
- **URL templates:** `{searchterm}` and legacy `{search}` URL-encode a phrase. `{searchtermPlus}`, `{searchtermMinus}` and `{searchtermUnderscore}` replace spaces with `+`, `-` or `_` while encoding other special characters. `{searchtermRaw}` inserts literal text.
- **Migration:** v19 reads the original v18 group and name keys on first run. **Manage → Import** accepts v18 `j-search-backup.json` files and new backups. Preview the counts, then merge groups or replace settings. Merged groups have unassigned shortcut numbers.

## Behavior and storage

The scripts run in top-level web pages. Browser-internal pages, embedded frames and custom players or grids may not expose usable elements. Result filters depend on the search engines' markup. The highlighter requires CSS Custom Highlights and caps each scan at 24 phrases and 5,000 matches.

Auto Scroll pauses on manual scrolling or a hidden tab, and waits briefly at the edge for dynamic content. **Alt + ↑ / ↓** adjusts its speed. Discord Assistant imports the included [discord_prompts.txt](discord_prompts.txt) via **Import text**. **Insert** prepares a draft for review; sending is manual. If the composer cannot accept text, the script copies the draft instead.

Each script saves its data in its own userscript-manager storage. **Preferences → Export backup / Import** transfers that script's JSON. Site filters accept comma-separated domains and include subdomains. Reload after changing these filters or restoring a backup. The preferences menu remains available on excluded sites. Reminders appear when a matching tab is active, including overdue reminders.

The Clipboard Shelf only stores items you save. Search history and opened-result tracking are off by default. Selection actions send text to the chosen search or translation service when invoked. Currency rates are fetched from Frankfurter only when you click **Update rates**. The palette uses page events for discovery and opening panels; saved items and settings stay inside each script.

## Development

Edit `src/core.js`, `src/style.css` and `src/tools/`. Run `python3 build.py` to regenerate the individual scripts and [all-in-one installer](userscripts/all.user.js), then `python3 build.py --check` to verify the checked-in copies. Bump the bundle version in `build.py` when releasing updates.

The browser tests use offline fixtures, a userscript API shim and Playwright for Python. Install `playwright` in a virtual environment, then run `python -m playwright install chromium` and `python tests/browser.py -v`. To use an existing Chromium-based browser instead, set `CHROMIUM` to its executable path.
