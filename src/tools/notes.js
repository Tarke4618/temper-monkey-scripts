const pageKey = () => location.href.split('#')[0];
const colors = ['#d4af37', '#60a5fa', '#34d399', '#f472b6', '#a78bfa'];

function noteEditor(item, text = '') {
    const body = area('Private note or task', item?.text || text);
    const scope = select([['page', 'This page'], ['site', 'Entire website']], item?.scope || 'page');
    const color = input('Color', item?.color || colors[0], { type: 'color' });
    const reminder = reminderField(item?.time);
    let task = !!item?.task;
    show(item ? 'Edit note' : 'New note', hint(item?.url || pageKey()), body,
        row(label('Attach to', scope), label('Color', color), check('Checklist item', task, v => task = v)),
        label('Remind me when browsing', reminder),
        row(btn('Cancel', () => notes()), item && btn('Delete', () => confirmView('Delete this note?', () => {
            data.items = data.items.filter(n => n !== item);
            if (save()) notes();
        }, () => noteEditor(item)), 'danger'), space(), btn('Save', () => {
            if (!body.value.trim()) return notice('Enter a note');
            const next = { text: body.value.trim(), url: item?.url || pageKey(), scope: scope.value, color: color.value,
                task, done: !!(task && item?.done), time: Date.parse(reminder.value) || 0 };
            if (item) Object.assign(item, next);
            else data.items.unshift(next);
            if (save()) notes();
        }, 'primary')));
}

function notes(text = '') {
    if (text) return noteEditor(null, text);
    const query = input('Find a note');
    const scope = select([['here', 'This page + website'], ['domain', 'All on this site'], ['all', 'Everywhere'], ['tasks', 'Open tasks']]);
    const entries = list();
    function draw() {
        entries.replaceChildren();
        for (const n of data.items) {
            const same = webURL(n.url).hostname === hostName;
            if (scope.value === 'here' && !(n.scope === 'site' ? same : pageKey() === n.url)) continue;
            if (scope.value === 'domain' && !same || scope.value === 'tasks' && (!n.task || n.done)) continue;
            if (!matches(n.text + ' ' + n.url, query.value)) continue;
            const body = el('p', { class: 'grow' }, n.text);
            body.style.cssText = `border-left:3px solid ${n.color};padding-left:10px;${n.done ? 'text-decoration:line-through' : ''}`;
            entries.append(stack(row(n.task && check('Done', n.done, v => { n.done = v; if (save()) draw(); }), body,
                btn('Edit', () => noteEditor(n))), row(btn(n.scope === 'site' ? webURL(n.url).hostname : n.url, () => openTab(n.url, true), 'quiet grow cut'),
                !!n.time && hint(new Date(n.time).toLocaleString()))));
        }
        if (!entries.childNodes.length) entries.append(hint('No notes here yet.'));
    }
    scope.onchange = query.oninput = draw;
    draw();
    show(tool.title, row(query, scope), entries, row(hint('Reminders appear in an active tab.'), space(),
        btn('+ Note', () => noteEditor(), 'primary')));
}

install({
    initial: () => ({ items: [] }),
    valid: d => arrayOf(d?.items, n => strings(n.text, n.url) && webURL(n.url) && /^#[\da-f]{6}$/i.test(n.color) && Number.isFinite(n.time)),
    open: notes, setup: () => watchReminders(() => data.items, noteEditor)
});
