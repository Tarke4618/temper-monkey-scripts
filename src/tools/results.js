const engine = /^(www\.)?google\.(?:[a-z]{2,3}|(?:co|com)\.[a-z]{2})$/.test(hostName) ? 'Google' :
    /(^|\.)bing\.com$/.test(hostName) ? 'Bing' : /(^|\.)duckduckgo\.com$/.test(hostName) ? 'DuckDuckGo' :
    hostName === 'search.brave.com' ? 'Brave' : '';
if (!engine) return;
const engines = {
    Google: 'https://www.google.com/search?q=', Bing: 'https://www.bing.com/search?q=',
    DuckDuckGo: 'https://duckduckgo.com/?q=', Brave: 'https://search.brave.com/search?q='
};
let entries = [], scanTimer;

function domainIn(domain, rules) {
    return words(rules.toLowerCase()).some(rule => domain === rule || domain.endsWith('.' + rule));
}

function updateResults() {
    entries = [];
    const seen = new Set();
    const anchors = document.querySelectorAll('#search a[href] h3, #rso a[href] h3, #b_results .b_algo h2 a, a[data-testid="result-title-a"], .result__a, .snippet a.heading-serpresult, .snippet a[href] .title');
    for (const node of anchors) {
        const link = node.closest('a');
        let url = webURL(link?.href);
        if (!url) continue;
        if (url.hostname === hostName && ['/url', '/l/'].includes(url.pathname)) {
            url = webURL(url.searchParams.get('url') || url.searchParams.get('q') || url.searchParams.get('uddg'));
        }
        if (!url || url.hostname === hostName || seen.has(link)) continue;
        seen.add(link);
        const box = link.closest('.MjjYud,.g,.tF2Cxc,.b_algo,article,.result,.snippet,[data-snhf]') || link;
        const host = url.hostname.replace(/^www\./, '');
        const entry = { title: node.textContent.trim() || host, url: url.href, host, link };
        entries.push(entry);
        box.classList.toggle('desk-r-hidden', domainIn(host, data.block));
        link.classList.toggle('desk-r-prefer', domainIn(host, data.prefer));
        link.classList.toggle('desk-r-open', data.opened.includes(url.href));
    }
    document.documentElement.classList.toggle('desk-r-focus', data.focus && entries.length > 0);
}

function resultsPanel() {
    updateResults();
    const blocked = input('example.com, other.org', data.block);
    const preferred = input('Favorite domains', data.prefer);
    let focus = data.focus, track = data.track, saved = false;
    const items = list();
    const query = input('Search query', new URL(location.href).searchParams.get('q') || '');
    function draw() {
        items.replaceChildren(...(saved ? data.saved : entries).map(({ url, title, host }) => {
            const exists = data.saved.some(item => item.url === url);
            return row(btn(title, () => openTab(url, true), 'grow cut'),
                btn(exists ? '★' : '☆', () => {
                    if (exists) data.saved = data.saved.filter(item => item.url !== url);
                    else data.saved.unshift({ url, title, host });
                    if (save()) draw();
                }, 'icon', 'Save or unsave result'),
                btn('Hide', () => { blocked.value = [...new Set([...words(blocked.value), host])].join(', '); }, 'quiet', `Hide ${host}`));
        }));
        if (!items.childNodes.length) items.append(hint(saved ? 'No saved results.' : 'No matching results on this page.'));
    }
    draw();
    show(tool.title, query, row(...Object.keys(engines).map(key => btn(key, () =>
        openTab(engines[key] + encodeURIComponent(query.value.trim()), true), key === engine ? 'on' : 'chip'))),
        row(label('Hidden domains', blocked), label('Highlight domains', preferred)),
        row(check('Hide sidebars & related searches', focus, v => focus = v),
            check('Mark opened links', track, v => track = v)),
        row(btn('Results', () => { saved = false; draw(); }), btn('Saved', () => { saved = true; draw(); }),
            space(), btn('Clear opened', () => { data.opened = []; if (save()) updateResults(); })), items,
        row(space(), btn('Apply', () => {
            Object.assign(data, { block: blocked.value, prefer: preferred.value, focus, track });
            if (!track) data.opened = [];
            if (save()) { closePanel(); updateResults(); }
        }, 'primary')));
}

install({
    initial: () => ({ block: '', prefer: '', focus: false, track: false, opened: [], saved: [] }),
    valid: d => strings(d?.block, d?.prefer) && arrayOf(d.opened, s => strings(s)) &&
        arrayOf(d.saved, item => strings(item.title, item.host) && webURL(item.url)),
    open: resultsPanel,
    setup() {
        GM_addStyle(`
            .desk-r-hidden, .desk-r-focus :is(#rhs,#b_context,#bres,#botstuff,.related-searches,[data-testid="related-searches"]) { display:none!important }
            .desk-r-prefer { box-shadow:inset 3px 0 #d4af37!important; padding-inline-start:8px!important }
            .desk-r-open, .desk-r-open h3 { color:#9259d0!important }
        `);
        updateResults();
        new MutationObserver(() => {
            if (!scanTimer) scanTimer = setTimeout(() => { scanTimer = 0; updateResults(); }, 350);
        }).observe(document.body, { subtree: true, childList: true });
        function visited(e) {
            if (!e.isTrusted || e.button > 1 || !data.track) return;
            const entry = entries.find(item => item.link.contains(e.target));
            if (!entry || !refresh()) return;
            data.opened = [entry.url, ...data.opened.filter(u => u !== entry.url)].slice(0, 500);
            if (save()) entry.link.classList.add('desk-r-open');
        }
        document.addEventListener('click', visited, true);
        document.addEventListener('auxclick', visited, true);
    }
});
