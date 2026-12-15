function pickElement(message, accept, cancel) {
    closePanel();
    notice(`${message} · Esc cancels`);
    const outline = el('div');
    outline.style.cssText = 'position:fixed;outline:2px solid var(--accent);background:color-mix(in srgb,var(--accent) 12%,transparent);pointer-events:none';
    mount().append(outline);
    const controller = new AbortController();
    const options = { capture: true, signal: controller.signal };
    function finish() {
        controller.abort();
        outline.remove();
        toast?.remove();
    }
    window.addEventListener('pointermove', e => {
        const box = e.target.getBoundingClientRect();
        Object.assign(outline.style, {
            left: `${box.x}px`, top: `${box.y}px`, width: `${box.width}px`, height: `${box.height}px`
        });
    }, options);
    window.addEventListener('click', e => {
        if (!e.isTrusted) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        finish();
        accept(e.target);
    }, options);
    window.addEventListener('keydown', e => {
        if (e.key !== 'Escape') return;
        e.preventDefault();
        e.stopImmediatePropagation();
        finish();
        cancel();
    }, options);
}
