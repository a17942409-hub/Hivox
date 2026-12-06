// ================= ЧИСТЫЙ ТЕКСТ + АВТОРАСШИФРОВКА СТАРЫХ СООБЩЕНИЙ =================
window.addEventListener("DOMContentLoaded", () => {
    setInterval(async () => {
        const roomId = typeof getRoomId === "function" ? getRoomId(activeChat || "Общий чат") : "general_chat";
        for (const el of document.querySelectorAll(".bubble, .chat-item-last, #pinnedText")) {
            if (el.textContent.includes("kv_enc:") && typeof KIVOX_CRYPTO !== "undefined") {
                const m = el.textContent.match(/kv_enc:[A-Za-z0-9+/=]+/);
                if (m) {
                    const plain = await KIVOX_CRYPTO.decryptText(m[0], roomId);
                    el.textContent = el.textContent.replace(m[0], plain.startsWith("🔒") ? "Сообщение" : plain);
                }
            }
        }
    }, 300);
});
