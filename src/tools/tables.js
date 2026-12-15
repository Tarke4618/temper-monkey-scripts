function readTable(table) {
    const rows = [...table.rows];
    const grid = [];
    let columns = 0;
    for (const [index, row] of rows.entries()) {
        const line = grid[index] ||= [];
        let col = 0;
        for (const cell of row.cells) {
            while (line[col] !== undefined) col++;
            const text = (cell.innerText || cell.textContent).trim();
            const end = cell.rowSpan ? Math.min(index + cell.rowSpan, rows.length) : rows.length;
            for (let r = index; r < end; r++) {
                const target = grid[r] ||= [];
                for (let c = col; c < col + cell.colSpan; c++) target[c] = text;
            }
            col += cell.colSpan;
        }
        columns = Math.max(columns, line.length);
    }
    const heads = table.tHead?.rows.length || (rows[0]?.querySelector('th') ? 1 : 0);
    const names = Array.from({ length: columns }, (_, i) => {
        const labels = grid.slice(0, heads).map(r => r[i]).filter(Boolean);
        return [...new Set(labels)].join(' / ') || `Column ${i + 1}`;
    });
    const values = grid.slice(heads, rows.length - (table.tFoot?.rows.length || 0));
    return { names, rows: values.map(line => names.map((_, i) => line[i] ?? '')) };
}

function csv(rows) {
    return rows.map(line => line.map(value => {
        const text = /^\s*[=+@-]/.test(value) && !Number.isFinite(Number(value)) ? "'" + value : value;
        return `"${text.replaceAll('"', '""')}"`;
    }).join(',')).join('\r\n');
}

function numberIn(text) {
    const value = text.replace(/[$£€₹,\s]/g, '');
    return value && Number.isFinite(Number(value)) ? Number(value) : NaN;
}

function tables(which = 0) {
    const candidates = [...document.querySelectorAll('table')].filter(t => t.rows.length && !t.closest('[data-desk]'));
    if (!candidates.length) return show(tool.title, hint('No HTML tables on this page.'));
    const table = candidates[which];
    const { names, rows } = readTable(table);
    const pick = select(candidates.map((t, i) => [String(i), `${i + 1} · ${t.caption?.innerText || `${t.rows.length} rows`}`]),
        String(which), value => tables(Number(value)));
    const search = input('Filter visible rows');
    const column = select(names.map((name, i) => [String(i), name]));
    const head = el('tr'), body = el('tbody'), count = hint('');
    const sheet = el('table', {}, el('thead', {}, head), body);
    sheet.style.cssText = 'border-spacing:0;width:100%;text-align:left;white-space:pre-wrap';
    const view = el('div', {}, sheet);
    view.style.cssText = 'overflow:auto;max-height:47dvh;overscroll-behavior:contain';
    let sort = -1, direction = 1, page = 0, filtered = [];
    const total = hint('');
    const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
    function summarize() {
        const nums = filtered.map(r => numberIn(r[column.value])).filter(Number.isFinite);
        total.textContent = nums.length ? `Sum: ${Number(nums.reduce((a, b) => a + b, 0).toPrecision(12))} (${nums.length} values)` : 'No numeric values';
    }
    function draw() {
        filtered = rows.filter(r => !search.value || r.some(value => matches(value, search.value)));
        if (sort >= 0) {
            filtered.sort((a, b) => {
                const x = a[sort], y = b[sort], diff = numberIn(x) - numberIn(y);
                return direction * (Number.isFinite(diff) ? diff : collator.compare(x, y));
            });
        }
        const pages = Math.max(1, Math.ceil(filtered.length / data.size));
        page = clamp(page, 0, pages - 1);
        count.textContent = `${filtered.length} rows · ${page + 1}/${pages}`;
        head.replaceChildren(...names.map((name, i) => {
            const th = el('th', {}, btn(name + (i === sort ? (direction > 0 ? ' ↑' : ' ↓') : ''), () => {
                direction = i === sort ? -direction : 1;
                sort = i;
                column.value = String(i);
                page = 0;
                draw();
            }, 'quiet'));
            th.style.cssText = 'position:sticky;top:0;background:var(--fill);min-width:100px';
            return th;
        }));
        body.replaceChildren(...filtered.slice(page * data.size, (page + 1) * data.size).map(line =>
            el('tr', {}, line.map(text => {
                const td = el('td', {}, text);
                td.style.cssText = 'padding:8px 10px;border-bottom:1px solid var(--line);max-width:340px';
                return td;
            }))));
        summarize();
        view.scrollTop = 0;
    }
    search.oninput = () => { page = 0; draw(); };
    column.onchange = summarize;
    draw();
    const size = select(['25', '50', '100', '200'], String(data.size), value => {
        data.size = Number(value);
        page = 0;
        if (save()) draw();
    });
    show(tool.title, row(pick, search), view, row(count, space(), hint('Rows per page'), size,
        btn('‹', () => { page--; draw(); }, 'icon', 'Previous page'), btn('›', () => { page++; draw(); }, 'icon', 'Next page')),
        row(column, total, btn('Copy column', () => copyText(filtered.map(r => r[column.value]).join('\n'))),
            btn('Export CSV', () => download(`table-${which + 1}.csv`, '\ufeff' + csv([names, ...filtered]), 'text/csv;charset=utf-8'), 'primary')));
    dialog.classList.add('wide');
}

install({
    initial: () => ({ size: 50 }),
    valid: d => [25, 50, 100, 200].includes(d?.size),
    open: () => tables()
});
