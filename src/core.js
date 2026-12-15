// Each installed script owns its own sandbox, storage and lazy UI.
const storageKey = `desk:${tool.id}:1`;
const hostName = location.hostname.toLowerCase();
const defaultPrefs = {
    theme: 'system', accent: '#d4af37', compact: false, motion: true,
    shortcut: `Alt+Shift+Key${tool.key}`, allow: '', deny: '',
    opacity: 100, rememberPosition: false, position: null
};
let app, data, prefs, snapshot, root, dialog, toast, toastTimer, enabled;
let cleanupView, lastFocus;

function el(tag, props = {}, ...children) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(props)) {
        if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
        else if (key === 'class') node.className = value;
        else if (key.startsWith('aria-')) node.setAttribute(key, value);
        else if (value != null) node[key] = value;
    }
    node.append(...children.flat().filter(child => child != null && child !== false));
    return node;
}

const row = (...children) => el('div', { class: 'row' }, ...children);
const stack = (...children) => el('div', { class: 'stack' }, ...children);
const list = (...children) => el('div', { class: 'list' }, ...children);
const hint = text => el('small', {}, text);
const space = () => el('span', { class: 'grow' });
const label = (text, control) => el('label', { class: 'field' }, text, control);
function btn(text, onclick, cls = '', title = '') {
    const node = el('button', { type: 'button', class: cls, title, onclick }, text);
    if (title) node.setAttribute('aria-label', title);
    return node;
}
const input = (placeholder, value = '', props = {}) =>
    el('input', { type: 'text', placeholder, 'aria-label': placeholder, value, ...props });
const area = (placeholder, value = '') => el('textarea', { placeholder, 'aria-label': placeholder, value });
const check = (text, checked, change) => el('label', { class: 'check' },
    el('input', { type: 'checkbox', checked, onchange: e => change(e.target.checked) }), text);
const uid = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const strings = (...values) => values.every(v => typeof v === 'string');
const arrayOf = (items, test) => Array.isArray(items) && items.every(test);
const words = text => text.split(/[,\n]+/).map(s => s.trim()).filter(Boolean);
const matches = (text, query) => text.toLowerCase().includes(query.trim().toLowerCase());
const onEnter = (node, fn) => node.addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); fn(); }
});

function select(options, value, change) {
    const node = el('select', {}, options.map(item => {
        const [id, text] = Array.isArray(item) ? item : [item, item];
        return el('option', { value: id }, text);
    }));
    if (value != null) node.value = value;
    if (change) node.addEventListener('change', () => change(node.value));
    return node;
}

function reorder(items, index, refresh) {
    return [-1, 1].map(dir => {
        const move = () => {
            items.splice(index + dir, 0, items.splice(index, 1)[0]);
            if (save()) refresh();
        };
        const button = btn(dir < 0 ? '↑' : '↓', move, 'icon', dir < 0 ? 'Move up' : 'Move down');
        button.disabled = !items[index + dir];
        return button;
    });
}

function webURL(value) {
    try {
        const url = new URL(value);
        if (['https:', 'http:'].includes(url.protocol)) return url;
    } catch { /* Invalid or relative URL. */ }
    return null;
}

function editing(node) {
    return node?.isContentEditable || node?.closest?.('input, textarea, select, [role="textbox"]');
}

function selected() {
    const sel = window.getSelection();
    if (!sel?.rangeCount || editing(document.activeElement) || editing(sel.anchorNode?.parentElement)) return '';
    return sel.toString().trim();
}

function download(name, text, type = 'text/plain') {
    const url = URL.createObjectURL(new Blob([text], { type }));
    el('a', { href: url, download: name }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function readFile(accept, consume) {
    const picker = el('input', { type: 'file', accept });
    picker.onchange = async () => {
        const file = picker.files[0];
        if (!file) return;
        try { consume(await file.text()); }
        catch (error) { notice(`Import failed: ${error.message}`); }
    };
    picker.click();
}

function mount() {
    if (root) return root;
    const host = document.createElement('div');
    host.dataset.desk = tool.id;
    host.style.cssText = 'all:initial!important;position:fixed!important;inset:0!important;pointer-events:none!important;z-index:2147483646!important;';
    const shadow = host.attachShadow({ mode: 'closed' });
    root = el('div', { class: 'desk' });
    const css = `/* CSS */`;
    try {
        const sheet = new CSSStyleSheet();
        sheet.replaceSync(css);
        shadow.adoptedStyleSheets = [sheet];
    } catch {
        // Some userscript sandboxes cannot adopt a stylesheet across document realms.
        shadow.append(el('style', { textContent: css }));
    }
    shadow.append(root);
    document.documentElement.append(host);
    window.addEventListener('resize', () => {
        if (dialog?.style.left) movePanel(dialog.offsetLeft, dialog.offsetTop);
    });
    theme();
    return root;
}

function theme() {
    if (!root) return;
    root.dataset.theme = prefs.theme;
    root.classList.toggle('dense', prefs.compact);
    root.classList.toggle('motion', prefs.motion);
    root.style.setProperty('--accent', prefs.accent);
    root.style.setProperty('--opacity', (prefs.opacity ?? 100) / 100);
    const [r, g, b] = prefs.accent.match(/\w\w/g).map(s => parseInt(s, 16));
    root.style.setProperty('--ink', r * .299 + g * .587 + b * .114 > 145 ? '#121316' : '#fff');
}

function notice(message) {
    mount();
    toast?.remove();
    toast = el('div', { class: 'toast', role: 'status' }, message);
    (dialog || root).append(toast);
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.remove(), 3000);
}

function closePanel() {
    cleanupView?.();
    cleanupView = null;
    if (!dialog) return;
    dialog.close();
    dialog.remove();
    dialog = null;
    if (lastFocus?.isConnected) lastFocus.focus({ preventScroll: true });
}

function movePanel(x, y) {
    if (!dialog) return;
    dialog.style.margin = '0';
    dialog.style.left = `${clamp(x, 6, innerWidth - dialog.offsetWidth - 6)}px`;
    dialog.style.top = `${clamp(y, 6, innerHeight - dialog.offsetHeight - 6)}px`;
}

function dragPanel(e) {
    if (e.button || e.target.closest('button')) return;
    const header = e.currentTarget;
    const rect = dialog.getBoundingClientRect();
    const dx = e.clientX - rect.left, dy = e.clientY - rect.top;
    header.setPointerCapture(e.pointerId);
    header.onpointermove = move => movePanel(move.clientX - dx, move.clientY - dy);
    header.onlostpointercapture = () => {
        header.onpointermove = null;
        if (dialog && prefs.rememberPosition && dialog.style.left) {
            prefs.position = [dialog.offsetLeft, dialog.offsetTop];
            save();
        }
    };
}

function show(title, ...contents) {
    mount();
    cleanupView?.();
    cleanupView = null;
    if (!dialog) {
        lastFocus = document.activeElement;
        dialog = el('dialog', {
            oncancel: e => { e.preventDefault(); closePanel(); },
            onclick: e => { if (e.target === dialog) closePanel(); }
        });
        root.append(dialog);
    }
    dialog.className = '';
    dialog.setAttribute('aria-label', title);
    const header = el('header', { onpointerdown: dragPanel }, el('strong', { class: 'grow' }, title),
        title !== 'Preferences' && btn('⚙', preferences, 'icon', 'Preferences'),
        btn('×', closePanel, 'icon', 'Close'));
    const main = el('main', {}, ...contents);
    dialog.replaceChildren(el('section', {}, header, main));
    if (!dialog.open) dialog.showModal();
    if (dialog.style.left) movePanel(dialog.offsetLeft, dialog.offsetTop);
    else if (prefs.rememberPosition && prefs.position) movePanel(...prefs.position);
    const focus = main.querySelector('[autofocus], input:not([type=checkbox],[type=color],[type=range]), textarea');
    (focus || main.querySelector('button'))?.focus({ preventScroll: true });
    return main;
}

function confirmView(message, action, back, caption = 'Delete') {
    show(tool.title, el('p', {}, message), row(btn('Cancel', back), space(),
        btn(caption, action, caption === 'Delete' ? 'danger' : 'primary')));
}

function keyString(e) {
    return [e.ctrlKey && 'Ctrl', e.altKey && 'Alt', e.shiftKey && 'Shift', e.metaKey && 'Meta', e.code]
        .filter(Boolean).join('+');
}
function shortcutLabel(value) {
    return value ? value.replace(/\b(Key|Digit)/, '') : 'None';
}
function siteMatches(text) {
    return words(text.toLowerCase()).some(rule => {
        const domain = rule.replace(/^\*\./, '');
        return hostName === domain || hostName.endsWith('.' + domain);
    });
}

function preferences() {
    const draft = { ...prefs };
    const appearance = select(['system', 'dark', 'light'], draft.theme, v => draft.theme = v);
    const accent = input('Accent', draft.accent, { type: 'color' });
    const opacity = input('Opacity', draft.opacity ?? 100, { type: 'range', min: 65, max: 100 });
    opacity.oninput = () => dialog.style.opacity = opacity.value / 100;
    const shortcut = input('Press a key combination', shortcutLabel(draft.shortcut), { readOnly: true });
    shortcut.onkeydown = e => {
        if (['Escape', 'Tab'].includes(e.key)) return;
        e.preventDefault();
        e.stopPropagation();
        if (['Backspace', 'Delete'].includes(e.key)) draft.shortcut = '';
        else if (!(e.ctrlKey || e.altKey || e.metaKey) || /^(Alt|Control|Meta|Shift)/.test(e.code)) return;
        else draft.shortcut = keyString(e);
        shortcut.value = shortcutLabel(draft.shortcut);
    };
    const allow = input('All sites', draft.allow);
    const deny = input('No exclusions', draft.deny);
    function apply(options) {
        const changed = options.allow !== prefs.allow || options.deny !== prefs.deny;
        prefs = options;
        if (!save()) return;
        theme();
        closePanel();
        notice(changed ? 'Saved · reload to apply site rules' : 'Preferences saved');
    }
    show('Preferences', hint(tool.title),
        row(label('Theme', appearance), label('Accent', accent), label('Shortcut', shortcut)),
        hint('Press a combination with Alt, Ctrl or Meta. Backspace disables the shortcut.'),
        row(check('Compact', draft.compact, v => draft.compact = v),
            check('Animations', draft.motion, v => draft.motion = v),
            check('Remember position', !!draft.rememberPosition, v => draft.rememberPosition = v)),
        label('Opacity', opacity),
        label('Only on these domains · comma separated', allow), label('Exclude domains', deny),
        row(btn('Export backup', exportBackup), btn('Import…', importBackup),
            btn('Reset appearance & keys', () => apply({ ...prefs, ...defaultPrefs, allow: prefs.allow, deny: prefs.deny }))),
        row(enabled && btn('Back', () => { closePanel(); app.open(''); }), space(),
            btn('Save', () => apply({ ...draft, opacity: Number(opacity.value), position: draft.rememberPosition ? prefs.position : null,
                accent: accent.value, allow: allow.value.trim(), deny: deny.value.trim() }), 'primary')));
}

function exportBackup() {
    download(`${tool.id}-backup.json`, JSON.stringify({ tool: tool.id, version: 1, prefs, data }, null, 2), 'application/json');
}

function validPrefs(p) {
    return p && ['system', 'light', 'dark'].includes(p.theme) && /^#[a-f\d]{6}$/i.test(p.accent) &&
        (p.opacity == null || Number.isInteger(p.opacity) && p.opacity >= 65 && p.opacity <= 100) &&
        (p.position == null || arrayOf(p.position, Number.isFinite) && p.position.length === 2) &&
        strings(p.accent, p.shortcut, p.allow, p.deny) && typeof p.motion === 'boolean' && typeof p.compact === 'boolean';
}

function importBackup() {
    readFile('.json', text => {
        const obj = JSON.parse(text);
        const incoming = obj?.tool === tool.id && obj.version === 1 ? obj : app.legacy?.(obj);
        if (!incoming || !validPrefs(incoming.prefs) || !app.valid(incoming.data)) {
            throw new Error(`Expected a valid ${tool.title} backup`);
        }
        function replace(merge) {
            if (merge) app.merge(incoming.data);
            else { prefs = incoming.prefs; data = incoming.data; }
            if (!save()) return;
            theme();
            closePanel();
            notice('Imported · reload to refresh active tools');
        }
        show('Restore backup', el('p', {}, app.summary?.(incoming.data) || `Replace the local ${tool.title} data and preferences?`),
            row(btn('Cancel', data ? preferences : closePanel), space(), data && app.merge && btn('Merge', () => replace(true)),
                btn('Replace', () => replace(false), 'primary')));
    });
}

function refresh() {
    const stored = GM_getValue(storageKey, '');
    if (snapshot === stored) return true;
    try {
        const next = stored ? JSON.parse(stored) : { prefs: { ...defaultPrefs }, data: app.initial() };
        if (!validPrefs(next.prefs) || !app.valid(next.data)) throw new Error('Invalid data');
        prefs = next.prefs;
        data = next.data;
        snapshot = stored;
        theme();
        return true;
    } catch {
        prefs ||= { ...defaultPrefs };
        notice(`${tool.title}: unable to read saved data`);
        return false;
    }
}

function save() {
    if (GM_getValue(storageKey, '') !== snapshot) {
        closePanel();
        refresh();
        notice('Settings changed in another tab. Reopen this tool and try again.');
        return false;
    }
    try {
        const next = JSON.stringify({ prefs, data });
        GM_setValue(storageKey, next);
        snapshot = next;
        return true;
    } catch {
        notice('Unable to save. Check userscript storage.');
        return false;
    }
}

// The bridge only discovers tools and opens local UI. No saved content crosses it.
function signal(id, action = 'open') {
    return !document.dispatchEvent(new Event(`desk:${action}:${id}`, { cancelable: true }));
}

function launch() {
    if (!refresh()) return;
    if (dialog) closePanel();
    else (app.launch || app.open)(selected());
}

function install(definition) {
    app = definition;
    if (!refresh()) {
        snapshot = GM_getValue(storageKey, '');
        GM_registerMenuCommand(`${tool.title} · Restore from backup`, importBackup);
        if (snapshot) GM_registerMenuCommand(`${tool.title} · Download unreadable data`, () => {
            download(`${tool.id}-recovery.json`, snapshot, 'application/json');
        });
        return;
    }
    enabled = (!prefs.allow.trim() || siteMatches(prefs.allow)) && !siteMatches(prefs.deny);
    GM_registerMenuCommand(`${tool.title} · Preferences`, () => { if (refresh()) preferences(); });
    if (!enabled) return;
    GM_registerMenuCommand(`Open ${tool.title} · ${shortcutLabel(prefs.shortcut)}`, launch);
    document.addEventListener(`desk:probe:${tool.id}`, e => e.preventDefault());
    document.addEventListener(`desk:open:${tool.id}`, e => {
        if (dialog || !navigator.userActivation?.isActive || !refresh()) return;
        e.preventDefault();
        app.open(selected());
    });
    document.addEventListener('keydown', e => {
        if (!e.isTrusted || e.defaultPrevented || e.repeat || e.isComposing || editing(e.composedPath()[0])) return;
        if (e.target?.dataset?.desk && e.target.dataset.desk !== tool.id) return;
        if (prefs.shortcut && keyString(e) === prefs.shortcut) {
            e.preventDefault();
            launch();
        } else if (app.hotkey && !dialog) app.hotkey(e);
    }, true);
    app.setup?.();
}
