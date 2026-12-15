const tracking = /^(utm_.+|gclid|fbclid|msclkid|dclid|mc_cid|mc_eid|igshid|igsh|twclid|gbraid|wbraid|_hsenc|_hsmi|vero_id|yclid|srsltid)$/i;
let lastLink;

function cleanPage(text) {
    const address = input('URL', webURL(text) ? text : location.href);
    const title = input('Page title', document.title);
    const preview = el('div', { class: 'preview' }), detail = hint('');
    const extra = input('Additional parameters, comma separated');
    const checks = row();
    let strip, defaults, lastHost;
    function update() {
        const url = webURL(address.value.trim());
        if (!url) { preview.textContent = ''; detail.textContent = 'Enter a valid HTTP(S) URL'; return; }
        if (url.hostname !== lastHost) {
            lastHost = url.hostname;
            const rule = data.rules[lastHost] || {};
            extra.value = rule.extra || '';
            strip = !!rule.strip;
            defaults = rule.defaults !== false;
            checks.replaceChildren(check('Remove known trackers', defaults, v => { defaults = v; update(); }),
                check('Remove fragment', strip, v => { strip = v; update(); }));
        }
        const remove = words(extra.value.toLowerCase());
        const removed = [];
        // Filter the raw pairs to keep encoding, duplicate keys and signed values intact.
        const pairs = url.search.slice(1).split('&').filter(pair => {
            const key = new URLSearchParams(pair).keys().next().value || '';
            if (defaults && tracking.test(key) || remove.includes(key.toLowerCase())) {
                removed.push(key);
                return false;
            }
            return true;
        });
        url.search = pairs.join('&');
        if (strip) url.hash = '';
        preview.textContent = url.href;
        detail.textContent = removed.length ? `Removed: ${removed.join(', ')}` : 'No matching parameters';
    }
    address.oninput = extra.oninput = update;
    update();
    function copy(kind) {
        const url = preview.textContent;
        if (!url) return notice('Check the URL');
        const name = title.value.trim() || lastHost;
        const md = `[${name.replace(/[[\]\\]/g, '\\$&')}](${url.replace(/\(/g, '%28').replace(/\)/g, '%29')})`;
        copyText(kind === 'md' ? md : kind === 'both' ? `${name}\n${url}` : url);
    }
    show(tool.title, address, title, lastLink && btn('Use last right-clicked link', () => {
        address.value = lastLink.href; title.value = lastLink.name; update();
    }), checks, extra, row(hint('Extra rules are specific to this domain.'), space(),
        btn('Remember rules', () => {
            if (!preview.textContent) return;
            data.rules[lastHost] = { defaults, strip, extra: extra.value };
            if (save()) notice(`Saved for ${lastHost}`);
        })), preview, detail, row(btn('Title + URL', () => copy('both')), btn('Markdown', () => copy('md')),
        space(), btn('Copy URL', () => copy('url'), 'primary')));
}

install({
    initial: () => ({ rules: {} }),
    valid: d => d?.rules && Object.values(d.rules).every(r => strings(r.extra)),
    setup() {
        document.addEventListener('contextmenu', e => {
            const link = e.target.closest?.('a[href]');
            lastLink = link && webURL(link.href) ? { href: link.href, name: link.textContent.trim() } : null;
        }, true);
    },
    open: cleanPage
});
