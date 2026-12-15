function linkEditor(workspace, link) {
    const title = input('Link name', link?.name || document.title);
    const url = input('https://…', link?.url || location.href);
    const back = () => workspaceView(workspace);
    function store() {
        const address = webURL(url.value.trim());
        if (!address) return notice('Enter an HTTP(S) URL');
        if (workspace.links.some(l => l !== link && l.url === address.href)) return notice('Already in this workspace');
        const next = { name: title.value.trim() || address.hostname, url: address.href };
        if (link) Object.assign(link, next); else workspace.links.push(next);
        if (save()) back();
    }
    onEnter(url, store);
    show(link ? 'Edit page' : 'Add current or custom page', title, url, row(btn('Back', back), space(), btn('Save', store, 'primary')));
}

function launchLinks(links, back) {
    if (!links.length) return notice('Add or select some pages');
    const run = () => {
        links.forEach(link => openTab(link.url));
        closePanel();
        notice(`Opened ${links.length} pages`);
    };
    if (links.length > 8) confirmView(`Open ${links.length} tabs?`, run, back, 'Open tabs');
    else run();
}

function workspaceView(ws) {
    const name = input('Workspace name', ws.name);
    const back = () => workspaceView(ws);
    const exists = data.spaces.includes(ws);
    const selectedLinks = new Set(ws.links);
    const run = btn(`Open · ${ws.links.length}`, () => launchLinks(ws.links.filter(l => selectedLinks.has(l)), back), 'primary');
    function store() {
        if (!name.value.trim()) return notice('Name the workspace');
        ws.name = name.value.trim();
        if (!exists) data.spaces.push(ws);
        if (save()) back();
    }
    onEnter(name, store);
    show(exists ? ws.name : 'New workspace', row(name, btn('Save', store)),
        exists && list(...ws.links.map((link, i) => row(
            check('', true, value => {
                if (value) selectedLinks.add(link); else selectedLinks.delete(link);
                run.textContent = `Open · ${selectedLinks.size}`;
            }),
            btn(link.name, () => linkEditor(ws, link), 'grow cut', link.url),
            ...reorder(ws.links, i, back),
            btn('×', () => confirmView(`Remove ${link.name}?`, () => {
                ws.links.splice(i, 1);
                if (save()) back();
            }, back), 'icon', 'Remove page')))),
        exists && btn('+ Add page', () => linkEditor(ws)),
        row(btn('Back', workspaces), exists && btn('Delete', () => confirmView(`Delete ${ws.name}?`, () => {
            data.spaces = data.spaces.filter(item => item !== ws);
            if (save()) workspaces();
        }, back), 'danger'), space(), exists && run));
}

function workspaces() {
    show(tool.title, hint('Alt + 1–9 here opens the matching workspace. Select a name to edit.'),
        list(...data.spaces.map((ws, i) => row(btn(`${i + 1} · ${ws.name}`, () => workspaceView(ws), 'grow cut'),
            ...reorder(data.spaces, i, workspaces),
            btn('+', () => linkEditor(ws), 'icon', 'Add current page'),
            btn(`Open · ${ws.links.length}`, () => launchLinks(ws.links, workspaces))))),
        row(space(), btn('+ Workspace', () => workspaceView({ name: '', links: [] }), 'primary')));
    const current = dialog;
    current.onkeydown = e => {
        const ws = data.spaces[Number(e.key) - 1];
        if (!e.isTrusted || !e.altKey || !ws) return;
        e.preventDefault();
        launchLinks(ws.links, workspaces);
    };
    cleanupView = () => current.onkeydown = null;
}

install({
    initial: () => ({ spaces: [] }),
    valid: d => arrayOf(d?.spaces, ws => strings(ws.name) && arrayOf(ws.links, item => strings(item.name, item.url) && webURL(item.url))),
    open: workspaces
});
