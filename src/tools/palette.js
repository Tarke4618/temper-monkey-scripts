function palette() {
    const available = Object.keys(catalog).filter(id => signal(id, 'probe'));
    const query = input('Find a tool…');
    const results = list();
    let current = 0, choices;
    function open(id) {
        closePanel();
        if (signal(id)) {
            data.recent = [id, ...data.recent.filter(item => item !== id)].slice(0, 5);
            save();
        } else notice('Tool unavailable. Reload the tab after installing.');
    }
    function draw() {
        const ordered = [...new Set([...data.recent, ...available])];
        choices = ordered.filter(id => available.includes(id) && matches(`${catalog[id][0]} ${id}`, query.value));
        current = clamp(current, 0, Math.max(0, choices.length - 1));
        results.replaceChildren(...choices.map((id, index) => {
            const choice = btn(catalog[id][0], () => open(id), index === current ? 'active' : 'quiet');
            choice.style.textAlign = 'left';
            return choice;
        }));
        if (!choices.length) results.append(hint(available.length ? 'No matches' : 'Install a companion script, then reload this page.'));
        results.children[current]?.scrollIntoView({ block: 'nearest' });
    }
    query.oninput = () => { current = 0; draw(); };
    query.onkeydown = e => {
        if (!choices.length || e.isComposing) return;
        if (e.key === 'Enter') { e.preventDefault(); open(choices[current]); }
        if (!['ArrowDown', 'ArrowUp'].includes(e.key)) return;
        e.preventDefault();
        current = (current + (e.key === 'ArrowDown' ? 1 : -1) + choices.length) % choices.length;
        draw();
    };
    draw();
    show(tool.title, query, results, hint(`${available.length} available · ↑ ↓ choose · Enter open · Esc close`));
}

install({
    initial: () => ({ recent: [] }),
    valid: d => arrayOf(d?.recent, id => Object.hasOwn(catalog, id)),
    open: palette
});
