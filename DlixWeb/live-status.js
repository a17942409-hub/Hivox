// ================= ЖИВОЙ СТАТУС «ПЕЧАТАЕТ...» И ГАЛОЧКИ ПРОЧТЕНИЯ (✓ / ✓✓) =================
window.addEventListener("DOMContentLoaded", () => {
    const msgInput = document.getElementById("msgInput");
    const statusEl = document.getElementById("chatUserStatus");
    const messagesBox = document.getElementById("messagesContainer");
    if (!msgInput || !statusEl || !messagesBox) return;

    let typingTimer = null;
    let isCurrentlyTyping = false;
    let lastSavedStatus = "";

    function getTypingPath(roomId, user) {
        const safeUser = (user || "user").trim().toLowerCase().replace(/[.#$\[\]\/]/g, "_");
        return `typing/${roomId}/${safeUser}`;
    }

    // 1. Отправляем сигнал в облако, когда пользователь печатает
    msgInput.addEventListener("input", () => {
        if (!currentUser || !activeChat) return;
        const roomId = typeof getRoomId === "function" ? getRoomId(activeChat) : activeChat;
        const path = getTypingPath(roomId, currentUser);

        if (!isCurrentlyTyping) {
            isCurrentlyTyping = true;
            db.ref(path).set({ name: currentUser, ts: Date.now() });
        }

        clearTimeout(typingTimer);
        typingTimer = setTimeout(() => {
            isCurrentlyTyping = false;
            db.ref(path).remove();
        }, 2000);
    });

    // Сбрасываем «печатает...» сразу после отправки сообщения
    document.getElementById("sendMsgBtn")?.addEventListener("click", () => {
        if (!currentUser || !activeChat) return;
        const roomId = typeof getRoomId === "function" ? getRoomId(activeChat) : activeChat;
        isCurrentlyTyping = false;
        clearTimeout(typingTimer);
        db.ref(getTypingPath(roomId, currentUser)).remove();
    });

    // 2. Слушаем, печатает ли собеседник в открытом чате, и обновляем галочки прочтения
    setInterval(async () => {
        if (!currentUser || !activeChat) return;
        const roomId = typeof getRoomId === "function" ? getRoomId(activeChat) : activeChat;

        // Помечаем комнату как прочитанную текущим пользователем
        const safeMe = currentUser.trim().toLowerCase().replace(/[.#$\[\]\/]/g, "_");
        db.ref(`read_state/${roomId}/${safeMe}`).set({ ts: Date.now() });

        try {
            // Проверяем кто печатает в этой комнате
            const res = await fetch(`${SUPABASE_URL}/rest/v1/kivox_store?path=like.typing/${encodeURIComponent(roomId)}/%25`, {
                headers: supaHeaders
            });
            if (res.ok) {
                const rows = await res.json();
                const now = Date.now();
                const activeTypers = rows
                    .map(r => r.data)
                    .filter(d => d && d.name && d.name !== currentUser && (now - d.ts) < 3500);

                if (activeTypers.length > 0) {
                    if (!statusEl.dataset.origStatus) {
                        statusEl.dataset.origStatus = statusEl.innerHTML;
                    }
                    statusEl.innerHTML = `<span style="color:var(--coffee-accent); font-weight:600;">✎ ${activeTypers[0].name} печатает...</span>`;
                } else if (statusEl.dataset.origStatus) {
                    statusEl.innerHTML = statusEl.dataset.origStatus;
                    delete statusEl.dataset.origStatus;
                }
            }

            // Проверяем, прочитал ли собеседник сообщения в комнате
            const readRes = await fetch(`${SUPABASE_URL}/rest/v1/kivox_store?path=like.read_state/${encodeURIComponent(roomId)}/%25`, {
                headers: supaHeaders
            });
            if (readRes.ok) {
                const readRows = await readRes.json();
                const otherRead = readRows.some(r => !r.path.endsWith("/" + safeMe) && r.data && (Date.now() - r.data.ts) < 60000);
                document.querySelectorAll(".message-row.my .msg-time").forEach(timeEl => {
                    const baseTime = timeEl.textContent.replace(/[✓\s]+$/g, "");
                    timeEl.textContent = otherRead ? `${baseTime} ✓✓` : `${baseTime} ✓`;
                });
            }
        } catch (e) {}
    }, 1500);
});
