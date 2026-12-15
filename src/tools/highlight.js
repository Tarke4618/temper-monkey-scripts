const colors = ['#fde68a', '#86efac', '#93c5fd', '#f9a8d4', '#c4b5fd', '#fdba74'];
let terms = [], hits = [], index = -1, mini, observer, timer, styled = false;

function clearMarks() {
    observer?.disconnect();
    clearTimeout(timer);
    mini?.remove();
    if (CSS.highlights) {
        colors.forEach((_, i) => CSS.highlights.delete(`desk-key-${i}`));
        CSS.highlights.delete('desk-focused');
    }
    hits = [];
    index = -1;
}

function scan() {
    hits = [];
    index = -1;
    CSS.highlights.delete('desk-focused');
    const ranges = colors.map(() => new Highlight());
    const patterns = terms.map(term => new RegExp(term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), data.exact ? 'gu' : 'giu'));
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode()) && hits.length < 5000) {
        if (!node.data.trim() || node.parentElement?.closest('style, script, noscript, textarea, select, [contenteditable], [hidden], [aria-hidden=true]')) continue;
        const found = [];
        for (let i = 0; i < patterns.length; i++) {
            for (const match of node.data.matchAll(patterns[i])) {
                if (found.length + hits.length >= 5000) break;
                const range = new Range();
                range.setStart(node, match.index);
                range.setEnd(node, match.index + match[0].length);
                ranges[i % colors.length].add(range);
                found.push({ range, color: i % colors.length, term: terms[i] });
            }
        }
        hits.push(...found.sort((a, b) => a.range.startOffset - b.range.startOffset));
    }
    ranges.forEach((set, i) => CSS.highlights.set(`desk-key-${i}`, set));
    mini.querySelector('small').textContent = `${hits.length}${hits.length === 5000 ? '+' : ''} hits`;
}

function jump(delta) {
    if (!hits.length) return;
    index = index < 0 ? (delta > 0 ? 0 : hits.length - 1) : (index + delta + hits.length) % hits.length;
    const { range, term, color } = hits[index];
    const mark = new Highlight(range);
    mark.priority = 10;
    CSS.highlights.set('desk-focused', mark);
    range.startContainer.parentElement?.scrollIntoView({ block: 'center', behavior: 'instant' });
    const rect = range.getBoundingClientRect();
    if (rect.top < 0 || rect.bottom > innerHeight) window.scrollBy(0, rect.top - innerHeight / 2);
    const readout = mini.querySelector('small');
    readout.textContent = `${index + 1}/${hits.length} · ${term.slice(0, 24)}`;
    readout.style.borderBottom = `3px solid ${colors[color]}`;
}

function highlight(items) {
    clearMarks();
    if (!CSS.highlights || !window.Highlight) return notice('This browser needs CSS Custom Highlight support');
    if (!styled) {
        GM_addStyle(colors.map((color, i) => `::highlight(desk-key-${i}){background:${color};color:#15161b}`).join('\n') +
            '::highlight(desk-focused){background:#b8134e;color:white;text-decoration:underline}');
        styled = true;
    }
    terms = items;
    mini = el('div', { class: 'float row' }, hint(''), btn('↑', () => jump(-1), 'icon', 'Previous hit'),
        btn('↓', () => jump(1), 'icon', 'Next hit'), btn('Edit', () => keywordPanel()),
        btn('×', () => { clearMarks(); terms = []; }, 'icon', 'Clear highlights'));
    mini.style.cssText = 'top:18px;right:18px';
    mount().append(mini);
    scan();
    observer = new MutationObserver(() => {
        clearTimeout(timer);
        timer = setTimeout(scan, 450);
    });
    observer.observe(document.body, { subtree: true, childList: true, characterData: true });
}

function keywordPanel(text) {
    const keywords = area('Separate words or phrases with commas or new lines', text || terms.join(', '));
    const name = input('Set name');
    const preview = row();
    let exact = data.exact;
    let auto = !!data.sites[hostName];
    const getTerms = () => [...new Set(words(keywords.value))].slice(0, 24);
    function update() {
        preview.replaceChildren(...getTerms().map((term, i) => {
            const chip = el('span', {}, term);
            chip.style.cssText = `padding:2px 7px;color:#121318;border-radius:5px;background:${colors[i % colors.length]}`;
            return chip;
        }));
    }
    keywords.oninput = update;
    update();
    function apply() {
        const items = getTerms();
        if (!items.length && auto) return notice('Enter at least one keyword');
        if (name.value.trim() && items.length) {
            data.sets = data.sets.filter(set => set.name !== name.value.trim());
            data.sets.unshift({ name: name.value.trim(), items });
        }
        data.exact = exact;
        if (auto) data.sites[hostName] = items;
        else delete data.sites[hostName];
        if (!save()) return;
        closePanel();
        if (items.length) highlight(items);
        else { clearMarks(); terms = []; }
    }
    show(tool.title, keywords, preview, hint('Up to 24 phrases and 5,000 matches per page.'),
        row(check('Match case', exact, v => exact = v), check('Run on this site', auto, v => auto = v)),
        name, list(...data.sets.map(set => row(btn(set.name, () => {
            name.value = set.name; keywords.value = set.items.join(', '); update();
        }, 'grow'), btn('×', () => {
            data.sets = data.sets.filter(s => s !== set);
            if (save()) keywordPanel(keywords.value);
        }, 'icon', 'Delete set')))),
        row(hint('Enter a set name to save these keywords.'), space(), btn('Apply', apply, 'primary')));
}

const validTerms = items => arrayOf(items, term => strings(term) && term.length > 0) && items.length <= 24;
install({
    initial: () => ({ sets: [], sites: {}, exact: false }),
    valid: d => arrayOf(d?.sets, s => strings(s.name) && validTerms(s.items)) && d.sites && Object.values(d.sites).every(validTerms),
    open: keywordPanel,
    setup() { if (Object.hasOwn(data.sites, hostName)) highlight(data.sites[hostName]); }
});
