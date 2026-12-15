const presets = {
    General: [
        ['Google', 'www.google.com/search?q=', 'g'], ['Bing', 'www.bing.com/search?q=', 'b'],
        ['DuckDuckGo', 'duckduckgo.com/?q=', 'ddg'], ['Brave', 'search.brave.com/search?q=', 'br']
    ],
    Videos: [
        ['YouTube', 'www.youtube.com/results?search_query=', 'yt'], ['Vimeo', 'vimeo.com/search?q=', 'vm'],
        ['Dailymotion', 'www.dailymotion.com/search/', 'dm']
    ],
    Shopping: [
        ['Amazon', 'www.amazon.com/s?k=', 'amz'], ['eBay', 'www.ebay.com/sch/i.html?_nkw=', 'eb'],
        ['Flipkart', 'www.flipkart.com/search?q=', 'fk']
    ],
    Research: [
        ['Wikipedia', 'en.wikipedia.org/wiki/Special:Search?search=', 'wiki'],
        ['Google Scholar', 'scholar.google.com/scholar?q=', 'sch'], ['Reddit', 'www.reddit.com/search/?q=', 'r']
    ],
    Programming: [
        ['GitHub', 'github.com/search?q=', 'gh'], ['Stack Overflow', 'stackoverflow.com/search?q=', 'so'],
        ['MDN', 'developer.mozilla.org/en-US/search?q=', 'mdn']
    ],
    Social: [['Reddit', 'www.reddit.com/search/?q=', 'r'], ['X', 'x.com/search?q=', 'x'],
        ['LinkedIn', 'www.linkedin.com/search/results/all/?keywords=', 'in']],
    Crypto: [['CoinMarketCap', 'coinmarketcap.com/search/?q=', 'cmc'],
        ['CoinGecko', 'www.coingecko.com/en/search?query=', 'cg'], ['Etherscan', 'etherscan.io/search?q=', 'eth']],
    Images: [['Google Images', 'www.google.com/search?tbm=isch&q=', 'img'],
        ['Bing Images', 'www.bing.com/images/search?q=', 'bi'], ['Unsplash', 'unsplash.com/s/photos/{searchtermMinus}', 'us']],
    Reviews: [['Reddit', 'www.reddit.com/search/?q=', 'r'], ['YouTube', 'www.youtube.com/results?search_query=', 'yt'],
        ['Trustpilot', 'www.trustpilot.com/search?query=', 'tp']]
};
const formats = ['searchterm', 'searchtermPlus', 'searchtermMinus', 'searchtermUnderscore', 'searchtermRaw', 'search'];
const token = /\{(searchterm(?:Plus|Minus|Underscore|Raw)?|search)\}/g;
const group = (name, sites = []) => ({ id: uid(), name, sites, pinned: false, slot: '' });
const newState = groups => ({
    groups, history: [], favorites: [], domains: {}, remember: false, compact: false, foreground: false,
    limit: 8, direct: 'Alt+Shift'
});

function buildURL(template, term) {
    const raw = term.trim();
    const encoded = encodeURIComponent(raw);
    const values = {
        search: encoded, searchterm: encoded, searchtermRaw: raw,
        searchtermPlus: encoded.replace(/%20/g, '+'),
        searchtermMinus: encoded.replace(/%20/g, '-'),
        searchtermUnderscore: encoded.replace(/%20/g, '_')
    };
    return template.replace(token, (_, name) => values[name]);
}

function validTemplate(template) {
    if (!strings(template) || !template.match(token) || /[{}]/.test(template.replace(token, ''))) return false;
    const url = webURL(buildURL(template, 'desk-test'));
    return url && !url.username && !url.password && url.origin === webURL(buildURL(template, 'other'))?.origin;
}

function legacy(obj) {
    if (!obj?.siteGroups || !obj.groupNames || typeof obj.siteGroups !== 'object' ||
        typeof obj.groupNames !== 'object' || !Object.keys(obj.siteGroups).some(key => /^[1-9]$/.test(key))) return null;
    const groups = Array.from({ length: 9 }, (_, i) => {
        const sites = obj.siteGroups[i + 1] ?? [];
        const g = group(obj.groupNames[i + 1] || `Group ${i + 1}`, sites.map(s => ({ ...s, alias: '' })));
        g.slot = String(i + 1);
        return g;
    });
    return { prefs: { ...defaultPrefs }, data: newState(groups) };
}

function initialSearch() {
    const old = GM_getValue('mws-sites-v6-groups', '');
    if (old) return legacy({
        siteGroups: JSON.parse(old), groupNames: JSON.parse(GM_getValue('mws-sites-v7-group-names', '{}'))
    }).data;
    const first = group('General', [{ name: 'Google', alias: 'g', url: 'https://www.google.com/search?q={searchterm}' }]);
    first.slot = '1';
    return newState([first]);
}

function validSearch(d) {
    return d?.groups?.length > 0 && arrayOf(d.groups, g => g.id && g.name && strings(g.id, g.name, g.slot) &&
        /^[1-9]?$/.test(g.slot) && arrayOf(g.sites, s => s.name && strings(s.name, s.alias) && validTemplate(s.url))) &&
        new Set(d.groups.map(g => g.id)).size === d.groups.length && arrayOf(d.history, h => strings(h)) &&
        arrayOf(d.favorites, q => strings(q)) &&
        d.domains && typeof d.domains === 'object' && Object.values(d.domains).every(v => arrayOf(v, id => strings(id))) &&
        ['', 'Alt+Shift', 'Ctrl+Shift', 'Ctrl', 'Alt'].includes(d.direct) && Number.isInteger(d.limit) && d.limit > 0;
}

let chosen, excluded, query = '';
function startSearch(text, slot = '') {
    query = text;
    const saved = data.domains[hostName];
    chosen = new Set(data.groups.filter(g => slot ? g.slot === slot : Array.isArray(saved) && saved.includes(g.id)).map(g => g.id));
    if (!chosen.size) chosen.add((data.groups.find(g => g.pinned) || data.groups[0]).id);
    excluded = new Set();
    searchView();
}

function destinations() {
    let term = query.trim();
    const alias = term.match(/^!([\w-]+)(?:\s+|$)/);
    if (alias) term = term.slice(alias[0].length).trim();
    const urls = new Set();
    for (const g of data.groups) {
        for (const site of g.sites) {
            if (alias ? site.alias.toLowerCase() !== alias[1].toLowerCase() : !chosen.has(g.id) || excluded.has(site)) continue;
            const url = webURL(buildURL(site.url, term || 'preview'));
            if (url) urls.add(url.href);
        }
    }
    return { term, alias, urls: [...urls] };
}

function runSearch() {
    const { term, urls, alias } = destinations();
    if (!term || !urls.length) {
        if (!dialog) searchView();
        return notice(!term ? 'Type a search term' : alias ? 'Unknown alias' : 'Select at least one site');
    }
    function go() {
        if (data.remember) {
            data.history = [query, ...data.history.filter(q => q !== query)].slice(0, 50);
            if (!save()) return;
        }
        urls.forEach((url, i) => openTab(url, data.foreground && i === 0));
        closePanel();
        notice(`Searching ${urls.length} site${urls.length === 1 ? '' : 's'}`);
    }
    if (urls.length > data.limit) confirmView(`Open ${urls.length} tabs for “${term}”?`, go, searchView, 'Open tabs');
    else go();
}

function searchView() {
    const search = input('Search or type !alias …', query, { autofocus: true });
    const groups = row(), sites = row();
    const run = btn('Search', runSearch, 'primary');
    function update() {
        const { urls, alias } = destinations();
        run.textContent = alias && !urls.length ? 'Unknown alias' : `Search · ${urls.length} ↵`;
        sites.hidden = !!alias || data.compact;
        sites.style.display = sites.hidden ? 'none' : '';
    }
    function draw() {
        groups.replaceChildren();
        sites.replaceChildren();
        for (const g of [...data.groups].sort((a, b) => Number(b.pinned) - Number(a.pinned))) {
            const active = chosen.has(g.id);
            const chip = btn(`${g.pinned ? '★ ' : ''}${g.name}`, () => {
                if (active) chosen.delete(g.id); else chosen.add(g.id);
                draw();
            }, active ? 'on' : 'chip');
            chip.title = `${g.sites.length} sites` + (g.slot ? ` · Alt+${g.slot} to select only this group` : '');
            chip.setAttribute('aria-pressed', String(active));
            groups.append(chip);
            if (active) {
                for (const site of g.sites) {
                    const toggle = check(site.name, !excluded.has(site), value => {
                        if (value) excluded.delete(site); else excluded.add(site);
                        update();
                    });
                    toggle.title = `${g.name} · ${site.alias ? '!' + site.alias : site.url}`;
                    sites.append(toggle);
                }
                if (!g.sites.length) sites.append(btn(`Add site to ${g.name}`, () => siteEditor(g)));
            }
        }
        groups.append(btn('+', presetView, 'icon', 'Add a group preset'));
        if (!chosen.size) sites.append(hint('Select a group to search.'));
        update();
    }
    search.oninput = () => { query = search.value; update(); };
    onEnter(search, runSearch);
    draw();
    show(tool.title, search, groups, sites, row(btn('Manage', manage), btn('Quick add', quickAdd),
        data.remember && btn('History', historyView), space(), run));
    dialog.onkeydown = e => {
        if (!e.altKey || !/^[1-9]$/.test(e.key)) return;
        const g = data.groups.find(g => g.slot === e.key);
        if (g) { e.preventDefault(); chosen = new Set([g.id]); draw(); }
    };
    const current = dialog;
    cleanupView = () => current.onkeydown = null;
}

function historyView() {
    const filter = input('Find a recent search');
    const results = list();
    function draw() {
        const queries = [...new Set([...data.favorites, ...data.history])];
        results.replaceChildren(...queries.filter(q => matches(q, filter.value)).map(q =>
            row(btn(data.favorites.includes(q) ? '★' : '☆', () => {
                if (data.favorites.includes(q)) data.favorites = data.favorites.filter(f => f !== q);
                else data.favorites.unshift(q);
                if (save()) draw();
            }, 'icon', 'Toggle favorite'), btn(q, () => { query = q; searchView(); }, 'quiet cut grow'))));
        if (!results.childNodes.length) results.append(hint('No recent searches'));
    }
    filter.oninput = draw;
    draw();
    show('Recent searches', filter, results, row(btn('Back', searchView), space(), btn('Clear unstarred', () => {
        data.history = [];
        if (save()) draw();
    })));
}

function draggable(items, render, refreshView) {
    let from = -1;
    return list(...items.map((item, index) => {
        const line = render(item, index);
        line.draggable = true;
        line.ondragstart = e => { from = index; e.dataTransfer.setData('text/plain', String(index)); };
        line.ondragover = e => e.preventDefault();
        line.ondragend = () => from = -1;
        line.ondrop = e => {
            e.preventDefault();
            if (from < 0 || from === index) return;
            items.splice(index, 0, items.splice(from, 1)[0]);
            if (save()) refreshView();
        };
        return line;
    }));
}

function manage() {
    const groups = draggable(data.groups, (g, i) => row(
        btn(g.pinned ? '★' : '☆', () => { g.pinned = !g.pinned; if (save()) manage(); }, 'icon', 'Pin group'),
        btn(`${g.slot ? g.slot + ' · ' : ''}${g.name} (${g.sites.length})`, () => editGroup(g), 'grow cut'),
        ...reorder(data.groups, i, manage),
        btn('Copy', () => {
            data.groups.push(group(g.name + ' copy', g.sites.map(s => ({ ...s }))));
            if (save()) manage();
        })), manage);
    show('Manage groups', hint('Drag to reorder. Select a group to rename it or edit its websites.'), groups,
        row(btn('+ Group', () => editGroup(group(''))), btn('Presets', presetView), btn('Search options', searchOptions)),
        row(btn('Back', searchView), space(), btn('Import', importBackup), btn('Export', exportBackup)));
}

function presetView() {
    show('Add a preset', list(...Object.entries(presets).map(([name, sites]) =>
        row(el('div', { class: 'grow' }, el('b', {}, name), el('br'), hint(sites.map(s => s[0]).join(' · '))),
            btn('Add', () => {
                data.groups.push(group(name, sites.map(([title, path, alias]) => ({
                    name: title, alias, url: `https://${path}` + (path.includes('{') ? '' : '{searchterm}')
                }))));
                if (save()) manage();
            })))), btn('Back', manage));
}

function searchOptions() {
    const limit = input('Confirm above', data.limit, { type: 'number', min: 1, max: 100 });
    const modifiers = select([['', 'Disabled'], 'Alt+Shift', 'Ctrl+Shift', 'Ctrl', 'Alt'], data.direct);
    const options = { ...data };
    const siteDefault = Array.isArray(data.domains[hostName]);
    let rememberSite = siteDefault;
    show('Search options',
        label('Group keys 1–9 · Quick add 0', modifiers),
        hint('Selected text searches instantly. Without a selection, the shortcut opens that group. Some browsers reserve Ctrl+digits.'),
        label('Confirm before opening more than this many tabs', limit),
        check('Open the first result in front', data.foreground, v => options.foreground = v),
        check('Compact · hide individual sites', data.compact, v => options.compact = v),
        check('Keep last 50 searches locally', data.remember, v => options.remember = v),
        data.remember && hint('Turning off history also clears starred searches.'),
        check(`Use current groups by default on ${hostName}`, siteDefault, v => rememberSite = v),
        row(btn('Cancel', manage), space(), btn('Save', () => {
            if (!limit.value || !limit.checkValidity()) return notice('Choose a limit from 1–100');
            options.limit = Number(limit.value);
            options.direct = modifiers.value;
        if (!options.remember) { options.history = []; options.favorites = []; }
            if (rememberSite && chosen.size) options.domains[hostName] = [...chosen];
            else delete options.domains[hostName];
            data = options;
            if (save()) searchView();
        }, 'primary')));
}

function editGroup(g) {
    const exists = data.groups.includes(g);
    const name = input('Group name', g.name);
    const slot = select([['', 'No shortcut'], ...'123456789'], g.slot);
    const refreshView = () => editGroup(g);
    function store() {
        if (!name.value.trim()) return notice('Enter a name');
        if (slot.value && data.groups.some(other => other !== g && other.slot === slot.value)) return notice('That number is in use');
        g.name = name.value.trim();
        g.slot = slot.value;
        if (!exists) { data.groups.push(g); chosen.add(g.id); }
        if (save()) refreshView();
    }
    onEnter(name, store);
    show(exists ? g.name : 'New group', row(name, slot, btn('Save', store, 'primary')),
        exists && draggable(g.sites, (site, i) => row(
            btn(`${site.name}${site.alias ? '  !' + site.alias : ''}`, () => siteEditor(g, site), 'grow cut'),
            ...reorder(g.sites, i, refreshView),
            btn('×', () => confirmView(`Remove ${site.name}?`, () => {
                g.sites.splice(i, 1);
                if (save()) refreshView();
            }, refreshView), 'icon', 'Delete site')), refreshView),
        row(btn('Back', manage), exists && data.groups.length > 1 && btn('Delete group', () =>
            confirmView(`Delete ${g.name} and its ${g.sites.length} sites?`, () => {
                data.groups = data.groups.filter(item => item !== g);
                chosen.delete(g.id);
                if (!chosen.size) chosen.add(data.groups[0].id);
                if (save()) manage();
            }, refreshView), 'danger'), space(), exists && btn('+ Site', () => siteEditor(g), 'primary')));
}

function quickAdd() {
    const current = new URL(location.href);
    const guessed = [...current.searchParams].find(([key, value]) =>
        /^(q|query|search|s|keyword|keywords|search_query|k|term|text)$/i.test(key) && value);
    let template = current.href;
    if (guessed) {
        current.searchParams.set(guessed[0], 'DESK_QUERY_PLACEHOLDER');
        template = current.href.replace('DESK_QUERY_PLACEHOLDER', '{searchterm}');
    }
    const target = data.groups.find(g => chosen.has(g.id)) || data.groups[0];
    siteEditor(target, null, { template, term: guessed?.[1] || '' });
}

function siteEditor(g, site, quick) {
    const name = input('Site name', site?.name || (quick ? hostName.replace(/^www\./, '') : ''));
    const alias = input('Alias · e.g. yt', site?.alias);
    const url = area('https://example.com/search?q={searchterm}', quick?.template || site?.url);
    const term = input('Original search term', quick?.term);
    const target = select(data.groups.map(other => [other.id, other.name]), g.id);
    const test = input('Test phrase', 'C++ & Java');
    const preview = el('div', { class: 'preview' });
    const back = () => quick ? searchView() : editGroup(g);
    function update() {
        preview.textContent = validTemplate(url.value.trim()) ? buildURL(url.value.trim(), test.value) :
            'Enter an HTTP(S) URL and a supported search placeholder.';
    }
    url.oninput = test.oninput = update;
    update();
    function detect() {
        if (!term.value.trim()) return notice('Enter the phrase you searched for');
        for (const key of formats) {
            const part = buildURL(`{${key}}`, term.value);
            const start = location.href.indexOf(part, location.origin.length);
            if (start < 0) continue;
            url.value = location.href.slice(0, start) + `{${key}}` + location.href.slice(start + part.length);
            return update();
        }
        notice('No match in the URL. Edit the template below.');
    }
    function store() {
        const item = { name: name.value.trim(), alias: alias.value.trim().replace(/^!/, '').toLowerCase(), url: url.value.trim() };
        if (!item.name || !validTemplate(item.url)) return notice('Check the name and URL template');
        if (!/^[\w-]*$/.test(item.alias)) return notice('Use letters, numbers, _ or - for aliases');
        const dest = data.groups.find(other => other.id === target.value);
        if (dest.sites.some(s => s !== site && s.url === item.url)) return notice('This URL is already in the group');
        if (item.alias && data.groups.some(other => other.sites.some(s => s !== site && s.alias === item.alias && s.url !== item.url))) {
            return notice('Choose a different alias');
        }
        if (site && g === dest) Object.assign(site, item);
        else {
            if (site) g.sites.splice(g.sites.indexOf(site), 1);
            dest.sites.push(item);
        }
        if (save()) { back(); notice('Site saved'); }
    }
    show(quick ? 'Quick add' : site ? 'Edit site' : 'New site', row(name, alias, target),
        quick && row(term, btn('Detect', detect)), url,
        row(...formats.slice(0, -1).map((format, i) => btn(['Encoded', '+', '−', '_', 'Raw'][i], () => {
            const key = `{${format}}`;
            if (url.value.match(token)) url.value = url.value.replace(token, key);
            else url.setRangeText(key, url.selectionStart, url.selectionEnd, 'end');
            update();
        }, 'chip', format))),
        row(test, btn('Test', () => validTemplate(url.value.trim()) ? openTab(buildURL(url.value, test.value), true) : notice('Check the template'))),
        preview, row(btn('Cancel', back), space(), btn('Save site', store, 'primary')));
}

install({
    initial: initialSearch, valid: validSearch, legacy,
    summary: state => `Backup contains ${state.groups.length} groups and ${state.groups.reduce((n, g) => n + g.sites.length, 0)} sites. Merge adds groups with no shortcut assignments.`,
    merge: state => data.groups.push(...state.groups.map(g => ({ ...g, id: uid(), slot: '' }))),
    open: startSearch,
    setup() {
        if (!snapshot) save();
        GM_registerMenuCommand('Multi Search · Quick add this website', () => {
            if (refresh()) { startSearch(''); quickAdd(); }
        });
    },
    hotkey(e) {
        if (!data.direct || !/^Digit\d$/.test(e.code) || keyString(e) !== `${data.direct}+${e.code}` || !refresh()) return;
        const slot = e.code.at(-1);
        if (slot !== '0' && !data.groups.some(g => g.slot === slot)) return;
        e.preventDefault();
        const text = selected();
        startSearch(text, slot);
        if (slot === '0') quickAdd();
        else if (text) runSearch();
    }
});
