let scroller, widget, controls, toggle, slider, readout, frame, last, remainder, limitAt, atEdge, idleTimer;
const settings = () => data.sites[hostName] || { speed: 60, direction: 1, minutes: 0, hide: true, x: null, y: null };
let config;

function remember() {
    data.sites[hostName] = config;
    save();
}

function position(x, y) {
    widget.style.left = `${clamp(x, 8, innerWidth - widget.offsetWidth - 8)}px`;
    widget.style.top = `${clamp(y, 8, innerHeight - widget.offsetHeight - 8)}px`;
}

function reveal() {
    if (!widget) return;
    widget.style.opacity = '';
    clearTimeout(idleTimer);
    if (frame && config.hide && !widget.matches(':hover, :focus-within')) {
        idleTimer = setTimeout(() => { if (widget) widget.style.opacity = '.2'; }, 2300);
    }
}

function pause(message) {
    if (!frame) return;
    cancelAnimationFrame(frame);
    frame = 0;
    toggle.textContent = '▶';
    toggle.setAttribute('aria-label', 'Start');
    reveal();
    if (message) notice(message);
}

function step(now) {
    if (!scroller.isConnected || document.hidden) return pause();
    if (limitAt && now >= limitAt) return pause('Sleep timer finished');
    remainder += Math.min(100, now - last) * config.speed / 1000;
    last = now;
    const pixels = Math.floor(remainder);
    remainder -= pixels;
    if (pixels) scroller.scrollBy({ top: pixels * config.direction, behavior: 'instant' });
    const end = config.direction < 0 ? scroller.scrollTop <= 0 :
        scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 1;
    // Give infinite lists time to append another page.
    atEdge = end ? atEdge || now : 0;
    if (atEdge && now - atEdge > 2400) return pause('Reached the end');
    frame = requestAnimationFrame(step);
}

function start() {
    if (frame) return pause();
    if (!scroller?.isConnected) scroller = document.scrollingElement;
    last = performance.now();
    remainder = atEdge = 0;
    limitAt = config.minutes ? last + config.minutes * 60000 : 0;
    toggle.textContent = 'Ⅱ';
    toggle.setAttribute('aria-label', 'Pause');
    frame = requestAnimationFrame(step);
    toggle.blur();
    reveal();
}

function dismiss() {
    pause();
    widget?.remove();
    widget = null;
}

function speed(value) {
    config.speed = clamp(Number(value), 1, 500);
    slider.value = config.speed;
    readout.textContent = `${config.speed} px/s`;
}

function scrollOptions() {
    pause();
    const minutes = input('Minutes', config.minutes, { type: 'number', min: 0, max: 720 });
    const direction = select([['1', 'Down'], ['-1', 'Up']], String(config.direction));
    let hide = config.hide;
    const back = () => { closePanel(); if (!widget) display(); };
    show(tool.title,
        row(...[20, 60, 140, 300].map(n => btn(`${n} px/s`, () => { speed(n); remember(); back(); }))),
        row(label('Direction', direction), label('Sleep timer · minutes (0 = off)', minutes)),
        check('Fade controls while scrolling', hide, v => hide = v),
        row(btn('Whole page', () => { scroller = document.scrollingElement; back(); }),
            btn('Pick a pane', () => pickElement('Click inside a scrollable area', node => {
                while (node && (node.scrollHeight <= node.clientHeight || !/(auto|scroll|overlay)/.test(getComputedStyle(node).overflowY))) {
                    node = node.parentElement;
                }
                scroller = node || document.scrollingElement;
                notice(node ? 'Pane selected' : 'Using whole page');
                back();
            }, back))),
        hint('When running, use Alt + ↑ / ↓ for speed. Wheel, touch or navigation keys pause.'),
        row(btn('Back', back), space(), btn('Save for this site', () => {
            if (!minutes.checkValidity()) return notice('Enter 0–720 minutes');
            Object.assign(config, { direction: Number(direction.value), minutes: Number(minutes.value), hide });
            remember();
            back();
        }, 'primary')));
}

function display() {
    if (widget) { reveal(); return; }
    config = settings();
    const grip = el('span', { class: 'grip', title: 'Drag' }, '⠿');
    toggle = btn('▶', start, 'primary', 'Start');
    slider = input('Pixels per second', config.speed, { type: 'range', min: 1, max: 500 });
    slider.style.cssText = 'width:110px;flex:0 1 110px;padding:0';
    readout = hint('');
    slider.oninput = () => speed(slider.value);
    slider.onchange = remember;
    speed(config.speed);
    controls = row(slider, readout, btn('⋯', scrollOptions, 'icon', 'Scroll options'));
    widget = el('div', { class: 'float' }, row(grip, toggle, controls,
        btn('↔', () => {
            controls.style.display = controls.style.display ? '' : 'none';
            position(widget.offsetLeft, widget.offsetTop);
        }, 'icon', 'Collapse or expand'), btn('×', dismiss, 'icon', 'Close')));
    widget.style.width = 'max-content';
    mount().append(widget);
    position(config.x ?? innerWidth - widget.offsetWidth - 20, config.y ?? innerHeight - widget.offsetHeight - 24);
    grip.onpointerdown = e => {
        const dx = e.clientX - widget.offsetLeft, dy = e.clientY - widget.offsetTop;
        grip.setPointerCapture(e.pointerId);
        grip.onpointermove = move => position(move.clientX - dx, move.clientY - dy);
        grip.onlostpointercapture = () => {
            grip.onpointermove = null;
            config.x = widget.offsetLeft;
            config.y = widget.offsetTop;
            remember();
        };
    };
    widget.onpointerenter = widget.onpointerleave = widget.onfocusin = widget.onfocusout = reveal;
}

install({
    initial: () => ({ sites: {} }),
    valid: d => d?.sites && Object.values(d.sites).every(c => Number.isFinite(c.speed) && c.speed > 0 &&
        c.speed <= 500 && [1, -1].includes(c.direction) && Number.isFinite(c.minutes)),
    open: display,
    launch() { if (widget) start(); else display(); },
    setup() {
        window.addEventListener('resize', () => { if (widget) position(widget.offsetLeft, widget.offsetTop); });
        for (const type of ['wheel', 'touchstart']) {
            window.addEventListener(type, e => { if (e.target?.dataset?.desk !== tool.id) pause(); }, { passive: true, capture: true });
        }
        document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
        window.addEventListener('pagehide', dismiss);
    },
    hotkey(e) {
        if (!widget) return;
        if (e.key === 'Escape') return dismiss();
        if (e.altKey && ['ArrowUp', 'ArrowDown'].includes(e.key)) {
            e.preventDefault();
            speed(config.speed + (e.key === 'ArrowUp' ? 5 : -5));
            remember();
            reveal();
        } else if (frame && /^(Arrow|Page|Home|End| )/.test(e.key)) pause();
    }
});
