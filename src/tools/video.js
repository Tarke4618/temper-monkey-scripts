function videoPage() {
    const url = new URL(location.href);
    url.hash = '';
    for (const key of ['t', 'start', 'time_continue']) url.searchParams.delete(key);
    return url.href;
}

function clock(seconds) {
    return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, Math.floor(seconds % 60)]
        .map(n => String(n).padStart(2, '0')).join(':');
}

function bookmarkEditor(v, slot, mark) {
    const position = input('Time in seconds', mark?.seconds ?? Math.floor(v.currentTime), { type: 'number', min: 0, step: 'any' });
    const title = input('Moment name', mark?.title);
    function store() {
        const seconds = Number(position.value);
        if (!position.value || !Number.isFinite(seconds) || seconds < 0 || (v && seconds > v.duration)) return notice('Check the timestamp');
        const next = { title: title.value.trim() || clock(seconds), seconds };
        if (mark) Object.assign(mark, next);
        else data.marks.push({ ...next, url: videoPage(), page: document.title, slot });
        if (save()) videoPanel(slot);
    }
    onEnter(title, store);
    show(mark ? 'Edit moment' : 'New moment', title, label('Seconds', position), row(btn('Back', () => videoPanel(slot)),
        mark && btn('Delete', () => {
            data.marks = data.marks.filter(item => item !== mark);
            if (save()) videoPanel(slot);
        }, 'danger'), space(), btn('Save', store, 'primary')));
}

function videoPanel(slot) {
    const videos = [...document.querySelectorAll('video')];
    if (slot == null) slot = Math.max(0, videos.findIndex(v => !v.paused));
    const video = videos[slot];
    const marks = list();
    const query = input('Search moments');
    let all = !videos.length;
    function draw() {
        const filtered = data.marks.filter(m => (all || (m.slot === slot && m.url === videoPage())) && matches(m.title + m.page, query.value))
            .sort((a, b) => a.url.localeCompare(b.url) || a.seconds - b.seconds);
        marks.replaceChildren(...filtered.map(mark => {
            const here = mark.url === videoPage() && videos[mark.slot];
            return row(btn(clock(mark.seconds), () => {
                if (!here) return openTab(mark.url, true);
                here.currentTime = mark.seconds;
                here.scrollIntoView({ block: 'center' });
                closePanel();
            }, 'chip'), el('div', { class: 'grow' }, el('b', {}, mark.title), all && el('div', { class: 'cut' }, hint(mark.page))),
            btn('Edit', () => bookmarkEditor(here, mark.slot, mark)));
        }));
        if (!filtered.length) marks.append(hint('No moments saved yet.'));
    }
    query.oninput = draw;
    draw();
    const pick = select(videos.map((v, i) => [String(i), `Video ${i + 1} · ${clock(v.currentTime)}`]), String(slot), v => videoPanel(Number(v)));
    show(tool.title, video ? row(pick, btn('+ Mark now', () => bookmarkEditor(video, slot), 'primary')) :
        hint('No HTML5 video found. Open a saved page, then select a timestamp there.'),
        row(query, check('All pages', all, v => { all = v; draw(); })), marks);
}

install({
    initial: () => ({ marks: [] }),
    valid: d => arrayOf(d?.marks, m => webURL(m.url) && strings(m.page, m.title) && Number.isFinite(m.seconds) &&
        m.seconds >= 0 && Number.isInteger(m.slot) && m.slot >= 0),
    open: () => videoPanel()
});
