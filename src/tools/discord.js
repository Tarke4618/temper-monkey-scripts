if (location.origin !== 'https://discord.com' || !location.pathname.startsWith('/channels/')) return;

function channelRecord() {
    return data.channels.find(c => c.url === location.href.split(/[?#]/)[0]) ||
        { name: document.title, url: location.href.split(/[?#]/)[0], note: '', time: 0 };
}

function channelEditor(c) {
    const name = input('Channel name', c.name);
    const note = area('Private note', c.note);
    const time = reminderField(c.time);
    show('Channel bookmark', name, note, label('Follow up', time),
        row(btn('Cancel', channels), space(), btn('Save bookmark', () => {
            Object.assign(c, { name: name.value.trim() || c.name, note: note.value.trim(), time: Date.parse(time.value) || 0 });
            if (!data.channels.includes(c)) data.channels.push(c);
            if (save()) channels();
        }, 'primary')));
}

function channels() {
    show('Channel bookmarks', row(btn('Templates', () => library()), space(),
        btn('+ Current channel', () => channelEditor(channelRecord()), 'primary')),
        list(...data.channels.map(c => stack(row(btn(c.name, () => openTab(c.url, true), 'grow cut'),
            btn('Edit', () => channelEditor(c)), btn('×', () => confirmView('Remove this bookmark?', () => {
                data.channels = data.channels.filter(item => item !== c);
                if (save()) channels();
            }, channels), 'icon', 'Remove bookmark')), hint(c.note), !!c.time && hint(new Date(c.time).toLocaleString())))),
        hint('Reminders appear while a Discord channel tab is active.'));
}

function insertReply(text) {
    if (!text.trim()) return notice('Enter a message');
    const editor = document.querySelector('main [role="textbox"][contenteditable="true"], [role="textbox"][data-slate-editor="true"]');
    closePanel();
    if (editor) {
        editor.focus();
        const selection = window.getSelection();
        selection.selectAllChildren(editor);
        selection.collapseToEnd();
        if (document.execCommand('insertText', false, text)) return notice('Inserted · review before sending');
    }
    copyText(text);
    notice('Message copied · paste in the channel composer');
}

function templateEditor(item) {
    const text = area('Write a template', item?.text);
    const category = input('Category', item?.category || 'Personal');
    show(item ? 'Preview & edit' : 'New template', text, category,
        row(btn('Back', () => library()), item && btn('Delete', () => confirmView('Delete template?', () => {
            data.templates = data.templates.filter(t => t !== item);
            if (save()) library();
        }, () => templateEditor(item)), 'danger'), space(),
        btn('Save', () => {
            if (!text.value.trim()) return notice('Enter a message');
            const next = { text: text.value.trim(), category: category.value.trim() || 'Personal' };
            if (item) Object.assign(item, next);
            else data.templates.unshift(next);
            if (save()) library();
        }), btn('Copy', () => copyText(text.value)), btn('Insert', () => insertReply(text.value), 'primary')));
}

function importTemplates() {
    readFile('.txt,.json', raw => {
        const lines = raw.split(/\r?\n/).map(line => {
            const text = line.trim().replace(/,$/, '');
            if (text.startsWith('"') && text.endsWith('"')) {
                try { return JSON.parse(text); } catch { return text.slice(1, -1); }
            }
            return text;
        }).filter(text => text && !['[', ']'].includes(text));
        const existing = new Set(data.templates.map(t => t.text));
        const unique = [...new Set(lines)].filter(t => !existing.has(t));
        const category = input('Category', 'Imported');
        show('Import templates', hint(`${unique.length} new messages · duplicates skipped`), category,
            row(btn('Cancel', () => library()), space(), btn('Import', () => {
                data.templates.push(...unique.map(text => ({ text, category: category.value.trim() || 'Imported' })));
                if (save()) library();
            }, 'primary')));
    });
}

function library() {
    const filter = input('Search templates');
    const categories = select([['', 'All categories'], ...new Set(data.templates.map(t => t.category))]);
    const results = list();
    const count = hint('');
    let favorites = false, page = 0;
    function draw() {
        const filtered = data.templates.filter(t => (!favorites || t.star) && matches(t.text, filter.value)
            && (!categories.value || categories.value === t.category));
        const pages = Math.max(1, Math.ceil(filtered.length / 30));
        page = clamp(page, 0, pages - 1);
        count.textContent = `${filtered.length} · ${page + 1}/${pages}`;
        results.replaceChildren(...filtered.slice(page * 30, page * 30 + 30).map(t =>
            row(btn(t.star ? '★' : '☆', () => { t.star = !t.star; if (save()) draw(); }, 'icon', 'Favorite'),
                btn(t.text, () => templateEditor(t), 'grow quiet'), btn('Insert', () => insertReply(t.text)))));
        results.scrollTop = 0;
    }
    filter.oninput = categories.onchange = () => { page = 0; draw(); };
    draw();
    show(tool.title, row(filter, categories), row(check('Favorites', false, v => { favorites = v; draw(); }),
        space(), count, btn('‹', () => { page--; draw(); }, 'icon', 'Previous'), btn('›', () => { page++; draw(); }, 'icon', 'Next')),
        results, row(btn('Channels', channels), btn('Import text', importTemplates), space(),
            btn('+ Template', () => templateEditor(), 'primary')));
}

install({
    initial: () => ({ channels: [], templates: ['Thanks for sharing!', 'Could you share a link to the docs?', 'What’s everyone working on?']
        .map(text => ({ text, category: 'Personal' })) }),
    valid: d => arrayOf(d?.templates, t => strings(t.text, t.category)) &&
        arrayOf(d.channels, c => strings(c.name, c.note) && webURL(c.url)?.hostname === 'discord.com' && Number.isFinite(c.time)),
    open: library, setup: () => watchReminders(() => data.channels, channelEditor)
});
