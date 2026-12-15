function reminderField(time) {
    const value = time ? new Date(time - new Date(time).getTimezoneOffset() * 60000).toISOString().slice(0, 16) : '';
    return input('Reminder', value, { type: 'datetime-local' });
}

function watchReminders(entries, view) {
    function tick() {
        if (document.hidden || dialog || !refresh()) return;
        const due = entries().filter(item => item.time && item.time <= Date.now() && !item.done);
        if (!due.length) return;
        const card = el('div', { class: 'float' }, row(
            el('strong', {}, `${tool.title} · ${due.length} due`),
            btn('View', () => { card.remove(); view(due[0]); }, 'primary'),
            btn('×', () => card.remove(), 'icon', 'Dismiss')));
        card.style.cssText = 'bottom:20px;right:20px';
        due.forEach(item => item.time = 0);
        if (save()) mount().append(card);
    }
    tick();
    setInterval(tick, 30000);
    document.addEventListener('visibilitychange', tick);
}
