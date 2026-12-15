function largerSource(img) {
    const candidates = (img.srcset || '').split(',').map(part => part.trim().split(/\s+/))
        .filter(([, size]) => /^\d+(\.\d+)?[wx]$/.test(size))
        .sort((a, b) => parseFloat(b[1]) - parseFloat(a[1]));
    if (!candidates.length) return null;
    try {
        const url = webURL(new URL(candidates[0][0], img.baseURI).href);
        return url && url.href !== img.currentSrc ? url.href : null;
    } catch { return null; }
}

function gallery(first) {
    const images = [...document.images].filter(img => img === first ||
        img.naturalWidth >= data.minimum && img.naturalHeight >= data.minimum);
    const min = input('Minimum side', data.minimum, { type: 'number', min: 1, max: 2000 });
    const settings = row(label('Minimum side (px)', min), btn('Apply', () => {
        if (!min.value || !min.checkValidity()) return notice('Enter 1–2,000 pixels');
        data.minimum = Number(min.value);
        if (save()) gallery();
    }), check('Alt + click', data.alt, v => { data.alt = v; save(); }));
    if (!images.length) return show(tool.title, hint('No loaded images at this size.'), settings);
    let index = Math.max(0, images.indexOf(first)), scale, x, y, angle;
    const picture = el('img', { draggable: false, referrerPolicy: 'no-referrer' });
    picture.style.cssText = 'max-width:100%;max-height:100%;user-select:none;pointer-events:none;object-fit:contain';
    const viewport = el('div', {}, picture);
    viewport.style.cssText = 'height:48dvh;display:flex;align-items:center;justify-content:center;overflow:hidden;touch-action:none;cursor:grab;background:#101114;border-radius:12px';
    const info = hint(''), reset = btn('100%', fit), source = btn('Largest source', () => {
        const url = largerSource(images[index]);
        if (url) openTab(url, true);
    });
    function paint() {
        picture.style.transform = `translate(${x}px,${y}px) rotate(${angle}deg) scale(${scale})`;
        reset.textContent = `${Math.round(scale * 100)}%`;
    }
    function fit() { scale = 1; x = y = angle = 0; paint(); }
    function zoom(by) { scale = clamp(scale * by, .1, 16); paint(); }
    function rotate() { angle += 90; paint(); }
    function go(by) {
        index = (index + by + images.length) % images.length;
        const current = images[index];
        picture.src = current.currentSrc || current.src;
        picture.alt = current.alt;
        info.textContent = `${index + 1} / ${images.length} · ${current.naturalWidth} × ${current.naturalHeight} · ${current.alt || 'Drag to pan'}`;
        source.disabled = !largerSource(current);
        fit();
    }
    viewport.onwheel = e => { e.preventDefault(); zoom(e.deltaY > 0 ? .85 : 1 / .85); };
    viewport.ondblclick = fit;
    viewport.onpointerdown = e => {
        const dx = e.clientX - x, dy = e.clientY - y;
        viewport.setPointerCapture(e.pointerId);
        viewport.onpointermove = move => { x = move.clientX - dx; y = move.clientY - dy; paint(); };
        viewport.onlostpointercapture = () => viewport.onpointermove = null;
    };
    show(tool.title, viewport, info, row(btn('‹', () => go(-1), 'icon', 'Previous image'),
        btn('›', () => go(1), 'icon', 'Next image'), btn('−', () => zoom(.8), 'icon', 'Zoom out'),
        reset, btn('+', () => zoom(1.25), 'icon', 'Zoom in'), btn('Rotate', rotate), space(), source,
        btn('Open', () => openTab(picture.src, true), 'primary')), settings);
    dialog.classList.add('wide');
    reset.focus({ preventScroll: true });
    const shortcuts = { ArrowLeft: () => go(-1), ArrowRight: () => go(1), '+': () => zoom(1.25), '-': () => zoom(.8), '0': fit, r: rotate };
    const current = dialog;
    current.onkeydown = e => {
        if (editing(e.target) || !Object.hasOwn(shortcuts, e.key) || e.ctrlKey || e.metaKey) return;
        e.preventDefault();
        shortcuts[e.key]();
    };
    cleanupView = () => current.onkeydown = null;
    go(0);
}

install({
    initial: () => ({ minimum: 64, alt: true }),
    valid: d => Number.isInteger(d?.minimum) && d.minimum > 0,
    open: () => gallery(),
    setup() {
        window.addEventListener('click', e => {
            if (!e.isTrusted || !e.altKey || !(e.target instanceof HTMLImageElement) || !refresh() || !data.alt) return;
            e.preventDefault();
            e.stopImmediatePropagation();
            gallery(e.target);
        }, true);
    }
});
