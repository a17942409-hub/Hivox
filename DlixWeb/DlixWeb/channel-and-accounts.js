// ================= ЧАСТЬ 1: ПОЛНОЕ РАЗДЕЛЕНИЕ АККАУНТОВ И ПЕРЕПИСОК =================
(function() {
    function getAccountStoragePrefix() {
        const loginKey = (localStorage.getItem("kivox_login_key") || currentUser || "guest")
            .toLowerCase().replace(/[^a-zа-я0-9_]/gi, "_");
        return "kivox_acc_" + loginKey + "_";
    }

    window.saveIsolatedAccountState = function() {
        const prefix = getAccountStoragePrefix();
        if (typeof chatsData !== "undefined") {
            localStorage.setItem(prefix + "chats", JSON.stringify(chatsData));
        }
        if (typeof myProfile !== "undefined") {
            localStorage.setItem(prefix + "profile", JSON.stringify(myProfile));
        }
    };

    window.loadIsolatedAccountState = function() {
        const prefix = getAccountStoragePrefix();
        const savedChats = JSON.parse(localStorage.getItem(prefix + "chats") || "null");
        if (savedChats && Array.isArray(savedChats) && savedChats.length > 0) {
            chatsData = savedChats;
        } else {
            chatsData = [{
                name: "Общий чат",
                status: "В сети • Общая комната",
                bio: "Главный чат KIVOX",
                thought: "Добро пожаловать",
                ring: "ring-coral",
                avatarData: "",
                isGroup: true,
                messages: []
            }];
        }

        const savedProf = JSON.parse(localStorage.getItem(prefix + "profile") || "null");
        if (typeof myProfile !== "undefined") {
            myProfile.bio = savedProf?.bio || "";
            myProfile.thought = savedProf?.thought || "На связи";
            myProfile.avatarData = savedProf?.avatarData || "";
            myProfile.trackTitle = savedProf?.trackTitle || "KIVOX Night Synthwave";
        }

        activeChat = chatsData[0].name;
        if (typeof renderChats === "function") renderChats();
        if (typeof openChat === "function") openChat(activeChat);
    };

    window.addEventListener("DOMContentLoaded", () => {
        if (localStorage.getItem("kivox_user")) {
            loadIsolatedAccountState();
        }
        // Автосохранение состояния текущего аккаунта каждые 2 секунды
        setInterval(() => {
            if (localStorage.getItem("kivox_user")) saveIsolatedAccountState();
        }, 2000);
    });
})();
// ================= ЧАСТЬ 2: КРАСИВАЯ ПАНЕЛЬ КАНАЛА СО СТРЕЛКОЙ «←» НАЗАД =================
window.addEventListener("DOMContentLoaded", () => {
    const chatArea = document.querySelector(".chat-area");
    const headerActions = document.querySelector(".chat-header-actions");
    if (!chatArea || !headerActions) return;

    // Кнопка открытия управления каналом в шапке
    const openChDrawerBtn = document.createElement("button");
    openChDrawerBtn.id = "kvChannelSlideBtn";
    openChDrawerBtn.className = "icon-btn hidden";
    openChDrawerBtn.title = "Настройки канала";
    openChDrawerBtn.innerHTML = `<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>`;
    headerActions.prepend(openChDrawerBtn);

    // Полноценная красивая панель канала со стрелкой «←» слева вверху
    const chDrawer = document.createElement("div");
    chDrawer.id = "kvChannelFullDrawer";
    chDrawer.className = "hidden";
    chDrawer.style.cssText = "position:fixed;top:0;right:0;bottom:0;width:360px;max-width:100vw;background:var(--cream-panel,#FFFDF9);border-left:1px solid var(--border-latte,#E6D8C9);box-shadow:-12px 0 35px rgba(28,19,14,0.12);z-index:2500;display:flex;flex-direction:column;animation:slideInRight 0.22s ease;";
    chDrawer.innerHTML = `
        <div style="display:flex;align-items:center;gap:12px;padding:14px 16px;border-bottom:1px solid var(--border-latte);">
            <button id="kvChDrawerBack" class="icon-btn" title="Назад к каналу">←</button>
            <h3 style="margin:0;font-size:16px;font-weight:700;">Управление каналом</h3>
        </div>
        <div style="flex:1;overflow-y:auto;">
            <div style="display:flex;flex-direction:column;align-items:center;padding:22px 18px 16px;text-align:center;">
                <div style="position:relative;width:82px;height:82px;border-radius:50%;background:var(--latte-soft);color:var(--coffee-accent);display:flex;align-items:center;justify-content:center;font-size:28px;font-weight:700;margin-bottom:10px;overflow:hidden;" id="kvChAvPreview">К</div>
                <label for="kvChPhotoFile" class="btn-outline" style="font-size:12px;padding:5px 12px;cursor:pointer;">Изменить фото канала</label>
                <input type="file" id="kvChPhotoFile" accept="image/*" class="hidden">
            </div>

            <div class="kv-bio-section">
                <div class="kv-bio-head"><span>Название канала</span></div>
                <input type="text" id="kvChTitleField" class="kv-bio-input" style="font-weight:600;" placeholder="Введите название">
            </div>

            <div class="kv-bio-section" style="border-top:none;">
                <div class="kv-bio-head"><span>Описание канала</span></div>
                <textarea id="kvChDescField" class="kv-bio-input" rows="2" placeholder="О чём этот канал..."></textarea>
            </div>

            <div class="kv-prop-row" style="cursor:default;">
                <span>Разрешить писать подписчикам</span>
                <input type="checkbox" id="kvChSubsWrite">
            </div>

            <div style="padding:18px;">
                <button id="kvChApplyAllBtn" class="btn-primary" style="width:100%;">Сохранить изменения</button>
            </div>
        </div>
    `;
    document.body.appendChild(chDrawer);

    // Показываем иконку только в каналах владельца
    setInterval(() => {
        const c = chatsData.find(x => x.name === activeChat);
        const isCh = activeChat && (activeChat.startsWith("Канал:") || c?.isChannel);
        const isOwner = c && (!c.owner || c.owner === currentUser);
        openChDrawerBtn.classList.toggle("hidden", !(isCh && isOwner));
    }, 500);

    openChDrawerBtn.addEventListener("click", () => {
        const c = chatsData.find(x => x.name === activeChat);
        if (!c) return;
        document.getElementById("kvChTitleField").value = c.name.replace(/^Канал:\s*/, "");
        document.getElementById("kvChDescField").value = c.bio || "";
        document.getElementById("kvChSubsWrite").checked = Boolean(c.allowSubscribersPost);
        const av = document.getElementById("kvChAvPreview");
        av.innerHTML = c.avatarData ? `<img src="${c.avatarData}" style="width:100%;height:100%;object-fit:cover;">` : (c.name.replace(/^Канал:\s*/, "")[0] || "К").toUpperCase();
        chDrawer.classList.remove("hidden");
    });

    document.getElementById("kvChDrawerBack")?.addEventListener("click", () => chDrawer.classList.add("hidden"));

    document.getElementById("kvChPhotoFile")?.addEventListener("change", (e) => {
        const f = e.target.files?.[0];
        const c = chatsData.find(x => x.name === activeChat);
        if (!f || !c) return;
        const r = new FileReader();
        r.onload = ev => {
            c.avatarData = ev.target.result;
            document.getElementById("kvChAvPreview").innerHTML = `<img src="${ev.target.result}" style="width:100%;height:100%;object-fit:cover;">`;
        };
        r.readAsDataURL(f);
    });

    document.getElementById("kvChApplyAllBtn")?.addEventListener("click", () => {
        const c = chatsData.find(x => x.name === activeChat);
        if (!c) return;
        const newT = document.getElementById("kvChTitleField").value.trim();
        if (newT) { c.name = "Канал: " + newT; activeChat = c.name; }
        c.bio = document.getElementById("kvChDescField").value.trim();
        c.allowSubscribersPost = document.getElementById("kvChSubsWrite").checked;
        if (typeof saveIsolatedAccountState === "function") saveIsolatedAccountState();
        chDrawer.classList.add("hidden");
        renderChats();
        openChat(activeChat);
        if (typeof kvToast === "function") kvToast("Настройки канала сохранены");
    });
});
// Открываем настройки канала на месте списка чатов слева (когда открыт канал)
window.addEventListener("DOMContentLoaded", () => {
    const chBtn = document.createElement("button");
    chBtn.id = "kvLeftChannelGear";
    chBtn.className = "icon-btn hidden";
    chBtn.title = "Настройки канала";
    chBtn.textContent = "⚙";
    document.querySelector(".chat-list-panel .panel-header")?.appendChild(chBtn);

    setInterval(() => {
        const c = chatsData.find(x => x.name === activeChat);
        const isCh = activeChat && (activeChat.startsWith("Канал:") || c?.isChannel);
        chBtn.classList.toggle("hidden", !isCh);
    }, 400);

    chBtn.addEventListener("click", () => {
        const drawer = document.getElementById("kvChannelFullDrawer");
        if (!drawer) return;
        drawer.style.left = document.querySelector(".sidebar")?.offsetWidth + "px";
        drawer.style.right = "auto";
        drawer.style.width = "310px";
        document.getElementById("kvChannelSlideBtn")?.click();
    });
});
