function openTab(value, active = false) {
    const url = webURL(value);
    if (!url) return notice('Enter an HTTP or HTTPS address');
    GM_openInTab(url.href, { active, insert: false, setParent: true });
}
