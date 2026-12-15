function shelfEditor(item, text = '') {
    const content = area('Paste or type text', item?.text || text);
    const folder = input('Folder', item?.folder || 'Inbox');
    const expiry = select([['0', 'Never'], ['1', '1 hour'], ['24', '1 day'], ['168', '1 week'], ['720', '30 days']], '0');
    if (item?.expires) {
        expiry.prepend(el('option', { value: 'keep' }, 'Keep expiry'));
        expiry.value = 'keep';
    }
    let pinned = !!item?.pinned;
    show(item ? 'Edit item' : 'Add to shelf', content, row(label('Folder', folder), label('Expire after', expiry)),
        check('Pinned', pinned, v => pinned = v),
        row(btn('Back', () => shelf()), space(), btn('Save', () => {
            if (!content.value.trim()) return notice('Add some text first');
            const expires = expiry.value === 'keep' ? item.expires : Number(expiry.value) ? Date.now() + Number(expiry.value) * 3600000 : 0;
            const entry = { text: content.value, folder: folder.value.trim() || 'Inbox', expires, pinned };
            if (item) Object.assign(item, entry);
            else data.items.unshift(entry);
            if (save()) shelf();
        }, 'primary')));
}

function removeExpired() {
    const items = data.items.filter(item => !item.expires || item.expires > Date.now());
    if (items.length !== data.items.length) { data.items = items; save(); }
}

function shelf(text = '') {
    removeExpired();
    if (text) return shelfEditor(null, text);
    const results = list(), query = input('Search your shelf');
    const folder = select([['', 'All folders'], ...new Set(data.items.map(i => i.folder))]);
    function draw() {
        const items = data.items.filter(i => (!folder.value || i.folder === folder.value) && matches(i.text, query.value))
            .sort((a, b) => Number(b.pinned) - Number(a.pinned));
        results.replaceChildren(...items.map(item => row(
            btn(item.pinned ? '★' : '☆', () => { item.pinned = !item.pinned; if (save()) draw(); }, 'icon', 'Pin'),
            el('div', { class: 'grow' }, el('div', { class: 'cut', title: item.text }, item.text),
                hint(item.folder + (item.expires ? ` · until ${new Date(item.expires).toLocaleString()}` : ''))),
            btn('Copy', () => copyText(item.text)), btn('Edit', () => shelfEditor(item)),
            btn('×', () => confirmView('Remove this item?', () => {
                data.items = data.items.filter(i => i !== item);
                if (save()) shelf();
            }, () => shelf()), 'icon', 'Remove'))));
        if (!items.length) results.append(hint('Save a selection or add a snippet to get started.'));
    }
    query.oninput = folder.onchange = draw;
    draw();
    show(tool.title, row(query, folder), results, row(hint('Only items you save are stored.'), space(),
        btn('+ Item', () => shelfEditor(), 'primary')));
    const timer = setInterval(() => {
        const count = data.items.length;
        removeExpired();
        if (data.items.length !== count) draw();
    }, 1000);
    cleanupView = () => clearInterval(timer);
}

install({
    initial: () => ({ items: [] }),
    valid: d => arrayOf(d?.items, i => strings(i.text, i.folder) && Number.isFinite(i.expires)),
    setup: removeExpired, open: shelf
});
