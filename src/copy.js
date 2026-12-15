function copyText(text) {
    if (!text) return notice('Nothing to copy');
    GM_setClipboard(text, 'text');
    notice('Copied');
}
