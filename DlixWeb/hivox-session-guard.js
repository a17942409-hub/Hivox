// ================= ЕДИНЫЙ КОНТРОЛЛЕР СЕССИЙ, ПРИВАТНОСТИ И ЧИСТЫХ ПЕРЕПИСОК HIVOX =================
(function () {
    let activeSessionLogin = (localStorage.getItem("kivox_login_key") || "").toLowerCase();

    // 1. Жёсткая изоляция ID комнат по логинам (не по отображаемым именам)
    window.getRoomId = function (targetChatName) {
        const me = (localStorage.getItem("kivox_login_key") || "guest")
            .trim().toLowerCase().replace(/[^a-zа-я0-9_]/gi, "_");
        const target = (targetChatName || "Общий чат").trim();

        if (target === "Общий чат") return "public_general_chat";
        if (target === "Избранное") return "saved_private_" + me;
        if (target.startsWith("Канал:") || target.startsWith("Группа:")) {
            return "room_" + target.toLowerCase().replace(/[^a-zа-я0-9_]/gi, "_");
        }

        // Ищем реальный @login собеседника в списке чатов, если он сохранён
        const chatObj = (typeof chatsData !== "undefined" ? chatsData : []).find(c => c.name === target);
        const peerKey = (chatObj?.peerLogin || target)
            .trim().toLowerCase().replace(/^@/, "").replace(/[^a-zа-я0-9_]/gi, "_");

        return "dm_" + [me, peerKey].sort().join("__");
    };

    // 2. Полная зачистка экрана и памяти при входе в другой аккаунт или выходе
    window.resetWorkspaceForUser = function (newLogin, displayName) {
        const cleanLogin = newLogin.trim().toLowerCase().replace(/^@/, "");
        activeSessionLogin = cleanLogin;
        currentUser = displayName || cleanLogin;

        // Очищаем ленту сообщений на экране, чтобы чужие пузырьки не висели ни секунды
        const msgBox = document.getElementById("messagesContainer");
        if (msgBox) msgBox.innerHTML = "";

        // Загружаем строго изолированный список чатов этого пользователя
        const storageKey = "hivox_chats_v2_" + cleanLogin;
        const savedList = JSON.parse(localStorage.getItem(storageKey) || "null");

        if (Array.isArray(savedList) && savedList.length > 0) {
            chatsData = savedList;
        } else {
            chatsData = [
                {
                    name: "Избранное",
                    peerLogin: cleanLogin,
                    status: "Личное облако для заметок",
                    bio: "Ваши приватные заметки и файлы",
                    messages: []
                },
                {
                    name: "Общий чат",
                    peerLogin: "public_general",
                    status: "В сети • Общая комната HIVOX",
                    bio: "Открытый чат всех пользователей",
                    isGroup: true,
                    messages: []
                }
            ];
            localStorage.setItem(storageKey, JSON.stringify(chatsData));
        }

        activeChat = chatsData[0].name;
        if (typeof renderChats === "function") renderChats();
        if (typeof openChat === "function") openChat(activeChat);
    };

    // 3. Автосохранение списка чатов строго в ячейку текущего логина
    setInterval(() => {
        const curLogin = (localStorage.getItem("kivox_login_key") || "").trim().toLowerCase();
        if (!curLogin || typeof chatsData === "undefined") return;

        // Если в другой вкладке сменили аккаунт — мгновенно перестраиваем интерфейс
        if (curLogin !== activeSessionLogin) {
            resetWorkspaceForUser(curLogin, localStorage.getItem("kivox_user") || curLogin);
            return;
        }

        // Сохраняем список диалогов (без тяжёлых дублей сообщений, так как они в Supabase)
        const slimChats = chatsData.map(c => ({
            name: c.name,
            peerLogin: c.peerLogin || "",
            status: c.status || "",
            bio: c.bio || "",
            avatarData: c.avatarData || "",
            isGroup: Boolean(c.isGroup),
            isChannel: Boolean(c.isChannel),
            owner: c.owner || "",
            allowSubscribersPost: Boolean(c.allowSubscribersPost),
            messages: []
        }));
        localStorage.setItem("hivox_chats_v2_" + curLogin, JSON.stringify(slimChats));
    }, 1500);

    // 4. Полный сброс при нажатии кнопки «Выйти»
    document.addEventListener("click", (e) => {
        if (e.target.closest("#logoutBtn") || e.target.closest("#kvLogoutConfirmBtn") || e.target.textContent?.trim() === "Выйти") {
            activeSessionLogin = "";
            const msgBox = document.getElementById("messagesContainer");
            if (msgBox) msgBox.innerHTML = "";
            if (typeof chatsData !== "undefined") chatsData.length = 0;
        }
    }, true);
})();
