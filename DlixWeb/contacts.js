// ================= ЕДИНОЕ ОКНО КОНТАКТОВ, ГРУПП И КАНАЛОВ ПО КНОПКЕ "+" =================
window.addEventListener("DOMContentLoaded", () => {
    // 1. Создаём единое окно контактов
    const modal = document.createElement("div");
    modal.id = "kvContactsHubModal";
    modal.className = "modal-overlay hidden";
    modal.innerHTML = `
        <div class="modal-card" style="width: 390px; max-height: 82vh; display:flex; flex-direction:column;">
            <div class="modal-header">
                <h3>Новое сообщение</h3>
                <button class="icon-btn" id="closeHubBtn">✕</button>
            </div>

            <!-- 3 кнопки действий как в современных мессенджерах -->
            <div style="display:flex; flex-direction:column; gap:6px;">
                <button class="tg-menu-row" id="hubCreateGroupBtn">
                    <span class="tg-row-ico">👥</span>
                    <div class="tg-row-text"><strong>Создать группу</strong><span>Совместный чат для общения</span></div>
                </button>
                <button class="tg-menu-row" id="hubCreateChannelBtn">
                    <span class="tg-row-ico">📢</span>
                    <div class="tg-row-text"><strong>Создать канал</strong><span>Публикация новостей и постов</span></div>
                </button>
                <button class="tg-menu-row" id="hubAddUserBtn">
                    <span class="tg-row-ico">👤</span>
                    <div class="tg-row-text"><strong>Добавить пользователя</strong><span>Найти по @username или телефону</span></div>
                </button>
            </div>

            <div style="font-size:12px; font-weight:600; color:var(--text-mocha); margin-top:4px;">Все пользователи KIVOX:</div>
            <div id="hubUsersList" style="flex:1; overflow-y:auto; display:flex; flex-direction:column; gap:4px; max-height:240px;"></div>
        </div>
    `;
    document.body.appendChild(modal);

    const usersListEl = document.getElementById("hubUsersList");

    // Функция открытия чата/группы/канала и сохранения в список аккаунта
    function startDialogWith(name, isGroup = false, customStatus = "🟢 В сети") {
        let existing = chatsData.find(c => c.name.toLowerCase() === name.toLowerCase());
        if (!existing) {
            chatsData.push({
                name,
                status: customStatus,
                bio: isGroup ? "Сообщество KIVOX" : "Пользователь KIVOX",
                thought: "💭 На связи",
                ring: "ring-coral",
                avatarData: "",
                isGroup,
                messages: []
            });
            if (typeof saveUserPersonalChats === "function") saveUserPersonalChats();
        }
        modal.classList.add("hidden");
        renderChats();
        openChat(name);
    }

    // Загружаем всех зарегистрированных пользователей из Supabase и локальной базы
    async function loadAllKivoxUsers() {
        usersListEl.innerHTML = `<div style="font-size:12px; color:var(--text-mocha); padding:8px;">Загрузка контактов...</div>`;
        const usersMap = new Map();

        const localReg = JSON.parse(localStorage.getItem("kivox_accounts_registry") || "{}");
        Object.values(localReg).forEach(u => {
            if (u.name && u.name !== currentUser) usersMap.set(u.name.toLowerCase(), u);
        });

        try {
            const res = await fetch(`${SUPABASE_URL}/rest/v1/kivox_store?path=like.accounts/%25`, { headers: supaHeaders });
            if (res.ok) {
                const rows = await res.json();
                rows.forEach(r => {
                    if (r.data && r.data.name && r.data.name !== currentUser) {
                        usersMap.set(r.data.name.toLowerCase(), r.data);
                    }
                });
            }
        } catch (e) {}

        usersListEl.innerHTML = "";
        if (usersMap.size === 0) {
            usersListEl.innerHTML = `<div style="font-size:12px; color:var(--text-mocha); padding:8px;">Пока нет других пользователей. Нажми «Добавить пользователя» выше!</div>`;
            return;
        }

        usersMap.forEach(u => {
            const row = document.createElement("div");
            row.className = "chat-item";
            row.innerHTML = `
                <div class="avatar">👤</div>
                <div style="flex:1; min-width:0;">
                    <div class="chat-item-name">${u.name}</div>
                    <div class="chat-item-last">${u.login || "@kivox_user"}</div>
                </div>
            `;
            row.addEventListener("click", () => startDialogWith(u.name, false, "🟢 В сети"));
            usersListEl.appendChild(row);
        });
    }

    // Перехватываем клик по плюсику (+)
    const oldPlus = document.getElementById("newChatBtn");
    if (oldPlus) {
        const newPlus = oldPlus.cloneNode(true);
        oldPlus.replaceWith(newPlus);
        newPlus.addEventListener("click", () => {
            modal.classList.remove("hidden");
            loadAllKivoxUsers();
        });
    }

    document.getElementById("closeHubBtn")?.addEventListener("click", () => modal.classList.add("hidden"));

    // 1. Создать группу
    document.getElementById("hubCreateGroupBtn")?.addEventListener("click", () => {
        const gName = prompt("Название новой группы:");
        if (gName && gName.trim()) startDialogWith("Группа: " + gName.trim(), true, "👥 Группа KIVOX");
    });

    // 2. Создать канал
    document.getElementById("hubCreateChannelBtn")?.addEventListener("click", () => {
        const cName = prompt("Название нового канала:");
        if (cName && cName.trim()) startDialogWith("Канал: " + cName.trim(), true, "📢 Канал KIVOX");
    });

    // 3. Добавить пользователя вручную
    document.getElementById("hubAddUserBtn")?.addEventListener("click", () => {
        const uName = prompt("Введите имя, телефон или @username пользователя:");
        if (uName && uName.trim()) startDialogWith(uName.trim(), false, "🟢 В сети");
    });
});
