let sheet;
const currentRules = () => data.rules.filter(r => r.host === hostName);
const sizeOK = (value, min, max) => value === '' || Number.isInteger(value) && value >= min && value <= max;
function validRule(r) {
    if (!strings(r.host, r.selector, r.name, r.color) || !r.selector || /[{}]/.test(r.selector)) return false;
    try { document.querySelector(r.selector); } catch { return false; }
    return sizeOK(r.font, 8, 96) && sizeOK(r.width, 100, 5000) && (!r.color || /^#[a-f\d]{6}$/i.test(r.color));
}

function applyRules() {
    sheet?.remove();
    const active = currentRules().filter(r => !r.off);
    if (!active.length) return;
    sheet = GM_addStyle(active.map(r => {
        const css = [];
        if (r.hide) css.push('display:none!important');
        if (r.font) css.push(`font-size:${r.font}px!important`);
        if (r.width) css.push(`width:min(100%,${r.width}px)!important`, `max-width:${r.width}px!important`, 'margin-inline:auto!important');
        if (r.color) css.push(`background-color:${r.color}!important`);
        return `${r.selector} {${css.join(';')}}`;
    }).join('\n'));
}

function selectorFor(node) {
    const parts = [];
    while (node && node !== document.documentElement) {
        if (node.id && document.querySelectorAll('#' + CSS.escape(node.id)).length === 1) {
            parts.unshift('#' + CSS.escape(node.id));
            break;
        }
        let piece = CSS.escape(node.localName);
        const classes = [...node.classList].filter(s => /^[a-z][\w-]{1,50}$/i.test(s)).slice(0, 2);
        if (classes.length) piece += classes.map(s => '.' + CSS.escape(s)).join('');
        const peers = [...node.parentElement.children].filter(child => child.matches(piece));
        if (peers.length > 1) {
            const siblings = [...node.parentElement.children].filter(s => s.localName === node.localName);
            piece += `:nth-of-type(${siblings.indexOf(node) + 1})`;
        }
        parts.unshift(piece);
        if (document.querySelectorAll(parts.join(' > ')).length === 1) break;
        node = node.parentElement;
    }
    return parts.join(' > ') || 'body';
}

function ruleEditor(item, target) {
    const selector = input('CSS selector', item?.selector || selectorFor(target));
    const name = input('Label', item?.name || target?.localName);
    const font = input('Default', item?.font, { type: 'number', min: 8, max: 96 });
    const width = input('Default', item?.width, { type: 'number', min: 100, max: 5000 });
    const color = input('Background', item?.color || '#191a1e', { type: 'color' });
    let hide = !!item?.hide, paint = !!item?.color;
    const count = hint('');
    function update() {
        try { count.textContent = `${document.querySelectorAll(selector.value).length} matching element(s)`; }
        catch { count.textContent = 'Invalid selector'; }
    }
    selector.oninput = update;
    update();
    show('Style an element', name, selector, row(count, space(),
        target?.parentElement && target !== document.body && btn('Select parent', () => ruleEditor(null, target.parentElement))),
        check('Hide this element', hide, v => hide = v),
        row(label('Font size (px)', font), label('Content width (px)', width)),
        row(check('Background', paint, v => paint = v), label('Color', color)),
        row(btn('Cancel', customize), space(), btn('Apply to this site', () => {
            const next = { host: hostName, selector: selector.value.trim(), name: name.value.trim() || selector.value,
                font: font.value ? Number(font.value) : '', width: width.value ? Number(width.value) : '',
                color: paint ? color.value : '', hide, off: false };
            if (!validRule(next)) return notice('Check the selector and sizes');
            if (!hide && !next.font && !next.width && !paint) return notice('Choose at least one change');
            if (item) Object.assign(item, next);
            else data.rules.push(next);
            if (save()) { applyRules(); customize(); }
        }, 'primary')));
}

function customize() {
    const rules = currentRules();
    show(tool.title, hint(`${hostName} · ${rules.length} rules`),
        list(...rules.map(r => row(check('On', !r.off, v => { r.off = !v; if (save()) applyRules(); }),
            btn(r.name, () => ruleEditor(r), 'grow cut', r.selector),
            btn('Remove', () => {
                data.rules = data.rules.filter(item => item !== r);
                if (save()) { applyRules(); customize(); }
            })))),
        row(rules.length > 0 && btn('Undo last rule', () => {
            data.rules.splice(data.rules.lastIndexOf(rules.at(-1)), 1);
            if (save()) { applyRules(); customize(); }
        }), space(), btn('Pick element', () => pickElement('Click an element', node => ruleEditor(null, node), customize), 'primary')));
}

install({
    initial: () => ({ rules: [] }),
    valid: d => arrayOf(d?.rules, validRule),
    open: customize, setup: applyRules
});
