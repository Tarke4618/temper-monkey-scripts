const actions = {
    Copy: text => copyText(text),
    Search: text => {
        if (signal('search', 'probe')) signal('search');
        else openTab(`https://www.google.com/search?q=${encodeURIComponent(text)}`, true);
    },
    Translate: text => openTab(`https://translate.google.com/?sl=auto&tl=${encodeURIComponent(data.language)}&text=${encodeURIComponent(text)}`, true),
    Define: text => openTab(`https://www.google.com/search?q=define%3A${encodeURIComponent(text)}`, true),
    Save: text => {
        if (signal('shelf')) return;
        data.saved = [text, ...data.saved.filter(s => s !== text)].slice(0, 100);
        if (save()) notice('Saved in Selection Toolbar');
    },
    Open: text => openTab(/^www\./i.test(text) ? 'https://' + text : text, true),
    Case: text => show('Copy as', row(btn('UPPERCASE', () => copyText(text.toUpperCase())),
        btn('lowercase', () => copyText(text.toLowerCase())),
        btn('Title Case', () => copyText(text.toLowerCase().replace(/\b\p{L}/gu, c => c.toUpperCase()))))),
    Notes: () => signal('notes') || notice('Install Website Notes to use this action'),
    Highlight: () => signal('highlight') || notice('Install Multi-Keyword Highlighter to use this action'),
    Convert: () => signal('convert') || notice('Install Unit & Time Converter to use this action')
};
let bar;
function removeBar() { bar?.remove(); bar = null; }

function showBar() {
    removeBar();
    if (dialog || !refresh() || !data.automatic || editing(document.activeElement)) return;
    const text = selected();
    if (!text || text.length > 12000) return;
    const rect = window.getSelection().getRangeAt(0).getBoundingClientRect();
    if (!rect.width) return;
    bar = el('div', { class: 'float row', onmousedown: e => e.preventDefault() });
    for (const key of data.buttons) {
        if (key === 'Open' && !webURL(text) && !/^www\.\S+$/i.test(text)) continue;
        bar.append(btn(key, () => { removeBar(); actions[key](text); }, 'quiet'));
    }
    bar.append(btn('⋯', () => { removeBar(); toolbarSettings(); }, 'icon', 'Toolbar settings'));
    mount().append(bar);
    bar.style.left = `${clamp(rect.left + (rect.width - bar.offsetWidth) / 2, 8, innerWidth - bar.offsetWidth - 8)}px`;
    const above = rect.top - bar.offsetHeight - 9;
    bar.style.top = `${above > 6 ? above : Math.min(rect.bottom + 9, innerHeight - bar.offsetHeight - 8)}px`;
}

function toolbarSettings() {
    removeBar();
    const language = input('Target language code', data.language);
    const buttons = new Set(data.buttons);
    let automatic = data.automatic;
    show(tool.title, check('Show after selecting text', automatic, v => automatic = v),
        row(...Object.keys(actions).map(name => check(name, buttons.has(name), v => v ? buttons.add(name) : buttons.delete(name)))),
        label('Translation language · e.g. en, hi, es', language),
        hint('Search and Save use Multi Search and Clipboard Shelf when installed. Otherwise use Google and local favorites.'),
        data.saved.length > 0 && list(...data.saved.map((s, i) => row(btn(s, () => copyText(s), 'grow cut'),
            btn('×', () => { data.saved.splice(i, 1); if (save()) toolbarSettings(); }, 'icon', 'Remove saved text')))),
        row(space(), btn('Save', () => {
            if (!/^[a-z-]{2,12}$/i.test(language.value)) return notice('Check the language code');
            Object.assign(data, { buttons: [...buttons], language: language.value, automatic });
            if (save()) closePanel();
        }, 'primary')));
}

install({
    initial: () => ({ language: 'en', automatic: true, buttons: ['Copy', 'Search', 'Translate', 'Save', 'Open'], saved: [] }),
    valid: d => strings(d?.language) && arrayOf(d.buttons, key => Object.hasOwn(actions, key)) && arrayOf(d.saved, s => strings(s)),
    open: toolbarSettings,
    setup() {
        document.addEventListener('pointerup', e => {
            if (e.button === 0 && !e.target?.dataset?.desk && !editing(e.target)) setTimeout(showBar, 10);
        });
        document.addEventListener('pointerdown', e => { if (e.target?.dataset?.desk !== tool.id) removeBar(); }, true);
        document.addEventListener('keyup', e => { if (e.key === 'Shift') showBar(); });
        document.addEventListener('keydown', e => { if (e.key === 'Escape') removeBar(); });
        window.addEventListener('scroll', removeBar, true);
    }
});
