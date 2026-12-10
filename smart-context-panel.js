// ================= БОКОВАЯ ВЫДВИГАЮЩАЯСЯ ПАНЕЛЬ ИНСТРУМЕНТОВ И НАСТРОЕК ЧАТА =================
window.addEventListener("DOMContentLoaded", () => {
    const mask = document.createElement("div");
    mask.id = "kvSlideDrawerMask";
    mask.style.cssText = "position:fixed;inset:0;background:rgba(28,19,14,0.35);z-index:4500;display:none;justify-content:flex-end;backdrop-filter:blur(2px);";
    mask.innerHTML = `<aside id="kvSlideDrawerBox" style="width:350px;max-width:92vw;height:100%;background:var(--cream-panel,#FFFDF9);border-left:1px solid var(--border-latte,#E6D8C9);box-shadow:-14px 0 38px rgba(28,19,14,0.2);display:flex;flex-direction:column;transform:translateX(100%);transition:transform 0.25s cubic-bezier(0.22,1,0.36,1);"></aside>`;
    document.body.appendChild(mask);

    const box = document.getElementById("kvSlideDrawerBox");

    function closeSlideDrawer() {
        box.style.transform = "translateX(100%)";
        setTimeout(() => { mask.style.display = "none"; }, 230);
    }

    mask.addEventListener("click", (e) => { if (e.target === mask) closeSlideDrawer(); });

    window.openSmartContextPanel = function() {
        const name = activeChat || "Общий чат";
        const chatObj = chatsData.find(c => c.name === name) || { name, bio: "Диалог KIVOX" };
        const kind = (name.startsWith("Канал:") || chatObj.isChannel) ? "channel" : ((name.startsWith("Группа:") || name === "Общий чат" || chatObj.isGroup) ? "group" : "direct");
        const title = name.replace(/^(Канал:|Группа:)\s*/, "");
        const isOwner = !chatObj.owner || chatObj.owner === currentUser;
        const muted = localStorage.getItem("kv_mute_" + name) === "1";
        const imgCount = document.querySelectorAll("#messagesContainer .bubble img").length;
        const msgCount = document.querySelectorAll("#messagesContainer .message-row").length;

        const kindNames = { direct: "Личный диалог", group: "Настройки группы", channel: "Настройки канала" };
        const avHtml = chatObj.avatarData ? `<img src="${chatObj.avatarData}" style="width:100%;height:100%;object-fit:cover;">` : (title[0] || "K").toUpperCase();

        box.innerHTML = `
            <div style="display:flex;align-items:center;justify-content:space-between;padding:14px 16px;border-bottom:1px solid var(--border-latte);">
                <h3 style="margin:0;font-size:15px;font-weight:700;">${kindNames[kind]}</h3>
                <button id="kvDrawerCloseX" class="icon-btn">✕</button>
            </div>
            <div style="flex:1;overflow-y:auto;">
                <div style="display:flex;flex-direction:column;align-items:center;padding:18px 16px 14px;text-align:center;">
                    <div style="width:74px;height:74px;border-radius:50%;background:var(--latte-soft);color:var(--coffee-accent);display:flex;align-items:center;justify-content:center;font-size:26px;font-weight:700;margin-bottom:8px;overflow:hidden;">${avHtml}</div>
                    <div style="font-size:17px;font-weight:700;">${title}</div>
                    <div style="font-size:12px;color:var(--text-mocha);margin-top:2px;">Сообщений: ${msgCount} • Медиа: ${imgCount}</div>
                </div>

                <!-- Быстрые действия в 3 кнопки -->
                <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;padding:0 16px 14px;">
                    <button id="kvDrBoardBtn" class="btn-outline" style="padding:8px 4px;font-size:11px;">🎨 Доска</button>
                    <button id="kvDrSearchBtn" class="btn-outline" style="padding:8px 4px;font-size:11px;">🔍 Поиск</button>
                    <button id="kvDrMuteBtn" class="btn-outline" style="padding:8px 4px;font-size:11px;">${muted ? "🔕 Без звука" : "🔔 Звук вкл"}</button>
                </div>

                <div class="kv-bio-section">
                    <div class="kv-bio-head"><span>Описание</span></div>
                    <div style="font-size:13px;">${chatObj.bio || "Нет описания"}</div>
                </div>

                <!-- Индивидуальные настройки для каждого типа чата -->
                <div id="kvDrawerTypeSection" style="padding:12px 16px;display:flex;flex-direction:column;gap:10px;"></div>

                <!-- Фон конкретно этого чата -->
                <div class="kv-prop-row" style="cursor:default;">
                    <span>Фон этого диалога</span>
                    <select id="kvChatBgSelect" class="kivox-select" style="padding:4px 8px;font-size:12px;">
                        <option value="transparent">Узор с игрушками</option>
                        <option value="rgba(247,242,236,0.92)">Молочный матовый</option>
                        <option value="rgba(235,223,210,0.94)">Тёплый латте</option>
                    </select>
                </div>
            </div>
        `;

        const sec = document.getElementById("kvDrawerTypeSection");
        if (kind === "direct") {
            sec.innerHTML = `<button id="kvDrClearHist" class="btn-outline" style="width:100%;color:#A83820;">Очистить историю сообщений</button>`;
            document.getElementById("kvDrClearHist")?.addEventListener("click", () => {
                chatObj.messages = []; openChat(name); closeSlideDrawer();
                if (typeof kvToast === "function") kvToast("История очищена");
            });
        } else if (kind === "group") {
            sec.innerHTML = `
                <input type="text" id="kvDrGrpTitle" class="field-input" value="${title}" placeholder="Название группы">
                <input type="text" id="kvDrGrpBio" class="field-input" value="${chatObj.bio || ""}" placeholder="Описание группы">
                <button id="kvDrSaveGrp" class="btn-primary" style="width:100%;">Сохранить группу</button>
            `;
            document.getElementById("kvDrSaveGrp")?.addEventListener("click", () => {
                const nt = document.getElementById("kvDrGrpTitle").value.trim();
                if (nt && name !== "Общий чат") { chatObj.name = "Группа: " + nt; activeChat = chatObj.name; }
                chatObj.bio = document.getElementById("kvDrGrpBio").value.trim();
                renderChats(); openChat(activeChat); closeSlideDrawer();
            });
        } else if (kind === "channel") {
            sec.innerHTML = isOwner ? `
                <input type="text" id="kvDrChTitle" class="field-input" value="${title}" placeholder="Название канала">
                <input type="text" id="kvDrChBio" class="field-input" value="${chatObj.bio || ""}" placeholder="Описание канала">
                <label style="display:flex;justify-content:space-between;font-size:13px;"><span>Разрешить писать подписчикам</span><input type="checkbox" id="kvDrChSubs" ${chatObj.allowSubscribersPost ? "checked" : ""}></label>
                <button id="kvDrSaveCh" class="btn-primary" style="width:100%;">Сохранить канал</button>
            ` : `<div style="font-size:12px;color:var(--text-mocha);">Вы подписаны на канал. Настройки доступны владельцу.</div>`;
            document.getElementById("kvDrSaveCh")?.addEventListener("click", () => {
                const nt = document.getElementById("kvDrChTitle").value.trim();
                if (nt) { chatObj.name = "Канал: " + nt; activeChat = chatObj.name; }
                chatObj.bio = document.getElementById("kvDrChBio").value.trim();
                chatObj.allowSubscribersPost = document.getElementById("kvDrChSubs").checked;
                renderChats(); openChat(activeChat); closeSlideDrawer();
            });
        }

        document.getElementById("kvDrawerCloseX")?.addEventListener("click", closeSlideDrawer);
        document.getElementById("kvDrBoardBtn")?.addEventListener("click", () => { closeSlideDrawer(); document.getElementById("openSketchBtn")?.click(); });
        document.getElementById("kvDrSearchBtn")?.addEventListener("click", () => { closeSlideDrawer(); document.getElementById("chatSearchInput")?.focus(); });
        document.getElementById("kvDrMuteBtn")?.addEventListener("click", (e) => {
            const next = localStorage.getItem("kv_mute_" + name) !== "1";
            localStorage.setItem("kv_mute_" + name, next ? "1" : "0");
            e.target.textContent = next ? "🔕 Без звука" : "🔔 Звук вкл";
        });
        document.getElementById("kvChatBgSelect")?.addEventListener("change", (e) => {
            document.getElementById("messagesContainer")?.style.setProperty("background", e.target.value, "important");
        });

        mask.style.display = "flex";
        requestAnimationFrame(() => { box.style.transform = "translateX(0)"; });
    };

    // Перехватываем клик по шапке чата или кнопке профиля
    document.addEventListener("click", (e) => {
        if (e.target.closest("#toggleProfileBtn") || e.target.closest(".chat-header-info")) {
            if (e.target.closest("#kvMobileBack")) return;
            e.stopImmediatePropagation();
            document.getElementById("profilePanel")?.classList.add("hidden");
            openSmartContextPanel();
        }
    }, true);
});
