// ================= ПРЕДПРОСМОТР ФОТО НАД СТРОКОЙ ВВОДА И ПРАВЫЙ КЛИК =================
window.addEventListener("DOMContentLoaded", () => {
    let pendingPhotoData = "";

    // 1. Создаём панель предпросмотра фото прямо над строкой ввода
    const inputBar = document.querySelector(".input-bar");
    const photoBar = document.createElement("div");
    photoBar.id = "photoPreviewBar";
    photoBar.className = "reply-bar hidden";
    photoBar.style.cssText = "margin: 0 16px 6px; border-radius: 16px; padding: 8px 12px; gap: 10px;";
    photoBar.innerHTML = `
        <img id="photoPreviewThumb" src="" style="width:48px; height:48px; object-fit:cover; border-radius:10px; border:1px solid var(--coffee-accent);">
        <span style="flex:1; font-size:13px; color:var(--text-espresso);">📷 Фото готово к отправке (можно добавить подпись)</span>
        <button id="cancelPhotoPreviewBtn" class="icon-btn" style="width:28px; height:28px;">✕</button>
    `;
    if (inputBar && inputBar.parentNode) {
        inputBar.parentNode.insertBefore(photoBar, inputBar);
    }

    // Перехватываем выбор фото через скрепку — показываем предпросмотр вместо мгновенной отправки
    const oldInput = document.getElementById("chatImageInput");
    if (oldInput) {
        const cleanInput = oldInput.cloneNode(true);
        oldInput.replaceWith(cleanInput);
        cleanInput.addEventListener("change", (e) => {
            const file = e.target.files.item(0);
            if (!file) return;
            const reader = new FileReader();
            reader.onload = () => {
                pendingPhotoData = reader.result;
                document.getElementById("photoPreviewThumb").src = pendingPhotoData;
                photoBar.classList.remove("hidden");
                document.getElementById("messageInput")?.focus();
            };
            reader.readAsDataURL(file);
            e.target.value = "";
        });
    }

    document.getElementById("cancelPhotoPreviewBtn")?.addEventListener("click", () => {
        pendingPhotoData = "";
        photoBar.classList.add("hidden");
    });

    // Перехватываем кнопку Отправить и Enter, если прикреплено фото
    function sendPendingPhotoIfAny(e) {
        if (!pendingPhotoData) return false;
        e.preventDefault();
        e.stopImmediatePropagation();

        const msgInp = document.getElementById("messageInput");
        const caption = msgInp ? msgInp.value.trim() : "";

        db.ref("messages/" + getRoomId(activeChat)).push({
            sender: currentUser,
            text: caption,
            image: pendingPhotoData,
            time: getNowTime(),
            reactions: []
        });

        pendingPhotoData = "";
        photoBar.classList.add("hidden");
        if (msgInp) msgInp.value = "";
        if (typeof playMsgSound === "function") playMsgSound();
        return true;
    }

    document.getElementById("sendBtn")?.addEventListener("click", sendPendingPhotoIfAny, true);
    document.getElementById("messageInput")?.addEventListener("keydown", (e) => {
        if (e.key === "Enter" && !e.shiftKey) sendPendingPhotoIfAny(e);
    }, true);

    // 2. Железобетонное контекстное меню по правой кнопке мыши на любое сообщение
    document.getElementById("msgContextMenu")?.remove();
    const ctxMenu = document.createElement("div");
    ctxMenu.id = "kivoxFloatingMenu";
    ctxMenu.style.cssText = "position:fixed; display:none; flex-direction:column; gap:4px; background:var(--cream-panel); border:1px solid var(--border-latte); border-radius:16px; padding:8px; width:210px; z-index:999999; box-shadow:0 14px 35px rgba(44,30,22,0.25);";
    ctxMenu.innerHTML = `
        <div style="display:flex; justify-content:space-between; padding:4px;" id="kvFloatReacts">
            <span style="cursor:pointer; font-size:18px;">❤️</span>
            <span style="cursor:pointer; font-size:18px;">👍</span>
            <span style="cursor:pointer; font-size:18px;">🔥</span>
            <span style="cursor:pointer; font-size:18px;">😂</span>
            <span style="cursor:pointer; font-size:18px;">😮</span>
            <span style="cursor:pointer; font-size:18px;">😢</span>
        </div>
        <div style="height:1px; background:var(--border-latte);"></div>
        <button id="kvFloatReply" style="background:none; border:none; text-align:left; padding:8px; border-radius:10px; cursor:pointer; color:var(--text-espresso);">↩ Ответить</button>
        <button id="kvFloatPin" style="background:none; border:none; text-align:left; padding:8px; border-radius:10px; cursor:pointer; color:var(--text-espresso);">📌 Закрепить</button>
        <button id="kvFloatCopy" style="background:none; border:none; text-align:left; padding:8px; border-radius:10px; cursor:pointer; color:var(--text-espresso);">📋 Копировать</button>
        <button id="kvFloatDel" style="background:none; border:none; text-align:left; padding:8px; border-radius:10px; cursor:pointer; color:#C84B31;">🗑 Удалить</button>
    `;
    document.body.appendChild(ctxMenu);

    let targetMsgIdx = -1;

    document.addEventListener("contextmenu", (e) => {
        const bubble = e.target.closest(".bubble, .message-row");
        if (!bubble) return;
        const row = bubble.classList.contains("message-row") ? bubble : bubble.closest(".message-row");
        if (!row) return;

        e.preventDefault();
        e.stopImmediatePropagation();

        const rows = Array.from(document.querySelectorAll("#messagesContainer .message-row"));
        targetMsgIdx = rows.indexOf(row);

        ctxMenu.style.display = "flex";
        ctxMenu.style.left = Math.min(e.clientX, window.innerWidth - 225) + "px";
        ctxMenu.style.top = Math.min(e.clientY, window.innerHeight - 250) + "px";
    }, true);

    document.addEventListener("click", (e) => {
        if (!ctxMenu.contains(e.target)) ctxMenu.style.display = "none";
    });

    ctxMenu.querySelectorAll("#kvFloatReacts span").forEach(sp => {
        sp.addEventListener("click", () => {
            const chat = chatsData.find(c => c.name === activeChat);
            const msg = chat?.messages[targetMsgIdx];
            const emoji = sp.dataset.rawEmoji || sp.textContent.trim();
            if (msg && msg.id && emoji) {
                let list = msg.reactions ? [...msg.reactions] : [];
                list = list.includes(emoji) ? list.filter(r => r !== emoji) : [...list, emoji];
                msg.reactions = list;
                lastRenderedJson = JSON.stringify(chat.messages);
                renderMessages(chat);
                db.ref(`messages/${getRoomId(activeChat)}/${msg.id}/reactions`).set(list);
            }
            ctxMenu.style.display = "none";
        });
    });

    ctxMenu.querySelector("#kvFloatReply").addEventListener("click", () => {
        const chat = chatsData.find(c => c.name === activeChat);
        const msg = chat?.messages[targetMsgIdx];
        if (msg) {
            replyDraftText = (msg.text || "Медиа").slice(0, 45);
            document.getElementById("replyText").textContent = "↩ Ответ на: " + replyDraftText;
            document.getElementById("replyBar").classList.remove("hidden");
            document.getElementById("messageInput")?.focus();
        }
        ctxMenu.style.display = "none";
    });

    ctxMenu.querySelector("#kvFloatPin").addEventListener("click", () => {
        const chat = chatsData.find(c => c.name === activeChat);
        const msg = chat?.messages[targetMsgIdx];
        if (msg) {
            document.getElementById("pinnedText").textContent = "📌 Закреплено: " + (msg.text || "Медиа").slice(0, 50);
            document.getElementById("pinnedBar").classList.remove("hidden");
        }
        ctxMenu.style.display = "none";
    });

    ctxMenu.querySelector("#kvFloatCopy").addEventListener("click", () => {
        const chat = chatsData.find(c => c.name === activeChat);
        const msg = chat?.messages[targetMsgIdx];
        if (msg && msg.text) navigator.clipboard.writeText(msg.text);
        ctxMenu.style.display = "none";
    });

    ctxMenu.querySelector("#kvFloatDel").addEventListener("click", () => {
        const chat = chatsData.find(c => c.name === activeChat);
        const msg = chat?.messages[targetMsgIdx];
        if (msg && msg.id) db.ref(`messages/${getRoomId(activeChat)}/${msg.id}`).remove();
        ctxMenu.style.display = "none";
    });
});
