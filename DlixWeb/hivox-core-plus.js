// ================= ЖЁСТКАЯ ИЗОЛЯЦИЯ КОМНАТ ПЕРЕПИСКИ ПО АККАУНТАМ =================
window.getRoomId = function(targetChatName) {
    const me = (localStorage.getItem("kivox_login_key") || currentUser || "guest").trim().toLowerCase().replace(/[^a-zа-я0-9_]/gi, "_");
    const target = (targetChatName || "Общий чат").trim();

    if (target === "Общий чат") return "public_general_chat";
    if (target === "Избранное") return "saved_private_" + me;
    if (target.startsWith("Канал:") || target.startsWith("Группа:")) {
        return "room_" + target.toLowerCase().replace(/[^a-zа-я0-9_]/gi, "_");
    }

    const peer = target.toLowerCase().replace(/[^a-zа-я0-9_]/gi, "_");
    const pair = [me, peer].sort().join("__");
    return "dm_" + pair;
};

// ================= ЧАСТЬ 1: ПОИСК ЛЮДЕЙ ПО @USERNAME И НАСТОЯЩИЙ ОНЛАЙН-СТАТУС =================
window.addEventListener("DOMContentLoaded", () => {
    const searchInput = document.getElementById("chatSearchInput");
    const chatList = document.getElementById("chatList");
    const statusEl = document.getElementById("currentChatStatus");

    // 1. Отправляем свой онлайн-статус в Supabase каждые 15 секунд
    async function pingMyPresence() {
        const myKey = (localStorage.getItem("kivox_login_key") || currentUser || "").toLowerCase();
        if (!myKey || !currentUser) return;
        try {
            await db.ref("presence/" + myKey).set({
                name: currentUser,
                login: myKey,
                lastSeen: Date.now(),
                hidden: localStorage.getItem("kivox_hide_search") === "1"
            });
        } catch (e) {}
    }
    pingMyPresence();
    setInterval(pingMyPresence, 15000);

    // 2. Обновляем статус собеседника в шапке активного чата
    setInterval(async () => {
        if (!activeChat || !statusEl || activeChat === "Общий чат" || activeChat === "Избранное" || activeChat.startsWith("Группа:") || activeChat.startsWith("Канал:")) return;
        try {
            const res = await fetch(`${SUPABASE_URL}/rest/v1/kivox_store?path=like.presence/%25`, { headers: supaHeaders });
            if (!res.ok) return;
            const rows = await res.json();
            const peer = rows.find(r => r.data && (r.data.name?.toLowerCase() === activeChat.toLowerCase() || r.data.login === activeChat.toLowerCase()));
            if (peer && peer.data.lastSeen) {
                const diffSec = Math.floor((Date.now() - peer.data.lastSeen) / 1000);
                if (diffSec < 35) {
                    statusEl.textContent = "🟢 В сети";
                } else {
                    const t = new Date(peer.data.lastSeen).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
                    statusEl.textContent = `Был(а) в сети в ${t}`;
                }
            }
        } catch (e) {}
    }, 5000);

    // 3. Глобальный поиск пользователей по @username прямо в строке поиска чатов
    searchInput?.addEventListener("input", async () => {
        const q = searchInput.value.trim().toLowerCase().replace(/^@/, "");
        document.getElementById("hvGlobalUsersBox")?.remove();
        if (q.length < 2 || !chatList) return;

        try {
            const res = await fetch(`${SUPABASE_URL}/rest/v1/kivox_store?path=like.accounts/%25`, { headers: supaHeaders });
            if (!res.ok) return;
            const rows = await res.json();
            const matches = rows.filter(r => r.data && !r.data.hiddenFromSearch && (
                (r.data.login && r.data.login.toLowerCase().includes(q)) ||
                (r.data.displayName && r.data.displayName.toLowerCase().includes(q))
            ));

            if (matches.length > 0) {
                const box = document.createElement("div");
                box.id = "hvGlobalUsersBox";
                box.innerHTML = `<div style="padding:8px 14px;font-size:11px;font-weight:700;color:var(--coffee-accent);background:var(--milk-bg);">Глобальный поиск HIVOX</div>`;
                matches.forEach(m => {
                    const uName = m.data.displayName || m.data.login;
                    const item = document.createElement("div");
                    item.className = "chat-item";
                    item.innerHTML = `
                        <div class="avatar">${(uName[0] || "H").toUpperCase()}</div>
                        <div class="chat-item-info">
                            <div class="chat-item-name">${uName}</div>
                            <div class="chat-item-last">@${m.data.login} • Нажмите, чтобы написать</div>
                        </div>
                    `;
                    item.onclick = () => {
                        if (!chatsData.some(c => c.name === uName)) {
                            chatsData.unshift({ name: uName, status: "В сети", bio: "Пользователь HIVOX", messages: [] });
                        }
                        searchInput.value = "";
                        box.remove();
                        renderChats();
                        openChat(uName);
                    };
                    box.appendChild(item);
                });
                chatList.prepend(box);
            }
        } catch (e) {}
    });
});
// ================= ЧАСТЬ 2: ОТПРАВКА ДОКУМЕНТОВ И РЕАЛЬНАЯ ЗАПИСЬ ГОЛОСОВЫХ =================
window.addEventListener("DOMContentLoaded", () => {
    const inputBar = document.querySelector(".input-bar");
    const imgInput = document.getElementById("chatImageInput");
    if (!inputBar) return;

    // 1. Разрешаем прикреплять любые файлы (PDF, ZIP, MP3, DOCX), а не только картинки
    if (imgInput) imgInput.removeAttribute("accept");

    imgInput?.addEventListener("change", (e) => {
        const file = e.target.files?.[0];
        if (!file || file.type.startsWith("image/")) return; // Картинки обрабатывает основной скрипт
        e.stopImmediatePropagation();

        if (file.size > 4 * 1024 * 1024) {
            if (typeof kvToast === "function") kvToast("Максимальный размер файла — 4 МБ", true);
            return;
        }

        const reader = new FileReader();
        reader.onload = async (ev) => {
            const room = typeof getRoomId === "function" ? getRoomId(activeChat) : activeChat;
            const sizeKb = Math.max(1, Math.round(file.size / 1024));
            const fileTag = `[FILE:${file.name}|${sizeKb} КБ|${ev.target.result}]`;
            await db.ref("messages/" + room).push({
                sender: currentUser || "Пользователь",
                text: fileTag,
                time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
            });
            if (typeof kvToast === "function") kvToast("Файл отправлен");
        };
        reader.readAsDataURL(file);
    }, true);

    // 2. Отрисовываем карточки файлов и аудиоплееров в ленте сообщений
    setInterval(() => {
        document.querySelectorAll(".bubble").forEach(b => {
            const raw = b.textContent;
            if (raw.startsWith("[FILE:") && raw.endsWith("]")) {
                const parts = raw.slice(6, -1).split("|");
                const [fname, fsize, fdata] = parts;
                b.innerHTML = `
                    <a href="${fdata}" download="${fname}" style="display:flex;align-items:center;gap:10px;text-decoration:none;color:inherit;background:rgba(140,88,58,0.1);padding:8px 12px;border-radius:10px;">
                        <span style="font-size:22px;">📄</span>
                        <div><div style="font-weight:700;font-size:13px;">${fname}</div><div style="font-size:11px;opacity:0.75;">${fsize} • Нажмите, чтобы скачать</div></div>
                    </a>
                `;
            } else if (raw.startsWith("[AUDIO:") && raw.endsWith("]")) {
                const [rate, adata] = raw.slice(7, -1).split("|");
                b.innerHTML = `<audio controls src="${adata}" style="max-width:220px;height:36px;" onloadedmetadata="this.preservesPitch=false;this.playbackRate=${rate || 1};"></audio>`;
            }
        });
    }, 350);

    // 3. Гарантированная запись голосовых с микрофона через MediaRecorder
    let recorder = null, chunks = [];
    const voiceBtn = document.getElementById("voiceRecordBtn");
    const sendVoiceBtn = document.getElementById("sendVoiceBtn");
    const cancelVoiceBtn = document.getElementById("cancelVoiceBtn");
    const recBar = document.getElementById("voiceRecordingBar");

    voiceBtn?.addEventListener("click", async (e) => {
        e.stopImmediatePropagation();
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            chunks = [];
            recorder = new MediaRecorder(stream);
            recorder.ondataavailable = ev => { if (ev.data.size > 0) chunks.push(ev.data); };
            recorder.start();
            recBar?.classList.remove("hidden");
        } catch (err) {
            if (typeof kvToast === "function") kvToast("Разрешите доступ к микрофону", true);
        }
    }, true);

    cancelVoiceBtn?.addEventListener("click", () => {
        if (recorder && recorder.state !== "inactive") recorder.stop();
        recBar?.classList.add("hidden");
    });

    sendVoiceBtn?.addEventListener("click", (e) => {
        e.stopImmediatePropagation();
        if (!recorder) return;
        recorder.onstop = () => {
            const blob = new Blob(chunks, { type: "audio/webm" });
            const r = new FileReader();
            r.onload = async (ev) => {
                const fxRate = document.getElementById("kvVoiceFxSel")?.value || "1.0";
                const room = typeof getRoomId === "function" ? getRoomId(activeChat) : activeChat;
                await db.ref("messages/" + room).push({
                    sender: currentUser || "Пользователь",
                    text: `[AUDIO:${fxRate}|${ev.target.result}]`,
                    time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
                });
            };
            r.readAsDataURL(blob);
            recorder.stream.getTracks().forEach(t => t.stop());
            recBar?.classList.add("hidden");
        };
        recorder.stop();
    }, true);
});
// ================= ЧАСТЬ 3: ПЕРЕСЫЛКА СООБЩЕНИЙ В ДРУГОЙ ЧАТ =================
window.addEventListener("DOMContentLoaded", () => {
    const ctxMenu = document.getElementById("kvMsgContextMenu");
    if (!ctxMenu) return;

    // Добавляем пункт «Переслать» в контекстное меню сообщения
    const fwdItem = document.createElement("button");
    fwdItem.className = "kv-av-opt";
    fwdItem.dataset.act = "forward";
    fwdItem.textContent = "↪ Переслать";
    ctxMenu.insertBefore(fwdItem, ctxMenu.firstChild);

    // Модальное окно выбора получателя
    const fwdModal = document.createElement("div");
    fwdModal.id = "hvForwardModal";
    fwdModal.className = "modal-overlay hidden";
    fwdModal.style.cssText = "position:fixed;inset:0;background:rgba(28,19,14,0.45);display:none;align-items:center;justify-content:center;z-index:5500;";
    fwdModal.innerHTML = `
        <div class="modal-panel" style="width:320px;max-width:90vw;background:var(--cream-panel,#FFFDF9);padding:16px;border-radius:16px;display:flex;flex-direction:column;gap:8px;">
            <div style="display:flex;justify-content:space-between;align-items:center;">
                <h3 style="margin:0;font-size:15px;">Переслать сообщение</h3>
                <button id="hvCloseFwdBtn" class="icon-btn">✕</button>
            </div>
            <div id="hvFwdChatList" style="max-height:260px;overflow-y:auto;display:flex;flex-direction:column;gap:4px;"></div>
        </div>
    `;
    document.body.appendChild(fwdModal);

    let textToForward = "";

    document.getElementById("messagesContainer")?.addEventListener("contextmenu", (e) => {
        const bubble = e.target.closest(".message-row")?.querySelector(".bubble");
        if (bubble) textToForward = bubble.textContent.trim();
    }, true);

    fwdItem.addEventListener("click", () => {
        ctxMenu.classList.add("hidden");
        const listEl = document.getElementById("hvFwdChatList");
        if (!listEl || !textToForward) return;
        listEl.innerHTML = "";

        (typeof chatsData !== "undefined" ? chatsData : []).forEach(c => {
            const btn = document.createElement("button");
            btn.className = "kv-av-opt";
            btn.style.fontWeight = "600";
            btn.textContent = c.name;
            btn.onclick = async () => {
                const room = typeof getRoomId === "function" ? getRoomId(c.name) : c.name;
                await db.ref("messages/" + room).push({
                    sender: currentUser || "Пользователь",
                    text: `↪ Переслано:\n${textToForward}`,
                    time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
                });
                fwdModal.style.display = "none";
                if (typeof kvToast === "function") kvToast("Переслано в «" + c.name + "»");
            };
            listEl.appendChild(btn);
        });
        fwdModal.style.display = "flex";
    });

    document.getElementById("hvCloseFwdBtn")?.addEventListener("click", () => { fwdModal.style.display = "none"; });
});

// ================= ГАРАНТИРОВАННАЯ ОТПРАВКА И ЗАГРУЗКА СООБЩЕНИЙ =================
window.addEventListener("DOMContentLoaded", () => {
    const sendBtn = document.getElementById("sendBtn") || document.querySelector(".send-btn");
    const msgInput = document.getElementById("messageInput");
    const msgBox = document.getElementById("messagesContainer");
    if (!msgInput || !msgBox) return;

    const renderedKeys = new Set();

    function appendMessageBubble(key, m) {
        if (renderedKeys.has(key)) return;
        renderedKeys.add(key);

        const isMy = (m.sender || "").trim().toLowerCase() === (currentUser || "").trim().toLowerCase();
        const row = document.createElement("div");
        row.className = "message-row" + (isMy ? " my" : "");
        row.style.opacity = "1";

        let contentHtml = "";
        if (m.image || m.photo) {
            contentHtml = `<img src="${m.image || m.photo}" style="max-width:210px;border-radius:10px;display:block;">`;
        } else {
            const safeText = String(m.text || "").replace(/</g, "&lt;").replace(/>/g, "&gt;");
            contentHtml = `<span>${safeText}</span>`;
        }

        row.innerHTML = `
            <div class="bubble">
                ${!isMy ? `<div style="font-size:11px;font-weight:700;color:var(--coffee-accent);margin-bottom:2px;">${m.sender || "Участник"}</div>` : ""}
                ${contentHtml}
                <div style="font-size:10px;opacity:0.65;text-align:right;margin-top:3px;">${m.time || ""}</div>
            </div>
        `;
        msgBox.appendChild(row);
        msgBox.scrollTop = msgBox.scrollHeight;
    }

    // Отправка сообщения по кнопке или Enter
    async function forceSendMessage() {
        const txt = msgInput.value.trim();
        if (!txt) return;
        msgInput.value = "";
        const room = typeof getRoomId === "function" ? getRoomId(activeChat || "Общий чат") : "general_chat";
        const msgId = Date.now() + "_" + Math.random().toString(36).slice(2, 6);
        const msgObj = {
            sender: currentUser || localStorage.getItem("kivox_user") || "Пользователь",
            text: txt,
            time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
        };
        appendMessageBubble(msgId, msgObj);
        if (typeof db !== "undefined") {
            await db.ref(`messages/${room}/${msgId}`).set(msgObj);
        }
    }

    sendBtn?.addEventListener("click", (e) => {
        e.stopImmediatePropagation();
        forceSendMessage();
    }, true);

    msgInput.addEventListener("keydown", (e) => {
        if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            e.stopImmediatePropagation();
            forceSendMessage();
        }
    }, true);

    // Загрузка сообщений из Supabase для текущего открытого чата каждые 900 мс
    let lastRoom = "";
    setInterval(async () => {
        if (!activeChat || typeof SUPABASE_URL === "undefined") return;
        const room = typeof getRoomId === "function" ? getRoomId(activeChat) : activeChat;
        if (room !== lastRoom) {
            lastRoom = room;
            renderedKeys.clear();
            msgBox.innerHTML = "";
        }
        try {
            const res = await fetch(`${SUPABASE_URL}/rest/v1/kivox_store?path=like.messages/${encodeURIComponent(room)}/%25&order=path.asc`, { headers: supaHeaders });
            if (!res.ok) return;
            const rows = await res.json();
            rows.forEach(r => {
                const key = r.path.split("/").pop();
                if (r.data) appendMessageBubble(key, r.data);
            });
        } catch (e) {}
    }, 900);
});
