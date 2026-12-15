const units = {
    Distance: { mm: .001, cm: .01, m: 1, km: 1000, in: .0254, ft: .3048, yd: .9144, mi: 1609.344 },
    Weight: { mg: .000001, g: .001, kg: 1, oz: .028349523125, lb: .45359237, t: 1000 },
    Temperature: { '°C': 1, '°F': 1, K: 1 },
    Storage: { B: 1, KB: 1e3, MB: 1e6, GB: 1e9, TB: 1e12, KiB: 1024, MiB: 1024 ** 2, GiB: 1024 ** 3, TiB: 1024 ** 4 },
    Volume: { mL: .001, L: 1, 'US gal': 3.785411784, 'US cup': .2365882365 },
    Speed: { 'm/s': 1, 'km/h': 1 / 3.6, mph: .44704, kn: .514444444 },
    Currency: Object.fromEntries(['USD', 'EUR', 'INR', 'GBP', 'JPY', 'CAD', 'AUD', 'BRL', 'CHF', 'CNY', 'HKD', 'IDR', 'KRW', 'MXN', 'NZD', 'PHP', 'SGD', 'THB', 'ZAR'].map(code => [code, null]))
};
const localZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
const zones = [...new Set([localZone, 'UTC', ...Intl.supportedValuesOf('timeZone')])];
const defaults = {
    Distance: ['km', 'mi'], Weight: ['kg', 'lb'], Temperature: ['°C', '°F'], Storage: ['GB', 'GiB'],
    Volume: ['L', 'US gal'], Speed: ['km/h', 'mph'], Currency: ['USD', 'INR'], Time: [localZone, 'UTC']
};

function parseSelection(text) {
    const aliases = { lbs: 'lb', miles: 'mi', feet: 'ft', inches: 'in', f: '°F', c: '°C', '$': 'USD', '€': 'EUR', '₹': 'INR', '£': 'GBP' };
    const found = text.trim().match(/^([$€₹£]?)\s*(-?(?:[\d,]+\.?\d*|\.\d+))\s*(.*)$/);
    if (!found) return {};
    const suffix = (found[1] || found[3]).toLowerCase();
    const key = (Object.hasOwn(aliases, suffix) ? aliases[suffix] : suffix).toLowerCase();
    for (const [kind, values] of Object.entries(units)) {
        const from = Object.keys(values).find(unit => unit.toLowerCase() === key);
        if (from) return { kind, from, amount: found[2].replaceAll(',', '') };
    }
    return { amount: found[2].replaceAll(',', '') };
}

function convertAmount(amount, kind, from, to) {
    if (kind === 'Temperature') {
        const c = from === '°F' ? (amount - 32) * 5 / 9 : from === 'K' ? amount - 273.15 : amount;
        return to === '°F' ? c * 9 / 5 + 32 : to === 'K' ? c + 273.15 : c;
    }
    if (kind === 'Currency') {
        if (from === to) return amount;
        const rates = data.currency.rates;
        return rates[from] && rates[to] ? amount * rates[to] / rates[from] : NaN;
    }
    return amount * units[kind][from] / units[kind][to];
}

// Resolve an explicitly entered wall-clock time in the source zone, including DST.
function zonedTime(value, zone) {
    const target = Date.parse(value + 'Z');
    if (!Number.isFinite(target)) return null;
    const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit',
        hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
    let guess = target;
    for (let i = 0; i < 4; i++) {
        const p = Object.fromEntries(fmt.formatToParts(guess).map(part => [part.type, part.value]));
        const local = Date.UTC(p.year, Number(p.month) - 1, p.day, p.hour, p.minute);
        if (target === local) return new Date(guess);
        guess += target - local;
    }
    return null;
}

function fetchRates(done) {
    notice('Fetching reference rates…');
    const fail = () => notice('Rates unavailable. Try again later.');
    GM_xmlhttpRequest({
        method: 'GET', url: 'https://api.frankfurter.dev/v1/latest', anonymous: true, timeout: 10000,
        ontimeout: fail, onerror: fail,
        onload(response) {
            try {
                const { rates, date, base } = JSON.parse(response.responseText);
                if (response.status !== 200 || !rates || !strings(base, date)) return fail();
                data.currency = { rates: { ...rates, [base]: 1 }, date };
                if (save()) done();
            } catch { fail(); }
        }
    });
}

function converter(text) {
    const parsed = parseSelection(text);
    const time = text.match(/^(\d{1,2}):(\d\d)\s*(AM|PM)?\s*(UTC|GMT)?$/i);
    const kind = select(Object.keys(defaults), time ? 'Time' : parsed.kind || data.last);
    const fields = stack();
    const output = el('div', { class: 'preview' });
    let result = '';
    function render(first = false) {
        const current = kind.value;
        const isTime = current === 'Time';
        const names = isTime ? zones : Object.keys(units[current]);
        let [a, b] = data.pairs[current] || defaults[current];
        if (first && (parsed.from || time?.[4])) {
            const wanted = parsed.from || 'UTC';
            if (wanted === b) b = a;
            a = wanted;
        }
        const from = select(names, a), to = select(names, b);
        const now = new Date();
        let wall = new Date(now - now.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
        if (time && first) {
            const hour = time[3] ? Number(time[1]) % 12 + (/pm/i.test(time[3]) ? 12 : 0) : Number(time[1]);
            wall = `${wall.slice(0, 11)}${String(hour).padStart(2, '0')}:${time[2]}`;
        }
        const value = isTime ? input('Date and time', wall, { type: 'datetime-local' }) :
            input('Amount', parsed.amount || '1', { type: 'number', step: 'any' });
        function update() {
            result = '';
            if (isTime) {
                const date = zonedTime(value.value, from.value);
                if (date) result = date.toLocaleString(undefined, {
                    timeZone: to.value, dateStyle: 'medium', timeStyle: 'long'
                });
                output.textContent = result || 'Check the date and local time (including clock changes).';
            } else {
                const number = convertAmount(value.valueAsNumber, current, from.value, to.value);
                if (Number.isFinite(number)) result = `${Number(number.toPrecision(12))} ${to.value}`;
                output.textContent = result || (current === 'Currency' ? 'Update rates to convert this currency.' : 'Enter a number');
            }
        }
        value.oninput = from.onchange = to.onchange = update;
        const swap = btn('⇄', () => { [from.value, to.value] = [to.value, from.value]; update(); }, 'icon', 'Swap units');
        fields.replaceChildren(value, row(label('From', from), swap, label('To', to)));
        if (current === 'Currency') {
            const info = hint(`Frankfurter · ${data.currency.date || 'no rates downloaded'}`);
            fields.append(row(info, space(), btn('Update rates', () => fetchRates(() => {
                info.textContent = `Frankfurter · ${data.currency.date}`; update();
            }))));
        }
        fields.append(output, row(btn('Set default', () => {
            data.pairs[current] = [from.value, to.value];
            data.last = current;
            if (save()) notice('Default saved');
        }), space(), btn('Copy result', () => copyText(result), 'primary')));
        update();
    }
    kind.onchange = () => render();
    render(true);
    show(tool.title, kind, fields);
}

install({
    initial: () => ({ pairs: {}, last: 'Distance', currency: { date: '', rates: {} } }),
    valid: d => Object.hasOwn(defaults, d?.last) && d?.currency?.rates && strings(d.currency.date) &&
        d.pairs && Object.entries(d.pairs).every(([name, pair]) => Object.hasOwn(defaults, name) && Array.isArray(pair) && pair.length === 2 &&
            pair.every(v => name === 'Time' ? zones.includes(v) : Object.hasOwn(units[name], v))),
    open: converter
});
