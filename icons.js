// ================= АВТОРСКИЕ ВЕКТОРНЫЕ ИКОНКИ KIVOX =================
const KIVOX_SVG = {
    "👤": `<svg class="kv-ico" viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 20c0-4 3.6-7 8-7s8 3 8 7"/></svg>`,
    "👥": `<svg class="kv-ico" viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.5"/><path d="M2 20c0-3.5 3-6 7-6s7 2.5 7 6"/><circle cx="17" cy="9" r="2.5"/><path d="M17 14c2.8 0 5 1.8 5 5"/></svg>`,
    "🟢": `<span class="kv-dot online"></span>`,
    "⚫": `<span class="kv-dot offline"></span>`,
    "💻": `<svg class="kv-ico" viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M2 20h20"/></svg>`,
    "🎮": `<svg class="kv-ico" viewBox="0 0 24 24"><rect x="2" y="6" width="20" height="12" rx="6"/><path d="M6 12h4M8 10v4M15 11h.01M18 13h.01"/></svg>`,
    "🎧": `<svg class="kv-ico" viewBox="0 0 24 24"><path d="M3 18v-6a9 9 0 0 1 18 0v6"/><rect x="3" y="14" width="4" height="6" rx="2"/><rect x="17" y="14" width="4" height="6" rx="2"/></svg>`,
    "🌙": `<svg class="kv-ico" viewBox="0 0 24 24"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>`,
    "💭": `<svg class="kv-ico" viewBox="0 0 24 24"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>`,
    "🎵": `<svg class="kv-ico" viewBox="0 0 24 24"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>`,
    "⚡": `<svg class="kv-ico" viewBox="0 0 24 24"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>`,
    "🔥": `<svg class="kv-ico" viewBox="0 0 24 24"><path d="M12 2c.5 4-2 6-2 9a4 4 0 0 0 8 0c0-2-1.5-4-2-5 3 2 5 5.5 5 9a9 9 0 1 1-18 0c0-5 4-9 9-13z"/></svg>`,
    "👑": `<svg class="kv-ico" viewBox="0 0 24 24"><path d="M2 18h20L19 7l-5 5-2-6-2 6-5-5-3 11z"/></svg>`,
    "📷": `<svg class="kv-ico" viewBox="0 0 24 24"><rect x="2" y="6" width="20" height="14" rx="3"/><circle cx="12" cy="13" r="3.5"/><path d="M8 6l1.5-2h5L16 6"/></svg>`,
    "🎤": `<svg class="kv-ico" viewBox="0 0 24 24"><rect x="9" y="2" width="6" height="11" rx="3"/><path d="M5 10a7 7 0 0 0 14 0M12 19v3"/></svg>`,
    "📞": `<svg class="kv-ico" viewBox="0 0 24 24"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z"/></svg>`,
    "📌": `<svg class="kv-ico" viewBox="0 0 24 24"><path d="M12 17v5M9 3h6l-1 7 3 3v2H7v-2l3-3-1-7z"/></svg>`,
    "💾": `<svg class="kv-ico" viewBox="0 0 24 24"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/></svg>`,
    "🚪": `<svg class="kv-ico" viewBox="0 0 24 24"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/></svg>`,
    "✏️": `<svg class="kv-ico" viewBox="0 0 24 24"><path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>`,
    "📢": `<svg class="kv-ico" viewBox="0 0 24 24"><path d="M3 11v2a1 1 0 0 0 1 1h3l5 4V6l-5 4H4a1 1 0 0 0-1 1zM16 8a5 5 0 0 1 0 8"/></svg>`,
    "🎨": `<svg class="kv-ico" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><circle cx="9" cy="10" r="1"/><circle cx="15" cy="10" r="1"/><circle cx="12" cy="15" r="1"/></svg>`,
    "🔔": `<svg class="kv-ico" viewBox="0 0 24 24"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9M13.73 21a2 2 0 0 1-3.46 0"/></svg>`,
    "🔒": `<svg class="kv-ico" viewBox="0 0 24 24"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>`,
    "🔐": `<svg class="kv-ico" viewBox="0 0 24 24"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>`,
    "❤️": `<svg class="kv-ico" viewBox="0 0 24 24"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>`,
    "👍": `<svg class="kv-ico" viewBox="0 0 24 24"><path d="M14 9V5a3 3 0 0 0-3-3l-4 9v11h11.28a2 2 0 0 0 2-1.7l1.38-9a2 2 0 0 0-2-2.3zM7 22H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3"/></svg>`,
    "😀": `<svg class="kv-ico" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><path d="M8 14s1.5 2 4 2 4-2 4-2M9 9h.01M15 9h.01"/></svg>`,
    "😂": `<svg class="kv-ico" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><path d="M7 13h10a5 5 0 0 1-10 0zM9 9h.01M15 9h.01"/></svg>`,
    "😍": `<svg class="kv-ico" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><path d="M8 14s1.5 2 4 2 4-2 4-2M8 9l1-1 1 1M14 9l1-1 1 1"/></svg>`,
    "😎": `<svg class="kv-ico" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><path d="M8 15s1.5 1.5 4 1.5 4-1.5 4-1.5M7 9h4v2H7zM13 9h4v2h-4z"/></svg>`,
    "😭": `<svg class="kv-ico" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><path d="M8 16s1.5-2 4-2 4 2 4 2M9 9v4M15 9v4"/></svg>`,
    "🚀": `<svg class="kv-ico" viewBox="0 0 24 24"><path d="M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z"/><path d="M12 15l-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2z"/></svg>`,
    "🎉": `<svg class="kv-ico" viewBox="0 0 24 24"><polygon points="3 21 10 10 14 14 3 21"/><path d="M15 4v2M19 8h2M17 6l2-2"/></svg>`
};

const emojiRegex = new RegExp(Object.keys(KIVOX_SVG).map(k => k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|"), "g");

function replaceEmojisInNode(root) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
    const nodes = [];
    let n;
    while ((n = walker.nextNode())) {
        if (n.parentElement && !["SCRIPT", "STYLE", "INPUT", "TEXTAREA"].includes(n.parentElement.tagName)) {
            if (emojiRegex.test(n.nodeValue)) nodes.push(n);
            emojiRegex.lastIndex = 0;
        }
    }
    nodes.forEach(textNode => {
        const parent = textNode.parentElement;
        if (parent && parent.tagName === "SPAN" && !parent.dataset.rawEmoji) {
            parent.dataset.rawEmoji = textNode.nodeValue.trim();
        }
        const span = document.createElement("span");
        span.innerHTML = textNode.nodeValue.replace(emojiRegex, match => KIVOX_SVG[match] || match);
        textNode.parentNode.replaceChild(span, textNode);
    });
}

window.addEventListener("DOMContentLoaded", () => {
    replaceEmojisInNode(document.body);
    new MutationObserver(muts => muts.forEach(m => m.addedNodes.forEach(node => {
        if (node.nodeType === 1) replaceEmojisInNode(node);
    }))).observe(document.body, { childList: true, subtree: true });
});
