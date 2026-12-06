// ================= ЧАСТЬ 1: ЧАТ «ИЗБРАННОЕ» И КНОПКА ПРОКРУТКИ ВНИЗ =================
window.addEventListener("DOMContentLoaded", () => {
    const messagesBox = document.getElementById("messagesContainer");
    const chatArea = document.querySelector(".chat-area");
    if (!messagesBox || !chatArea) return;

    // 1. Автоматически добавляем личный чат «Избранное» наверх списка
    setTimeout(() => {
        if (typeof chatsData !== "undefined" && !chatsData.some(c => c.name === "Избранное")) {
            chatsData.unshift({
                name: "Избранное",
                status: "Личное облако для заметок",
                bio: "Ваши сохранённые сообщения, фото и ссылки",
                thought: "Личные заметки",
                ring: "ring-coral",
                avatarData: "",
                isGroup: false,
                messages: []
            });
            if (typeof renderChats === "function") renderChats();
        }
    }, 600);

    // 2. Плавающая кнопка «↓» для быстрого возврата к последним сообщениям
    const scrollDownBtn = document.createElement("button");
    scrollDownBtn.id = "kvScrollDownBtn";
    scrollDownBtn.className = "icon-btn hidden";
    scrollDownBtn.title = "В самый низ";
    scrollDownBtn.textContent = "↓";
    scrollDownBtn.style.cssText = "position:absolute;right:24px;bottom:76px;width:38px;height:38px;border-radius:50%;background:var(--cream-panel,#FFFDF9);border:1px solid var(--border-latte,#E6D8C9);box-shadow:0 4px 14px rgba(44,30,22,0.14);z-index:30;font-weight:700;";
    chatArea.style.position = "relative";
    chatArea.appendChild(scrollDownBtn);

    messagesBox.addEventListener("scroll", () => {
        const farFromBottom = (messagesBox.scrollHeight - messagesBox.scrollTop - messagesBox.clientHeight) > 180;
        scrollDownBtn.classList.toggle("hidden", !farFromBottom);
    });

    scrollDownBtn.addEventListener("click", () => {
        messagesBox.scrollTo({ top: messagesBox.scrollHeight, behavior: "smooth" });
    });
});
// ================= ЧАСТЬ 2: КОНТЕКСТНОЕ МЕНЮ СООБЩЕНИЙ =================
window.addEventListener("DOMContentLoaded", () => {
    const messagesBox = document.getElementById("messagesContainer");
    const msgInput = document.getElementById("messageInput");
    if (!messagesBox || !msgInput) return;

    const menu = document.createElement("div");
    menu.id = "kvMsgContextMenu";
    menu.className = "hidden";
    menu.style.cssText = "position:fixed;width:185px;background:var(--cream-panel,#FFFDF9);border:1px solid var(--border-latte,#E6D8C9);border-radius:12px;box-shadow:0 12px 30px rgba(28,19,14,0.18);padding:5px;z-index:5000;display:flex;flex-direction:column;gap:2px;";
    menu.innerHTML = `
        <button class="kv-av-opt" data-act="reply">↩ Ответить</button>
        <button class="kv-av-opt" data-act="copy">📋 Скопировать</button>
        <button class="kv-av-opt" data-act="edit">✎ Изменить</button>
        <button class="kv-av-opt" data-act="pin">📌 Закрепить</button>
        <button class="kv-av-opt" data-act="del" style="color:#A83820;">🗑 Удалить</button>
    `;
    document.body.appendChild(menu);

    let targetBubble = null;

    messagesBox.addEventListener("contextmenu", (e) => {
        const row = e.target.closest(".message-row");
        if (!row) return;
        e.preventDefault();
        targetBubble = row.querySelector(".bubble");
        const isMy = row.classList.contains("my");
        menu.querySelector('[data-act="edit"]').style.display = isMy ? "flex" : "none";

        menu.style.left = Math.min(e.clientX, window.innerWidth - 200) + "px";
        menu.style.top = Math.min(e.clientY, window.innerHeight - 210) + "px";
        menu.classList.remove("hidden");
    });

    document.addEventListener("click", (e) => {
        if (!e.target.closest("#kvMsgContextMenu")) menu.classList.add("hidden");
    });

    menu.addEventListener("click", (e) => {
        const act = e.target.closest("[data-act]")?.dataset.act;
        if (!act || !targetBubble) return;
        const rawText = targetBubble.childNodes[0]?.nodeValue?.trim() || targetBubble.textContent.trim();

        if (act === "copy") {
            navigator.clipboard?.writeText(rawText);
            if (typeof kvToast === "function") kvToast("Текст скопирован");
        } else if (act === "reply") {
            const rBar = document.getElementById("replyBar");
            const rTxt = document.getElementById("replyText");
            if (rBar && rTxt) {
                rTxt.textContent = "↩ " + rawText.slice(0, 60);
                rBar.classList.remove("hidden");
            }
            msgInput.focus();
        } else if (act === "pin") {
            const pBar = document.getElementById("pinnedBar");
            const pTxt = document.getElementById("pinnedText");
            if (pBar && pTxt) {
                pTxt.textContent = "📌 " + rawText.slice(0, 80);
                pBar.classList.remove("hidden");
            }
            if (typeof kvToast === "function") kvToast("Сообщение закреплено");
        } else if (act === "edit") {
            const next = prompt("Изменить сообщение:", rawText);
            if (next && next.trim()) {
                targetBubble.innerHTML = `${next.trim()} <span style="font-size:10px;opacity:0.65;">(изм.)</span>`;
            }
        } else if (act === "del") {
            targetBubble.closest(".message-row")?.remove();
            if (typeof kvToast === "function") kvToast("Сообщение удалено");
        }
        menu.classList.add("hidden");
    });
});
