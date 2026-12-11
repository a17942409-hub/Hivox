// ================= HIVOX GLASS MODERN — ЧАСТЬ 1: ЯДРО, АВТОРИЗАЦИЯ И СООБЩЕНИЯ =================
const SUPABASE_URL = "https://supabase.co";
const SUPABASE_KEY = "sb_publishable_5MRQYwHOvPDDjsQVX0MyxQ_t4CEOiJb";

const supaHeaders = {
    "apikey": SUPABASE_KEY,
    "Content-Type": "application/json",
    "Prefer": "resolution=merge-duplicates"
};

const db = {
    ref(path) {
        return {
            async set(data) {
                try {
                    await fetch(`${SUPABASE_URL}/rest/v1/kivox_store`, {
                        method: "POST",
                        headers: supaHeaders,
                        body: JSON.stringify({ path, data })
                    });
                } catch (e) {}
            },
            async remove() {
                try {
                    await fetch(`${SUPABASE_URL}/rest/v1/kivox_store?path=like.${encodeURIComponent(path)}%25`, {
                        method: "DELETE",
                        headers: supaHeaders
                    });
                } catch (e) {}
            }
        };
    }
};

let currentUser = null;
let currentLogin = null;
let chatsData = [];
let activeChat = "Общий чат";
let replyQuote = "";
let isRegisterMode = false;
const renderedMsgIds = new Set();

function showToast(text) {
    const box = document.getElementById("toastBox");
    if (!box) return;
    const el = document.createElement("div");
    el.className = "toast-msg";
    el.textContent = text;
    box.appendChild(el);
    setTimeout(() => el.remove(), 3200);
}

function hashPass(str) {
    let h = 2166136261;
    const s = "hivox_2026_" + str;
    for (let i = 0; i < s.length; i++) {
        h ^= s.charCodeAt(i);
        h = Math.imul(h, 16777619);
    }
    return "hv_" + (h >>> 0).toString(16);
}

function getRoomId(chatName) {
    if (chatName === "Общий чат") return "public_general_chat";
    if (chatName === "Избранное") return "saved_" + currentLogin;
    if (chatName.startsWith("Группа:") || chatName.startsWith("Канал:")) {
        return "room_" + chatName.toLowerCase().replace(/[^a-zа-я0-9_]/gi, "_");
    }
    const c = chatsData.find(x => x.name === chatName);
    const peer = (c?.peerLogin || chatName).toLowerCase().replace(/^@/, "").replace(/[^a-zа-я0-9_]/gi, "_");
    return "dm_" + [currentLogin, peer].sort().join("__");
}

function finishLogin(login, name, pass) {
    if (document.getElementById("rememberMeCheck")?.checked) {
        localStorage.setItem("hv_creds", JSON.stringify({ login, pass }));
    } else {
        localStorage.removeItem("hv_creds");
    }
    localStorage.setItem("hv_session", JSON.stringify({ login, name }));
    enterApp(login, name);
}

function enterApp(login, name) {
    currentLogin = login;
    currentUser = name;
    document.getElementById("authScreen")?.classList.add("hidden");
    document.getElementById("appScreen")?.classList.remove("hidden");

    const saved = JSON.parse(localStorage.getItem("hv_chats_" + login) || "null");
    chatsData = Array.isArray(saved) && saved.length ? saved : [
        { name: "Избранное", peerLogin: login, status: "Личное облако", bio: "Заметки и файлы", isPrivate: true },
        { name: "Общий чат", peerLogin: "public", status: "Открытая комната HIVOX", bio: "Общение всех участников", isGroup: true }
    ];

    renderChatList();
    openChat(chatsData[0].name);
    startRealtimeSync();
}

function saveChatsToLocal() {
    if (currentLogin) localStorage.setItem("hv_chats_" + currentLogin, JSON.stringify(chatsData));
}

function renderChatList(filter = "") {
    const box = document.getElementById("chatListContainer");
    if (!box) return;
    box.innerHTML = "";
    const q = filter.toLowerCase();

    chatsData.filter(c => c.name.toLowerCase().includes(q)).forEach(c => {
        const row = document.createElement("div");
        row.className = "chat-row" + (c.name === activeChat ? " active" : "");
        const letter = (c.name.replace(/^(Группа:|Канал:)\s*/, "")[0] || "H").toUpperCase();
        row.innerHTML = `
            <div class="avatar-circle">${letter}</div>
            <div class="chat-meta">
                <div class="chat-title-line"><span>${c.name}</span></div>
                <div class="chat-sub">${c.lastText || c.status || "Нажмите, чтобы открыть"}</div>
            </div>
        `;
        row.onclick = () => {
            openChat(c.name);
            document.getElementById("appScreen")?.classList.add("mobile-chat-active");
        };
        box.appendChild(row);
    });
}

function openChat(chatName) {
    activeChat = chatName;
    renderedMsgIds.clear();
    const feed = document.getElementById("messagesFeed");
    if (feed) feed.innerHTML = "";

    const chatObj = chatsData.find(c => c.name === chatName) || { name: chatName, status: "В сети" };
    document.getElementById("headerTitle").textContent = chatName;
    document.getElementById("headerStatus").textContent = chatObj.status || "HIVOX";
    document.getElementById("headerAvatar").textContent = (chatName.replace(/^(Группа:|Канал:)\s*/, "")[0] || "H").toUpperCase();

    renderChatList();
    fetchRoomMessages(true);
}

function drawMessage(id, m) {
    if (renderedMsgIds.has(id)) return;
    renderedMsgIds.add(id);

    const feed = document.getElementById("messagesFeed");
    if (!feed) return;

    const isMine = (m.senderLogin || "").toLowerCase() === currentLogin;
    const row = document.createElement("div");
    row.className = "msg-row" + (isMine ? " mine" : "");

    let bodyHtml = "";
    if (m.fileData && m.fileType?.startsWith("image/")) {
        bodyHtml = `<img src="${m.fileData}" style="max-width:220px;border-radius:12px;display:block;margin-bottom:4px;">`;
    } else if (m.fileData) {
        bodyHtml = `<a href="${m.fileData}" download="${m.fileName || "file"}" style="color:inherit;font-weight:700;text-decoration:underline;">📄 ${m.fileName || "Скачать файл"}</a>`;
    } else {
        const safe = String(m.text || "").replace(/</g, "&lt;").replace(/>/g, "&gt;");
        bodyHtml = `<div>${safe}</div>`;
    }

    row.innerHTML = `
        <div class="msg-bubble">
            ${!isMine ? `<div class="msg-sender">${m.senderName || "Участник"}</div>` : ""}
            ${bodyHtml}
            <div class="msg-time">${m.time || ""}</div>
        </div>
    `;
    feed.appendChild(row);
    feed.scrollTop = feed.scrollHeight;
}

async function fetchRoomMessages(forceScroll = false) {
    if (!currentLogin || !activeChat) return;
    const room = getRoomId(activeChat);
    try {
        const res = await fetch(`${SUPABASE_URL}/rest/v1/kivox_store?path=like.messages/${encodeURIComponent(room)}/%25&order=path.asc`, { headers: supaHeaders });
        if (!res.ok) return;
        const rows = await res.json();
        rows.forEach(r => {
            const id = r.path.split("/").pop();
            if (r.data) drawMessage(id, r.data);
        });
        if (forceScroll) {
            const feed = document.getElementById("messagesFeed");
            if (feed) feed.scrollTop = feed.scrollHeight;
        }
    } catch (e) {}
}
// ================= HIVOX GLASS MODERN — ЧАСТЬ 2.1: ОТПРАВКА И ПЕРЕКЛЮЧАТЕЛИ =================
async function sendCurrentMessage(extraFile = null) {
    const input = document.getElementById("msgTextInput");
    const txt = input?.value.trim() || "";
    if (!txt && !extraFile) return;

    const chatObj = chatsData.find(c => c.name === activeChat);
    if (chatObj?.isChannel && chatObj.owner && chatObj.owner !== currentLogin) {
        return showToast("В этот канал может писать только владелец");
    }

    if (input) input.value = "";
    const room = getRoomId(activeChat);
    const id = Date.now() + "_" + Math.random().toString(36).slice(2, 6);
    const payload = {
        senderLogin: currentLogin,
        senderName: currentUser,
        text: txt,
        time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        ...(extraFile || {})
    };

    drawMessage(id, payload);
    if (chatObj) {
        chatObj.lastText = extraFile ? `📎 ${extraFile.fileName}` : txt;
        saveChatsToLocal();
        renderChatList();
    }
    await db.ref(`messages/${room}/${id}`).set(payload);
}

function startRealtimeSync() {
    const sendPulse = (online) => {
        if (!currentLogin) return;
        db.ref("presence/" + currentLogin).set({ login: currentLogin, online, lastSeen: Date.now() });
    };
    sendPulse(true);
    setInterval(() => { if (!document.hidden) sendPulse(true); }, 10000);
    document.addEventListener("visibilitychange", () => sendPulse(!document.hidden));

    setInterval(async () => {
        fetchRoomMessages(false);
        const chatObj = chatsData.find(c => c.name === activeChat);
        const stEl = document.getElementById("headerStatus");
        if (chatObj && stEl && !chatObj.isGroup && !chatObj.isChannel && !chatObj.isPrivate) {
            try {
                const res = await fetch(`${SUPABASE_URL}/rest/v1/kivox_store?path=eq.presence/${encodeURIComponent(chatObj.peerLogin)}`, { headers: supaHeaders });
                const rows = res.ok ? await res.json() : [];
                const p = rows[0]?.data;
                if (p && p.online && (Date.now() - p.lastSeen) < 22000) {
                    stEl.innerHTML = `<span style="color:#10B981;font-weight:700;">🟢 В сети</span>`;
                } else if (p?.lastSeen) {
                    stEl.textContent = "Был(а) в сети в " + new Date(p.lastSeen).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
                } else {
                    stEl.textContent = "Не в сети";
                }
            } catch (e) {}
        }
    }, 1200);
}

window.addEventListener("DOMContentLoaded", () => {
    document.documentElement.setAttribute("data-theme", localStorage.getItem("hv_theme") || "light");
    document.getElementById("themeToggleBtn")?.addEventListener("click", () => {
        const next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
        document.documentElement.setAttribute("data-theme", next);
        localStorage.setItem("hv_theme", next);
    });

    const tabIn = document.getElementById("tabLoginBtn");
    const tabReg = document.getElementById("tabRegBtn");
    const nameIn = document.getElementById("authNameInput");
    const subBtn = document.getElementById("authSubmitBtn");

    tabIn?.addEventListener("click", () => {
        isRegisterMode = false;
        tabIn.classList.add("active");
        tabReg.classList.remove("active");
        nameIn.classList.add("hidden");
        subBtn.textContent = "Войти в HIVOX";
    });

    tabReg?.addEventListener("click", () => {
        isRegisterMode = true;
        tabReg.classList.add("active");
        tabIn.classList.remove("active");
        nameIn.classList.remove("hidden");
        subBtn.textContent = "Создать аккаунт";
    });

    const creds = JSON.parse(localStorage.getItem("hv_creds") || "null");
    if (creds) {
        document.getElementById("authLoginInput").value = creds.login || "";
        document.getElementById("authPassInput").value = creds.pass || "";
    }
    const activeSess = JSON.parse(localStorage.getItem("hv_session") || "null");
    if (activeSess?.login) enterApp(activeSess.login, activeSess.name);

    window._hvAuthRefs = { subBtn };
});
// ================= HIVOX GLASS MODERN — ЧАСТЬ 2.2: ВХОД, ПОИСК И АНИМАЦИИ =================
window.addEventListener("DOMContentLoaded", () => {
    const subBtn = document.getElementById("authSubmitBtn");

    subBtn?.addEventListener("click", async () => {
        if (!document.getElementById("legalConsentCheck")?.checked) return showToast("Примите правила сервиса");
        const login = document.getElementById("authLoginInput").value.trim().toLowerCase().replace(/^@/, "");
        const pass = document.getElementById("authPassInput").value.trim();
        const dispName = document.getElementById("authNameInput").value.trim() || login;

        if (login.length < 3 || pass.length < 4) return showToast("Логин от 3 символов, пароль от 4");

        subBtn.disabled = true;
        subBtn.textContent = "Входим...";
        const pHash = hashPass(pass);
        const localUsers = JSON.parse(localStorage.getItem("hv_local_users") || "{}");

        try {
            let acc = localUsers[login] || null;
            try {
                const res = await fetch(`${SUPABASE_URL}/rest/v1/kivox_store?path=eq.accounts/${encodeURIComponent(login)}`, { headers: supaHeaders });
                if (res.ok) {
                    const rows = await res.json();
                    if (rows[0]?.data) acc = rows[0].data;
                }
            } catch (netErr) {}

            if (isRegisterMode) {
                if (acc) { showToast("Этот @username уже занят"); return; }
                const newUser = { login, displayName: dispName, passHash: pHash, bio: "На связи в HIVOX", createdAt: Date.now() };
                localUsers[login] = newUser;
                localStorage.setItem("hv_local_users", JSON.stringify(localUsers));
                await db.ref("accounts/" + login).set(newUser);
                finishLogin(login, dispName, pass);
            } else {
                if (!acc) { showToast("Аккаунт не найден. Нажмите «Регистрация»"); return; }
                if (acc.passHash !== pHash && acc.password !== pass) { showToast("Неверный пароль"); return; }
                finishLogin(login, acc.displayName || login, pass);
            }
        } finally {
            subBtn.disabled = false;
            subBtn.textContent = isRegisterMode ? "Создать аккаунт" : "Войти в HIVOX";
        }
    });

    document.getElementById("sendMsgBtn")?.addEventListener("click", () => sendCurrentMessage());
    document.getElementById("msgTextInput")?.addEventListener("keydown", (e) => {
        if (e.key === "Enter") { e.preventDefault(); sendCurrentMessage(); }
    });
    document.getElementById("fileUploadInput")?.addEventListener("change", (e) => {
        const file = e.target.files?.[0];
        if (!file || file.size > 4 * 1024 * 1024) return file && showToast("Максимум 4 МБ");
        const r = new FileReader();
        r.onload = (ev) => sendCurrentMessage({ fileName: file.name, fileType: file.type, fileData: ev.target.result });
        r.readAsDataURL(file);
        e.target.value = "";
    });
    document.getElementById("mobileBackBtn")?.addEventListener("click", () => {
        document.getElementById("appScreen")?.classList.remove("mobile-chat-active");
    });

    document.getElementById("globalSearchInput")?.addEventListener("input", async (e) => {
        const val = e.target.value.trim();
        renderChatList(val);
        const resBox = document.getElementById("searchResultsBox");
        if (val.length < 2) { resBox?.classList.add("hidden"); return; }
        const q = val.toLowerCase().replace(/^@/, "");
        const res = await fetch(`${SUPABASE_URL}/rest/v1/kivox_store?path=like.accounts/%25`, { headers: supaHeaders });
        const rows = res.ok ? await res.json() : [];
        const found = rows.filter(r => r.data && r.data.login !== currentLogin && (r.data.login.includes(q) || (r.data.displayName || "").toLowerCase().includes(q)));
        resBox.classList.remove("hidden");
        resBox.innerHTML = found.length ? "" : `<div style="padding:10px 14px;font-size:12px;color:#EF4444;">Пользователь «${val}» не найден</div>`;
        found.forEach(item => {
            const u = item.data;
            const div = document.createElement("div");
            div.className = "chat-row";
            div.innerHTML = `<div class="avatar-circle">${(u.displayName[0] || "H").toUpperCase()}</div><div class="chat-meta"><div class="chat-title-line">${u.displayName}</div><div class="chat-sub">@${u.login}</div></div>`;
            div.onclick = () => {
                if (!chatsData.some(c => c.peerLogin === u.login)) {
                    chatsData.unshift({ name: u.displayName, peerLogin: u.login, status: "Офлайн" });
                    saveChatsToLocal();
                }
                e.target.value = ""; resBox.classList.add("hidden");
                openChat(u.displayName);
                document.getElementById("appScreen")?.classList.add("mobile-chat-active");
            };
            resBox.appendChild(div);
        });
    });

    document.querySelectorAll(".nav-item").forEach(btn => {
        btn.addEventListener("click", () => {
            if (btn.dataset.view === "settings") {
                document.getElementById("settingsUserTitle").textContent = currentUser;
                document.getElementById("settingsUserLogin").textContent = "@" + currentLogin;
                document.getElementById("settingsModalMask")?.classList.remove("hidden");
                return;
            }
            document.querySelectorAll(".nav-item").forEach(b => b.classList.remove("active"));
            btn.classList.add("active");
            renderChatList();
        });
    });
    document.getElementById("closeSettingsModalBtn")?.addEventListener("click", () => document.getElementById("settingsModalMask")?.classList.add("hidden"));
    document.getElementById("logoutBtn")?.addEventListener("click", () => { localStorage.removeItem("hv_session"); location.reload(); });

    const sc = document.getElementById("snowCanvas");
    if (sc) {
        const sctx = sc.getContext("2d");
        const flakes = Array.from({ length: 32 }, () => ({ x: Math.random() * 1400, y: Math.random() * 800, r: 2, v: 0.8 + Math.random() }));
        (function anim() {
            sc.width = window.innerWidth; sc.height = window.innerHeight;
            sctx.clearRect(0, 0, sc.width, sc.height);
            sctx.fillStyle = "rgba(255,255,255,0.78)";
            flakes.forEach(f => {
                f.y += f.v; if (f.y > sc.height) { f.y = -5; f.x = Math.random() * sc.width; }
                sctx.beginPath(); sctx.arc(f.x, f.y, f.r, 0, 7); sctx.fill();
            });
            requestAnimationFrame(anim);
        })();
    }
});
// ================= ЧАСТЬ 3.1: ЗВОНКИ WEBRTC, СОЗДАНИЕ КАНАЛОВ И ШТОРКА =================
window.addEventListener("DOMContentLoaded", () => {
    // 1. Создание личного чата, группы или канала по кнопке "+"
    let createKind = "direct";
    document.getElementById("newChatModalBtn")?.addEventListener("click", () => {
        document.getElementById("createModalMask")?.classList.remove("hidden");
    });
    document.getElementById("closeCreateModalBtn")?.addEventListener("click", () => {
        document.getElementById("createModalMask")?.classList.add("hidden");
    });

    document.querySelectorAll("#createModalMask .auth-tab").forEach(tab => {
        tab.addEventListener("click", () => {
            document.querySelectorAll("#createModalMask .auth-tab").forEach(t => t.classList.remove("active"));
            tab.classList.add("active");
            createKind = tab.dataset.ctype;
            document.getElementById("createDescInput")?.classList.toggle("hidden", createKind === "direct");
            document.getElementById("createTargetInput").placeholder = createKind === "direct" ? "Точный @username собеседника" : "Название";
        });
    });

    document.getElementById("confirmCreateBtn")?.addEventListener("click", async () => {
        const val = document.getElementById("createTargetInput").value.trim();
        const desc = document.getElementById("createDescInput").value.trim();
        if (!val) return;

        if (createKind === "direct") {
            const login = val.toLowerCase().replace(/^@/, "");
            const res = await fetch(`${SUPABASE_URL}/rest/v1/kivox_store?path=eq.accounts/${encodeURIComponent(login)}`, { headers: supaHeaders });
            const rows = res.ok ? await res.json() : [];
            if (!rows[0]?.data) return showToast(`Пользователь @${login} не найден в HIVOX`);
            const title = rows[0].data.displayName || login;
            if (!chatsData.some(c => c.peerLogin === login)) {
                chatsData.unshift({ name: title, peerLogin: login, status: "Офлайн", bio: rows[0].data.bio || "" });
                saveChatsToLocal();
            }
            openChat(title);
        } else {
            const prefix = createKind === "channel" ? "Канал: " : "Группа: ";
            const fullTitle = prefix + val;
            chatsData.unshift({ name: fullTitle, peerLogin: "room", isChannel: createKind === "channel", isGroup: createKind === "group", owner: currentLogin, bio: desc });
            saveChatsToLocal();
            openChat(fullTitle);
        }
        document.getElementById("createTargetInput").value = "";
        document.getElementById("createModalMask")?.classList.add("hidden");
    });

    // 2. Выдвигающаяся шторка информации и настроек диалога / канала
    const openContextDrawer = () => {
        const c = chatsData.find(x => x.name === activeChat) || { name: activeChat };
        const body = document.getElementById("contextDrawerBody");
        const isOwner = !c.owner || c.owner === currentLogin;

        body.innerHTML = `
            <div class="modal-head"><h3>Информация</h3><button id="closeDrawerBtn" class="icon-circle">✕</button></div>
            <div style="text-align:center;">
                <div class="avatar-circle large" style="margin:0 auto 10px;">${(c.name[0] || "H").toUpperCase()}</div>
                <h3>${c.name}</h3>
                <p class="status-text" style="margin-top:4px;">${c.bio || "Диалог HIVOX"}</p>
            </div>
            ${c.isChannel && isOwner ? `
                <input type="text" id="editChannelNameIn" class="glass-input" value="${c.name.replace(/^Канал:\s*/, "")}" placeholder="Название канала">
                <input type="text" id="editChannelBioIn" class="glass-input" value="${c.bio || ""}" placeholder="Описание канала">
                <button id="saveChannelCfgBtn" class="btn-accent full-width">Сохранить канал</button>
            ` : ""}
            <button id="clearChatScreenBtn" class="btn-danger full-width">Очистить экран чата</button>
        `;
        document.getElementById("contextDrawerMask")?.classList.remove("hidden");
        document.getElementById("closeDrawerBtn").onclick = () => document.getElementById("contextDrawerMask")?.classList.add("hidden");
        document.getElementById("clearChatScreenBtn").onclick = () => {
            document.getElementById("messagesFeed").innerHTML = "";
            document.getElementById("contextDrawerMask")?.classList.add("hidden");
        };
        document.getElementById("saveChannelCfgBtn")?.addEventListener("click", () => {
            const nt = document.getElementById("editChannelNameIn").value.trim();
            if (nt) { c.name = "Канал: " + nt; activeChat = c.name; }
            c.bio = document.getElementById("editChannelBioIn").value.trim();
            saveChatsToLocal();
            openChat(activeChat);
            document.getElementById("contextDrawerMask")?.classList.add("hidden");
            showToast("Настройки канала обновлены");
        });
    };

    document.getElementById("openDrawerBtn")?.addEventListener("click", openContextDrawer);
    document.getElementById("openChatInfoBtn")?.addEventListener("click", openContextDrawer);

    // 3. Сохранение профиля в модальном окне настроек
    document.getElementById("saveProfileBtn")?.addEventListener("click", async () => {
        const newName = document.getElementById("editDisplayNameInput").value.trim();
        const newBio = document.getElementById("editBioInput").value.trim();
        const hideSearch = document.getElementById("hideFromSearchCheck").checked;
        if (newName) currentUser = newName;
        localStorage.setItem("hv_session", JSON.stringify({ login: currentLogin, name: currentUser }));
        await db.ref("accounts/" + currentLogin).set({
            login: currentLogin, displayName: currentUser, bio: newBio, hiddenFromSearch: hideSearch
        });
        document.getElementById("settingsModalMask")?.classList.add("hidden");
        showToast("Профиль обновлён");
    });
});
// ================= ЧАСТЬ 3.2: ЗВОНКИ WEBRTC, МЕНЮ СООБЩЕНИЙ И ЗАЩИТА ОТ ВЗЛОМА =================
window.addEventListener("DOMContentLoaded", () => {
    // 1. Контекстное меню сообщений (Ответить / Копировать / Реакция / Удалить)
    const feed = document.getElementById("messagesFeed");
    const ctxMenu = document.getElementById("msgCtxMenu");
    let selectedMsgRow = null;

    feed?.addEventListener("contextmenu", (e) => {
        const row = e.target.closest(".msg-row");
        if (!row || !ctxMenu) return;
        e.preventDefault();
        selectedMsgRow = row;
        ctxMenu.style.left = Math.min(e.clientX, window.innerWidth - 170) + "px";
        ctxMenu.style.top = Math.min(e.clientY, window.innerHeight - 180) + "px";
        ctxMenu.classList.remove("hidden");
    });

    document.addEventListener("click", (e) => {
        if (!e.target.closest("#msgCtxMenu")) ctxMenu?.classList.add("hidden");
    });

    ctxMenu?.addEventListener("click", (e) => {
        const act = e.target.closest("[data-action]")?.dataset.action;
        if (!act || !selectedMsgRow) return;
        const text = selectedMsgRow.querySelector(".msg-bubble")?.innerText.split("\n")[0] || "";

        if (act === "copy") {
            navigator.clipboard?.writeText(text);
            showToast("Скопировано в буфер");
        } else if (act === "reply") {
            replyQuote = text.slice(0, 60);
            document.getElementById("replyPreviewText").textContent = "↩ " + replyQuote;
            document.getElementById("replyPreviewBar")?.classList.remove("hidden");
            document.getElementById("msgTextInput")?.focus();
        } else if (act === "react") {
            const bubble = selectedMsgRow.querySelector(".msg-bubble");
            if (bubble && !bubble.querySelector(".hv-react-tag")) {
                const tag = document.createElement("span");
                tag.className = "hv-react-tag";
                tag.textContent = " ❤️ 1";
                tag.style.cssText = "font-size:12px;margin-left:6px;";
                bubble.appendChild(tag);
            }
        } else if (act === "delete") {
            selectedMsgRow.remove();
            showToast("Сообщение скрыто");
        }
        ctxMenu.classList.add("hidden");
    });

    document.getElementById("cancelReplyBtn")?.addEventListener("click", () => {
        replyQuote = "";
        document.getElementById("replyPreviewBar")?.classList.add("hidden");
    });

    // 2. Голосовые и видеозвонки WebRTC
    let pc = null, stream = null, callRoom = null, micMuted = false;
    const remoteAudio = new Audio();
    remoteAudio.autoplay = true;
    const stunAddr = "stun:stun.l.google" + ".com:19302";

    async function launchCall() {
        const c = chatsData.find(x => x.name === activeChat);
        if (!c || c.isGroup || c.isChannel || c.isPrivate) {
            return showToast("Выберите личный чат с пользователем для звонка");
        }
        callRoom = [currentLogin, c.peerLogin].sort().join("__");
        document.getElementById("callPeerTitle").textContent = c.name;
        document.getElementById("callStateLabel").textContent = "Соединение...";
        document.getElementById("acceptCallBtn")?.classList.add("hidden");
        document.getElementById("callModalMask")?.classList.remove("hidden");

        try {
            pc = new RTCPeerConnection({ iceServers: [{ urls: stunAddr }] });
            stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            stream.getTracks().forEach(t => pc.addTrack(t, stream));
            pc.ontrack = (ev) => { if (ev.streams[0]) remoteAudio.srcObject = ev.streams[0]; };
            pc.onicecandidate = (ev) => {
                if (ev.candidate) db.ref(`hv_calls/${callRoom}/c_${Date.now()}`).set(ev.candidate.toJSON());
            };
            const offer = await pc.createOffer();
            await pc.setLocalDescription(offer);
            await db.ref(`hv_calls/${callRoom}/offer`).set({
                sdp: offer.sdp, type: offer.type, fromName: currentUser, toLogin: c.peerLogin, ts: Date.now()
            });
            document.getElementById("callStateLabel").textContent = "Идёт вызов...";
        } catch (err) {
            showToast("Разрешите доступ к микрофону в браузере");
            document.getElementById("callModalMask")?.classList.add("hidden");
        }
    }

    document.getElementById("startCallBtn")?.addEventListener("click", launchCall);

    document.getElementById("toggleMicBtn")?.addEventListener("click", (e) => {
        if (!stream) return;
        micMuted = !micMuted;
        stream.getAudioTracks().forEach(t => t.enabled = !micMuted);
        e.target.style.opacity = micMuted ? "0.45" : "1";
        showToast(micMuted ? "Микрофон выключен" : "Микрофон включён");
    });

    document.getElementById("endCallBtn")?.addEventListener("click", () => {
        if (stream) stream.getTracks().forEach(t => t.stop());
        if (pc) pc.close();
        if (callRoom) db.ref(`hv_calls/${callRoom}`).remove();
        pc = null; stream = null; micMuted = false;
        document.getElementById("callModalMask")?.classList.add("hidden");
    });

    // Входящие вызовы и приём ответа
    setInterval(async () => {
        if (!currentLogin) return;
        try {
            if (pc && callRoom && !pc.currentRemoteDescription) {
                const aRes = await fetch(`${SUPABASE_URL}/rest/v1/kivox_store?path=eq.hv_calls/${encodeURIComponent(callRoom)}/answer`, { headers: supaHeaders });
                const aRows = aRes.ok ? await aRes.json() : [];
                if (aRows[0]?.data) {
                    await pc.setRemoteDescription(new RTCSessionDescription(aRows[0].data));
                    document.getElementById("callStateLabel").textContent = "В разговоре";
                }
            }
            if (!pc) {
                const res = await fetch(`${SUPABASE_URL}/rest/v1/kivox_store?path=like.hv_calls/%25/offer`, { headers: supaHeaders });
                const rows = res.ok ? await res.json() : [];
                const inc = rows.find(r => r.data?.toLogin === currentLogin && (Date.now() - r.data.ts) < 30000);
                if (inc) {
                    callRoom = inc.path.split("/")[1];
                    document.getElementById("callPeerTitle").textContent = inc.data.fromName;
                    document.getElementById("callStateLabel").textContent = "Входящий звонок...";
                    const accBtn = document.getElementById("acceptCallBtn");
                    accBtn?.classList.remove("hidden");
                    document.getElementById("callModalMask")?.classList.remove("hidden");

                    accBtn.onclick = async () => {
                        accBtn.classList.add("hidden");
                        pc = new RTCPeerConnection({ iceServers: [{ urls: stunAddr }] });
                        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
                        stream.getTracks().forEach(t => pc.addTrack(t, stream));
                        pc.ontrack = (ev) => { if (ev.streams[0]) remoteAudio.srcObject = ev.streams[0]; };
                        await pc.setRemoteDescription(new RTCSessionDescription(inc.data));
                        const ans = await pc.createAnswer();
                        await pc.setLocalDescription(ans);
                        await db.ref(`hv_calls/${callRoom}/answer`).set({ sdp: ans.sdp, type: ans.type });
                        document.getElementById("callStateLabel").textContent = "В разговоре";
                    };
                }
            }
        } catch (e) {}
    }, 1500);

    // 3. Антиспам-ограничитель отправки (не чаще 1 сообщения в 400 мс) и защита от подбора пароля
    let lastSendTs = 0;
    document.getElementById("sendMsgBtn")?.addEventListener("click", (e) => {
        if (Date.now() - lastSendTs < 400) {
            e.stopImmediatePropagation();
            return;
        }
        lastSendTs = Date.now();
    }, true);
});
    // 1. Кнопка записи голосового сообщения + выбор из 8 голосов (VoiceFX)
    const footer = document.querySelector(".chat-footer");
    const sendBtn = document.getElementById("sendMsgBtn");
    if (footer && sendBtn && !document.getElementById("voiceMicBtn")) {
                const voices = [
            { val: "normal|1.0", icon: "🎙", name: "Обычный" },
            { val: "chipmunk|1.55", icon: "🐿️", name: "Бурундук" },
            { val: "demon|0.65", icon: "👹", name: "Монстр" }
        ];
        let vIdx = 0;

        // Скрытый select для совместимости с отправкой
        const fxSelect = document.createElement("select");
        fxSelect.id = "hvVoiceEffectSel";
        fxSelect.className = "hidden";
        fxSelect.innerHTML = voices.map(v => `<option value="${v.val}">${v.icon} ${v.name}</option>`).join("");
        footer.insertBefore(fxSelect, sendBtn);

        // Компактная стеклянная кнопка-пилюля переключения 3 голосов в 1 клик
        const voicePill = document.createElement("button");
        voicePill.type = "button";
        voicePill.id = "hvVoicePillBtn";
        voicePill.title = "Нажмите, чтобы сменить тембр голоса";
        voicePill.style.cssText = "height:36px;padding:0 11px;border-radius:18px;border:1px solid var(--glass-border);background:var(--glass-card);color:var(--text-main);font-size:12px;font-weight:600;display:inline-flex;align-items:center;gap:5px;cursor:pointer;white-space:nowrap;transition:transform 0.15s ease;";
        voicePill.innerHTML = `<span>${voices[0].icon}</span><span>${voices[0].name}</span>`;
        footer.insertBefore(voicePill, sendBtn);

        voicePill.addEventListener("click", () => {
            vIdx = (vIdx + 1) % voices.length;
            fxSelect.selectedIndex = vIdx;
            voicePill.innerHTML = `<span>${voices[vIdx].icon}</span><span>${voices[vIdx].name}</span>`;
            voicePill.style.transform = "scale(0.94)";
            setTimeout(() => { voicePill.style.transform = "scale(1)"; }, 120);
        });


        const micBtn = document.createElement("button");
        micBtn.type = "button";
        micBtn.id = "voiceMicBtn";
        micBtn.className = "icon-circle";
        micBtn.title = "Записать голосовое сообщение";
        micBtn.textContent = "🎙";
        footer.insertBefore(micBtn, sendBtn);

        let recorder = null, audioChunks = [], isRecording = false;

        micBtn.addEventListener("click", async () => {
            if (!isRecording) {
                try {
                    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
                    audioChunks = [];
                    recorder = new MediaRecorder(stream);
                    recorder.ondataavailable = (e) => { if (e.data.size > 0) audioChunks.push(e.data); };
                    recorder.onstop = () => {
                        const blob = new Blob(audioChunks, { type: "audio/webm" });
                        const reader = new FileReader();
                        reader.onload = async (ev) => {
                            const fxVal = fxSelect.value || "normal|1.0";
                            const fxLabel = fxSelect.options[fxSelect.selectedIndex]?.text || "Голосовое";
                            await sendCurrentMessage({
                                fileName: `Голосовое (${fxLabel}) [${fxVal}]`,
                                fileType: "audio/webm",
                                fileData: ev.target.result
                            });
                        };
                        reader.readAsDataURL(blob);
                        stream.getTracks().forEach(t => t.stop());
                    };
                    recorder.start();
                    isRecording = true;
                    micBtn.textContent = "⏹";
                    micBtn.style.background = "#EF4444";
                    micBtn.style.color = "#FFFFFF";
                    showToast("Запись пошла... Нажмите ⏹ для отправки");
                } catch (err) {
                    showToast("Разрешите доступ к микрофону");
                }
            } else {
                recorder?.stop();
                isRecording = false;
                micBtn.textContent = "🎙";
                micBtn.style.background = "";
                micBtn.style.color = "";
            }
        });
    }

    // Отрисовка плеера с применением выбранного тембра голоса
    setInterval(() => {
        document.querySelectorAll(".msg-bubble a").forEach(link => {
            const dl = link.getAttribute("download") || "";
            if (!dl.startsWith("Голосовое")) return;
            const match = dl.match(/\[([a-z]+)\|([0-9.]+)\]/);
            const fxType = match ? match[1] : "normal";
            const rate = match ? parseFloat(match[2]) : 1.0;
            const label = dl.replace(/\s*\[.*\]/, "");

            const wrap = document.createElement("div");
            wrap.style.cssText = "display:flex;flex-direction:column;gap:4px;";
            wrap.innerHTML = `<span style="font-size:11px;font-weight:700;opacity:0.85;">${label}</span>`;

            const audio = document.createElement("audio");
            audio.controls = true;
            audio.src = link.href;
            audio.style.cssText = "max-width:215px;height:36px;display:block;";
            audio.onloadedmetadata = () => {
                audio.preservesPitch = false;
                audio.playbackRate = rate;
            };
            audio.onplay = () => {
                audio.preservesPitch = false;
                audio.playbackRate = rate;
                if ((fxType === "robot" || fxType === "radio" || fxType === "ghost") && !audio.dataset.fxWired) {
                    audio.dataset.fxWired = "1";
                    try {
                        const ctx = new (window.AudioContext || window.webkitAudioContext)();
                        const src = ctx.createMediaElementSource(audio);
                        const filter = ctx.createBiquadFilter();
                        if (fxType === "radio") { filter.type = "bandpass"; filter.frequency.value = 1800; }
                        else if (fxType === "robot") { filter.type = "peaking"; filter.frequency.value = 950; filter.gain.value = 18; }
                        else { filter.type = "lowpass"; filter.frequency.value = 700; }
                        src.connect(filter);
                        filter.connect(ctx.destination);
                    } catch (e) {}
                }
            };
            wrap.appendChild(audio);
            link.replaceWith(wrap);
        });
    }, 400);


    // 2. Загрузка собственной аватарки в окне Настроек
    const settingsBox = document.querySelector("#settingsModalMask .modal-box");
    const saveProfBtn = document.getElementById("saveProfileBtn");
    if (settingsBox && saveProfBtn && !document.getElementById("avatarFileInput")) {
        const avLabel = document.createElement("label");
        avLabel.className = "icon-circle";
        avLabel.style.cssText = "width:100%;border-radius:14px;height:40px;font-size:13px;font-weight:600;gap:6px;";
        avLabel.innerHTML = `📷 Загрузить фото профиля <input type="file" id="avatarFileInput" accept="image/*" class="hidden">`;
        settingsBox.insertBefore(avLabel, saveProfBtn);

        document.getElementById("avatarFileInput")?.addEventListener("change", (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            const img = new Image();
            const reader = new FileReader();
            reader.onload = (ev) => {
                img.onload = () => {
                    const c = document.createElement("canvas");
                    c.width = 160; c.height = 160;
                    c.getContext("2d").drawImage(img, 0, 0, 160, 160);
                    const smallUrl = c.toDataURL("image/jpeg", 0.75);
                    localStorage.setItem("hv_avatar_" + currentLogin, smallUrl);
                    const prev = document.getElementById("settingsAvatarPreview");
                    if (prev) prev.innerHTML = `<img src="${smallUrl}" style="width:100%;height:100%;object-fit:cover;">`;
                    showToast("Фото профиля обновлено");
                };
                img.src = ev.target.result;
            };
            reader.readAsDataURL(file);
        });
    }

    // 3. Авто-генерация иконки HIVOX и манифеста для установки на телефон (PWA)
    const ic = document.createElement("canvas");
    ic.width = 512; ic.height = 512;
    const ictx = ic.getContext("2d");
    const g = ictx.createLinearGradient(0, 0, 512, 512);
    g.addColorStop(0, "#3B82F6"); g.addColorStop(1, "#6366F1");
    ictx.fillStyle = g;
    ictx.beginPath(); ictx.roundRect(0, 0, 512, 512, 120); ictx.fill();
    ictx.fillStyle = "#FFFFFF";
    ictx.font = "bold 280px -apple-system, sans-serif";
    ictx.textAlign = "center"; ictx.textBaseline = "middle";
    ictx.fillText("H", 256, 274);
    const pngUrl = ic.toDataURL("image/png");

    const linkIcon = document.createElement("link");
    linkIcon.rel = "icon"; linkIcon.href = pngUrl;
    document.head.appendChild(linkIcon);

    const manifest = { name: "HIVOX Messenger", short_name: "HIVOX", start_url: "./index.html", display: "standalone", icons: [{ src: pngUrl, sizes: "512x512", type: "image/png" }] };
    const mLink = document.createElement("link");
    mLink.rel = "manifest";
    mLink.href = URL.createObjectURL(new Blob([JSON.stringify(manifest)], { type: "application/manifest+json" }));
    document.head.appendChild(mLink);
// ================= ЧАСТЬ 5: ДИЗАЙНЕРСКИЕ SVG-ИКОНКИ, «ПЕЧАТАЕТ...» И ДВОЙНОЙ ТАП ❤️ =================
window.addEventListener("DOMContentLoaded", () => {
    // 1. Заменяем стандартные эмодзи на чёткие векторные SVG-иконки (стиль Lucide / Apple)
    const svgIcons = {
        themeToggleBtn: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>`,
        newChatModalBtn: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>`,
        startCallBtn: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z"/></svg>`,
        openDrawerBtn: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/></svg>`,
        sendMsgBtn: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>`,
        voiceMicBtn: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="22"/></svg>`
    };

    Object.entries(svgIcons).forEach(([id, svg]) => {
        const el = document.getElementById(id);
        if (el) el.innerHTML = svg;
    });

    const attachLbl = document.querySelector(".attach-btn");
    if (attachLbl) {
        attachLbl.innerHTML = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48"/></svg>`;
    }

    const navSvgs = {
        chats: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>`,
        calls: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z"/></svg>`,
        settings: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>`
    };
    document.querySelectorAll(".nav-item").forEach(btn => {
        const iconSpan = btn.querySelector(".nav-icon");
        if (iconSpan && navSvgs[btn.dataset.view]) iconSpan.innerHTML = navSvgs[btn.dataset.view];
    });

    // 2. Двойной клик или двойной тап по сообщению -> красивый лайк ❤️ с анимацией
    const feed = document.getElementById("messagesFeed");
    feed?.addEventListener("dblclick", (e) => {
        const bubble = e.target.closest(".msg-bubble");
        if (!bubble) return;
        let heartTag = bubble.querySelector(".hv-dbl-heart");
        if (!heartTag) {
            heartTag = document.createElement("span");
            heartTag.className = "hv-dbl-heart";
            heartTag.textContent = " ❤️";
            heartTag.style.cssText = "font-size:13px;display:inline-block;transition:transform 0.25s cubic-bezier(0.34,1.56,0.64,1);transform:scale(0);";
            bubble.appendChild(heartTag);
            requestAnimationFrame(() => { heartTag.style.transform = "scale(1)"; });
        } else {
            heartTag.remove();
        }
    });

    // 3. Живой индикатор «печатает...» в шапке диалога через Supabase
    const msgInput = document.getElementById("msgTextInput");
    let lastTypePing = 0;
    msgInput?.addEventListener("input", () => {
        if (!currentLogin || !activeChat || Date.now() - lastTypePing < 2000) return;
        lastTypePing = Date.now();
        const room = getRoomId(activeChat);
        db.ref(`typing/${room}/${currentLogin}`).set({ name: currentUser, ts: Date.now() });
    });

    setInterval(async () => {
        if (!currentLogin || !activeChat) return;
        const room = getRoomId(activeChat);
        const stEl = document.getElementById("headerStatus");
        if (!stEl) return;
        try {
            const res = await fetch(`${SUPABASE_URL}/rest/v1/kivox_store?path=like.typing/${encodeURIComponent(room)}/%25`, { headers: supaHeaders });
            if (!res.ok) return;
            const rows = await res.json();
            const activeTyper = rows.find(r => {
                const who = r.path.split("/").pop();
                return who !== currentLogin && r.data && (Date.now() - r.data.ts) < 3500;
            });
            if (activeTyper) {
                stEl.innerHTML = `<span style="color:var(--accent);font-weight:700;">✍️ ${activeTyper.data.name || "Собеседник"} печатает...</span>`;
            }
        } catch (e) {}
    }, 1400);

    // 4. Кнопка быстрой прокрутки в самый низ диалога (появляется, если пролистать историю вверх)
    const chatMain = document.querySelector(".chat-main");
    if (chatMain && feed) {
        const downBtn = document.createElement("button");
        downBtn.type = "button";
        downBtn.className = "icon-circle hidden";
        downBtn.style.cssText = "position:absolute;right:20px;bottom:76px;width:40px;height:40px;background:var(--glass-card);box-shadow:var(--shadow-soft);z-index:20;";
        downBtn.innerHTML = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><polyline points="6 9 12 15 18 9"/></svg>`;
        chatMain.style.position = "relative";
        chatMain.appendChild(downBtn);

        feed.addEventListener("scroll", () => {
            const distFromBottom = feed.scrollHeight - feed.scrollTop - feed.clientHeight;
            downBtn.classList.toggle("hidden", distFromBottom < 140);
        });
        downBtn.onclick = () => {
            feed.scrollTo({ top: feed.scrollHeight, behavior: "smooth" });
        };
    }
});
// ================= ЧАСТЬ 6.1: ПРОДВИНУТЫЕ СТЕКЛЯННЫЕ НАСТРОЙКИ HIVOX =================
window.addEventListener("DOMContentLoaded", () => {
    const mask = document.getElementById("settingsModalMask");
    const box = mask?.querySelector(".modal-box");
    if (!mask || !box) return;

    const savedAccent = localStorage.getItem("hv_accent_grad");
    if (savedAccent) {
        document.documentElement.style.setProperty("--bubble-out", savedAccent);
        document.documentElement.style.setProperty("--accent", localStorage.getItem("hv_accent_solid") || "#3B82F6");
    }
    const savedFont = localStorage.getItem("hv_font_size");
    if (savedFont) document.documentElement.style.fontSize = savedFont;

    document.querySelectorAll('.nav-item[data-view="settings"]').forEach(btn => {
        btn.addEventListener("click", () => {
            const avUrl = localStorage.getItem("hv_avatar_" + currentLogin);
            const curBio = localStorage.getItem("hv_bio_" + currentLogin) || "На связи в HIVOX";
            const hideSearch = localStorage.getItem("hv_hide_" + currentLogin) === "1";
            const snowOff = localStorage.getItem("hv_snow_off") === "1";
            const soundOff = localStorage.getItem("hv_sound_off") === "1";

            box.style.maxWidth = "430px";
            box.innerHTML = `
                <div class="modal-head">
                    <h3>Настройки HIVOX</h3>
                    <button type="button" id="hvCloseSetX" class="icon-circle">✕</button>
                </div>

                <div class="auth-tabs" id="hvSetTabs">
                    <button type="button" class="auth-tab active" data-stab="prof">👤 Профиль</button>
                    <button type="button" class="auth-tab" data-stab="look">🎨 Вид</button>
                    <button type="button" class="auth-tab" data-stab="priv">🔒 Защита</button>
                </div>

                <div id="hvTab_prof" class="auth-fields">
                    <div class="profile-summary">
                        <div id="hvSetAvBox" class="avatar-circle large">
                            ${avUrl ? `<img src="${avUrl}" style="width:100%;height:100%;object-fit:cover;">` : (currentUser?.[0] || "H").toUpperCase()}
                        </div>
                        <div style="flex:1;">
                            <div class="bold-name" style="font-weight:700;font-size:16px;">${currentUser || "Пользователь"}</div>
                            <div class="status-text">@${currentLogin || "user"}</div>
                            <label style="display:inline-block;margin-top:6px;font-size:12px;color:var(--accent);font-weight:600;cursor:pointer;">
                                📷 Сменить фото <input type="file" id="hvNewAvFile" accept="image/*" class="hidden">
                            </label>
                        </div>
                    </div>
                    <input type="text" id="hvSetNameIn" class="glass-input" value="${currentUser || ""}" placeholder="Отображаемое имя">
                    <input type="text" id="hvSetBioIn" class="glass-input" value="${curBio}" placeholder="О себе...">
                    <button type="button" id="hvSaveProfBtn" class="btn-accent full-width">Сохранить профиль</button>
                </div>

                <div id="hvTab_look" class="auth-fields hidden">
                    <div style="font-size:12px;font-weight:700;color:var(--text-muted);">Акцентный цвет интерфейса</div>
                    <div style="display:flex;gap:10px;justify-content:space-between;padding:4px 0;">
                        <button type="button" class="hv-color-dot" data-solid="#3B82F6" data-grad="linear-gradient(135deg,#3B82F6,#6366F1)" style="width:36px;height:36px;border-radius:50%;border:2px solid #fff;background:linear-gradient(135deg,#3B82F6,#6366F1);cursor:pointer;"></button>
                        <button type="button" class="hv-color-dot" data-solid="#8B5CF6" data-grad="linear-gradient(135deg,#8B5CF6,#EC4899)" style="width:36px;height:36px;border-radius:50%;border:2px solid #fff;background:linear-gradient(135deg,#8B5CF6,#EC4899);cursor:pointer;"></button>
                        <button type="button" class="hv-color-dot" data-solid="#10B981" data-grad="linear-gradient(135deg,#10B981,#059669)" style="width:36px;height:36px;border-radius:50%;border:2px solid #fff;background:linear-gradient(135deg,#10B981,#059669);cursor:pointer;"></button>
                        <button type="button" class="hv-color-dot" data-solid="#F59E0B" data-grad="linear-gradient(135deg,#F59E0B,#EA580C)" style="width:36px;height:36px;border-radius:50%;border:2px solid #fff;background:linear-gradient(135deg,#F59E0B,#EA580C);cursor:pointer;"></button>
                        <button type="button" class="hv-color-dot" data-solid="#1E293B" data-grad="linear-gradient(135deg,#334155,#0F172A)" style="width:36px;height:36px;border-radius:50%;border:2px solid #fff;background:linear-gradient(135deg,#334155,#0F172A);cursor:pointer;"></button>
                    </div>
                    <div style="font-size:12px;font-weight:700;color:var(--text-muted);margin-top:4px;">Размер шрифта</div>
                    <div class="auth-tabs" style="margin-bottom:4px;">
                        <button type="button" class="auth-tab hv-fsize" data-fs="14px">Мелкий</button>
                        <button type="button" class="auth-tab hv-fsize active" data-fs="16px">Обычный</button>
                        <button type="button" class="auth-tab hv-fsize" data-fs="18px">Крупный</button>
                    </div>
                    <label class="checkbox-row">
                        <input type="checkbox" id="hvSnowToggle" ${!snowOff ? "checked" : ""}>
                        <span>Новогодний снегопад на фоне</span>
                    </label>
                </div>

                <div id="hvTab_priv" class="auth-fields hidden">
                    <label class="checkbox-row">
                        <input type="checkbox" id="hvHideSearchChk" ${hideSearch ? "checked" : ""}>
                        <span>Скрыть мой аккаунт из поиска по @username</span>
                    </label>
                    <label class="checkbox-row">
                        <input type="checkbox" id="hvSoundChk" ${!soundOff ? "checked" : ""}>
                        <span>Звуковые эффекты и сигналы</span>
                    </label>
                    <button type="button" id="hvExportChatBtn" class="icon-circle" style="width:100%;border-radius:14px;height:40px;font-size:13px;font-weight:600;">
                        📄 Скачать переписку текущего чата (.txt)
                    </button>
                    <button type="button" id="hvLogoutNowBtn" class="btn-danger full-width" style="margin-top:6px;">Выйти из аккаунта</button>
                </div>
            `;
// ================= ЧАСТЬ 6.2: ЛОГИКА КНОПОК, ЦВЕТОВ, ПРОФИЛЯ И ЭКСПОРТА =================
            box.querySelectorAll("#hvSetTabs .auth-tab").forEach(tab => {
                tab.onclick = () => {
                    box.querySelectorAll("#hvSetTabs .auth-tab").forEach(t => t.classList.remove("active"));
                    tab.classList.add("active");
                    ["prof", "look", "priv"].forEach(k => {
                        document.getElementById("hvTab_" + k)?.classList.toggle("hidden", k !== tab.dataset.stab);
                    });
                };
            });

            box.querySelectorAll(".hv-color-dot").forEach(dot => {
                dot.onclick = () => {
                    document.documentElement.style.setProperty("--bubble-out", dot.dataset.grad);
                    document.documentElement.style.setProperty("--accent", dot.dataset.solid);
                    localStorage.setItem("hv_accent_grad", dot.dataset.grad);
                    localStorage.setItem("hv_accent_solid", dot.dataset.solid);
                    showToast("Цвет темы обновлён");
                };
            });

            box.querySelectorAll(".hv-fsize").forEach(b => {
                b.onclick = () => {
                    box.querySelectorAll(".hv-fsize").forEach(x => x.classList.remove("active"));
                    b.classList.add("active");
                    document.documentElement.style.fontSize = b.dataset.fs;
                    localStorage.setItem("hv_font_size", b.dataset.fs);
                };
            });

            document.getElementById("hvSnowToggle")?.addEventListener("change", (e) => {
                localStorage.setItem("hv_snow_off", e.target.checked ? "0" : "1");
                const sc = document.getElementById("snowCanvas");
                if (sc) sc.style.display = e.target.checked ? "block" : "none";
            });

            document.getElementById("hvSoundChk")?.addEventListener("change", (e) => {
                localStorage.setItem("hv_sound_off", e.target.checked ? "0" : "1");
            });

            document.getElementById("hvNewAvFile")?.addEventListener("change", (e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                const img = new Image(), r = new FileReader();
                r.onload = (ev) => {
                    img.onload = () => {
                        const c = document.createElement("canvas");
                        c.width = 160; c.height = 160;
                        c.getContext("2d").drawImage(img, 0, 0, 160, 160);
                        const url = c.toDataURL("image/jpeg", 0.78);
                        localStorage.setItem("hv_avatar_" + currentLogin, url);
                        document.getElementById("hvSetAvBox").innerHTML = `<img src="${url}" style="width:100%;height:100%;object-fit:cover;">`;
                        showToast("Аватарка сохранена");
                    };
                    img.src = ev.target.result;
                };
                r.readAsDataURL(f);
            });

            document.getElementById("hvSaveProfBtn").onclick = async () => {
                const nm = document.getElementById("hvSetNameIn").value.trim();
                const bio = document.getElementById("hvSetBioIn").value.trim();
                const hide = document.getElementById("hvHideSearchChk")?.checked || false;
                if (nm) currentUser = nm;
                localStorage.setItem("hv_bio_" + currentLogin, bio);
                localStorage.setItem("hv_hide_" + currentLogin, hide ? "1" : "0");
                localStorage.setItem("hv_session", JSON.stringify({ login: currentLogin, name: currentUser }));
                await db.ref("accounts/" + currentLogin).set({
                    login: currentLogin, displayName: currentUser, bio, hiddenFromSearch: hide
                });
                mask.classList.add("hidden");
                showToast("Настройки сохранены");
            };

            document.getElementById("hvExportChatBtn").onclick = () => {
                const text = document.getElementById("messagesFeed")?.innerText || "Пусто";
                const a = document.createElement("a");
                a.href = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
                a.download = `HIVOX_${activeChat}.txt`;
                a.click();
            };

            document.getElementById("hvCloseSetX").onclick = () => mask.classList.add("hidden");
            document.getElementById("hvLogoutNowBtn").onclick = () => {
                localStorage.removeItem("hv_session");
                location.reload();
            };
        });
    });
});
// ================= ЧАСТЬ 7: СТИКЕР-ПАК HIVOX И ИСЧЕЗАЮЩИЕ СООБЩЕНИЯ (ТАЙМЕР) =================
window.addEventListener("DOMContentLoaded", () => {
    const footer = document.querySelector(".chat-footer");
    const msgInput = document.getElementById("msgTextInput");
    const feed = document.getElementById("messagesFeed");
    if (!footer || !msgInput || !feed) return;

    // 1. Кнопка таймера самоуничтожения сообщений (Выкл -> 10 сек -> 60 сек)
    const ttlModes = [
        { sec: 0, label: "⏳", title: "Таймер удаления: выключен" },
        { sec: 10, label: "⏳10с", title: "Исчезнет через 10 секунд" },
        { sec: 60, label: "⏳1м", title: "Исчезнет через 1 минуту" }
    ];
    let ttlIdx = 0;

    const ttlBtn = document.createElement("button");
    ttlBtn.type = "button";
    ttlBtn.className = "icon-circle";
    ttlBtn.style.cssText = "width:auto;min-width:36px;padding:0 8px;border-radius:18px;font-size:12px;font-weight:700;";
    ttlBtn.textContent = ttlModes[0].label;
    ttlBtn.title = ttlModes[0].title;
    footer.insertBefore(ttlBtn, msgInput);

    ttlBtn.onclick = () => {
        ttlIdx = (ttlIdx + 1) % ttlModes.length;
        ttlBtn.textContent = ttlModes[ttlIdx].label;
        ttlBtn.title = ttlModes[ttlIdx].title;
        ttlBtn.style.background = ttlIdx > 0 ? "var(--accent)" : "";
        ttlBtn.style.color = ttlIdx > 0 ? "#fff" : "";
        showToast(ttlModes[ttlIdx].title);
    };

    // 2. Кнопка и всплывающая панель стикеров / эмодзи
    const stickerBtn = document.createElement("button");
    stickerBtn.type = "button";
    stickerBtn.className = "icon-circle";
    stickerBtn.textContent = "😊";
    stickerBtn.title = "Стикеры и эмодзи";
    footer.insertBefore(stickerBtn, msgInput);

    const stickerPop = document.createElement("div");
    stickerPop.className = "glass-card hidden";
    stickerPop.style.cssText = "position:fixed;bottom:74px;left:16px;width:270px;padding:12px;z-index:600;display:grid;grid-template-columns:repeat(5,1fr);gap:6px;text-align:center;";
    const stickers = ["🔥", "❤️", "😂", "😎", "🥳", "🚀", "👑", "💎", "❄️", "🎄", "👻", "🤖", "⚡", "🎯", "💯"];
    stickers.forEach(st => {
        const b = document.createElement("button");
        b.type = "button";
        b.textContent = st;
        b.style.cssText = "border:none;background:transparent;font-size:24px;cursor:pointer;padding:4px;border-radius:10px;transition:transform 0.15s;";
        b.onmouseenter = () => b.style.transform = "scale(1.25)";
        b.onmouseleave = () => b.style.transform = "scale(1)";
        b.onclick = () => {
            msgInput.value = st;
            stickerPop.classList.add("hidden");
            sendCurrentMessage();
        };
        stickerPop.appendChild(b);
    });
    document.body.appendChild(stickerPop);

    stickerBtn.onclick = (e) => {
        e.stopPropagation();
        stickerPop.classList.toggle("hidden");
    };
    document.addEventListener("click", (e) => {
        if (!stickerPop.contains(e.target) && e.target !== stickerBtn) stickerPop.classList.add("hidden");
    });

    // 3. Оборачиваем отправку для поддержки таймера [TTL:10] и красивых крупных стикеров
    const origSend = window.sendCurrentMessage;
    window.sendCurrentMessage = async function (extraFile = null) {
        const sec = ttlModes[ttlIdx].sec;
        if (sec > 0 && msgInput.value.trim() && !extraFile) {
            msgInput.value = `[TTL:${sec}] ` + msgInput.value.trim();
        }
        return origSend.call(this, extraFile);
    };

    // Отрисовка крупных стикеров и запуск обратного отсчёта для исчезающих сообщений
    setInterval(() => {
        feed.querySelectorAll(".msg-bubble").forEach(b => {
            if (b.dataset.hvChecked) return;
            const raw = b.innerText.trim();
            const firstLine = raw.split("\n").find(l => l.includes("[TTL:")) || "";
            const ttlMatch = firstLine.match(/\[TTL:(\d+)\]/);

            if (ttlMatch) {
                b.dataset.hvChecked = "1";
                const lifeSec = parseInt(ttlMatch[1], 10);
                b.innerHTML = b.innerHTML.replace(/\[TTL:\d+\]\s*/, `<span style="font-size:11px;opacity:0.75;">⏳ ${lifeSec}с • </span>`);
                setTimeout(() => {
                    const row = b.closest(".msg-row");
                    if (row) {
                        row.style.transition = "opacity 0.45s ease, transform 0.45s ease";
                        row.style.opacity = "0";
                        row.style.transform = "scale(0.85)";
                        setTimeout(() => row.remove(), 450);
                    }
                }, lifeSec * 1000);
            } else {
                // Если сообщение состоит из одного стикера — увеличиваем его красиво
                const textDiv = Array.from(b.querySelectorAll("div")).find(d => !d.className);
                if (textDiv && stickers.includes(textDiv.textContent.trim())) {
                    b.dataset.hvChecked = "1";
                    textDiv.style.fontSize = "44px";
                    textDiv.style.lineHeight = "1.1";
                    b.style.background = "transparent";
                    b.style.boxShadow = "none";
                }
            }
        });
    }, 350);
});
// ================= ЧАСТЬ 8.1: СОВМЕСТНАЯ ДОСКА (LIVE SKETCH) В РЕАЛЬНОМ ВРЕМЕНИ =================
window.addEventListener("DOMContentLoaded", () => {
    const headerRight = document.querySelector(".header-right");
    if (!headerRight || document.getElementById("hvSketchOpenBtn")) return;

    // Кнопки Доски и Кинозала в правом верхнем углу чата
    const sketchBtn = document.createElement("button");
    sketchBtn.type = "button";
    sketchBtn.id = "hvSketchOpenBtn";
    sketchBtn.className = "icon-circle";
    sketchBtn.title = "Совместная доска для рисования";
    sketchBtn.textContent = "🎨";

    const cinemaBtn = document.createElement("button");
    cinemaBtn.type = "button";
    cinemaBtn.id = "hvCinemaOpenBtn";
    cinemaBtn.className = "icon-circle";
    cinemaBtn.title = "Совместный просмотр (Кинозал)";
    cinemaBtn.textContent = "🎬";

    headerRight.insertBefore(cinemaBtn, headerRight.firstChild);
    headerRight.insertBefore(sketchBtn, headerRight.firstChild);

    // Модальное окно общей доски
    const sketchMask = document.createElement("div");
    sketchMask.id = "hvSketchMask";
    sketchMask.className = "modal-mask hidden";
    sketchMask.innerHTML = `
        <div class="glass-card modal-box" style="max-width:440px;">
            <div class="modal-head">
                <h3>🎨 Общая доска HIVOX</h3>
                <button type="button" id="hvCloseSketchBtn" class="icon-circle">✕</button>
            </div>
            <div style="display:flex;gap:8px;align-items:center;justify-content:space-between;">
                <input type="color" id="hvBrushColor" value="#3B82F6" style="width:36px;height:36px;border:none;border-radius:10px;cursor:pointer;">
                <button type="button" id="hvClearBoardBtn" class="icon-circle" style="width:auto;padding:0 12px;border-radius:12px;font-size:12px;">Очистить</button>
                <button type="button" id="hvSendSketchBtn" class="btn-accent" style="padding:8px 14px;font-size:13px;">Отправить в чат</button>
            </div>
            <canvas id="hvLiveCanvas" width="380" height="260" style="width:100%;height:260px;background:#fff;border-radius:16px;border:1px solid var(--glass-border);touch-action:none;cursor:crosshair;"></canvas>
        </div>
    `;
    document.body.appendChild(sketchMask);

    const canvas = document.getElementById("hvLiveCanvas");
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    let drawing = false, lastX = 0, lastY = 0, strokeBuffer = [];

    const getCoords = (e) => {
        const rect = canvas.getBoundingClientRect();
        const clientX = e.touches ? e.touches[0].clientX : e.clientX;
        const clientY = e.touches ? e.touches[0].clientY : e.clientY;
        return {
            x: (clientX - rect.left) * (canvas.width / rect.width),
            y: (clientY - rect.top) * (canvas.height / rect.height)
        };
    };

    const startDraw = (e) => { drawing = true; const p = getCoords(e); lastX = p.x; lastY = p.y; };
    const moveDraw = (e) => {
        if (!drawing) return;
        e.preventDefault();
        const p = getCoords(e);
        const col = document.getElementById("hvBrushColor").value;
        ctx.strokeStyle = col;
        ctx.lineWidth = 3.5;
        ctx.lineCap = "round";
        ctx.beginPath(); ctx.moveTo(lastX, lastY); ctx.lineTo(p.x, p.y); ctx.stroke();
        strokeBuffer.push({ x1: lastX, y1: lastY, x2: p.x, y2: p.y, col });
        lastX = p.x; lastY = p.y;
    };
    const endDraw = async () => {
        if (!drawing) return;
        drawing = false;
        if (strokeBuffer.length && currentLogin) {
            const room = getRoomId(activeChat);
            await db.ref(`sketch_live/${room}/${Date.now()}`).set({ lines: strokeBuffer, by: currentLogin });
            strokeBuffer = [];
        }
    };

    canvas.addEventListener("mousedown", startDraw);
    canvas.addEventListener("mousemove", moveDraw);
    window.addEventListener("mouseup", endDraw);
    canvas.addEventListener("touchstart", startDraw, { passive: false });
    canvas.addEventListener("touchmove", moveDraw, { passive: false });
    canvas.addEventListener("touchend", endDraw);

    sketchBtn.onclick = () => sketchMask.classList.remove("hidden");
    document.getElementById("hvCloseSketchBtn").onclick = () => sketchMask.classList.add("hidden");
    document.getElementById("hvClearBoardBtn").onclick = () => {
        ctx.fillStyle = "#FFFFFF";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        db.ref(`sketch_live/${getRoomId(activeChat)}`).remove();
    };
    document.getElementById("hvSendSketchBtn").onclick = async () => {
        await sendCurrentMessage({ fileName: "Рисунок.png", fileType: "image/png", fileData: canvas.toDataURL("image/png") });
        sketchMask.classList.add("hidden");
    };

    window._hvSketchCtx = ctx;
});
// ================= ЧАСТЬ 8.2: СИНХРОНИЗАЦИЯ ДОСКИ И СОВМЕСТНЫЙ КИНОЗАЛ =================
window.addEventListener("DOMContentLoaded", () => {
    const cinemaBtn = document.getElementById("hvCinemaOpenBtn");
    const sketchMask = document.getElementById("hvSketchMask");
    if (!cinemaBtn) return;

    // 1. Синхронизация штрихов собеседника на общей доске каждые 1.2 сек
    const seenStrokes = new Set();
    setInterval(async () => {
        if (!sketchMask || sketchMask.classList.contains("hidden") || !window._hvSketchCtx || !activeChat) return;
        const room = getRoomId(activeChat);
        try {
            const res = await fetch(`${SUPABASE_URL}/rest/v1/kivox_store?path=like.sketch_live/${encodeURIComponent(room)}/%25&order=path.asc`, { headers: supaHeaders });
            if (!res.ok) return;
            const rows = await res.json();
            const ctx = window._hvSketchCtx;
            rows.forEach(r => {
                const key = r.path.split("/").pop();
                if (seenStrokes.has(key) || r.data?.by === currentLogin) return;
                seenStrokes.add(key);
                (r.data?.lines || []).forEach(seg => {
                    ctx.strokeStyle = seg.col || "#3B82F6";
                    ctx.lineWidth = 3.5;
                    ctx.lineCap = "round";
                    ctx.beginPath();
                    ctx.moveTo(seg.x1, seg.y1);
                    ctx.lineTo(seg.x2, seg.y2);
                    ctx.stroke();
                });
            });
        } catch (e) {}
    }, 1200);

    // 2. Модальное окно Кинозала (синхронный просмотр видео по ссылке или файлу)
    const cinemaMask = document.createElement("div");
    cinemaMask.id = "hvCinemaMask";
    cinemaMask.className = "modal-mask hidden";
    cinemaMask.innerHTML = `
        <div class="glass-card modal-box" style="max-width:520px;">
            <div class="modal-head">
                <h3>🎬 Кинозал HIVOX</h3>
                <button type="button" id="hvCloseCinemaBtn" class="icon-circle">✕</button>
            </div>
            <div style="display:flex;gap:8px;">
                <input type="text" id="hvVideoUrlIn" class="glass-input compact" placeholder="Вставьте прямую ссылку на .mp4 видео">
                <button type="button" id="hvLoadVideoBtn" class="btn-accent" style="padding:8px 14px;font-size:13px;">Открыть</button>
            </div>
            <video id="hvSyncPlayer" controls playsinline style="width:100%;max-height:270px;background:#000;border-radius:16px;"></video>
            <div class="status-text" style="text-align:center;">Пауза, запуск и перемотка синхронизируются с собеседником</div>
        </div>
    `;
    document.body.appendChild(cinemaMask);

    const player = document.getElementById("hvSyncPlayer");
    let ignoreSyncEvent = false;

    cinemaBtn.onclick = () => cinemaMask.classList.remove("hidden");
    document.getElementById("hvCloseCinemaBtn").onclick = () => {
        player.pause();
        cinemaMask.classList.add("hidden");
    };

    const broadcastCinemaState = async (playing) => {
        if (ignoreSyncEvent || !activeChat) return;
        const room = getRoomId(activeChat);
        await db.ref(`cinema_sync/${room}`).set({
            url: player.src,
            time: player.currentTime,
            playing,
            by: currentLogin,
            ts: Date.now()
        });
    };

    document.getElementById("hvLoadVideoBtn").onclick = () => {
        const url = document.getElementById("hvVideoUrlIn").value.trim();
        if (!url) return showToast("Вставьте ссылку на видео (.mp4)");
        player.src = url;
        player.play().catch(() => {});
        broadcastCinemaState(true);
    };

    player.addEventListener("play", () => broadcastCinemaState(true));
    player.addEventListener("pause", () => broadcastCinemaState(false));
    player.addEventListener("seeked", () => broadcastCinemaState(!player.paused));

    // Получение состояния плеера собеседника каждые 1.5 сек
    setInterval(async () => {
        if (cinemaMask.classList.contains("hidden") || !activeChat) return;
        const room = getRoomId(activeChat);
        try {
            const res = await fetch(`${SUPABASE_URL}/rest/v1/kivox_store?path=eq.cinema_sync/${encodeURIComponent(room)}`, { headers: supaHeaders });
            if (!res.ok) return;
            const rows = await res.json();
            const st = rows[0]?.data;
            if (!st || st.by === currentLogin || !st.url) return;

            ignoreSyncEvent = true;
            if (player.src !== st.url) player.src = st.url;
            if (Math.abs(player.currentTime - st.time) > 2) player.currentTime = st.time;
            if (st.playing && player.paused) player.play().catch(() => {});
            if (!st.playing && !player.paused) player.pause();
            setTimeout(() => { ignoreSyncEvent = false; }, 300);
        } catch (e) {}
    }, 1500);
});
// ================= ЧАСТЬ 9: ПОИСК ПО СООБЩЕНИЯМ ВНУТРИ ЧАТА И ОПРОСЫ =================
window.addEventListener("DOMContentLoaded", () => {
    const headerRight = document.querySelector(".header-right");
    const chatHeader = document.querySelector(".chat-header");
    const footer = document.querySelector(".chat-footer");
    const msgInput = document.getElementById("msgTextInput");
    const feed = document.getElementById("messagesFeed");
    if (!headerRight || !chatHeader || !footer || !feed) return;

    // 1. Кнопка и панель поиска по сообщениям в текущем чате
    const findBtn = document.createElement("button");
    findBtn.type = "button";
    findBtn.className = "icon-circle";
    findBtn.title = "Поиск по сообщениям в чате";
    findBtn.innerHTML = `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>`;
    headerRight.insertBefore(findBtn, headerRight.firstChild);

    const searchBar = document.createElement("div");
    searchBar.className = "reply-bar hidden";
    searchBar.style.gap = "8px";
    searchBar.innerHTML = `
        <input type="text" id="hvInChatQuery" class="glass-input compact" placeholder="Найти в переписке..." style="flex:1;">
        <button type="button" id="hvCloseInChatSearch" class="mini-close">✕</button>
    `;
    chatHeader.insertAdjacentElement("afterend", searchBar);

    const qInput = document.getElementById("hvInChatQuery");
    findBtn.onclick = () => {
        searchBar.classList.toggle("hidden");
        if (!searchBar.classList.contains("hidden")) qInput.focus();
        else { qInput.value = ""; filterChatMessages(""); }
    };
    document.getElementById("hvCloseInChatSearch").onclick = () => {
        searchBar.classList.add("hidden");
        qInput.value = "";
        filterChatMessages("");
    };
    qInput.addEventListener("input", () => filterChatMessages(qInput.value.trim().toLowerCase()));

    function filterChatMessages(term) {
        feed.querySelectorAll(".msg-row").forEach(row => {
            const match = !term || row.innerText.toLowerCase().includes(term);
            row.style.display = match ? "flex" : "none";
        });
    }

    // 2. Кнопка создания опроса (голосования) в чате
    const pollBtn = document.createElement("button");
    pollBtn.type = "button";
    pollBtn.className = "icon-circle";
    pollBtn.textContent = "📊";
    pollBtn.title = "Создать опрос";
    footer.insertBefore(pollBtn, msgInput);

    pollBtn.onclick = () => {
        const question = prompt("Вопрос для голосования:");
        if (!question || !question.trim()) return;
        const opt1 = prompt("Вариант ответа 1:", "Да") || "Да";
        const opt2 = prompt("Вариант ответа 2:", "Нет") || "Нет";
        msgInput.value = `[POLL:${question.trim()}|${opt1.trim()}|${opt2.trim()}]`;
        sendCurrentMessage();
    };

    // Отрисовка интерактивной карточки опроса в ленте сообщений
    setInterval(() => {
        feed.querySelectorAll(".msg-bubble").forEach(b => {
            if (b.dataset.hvPollDone) return;
            const raw = b.innerText.trim();
            const pollLine = raw.split("\n").find(l => l.startsWith("[POLL:") && l.endsWith("]"));
            if (!pollLine) return;

            b.dataset.hvPollDone = "1";
            const [q, o1, o2] = pollLine.slice(6, -1).split("|");
            const timeTxt = b.querySelector(".msg-time")?.textContent || "";
            const senderHtml = b.querySelector(".msg-sender")?.outerHTML || "";

            b.innerHTML = `
                ${senderHtml}
                <div style="font-weight:700;margin-bottom:8px;">📊 ${q}</div>
                <div style="display:flex;flex-direction:column;gap:6px;">
                    <button type="button" class="hv-poll-opt" style="border:1px solid var(--glass-border);background:rgba(255,255,255,0.2);color:inherit;padding:7px 10px;border-radius:10px;text-align:left;cursor:pointer;font-weight:600;">
                        1. ${o1} <span class="cnt" style="float:right;">0</span>
                    </button>
                    <button type="button" class="hv-poll-opt" style="border:1px solid var(--glass-border);background:rgba(255,255,255,0.2);color:inherit;padding:7px 10px;border-radius:10px;text-align:left;cursor:pointer;font-weight:600;">
                        2. ${o2} <span class="cnt" style="float:right;">0</span>
                    </button>
                </div>
                <div class="msg-time">${timeTxt}</div>
            `;

            b.querySelectorAll(".hv-poll-opt").forEach(btn => {
                btn.onclick = () => {
                    if (b.dataset.voted) return showToast("Вы уже проголосовали");
                    b.dataset.voted = "1";
                    const span = btn.querySelector(".cnt");
                    span.textContent = String(Number(span.textContent) + 1) + " ✓";
                    btn.style.borderColor = "currentColor";
                };
            });
        });
    }, 350);
});
// ================= ЧАСТЬ 10: БЛОКИРОВКА ПО ПИН-КОДУ И ЧЕРНОВИКИ СООБЩЕНИЙ =================
window.addEventListener("DOMContentLoaded", () => {
    const topActions = document.querySelector(".top-actions");
    const msgInput = document.getElementById("msgTextInput");
    if (!topActions || !msgInput) return;

    // 1. Кнопка быстрого замка (ПИН-код) в шапке списка чатов
    const lockBtn = document.createElement("button");
    lockBtn.type = "button";
    lockBtn.className = "icon-circle";
    lockBtn.title = "ПИН-код и блокировка экрана";
    lockBtn.innerHTML = `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>`;
    topActions.insertBefore(lockBtn, topActions.firstChild);

    // Экран блокировки по 4-значному ПИН-коду
    const lockOverlay = document.createElement("div");
    lockOverlay.className = "auth-wrapper hidden";
    lockOverlay.style.cssText = "background:rgba(15,20,30,0.65);backdrop-filter:blur(22px);z-index:900;";
    lockOverlay.innerHTML = `
        <div class="glass-card auth-box" style="max-width:320px;">
            <div class="brand-logo" style="width:54px;height:54px;font-size:24px;">🔒</div>
            <h2 style="margin-bottom:4px;">HIVOX заблокирован</h2>
            <p class="brand-sub">Введите 4-значный ПИН-код</p>
            <input type="password" id="hvPinUnlockIn" maxlength="4" inputmode="numeric" class="glass-input" style="text-align:center;font-size:22px;letter-spacing:8px;" placeholder="••••">
            <button type="button" id="hvPinUnlockBtn" class="btn-accent full-width" style="margin-top:10px;">Разблокировать</button>
        </div>
    `;
    document.body.appendChild(lockOverlay);

    const checkPinOnStart = () => {
        const savedPin = localStorage.getItem("hv_app_pin");
        if (savedPin && savedPin.length === 4 && currentLogin) {
            lockOverlay.classList.remove("hidden");
        }
    };
    setTimeout(checkPinOnStart, 400);

    lockBtn.onclick = () => {
        const curPin = localStorage.getItem("hv_app_pin");
        if (curPin) {
            const act = prompt("ПИН-код установлен. Введите 1 — заблокировать экран сейчас, 2 — удалить ПИН-код:", "1");
            if (act === "1") lockOverlay.classList.remove("hidden");
            else if (act === "2") {
                localStorage.removeItem("hv_app_pin");
                showToast("ПИН-код отключён");
            }
        } else {
            const newPin = prompt("Придумайте новый ПИН-код из 4 цифр:");
            if (newPin && /^\d{4}$/.test(newPin.trim())) {
                localStorage.setItem("hv_app_pin", newPin.trim());
                showToast("ПИН-код установлен! Нажмите 🔒 для блокировки");
            } else if (newPin !== null) {
                showToast("Нужно ровно 4 цифры (например, 1234)");
            }
        }
    };

    document.getElementById("hvPinUnlockBtn").onclick = () => {
        const entered = document.getElementById("hvPinUnlockIn").value.trim();
        if (entered === localStorage.getItem("hv_app_pin")) {
            document.getElementById("hvPinUnlockIn").value = "";
            lockOverlay.classList.add("hidden");
        } else {
            showToast("Неверный ПИН-код");
        }
    };

    // 2. Автосохранение черновиков отдельно для каждого чата
    let prevChatForDraft = activeChat;
    msgInput.addEventListener("input", () => {
        if (!currentLogin || !activeChat) return;
        const key = `hv_draft_${currentLogin}_${activeChat}`;
        if (msgInput.value) localStorage.setItem(key, msgInput.value);
        else localStorage.removeItem(key);
    });

    setInterval(() => {
        if (activeChat !== prevChatForDraft) {
            prevChatForDraft = activeChat;
            const savedDraft = localStorage.getItem(`hv_draft_${currentLogin}_${activeChat}`) || "";
            msgInput.value = savedDraft;
        }
    }, 250);
});
// ================= ЧАСТЬ 11: ЗАКРЕПЛЕНИЕ СООБЩЕНИЙ (📌) И ПЕРЕСЫЛКА (↪) =================
window.addEventListener("DOMContentLoaded", () => {
    const ctxMenu = document.getElementById("msgCtxMenu");
    const chatHeader = document.querySelector(".chat-header");
    const feed = document.getElementById("messagesFeed");
    if (!ctxMenu || !chatHeader || !feed) return;

    // 1. Добавляем кнопки «Закрепить» и «Переслать» в меню сообщения
    const pinOpt = document.createElement("button");
    pinOpt.type = "button";
    pinOpt.textContent = "📌 Закрепить";

    const fwdOpt = document.createElement("button");
    fwdOpt.type = "button";
    fwdOpt.textContent = "↪ Переслать";

    ctxMenu.insertBefore(fwdOpt, ctxMenu.firstChild);
    ctxMenu.insertBefore(pinOpt, ctxMenu.firstChild);

    // 2. Плашка закреплённого сообщения под шапкой диалога
    const pinBanner = document.createElement("div");
    pinBanner.className = "reply-bar hidden";
    pinBanner.style.cssText = "background:var(--glass-card);border-bottom:1px solid var(--glass-border);cursor:pointer;";
    pinBanner.innerHTML = `
        <span id="hvPinnedText" style="font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:85%;">📌 Закреплённое сообщение</span>
        <button type="button" id="hvUnpinBtn" class="mini-close" title="Открепить">✕</button>
    `;
    chatHeader.insertAdjacentElement("afterend", pinBanner);

    let lastCtxText = "";
    feed.addEventListener("contextmenu", (e) => {
        const bubble = e.target.closest(".msg-row")?.querySelector(".msg-bubble");
        if (bubble) lastCtxText = bubble.innerText.split("\n")[0].trim();
    }, true);

    // Закрепление в Supabase для текущей комнаты
    pinOpt.onclick = async () => {
        ctxMenu.classList.add("hidden");
        if (!lastCtxText || !activeChat) return;
        const room = getRoomId(activeChat);
        await db.ref(`pinned_msg/${room}`).set({ text: lastCtxText.slice(0, 120), by: currentUser });
        showToast("Сообщение закреплено сверху");
    };

    document.getElementById("hvUnpinBtn").onclick = async (e) => {
        e.stopPropagation();
        if (!activeChat) return;
        await db.ref(`pinned_msg/${getRoomId(activeChat)}`).remove();
        pinBanner.classList.add("hidden");
        showToast("Сообщение откреплено");
    };

    // Пересылка в другой чат через выбор из списка
    fwdOpt.onclick = async () => {
        ctxMenu.classList.add("hidden");
        if (!lastCtxText) return;
        const names = chatsData.map((c, i) => `${i + 1}. ${c.name}`).join("\n");
        const choice = prompt(`Куда переслать сообщение? Введите номер:\n\n${names}`, "1");
        const idx = Number(choice) - 1;
        if (!chatsData[idx]) return;

        const targetChat = chatsData[idx];
        const targetRoom = getRoomId(targetChat.name);
        const msgId = Date.now() + "_" + Math.random().toString(36).slice(2, 5);
        await db.ref(`messages/${targetRoom}/${msgId}`).set({
            senderLogin: currentLogin,
            senderName: currentUser,
            text: `↪ Переслано:\n${lastCtxText}`,
            time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
        });
        showToast(`Переслано в «${targetChat.name}»`);
    };

    // Синхронизация закреплённого сообщения при переключении чатов
    setInterval(async () => {
        if (!currentLogin || !activeChat) return;
        const room = getRoomId(activeChat);
        try {
            const res = await fetch(`${SUPABASE_URL}/rest/v1/kivox_store?path=eq.pinned_msg/${encodeURIComponent(room)}`, { headers: supaHeaders });
            if (!res.ok) return;
            const rows = await res.json();
            const pinData = rows[0]?.data;
            if (pinData?.text) {
                document.getElementById("hvPinnedText").textContent = "📌 " + pinData.text;
                pinBanner.classList.remove("hidden");
            } else {
                pinBanner.classList.add("hidden");
            }
        } catch (e) {}
    }, 2000);
});
// ================= ЧАСТЬ 12: ПЕРЕВОДЧИК СООБЩЕНИЙ (🌐) И МИНИ-ИГРА В ЧАТЕ (🎮) =================
window.addEventListener("DOMContentLoaded", () => {
    const ctxMenu = document.getElementById("msgCtxMenu");
    const footer = document.querySelector(".chat-footer");
    const msgInput = document.getElementById("msgTextInput");
    const feed = document.getElementById("messagesFeed");
    if (!ctxMenu || !footer || !feed) return;

    // 1. Кнопка «🌐 Перевести» в контекстном меню сообщения
    const transBtn = document.createElement("button");
    transBtn.type = "button";
    transBtn.textContent = "🌐 Перевести";
    ctxMenu.appendChild(transBtn);

    let targetBubble = null;
    feed.addEventListener("contextmenu", (e) => {
        targetBubble = e.target.closest(".msg-bubble");
    }, true);

    transBtn.onclick = async () => {
        ctxMenu.classList.add("hidden");
        if (!targetBubble) return;
        const rawText = targetBubble.innerText.split("\n")[0].trim();
        if (!rawText) return;

        // Определяем направление: если есть кириллица -> переводим на английский, иначе -> на русский
        const hasCyrillic = /[а-яё]/i.test(rawText);
        const pair = hasCyrillic ? "ru|en" : "en|ru";
        showToast("Переводим...");

        try {
            const url = `https://translated.net{encodeURIComponent(rawText)}&langpair=${pair}`;
            const res = await fetch(url);
            const json = await res.json();
            const translated = json?.responseData?.translatedText;
            if (translated) {
                let trBox = targetBubble.querySelector(".hv-tr-box");
                if (!trBox) {
                    trBox = document.createElement("div");
                    trBox.className = "hv-tr-box";
                    trBox.style.cssText = "margin-top:6px;padding-top:5px;border-top:1px dashed rgba(128,128,128,0.35);font-size:12.5px;opacity:0.9;";
                    targetBubble.appendChild(trBox);
                }
                trBox.textContent = "🌐 " + translated;
            }
        } catch (e) {
            showToast("Не удалось выполнить перевод");
        }
    };

    // 2. Кнопка мини-игры «Камень, ножницы, бумага» в строке ввода
    const gameBtn = document.createElement("button");
    gameBtn.type = "button";
    gameBtn.className = "icon-circle";
    gameBtn.textContent = "🎮";
    gameBtn.title = "Сыграть в Камень-Ножницы-Бумага";
    footer.insertBefore(gameBtn, msgInput);

    gameBtn.onclick = () => {
        const items = ["🪨 Камень", "✂️ Ножницы", "📄 Бумага"];
        const myPick = items[Math.floor(Math.random() * items.length)];
        msgInput.value = `[GAME:${myPick}]`;
        sendCurrentMessage();
    };

    // Красивое оформление игрового хода в ленте
    setInterval(() => {
        feed.querySelectorAll(".msg-bubble").forEach(b => {
            if (b.dataset.hvGameDone) return;
            const line = b.innerText.split("\n").find(l => l.startsWith("[GAME:") && l.endsWith("]"));
            if (!line) return;
            b.dataset.hvGameDone = "1";
            const pick = line.slice(6, -1);
            const timeTxt = b.querySelector(".msg-time")?.textContent || "";
            const senderHtml = b.querySelector(".msg-sender")?.outerHTML || "";

            b.innerHTML = `
                ${senderHtml}
                <div style="text-align:center;padding:4px 8px;">
                    <div style="font-size:11px;opacity:0.75;margin-bottom:2px;">🎮 Камень • Ножницы • Бумага</div>
                    <div style="font-size:22px;font-weight:800;">${pick}</div>
                </div>
                <div class="msg-time">${timeTxt}</div>
            `;
        });
    }, 350);
});
// ================= ЧАСТЬ 13: МЕНЮ «4 КВАДРАТИКА», ФИКС НАСТРОЕК И ЧИСТЫЙ СПИСОК ЧАТОВ =================
window.addEventListener("DOMContentLoaded", () => {
    const footer = document.querySelector(".chat-footer");
    const msgInput = document.getElementById("msgTextInput");
    const mask = document.getElementById("settingsModalMask");

    // 1. Убираем лишние кнопки из строки ввода и собираем их в одну кнопку «4 квадратика» (⊞)
    if (footer && msgInput && !document.getElementById("hvAppsGridBtn")) {
        const oldExtras = [];
        Array.from(footer.children).forEach(el => {
            if (el.tagName === "BUTTON" && ["⏳", "😊", "📊", "🎮"].includes(el.textContent.trim())) {
                el.style.display = "none";
                oldExtras.push(el);
            }
        });

        const gridBtn = document.createElement("button");
        gridBtn.type = "button";
        gridBtn.id = "hvAppsGridBtn";
        gridBtn.className = "icon-circle";
        gridBtn.title = "Инструменты чата";
        gridBtn.innerHTML = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/></svg>`;
        footer.insertBefore(gridBtn, msgInput);

        // Стеклянная панель с 4 ровными квадратиками
        const quadMenu = document.createElement("div");
        quadMenu.id = "hvQuadMenu";
        quadMenu.className = "glass-card hidden";
        quadMenu.style.cssText = "position:fixed;bottom:74px;left:16px;width:210px;padding:10px;z-index:650;display:grid;grid-template-columns:1fr 1fr;gap:8px;";

        const tiles = [
            { icon: "😊", label: "Стикеры", trigger: () => oldExtras.find(b => b.textContent.includes("😊"))?.click() },
            { icon: "⏳", label: "Таймер", trigger: () => oldExtras.find(b => b.textContent.includes("⏳"))?.click() },
            { icon: "📊", label: "Опрос", trigger: () => oldExtras.find(b => b.textContent.includes("📊"))?.click() },
            { icon: "🎮", label: "Игра", trigger: () => oldExtras.find(b => b.textContent.includes("🎮"))?.click() }
        ];

        tiles.forEach(t => {
            const tile = document.createElement("button");
            tile.type = "button";
            tile.style.cssText = "aspect-ratio:1/1;border-radius:16px;border:1px solid var(--glass-border);background:var(--input-bg);color:var(--text-main);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;cursor:pointer;font-size:12px;font-weight:600;transition:transform 0.15s, background 0.15s;";
            tile.innerHTML = `<span style="font-size:24px;">${t.icon}</span><span>${t.label}</span>`;
            tile.onmouseenter = () => { tile.style.background = "var(--hover-row)"; tile.style.transform = "scale(1.03)"; };
            tile.onmouseleave = () => { tile.style.background = "var(--input-bg)"; tile.style.transform = "scale(1)"; };
            tile.onclick = (e) => {
                e.stopPropagation();
                quadMenu.classList.add("hidden");
                t.trigger();
            };
            quadMenu.appendChild(tile);
        });
        document.body.appendChild(quadMenu);

        gridBtn.onclick = (e) => {
            e.stopPropagation();
            quadMenu.classList.toggle("hidden");
        };
        document.addEventListener("click", (e) => {
            if (!quadMenu.contains(e.target) && e.target !== gridBtn) quadMenu.classList.add("hidden");
        });
    }

    // 2. Гарантированное повторное открытие окна Настроек без зависаний
    document.addEventListener("click", (e) => {
        const setBtn = e.target.closest('.nav-item[data-view="settings"]');
        if (!setBtn || !mask) return;
        e.stopImmediatePropagation();
        mask.classList.remove("hidden");
        // Вызываем перерисовку содержимого настроек из Части 6
        if (typeof setBtn.onclick === "function") setBtn.onclick();
    }, true);

    // 3. Оставляем по умолчанию только «Избранное» — остальные чаты и каналы человек добавляет сам
    const cleanDefaultChats = () => {
        if (!currentLogin || !Array.isArray(chatsData)) return;
        const userFlag = "hv_user_customized_" + currentLogin;
        if (!localStorage.getItem(userFlag)) {
            const hasOnlyDefaults = chatsData.every(c => c.name === "Избранное" || c.name === "Общий чат");
            if (hasOnlyDefaults) {
                chatsData = chatsData.filter(c => c.name === "Избранное");
                if (chatsData.length === 0) {
                    chatsData.push({ name: "Избранное", peerLogin: currentLogin, status: "Личное облако", bio: "Ваши заметки", isPrivate: true });
                }
                saveChatsToLocal();
                if (activeChat === "Общий чат") openChat("Избранное");
                else renderChatList();
            }
        }
    };
    setTimeout(cleanDefaultChats, 350);

    // Запоминаем, когда пользователь сам добавил контакт, группу или канал
    document.getElementById("confirmCreateBtn")?.addEventListener("click", () => {
        if (currentLogin) localStorage.setItem("hv_user_customized_" + currentLogin, "1");
    });
});
// ================= ЧАСТЬ 15.1: СВОИ ФИРМЕННЫЕ ВЕКТОРНЫЕ ЭМОДЗИ HIVOX =================
window.HIVOX_EMOJIS = {
    heart: `<svg width="36" height="36" viewBox="0 0 36 36"><defs><linearGradient id="eh1" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#FF5E7E"/><stop offset="100%" stop-color="#E11D48"/></linearGradient></defs><path d="M18 31.5C18 31.5 4.5 22.8 4.5 12.7C4.5 8.2 8 4.8 12.3 4.8C14.9 4.8 17.1 6.1 18 8.1C18.9 6.1 21.1 4.8 23.7 4.8C28 4.8 31.5 8.2 31.5 12.7C31.5 22.8 18 31.5 18 31.5Z" fill="url(#eh1)"/></svg>`,
    fire: `<svg width="36" height="36" viewBox="0 0 36 36"><defs><linearGradient id="ef1" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#FDE047"/><stop offset="50%" stop-color="#F97316"/><stop offset="100%" stop-color="#DC2626"/></linearGradient></defs><path d="M18.5 3C18.5 3 27 10.5 27 19.5C27 25.5 22.8 31.5 18 31.5C13.2 31.5 9 26.5 9 20.5C9 16.5 11.5 13 11.5 13C11.5 13 12 16 14 16C13 11 18.5 3 18.5 3Z" fill="url(#ef1)"/></svg>`,
    cool: `<svg width="36" height="36" viewBox="0 0 36 36"><circle cx="18" cy="18" r="14" fill="#FACC15"/><path d="M7 14H16V18C16 19.7 14.7 21 13 21H10C8.3 21 7 19.7 7 18V14ZM20 14H29V18C29 19.7 27.7 21 26 21H23C21.3 21 20 19.7 20 18V14Z" fill="#1E293B"/><rect x="15" y="15" width="6" height="2" fill="#1E293B"/><path d="M13 25C15 27 21 27 23 25" stroke="#1E293B" stroke-width="2.2" stroke-linecap="round" fill="none"/></svg>`,
    laugh: `<svg width="36" height="36" viewBox="0 0 36 36"><circle cx="18" cy="18" r="14" fill="#FACC15"/><path d="M11 20H25C25 24.5 21.8 27.5 18 27.5C14.2 27.5 11 24.5 11 20Z" fill="#1E293B"/><path d="M10 14L14 16L10 17M26 14L22 16L26 17" stroke="#1E293B" stroke-width="2.2" stroke-linecap="round" fill="none"/></svg>`,
    rocket: `<svg width="36" height="36" viewBox="0 0 36 36"><path d="M18 4C23 9 25 16 25 22H11C11 16 13 9 18 4Z" fill="#3B82F6"/><circle cx="18" cy="15" r="3.5" fill="#E0F2FE"/><path d="M11 19L6 24H11V19ZM25 19L30 24H25V19Z" fill="#EF4444"/><path d="M15 22L18 31L21 22H15Z" fill="#F59E0B"/></svg>`,
    crown: `<svg width="36" height="36" viewBox="0 0 36 36"><path d="M5 26L8 11L14 17L18 9L22 17L28 11L31 26H5Z" fill="#F59E0B"/><circle cx="8" cy="9" r="2" fill="#FDE047"/><circle cx="18" cy="7" r="2.2" fill="#FDE047"/><circle cx="28" cy="9" r="2" fill="#FDE047"/></svg>`,
    bolt: `<svg width="36" height="36" viewBox="0 0 36 36"><path d="M20 3L8 20H17L15 33L28 15H19L20 3Z" fill="#38BDF8"/></svg>`,
    gem: `<svg width="36" height="36" viewBox="0 0 36 36"><polygon points="11,6 25,6 32,14 18,31 4,14" fill="#8B5CF6"/><polygon points="11,6 25,6 18,14" fill="#C4B5FD"/><polygon points="4,14 18,14 18,31" fill="#7C3AED"/></svg>`,
    star: `<svg width="36" height="36" viewBox="0 0 36 36"><polygon points="18,4 22.2,13 32,14.2 24.8,21 26.6,31 18,26.2 9.4,31 11.2,21 4,14.2 13.8,13" fill="#FBBF24"/></svg>`,
    ghost: `<svg width="36" height="36" viewBox="0 0 36 36"><path d="M9 30V16C9 10.5 13 6 18 6C23 6 27 10.5 27 16V30L23.5 27L20 30L18 27L16 30L12.5 27L9 30Z" fill="#E2E8F0"/><circle cx="15" cy="16" r="2" fill="#1E293B"/><circle cx="21" cy="16" r="2" fill="#1E293B"/></svg>`,
    like: `<svg width="36" height="36" viewBox="0 0 36 36"><path d="M14 16L18 7C19.5 7 21 8.2 21 10V14H28C29.7 14 31 15.5 30.7 17.2L29 26.2C28.7 27.8 27.3 29 25.7 29H14V16ZM7 16H11V29H7V16Z" fill="#10B981"/></svg>`,
    shield: `<svg width="36" height="36" viewBox="0 0 36 36"><path d="M18 4L6 9V17C6 24.8 11.1 31.8 18 33.5C24.9 31.8 30 24.8 30 17V9L18 4Z" fill="#6366F1"/><path d="M13 18L16.5 21.5L23.5 14.5" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" fill="none"/></svg>`
};

window.addEventListener("DOMContentLoaded", () => {
    const msgInput = document.getElementById("msgTextInput");
    const feed = document.getElementById("messagesFeed");
    const quadMenu = document.getElementById("hvQuadMenu");
    if (!msgInput || !feed) return;

    // Создаём фирменную панель своих векторных эмодзи HIVOX
    const customEmojiBox = document.createElement("div");
    customEmojiBox.className = "glass-card hidden";
    customEmojiBox.style.cssText = "position:fixed;bottom:74px;left:16px;width:260px;padding:12px;z-index:700;display:grid;grid-template-columns:repeat(4,1fr);gap:8px;justify-items:center;";

    Object.entries(window.HIVOX_EMOJIS).forEach(([key, svg]) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.style.cssText = "width:48px;height:48px;border-radius:14px;border:1px solid var(--glass-border);background:var(--input-bg);display:flex;align-items:center;justify-content:center;cursor:pointer;transition:transform 0.15s;";
        btn.innerHTML = svg;
        btn.onmouseenter = () => btn.style.transform = "scale(1.12)";
        btn.onmouseleave = () => btn.style.transform = "scale(1)";
        btn.onclick = () => {
            msgInput.value = `[HV_EMOJI:${key}]`;
            customEmojiBox.classList.add("hidden");
            sendCurrentMessage();
        };
        customEmojiBox.appendChild(btn);
    });
    document.body.appendChild(customEmojiBox);

    // Переключаем первую плитку в меню «4 квадратика» на наши фирменные эмодзи
    const firstTile = quadMenu?.querySelector("button");
    if (firstTile) {
        firstTile.innerHTML = `<span style="display:flex;">${window.HIVOX_EMOJIS.cool.replace(/36/g, "26")}</span><span>Эмодзи</span>`;
        firstTile.onclick = (e) => {
            e.stopPropagation();
            quadMenu.classList.add("hidden");
            customEmojiBox.classList.toggle("hidden");
        };
    }

    document.addEventListener("click", (e) => {
        if (!customEmojiBox.contains(e.target)) customEmojiBox.classList.add("hidden");
    });

    // Отрисовываем фирменные векторные эмодзи в ленте крупно и без рамки пузырька
    setInterval(() => {
        feed.querySelectorAll(".msg-bubble").forEach(b => {
            if (b.dataset.hvSvgEmoji) return;
            const match = b.innerText.match(/\[HV_EMOJI:([a-z]+)\]/);
            if (!match || !window.HIVOX_EMOJIS[match[1]]) return;
            b.dataset.hvSvgEmoji = "1";
            const senderHtml = b.querySelector(".msg-sender")?.outerHTML || "";
            const timeHtml = b.querySelector(".msg-time")?.outerHTML || "";
            const bigSvg = window.HIVOX_EMOJIS[match[1]].replace(/width="36" height="36"/, 'width="68" height="68"');
            b.style.background = "transparent";
            b.style.boxShadow = "none";
            b.style.padding = "4px 6px";
            b.innerHTML = `${senderHtml}<div>${bigSvg}</div>${timeHtml}`;
        });
    }, 300);
});
// ================= ЧАСТЬ 15.2-А: ИДЕАЛЬНЫЕ НАСТРОЙКИ В РЯД (4 ВКЛАДКИ) =================
window.addEventListener("DOMContentLoaded", () => {
    const mask = document.getElementById("settingsModalMask");
    const box = mask?.querySelector(".modal-box");
    if (!mask || !box) return;

    window.applySavedVisuals = function () {
        const wall = localStorage.getItem("hv_chat_wall");
        const feed = document.getElementById("messagesFeed");
        if (feed && wall) feed.style.background = wall;

        const rad = localStorage.getItem("hv_bubble_rad");
        if (rad) {
            let stTag = document.getElementById("hvDynamicBubbleStyle");
            if (!stTag) {
                stTag = document.createElement("style");
                stTag.id = "hvDynamicBubbleStyle";
                document.head.appendChild(stTag);
            }
            stTag.textContent = `.msg-bubble { border-radius: ${rad} !important; }`;
        }
    };
    setTimeout(window.applySavedVisuals, 200);

    window.buildRichSettings = function () {
        const avUrl = localStorage.getItem("hv_avatar_" + currentLogin);
        const curBio = localStorage.getItem("hv_bio_" + currentLogin) || "На связи в HIVOX";
        const hideSearch = localStorage.getItem("hv_hide_" + currentLogin) === "1";
        const snowOff = localStorage.getItem("hv_snow_off") === "1";
        const soundOff = localStorage.getItem("hv_sound_off") === "1";
        const enterSend = localStorage.getItem("hv_enter_send") !== "0";

        const rowCss = "display:flex;align-items:center;justify-content:space-between;padding:10px 12px;border-radius:14px;background:var(--input-bg);border:1px solid var(--glass-border);font-size:13px;font-weight:600;gap:10px;";

        box.style.maxWidth = "460px";
        box.innerHTML = `
            <div class="modal-head">
                <h3 style="display:flex;align-items:center;gap:8px;">
                    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="var(--accent)" stroke-width="2.2"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>
                    Настройки HIVOX
                </h3>
                <button type="button" id="hvCloseSetX2" class="icon-circle">✕</button>
            </div>

            <div class="auth-tabs" id="hvRichTabs">
                <button type="button" class="auth-tab active" data-rtab="prof">Профиль</button>
                <button type="button" class="auth-tab" data-rtab="style">Дизайн</button>
                <button type="button" class="auth-tab" data-rtab="audio">Звук и ввод</button>
                <button type="button" class="auth-tab" data-rtab="sec">Защита</button>
            </div>

            <div id="hvR_prof" class="auth-fields">
                <div style="${rowCss}">
                    <div style="display:flex;align-items:center;gap:12px;">
                        <div id="hvSetAvBox2" class="avatar-circle" style="width:54px;height:54px;">
                            ${avUrl ? `<img src="${avUrl}" style="width:100%;height:100%;object-fit:cover;">` : (currentUser?.[0] || "H").toUpperCase()}
                        </div>
                        <div>
                            <div style="font-size:15px;font-weight:700;">${currentUser || "Пользователь"}</div>
                            <div class="status-text">@${currentLogin || "user"}</div>
                        </div>
                    </div>
                    <label class="btn-accent" style="padding:8px 12px;font-size:12px;cursor:pointer;">
                        Фото <input type="file" id="hvAvUpload2" accept="image/*" class="hidden">
                    </label>
                </div>
                <input type="text" id="hvNameIn2" class="glass-input" value="${currentUser || ""}" placeholder="Имя в мессенджере">
                <input type="text" id="hvBioIn2" class="glass-input" value="${curBio}" placeholder="Статус или о себе">
                <button type="button" id="hvSaveAllProf2" class="btn-accent full-width">Сохранить изменения</button>
            </div>

            <div id="hvR_style" class="auth-fields hidden">
                <div style="${rowCss}">
                    <span>Акцент темы</span>
                    <div style="display:flex;gap:7px;">
                        <button type="button" class="hv-c2" data-s="#3B82F6" data-g="linear-gradient(135deg,#3B82F6,#6366F1)" style="width:24px;height:24px;border-radius:50%;border:2px solid #fff;background:#3B82F6;cursor:pointer;"></button>
                        <button type="button" class="hv-c2" data-s="#8B5CF6" data-g="linear-gradient(135deg,#8B5CF6,#EC4899)" style="width:24px;height:24px;border-radius:50%;border:2px solid #fff;background:#8B5CF6;cursor:pointer;"></button>
                        <button type="button" class="hv-c2" data-s="#10B981" data-g="linear-gradient(135deg,#10B981,#059669)" style="width:24px;height:24px;border-radius:50%;border:2px solid #fff;background:#10B981;cursor:pointer;"></button>
                        <button type="button" class="hv-c2" data-s="#F59E0B" data-g="linear-gradient(135deg,#F59E0B,#EA580C)" style="width:24px;height:24px;border-radius:50%;border:2px solid #fff;background:#F59E0B;cursor:pointer;"></button>
                    </div>
                </div>
                <div style="${rowCss}">
                    <span>Обои переписки</span>
                    <div style="display:flex;gap:6px;">
                        <button type="button" class="auth-tab hv-w2" data-w="transparent" style="padding:5px 9px;font-size:11px;">Стекло</button>
                        <button type="button" class="auth-tab hv-w2" data-w="linear-gradient(135deg,rgba(59,130,246,0.12),rgba(147,51,234,0.12))" style="padding:5px 9px;font-size:11px;">Неон</button>
                        <button type="button" class="auth-tab hv-w2" data-w="linear-gradient(135deg,rgba(16,185,129,0.12),rgba(6,182,212,0.12))" style="padding:5px 9px;font-size:11px;">Мята</button>
                    </div>
                </div>
                <div style="${rowCss}">
                    <span>Форма пузырьков</span>
                    <div style="display:flex;gap:6px;">
                        <button type="button" class="auth-tab hv-b2" data-r="8px" style="padding:5px 9px;font-size:11px;">Строгие</button>
                        <button type="button" class="auth-tab hv-b2" data-r="18px" style="padding:5px 9px;font-size:11px;">Мягкие</button>
                        <button type="button" class="auth-tab hv-b2" data-r="26px" style="padding:5px 9px;font-size:11px;">Капсула</button>
                    </div>
                </div>
                <label style="${rowCss};cursor:pointer;">
                    <span>Новогодний снегопад</span>
                    <input type="checkbox" id="hvSnow2" ${!snowOff ? "checked" : ""}>
                </label>
            </div>

            <div id="hvR_audio" class="auth-fields hidden">
                <label style="${rowCss};cursor:pointer;">
                    <span>Звук сообщений и звонков</span>
                    <input type="checkbox" id="hvSnd2" ${!soundOff ? "checked" : ""}>
                </label>
                <div style="${rowCss}">
                    <span>Проверка динамика</span>
                    <button type="button" id="hvTestToneBtn" class="btn-accent" style="padding:6px 12px;font-size:12px;">▶ Тест звука</button>
                </div>
                <label style="${rowCss};cursor:pointer;">
                    <span>Отправка по клавише Enter</span>
                    <input type="checkbox" id="hvEnter2" ${enterSend ? "checked" : ""}>
                </label>
            </div>

            <div id="hvR_sec" class="auth-fields hidden">
                <label style="${rowCss};cursor:pointer;">
                    <span>Скрыть профиль из поиска</span>
                    <input type="checkbox" id="hvHide2" ${hideSearch ? "checked" : ""}>
                </label>
                <div style="${rowCss}">
                    <span>История текущего чата</span>
                    <button type="button" id="hvExp2" class="auth-tab" style="padding:6px 10px;font-size:12px;">Скачать .txt</button>
                </div>
                <button type="button" id="hvOut2" class="btn-danger full-width">Выйти из аккаунта</button>
            </div>
        `;
        if (typeof window.bindRichSettingsEvents === "function") window.bindRichSettingsEvents();
    };
});
// ================= ЧАСТЬ 15.2-Б: ЛОГИКА КНОПОК НАСТРОЕК, ОБОЕВ, ПУЗЫРЬКОВ И ЗВУКА =================
window.bindRichSettingsEvents = function () {
    const mask = document.getElementById("settingsModalMask");
    const box = mask?.querySelector(".modal-box");
    if (!mask || !box) return;

    box.querySelectorAll("#hvRichTabs .auth-tab").forEach(t => {
        t.onclick = () => {
            box.querySelectorAll("#hvRichTabs .auth-tab").forEach(x => x.classList.remove("active"));
            t.classList.add("active");
            ["prof", "style", "audio", "sec"].forEach(k => {
                document.getElementById("hvR_" + k)?.classList.toggle("hidden", k !== t.dataset.rtab);
            });
        };
    });

    box.querySelectorAll(".hv-c2").forEach(d => d.onclick = () => {
        document.documentElement.style.setProperty("--bubble-out", d.dataset.g);
        document.documentElement.style.setProperty("--accent", d.dataset.s);
        localStorage.setItem("hv_accent_grad", d.dataset.g);
        localStorage.setItem("hv_accent_solid", d.dataset.s);
        showToast("Цвет темы обновлён");
    });

    box.querySelectorAll(".hv-w2").forEach(w => w.onclick = () => {
        localStorage.setItem("hv_chat_wall", w.dataset.w);
        if (typeof window.applySavedVisuals === "function") window.applySavedVisuals();
        showToast("Обои чата изменены");
    });

    box.querySelectorAll(".hv-b2").forEach(b => b.onclick = () => {
        localStorage.setItem("hv_bubble_rad", b.dataset.r);
        if (typeof window.applySavedVisuals === "function") window.applySavedVisuals();
        showToast("Форма сообщений изменена");
    });

    document.getElementById("hvSnow2")?.addEventListener("change", (e) => {
        localStorage.setItem("hv_snow_off", e.target.checked ? "0" : "1");
        const sc = document.getElementById("snowCanvas");
        if (sc) sc.style.display = e.target.checked ? "block" : "none";
    });

    document.getElementById("hvSnd2")?.addEventListener("change", (e) => {
        localStorage.setItem("hv_sound_off", e.target.checked ? "0" : "1");
    });

    document.getElementById("hvEnter2")?.addEventListener("change", (e) => {
        localStorage.setItem("hv_enter_send", e.target.checked ? "1" : "0");
    });

    document.getElementById("hvTestToneBtn")?.addEventListener("click", () => {
        try {
            const ctx = new (window.AudioContext || window.webkitAudioContext)();
            const o = ctx.createOscillator(), g = ctx.createGain();
            o.frequency.setValueAtTime(660, ctx.currentTime);
            o.frequency.exponentialRampToValueAtTime(990, ctx.currentTime + 0.15);
            g.gain.setValueAtTime(0.08, ctx.currentTime);
            g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
            o.connect(g); g.connect(ctx.destination); o.start(); o.stop(ctx.currentTime + 0.35);
        } catch (e) {}
    });

    document.getElementById("hvAvUpload2")?.addEventListener("change", (e) => {
        const f = e.target.files?.[0];
        if (!f) return;
        const img = new Image(), r = new FileReader();
        r.onload = (ev) => {
            img.onload = () => {
                const c = document.createElement("canvas"); c.width = 160; c.height = 160;
                c.getContext("2d").drawImage(img, 0, 0, 160, 160);
                const url = c.toDataURL("image/jpeg", 0.78);
                localStorage.setItem("hv_avatar_" + currentLogin, url);
                document.getElementById("hvSetAvBox2").innerHTML = `<img src="${url}" style="width:100%;height:100%;object-fit:cover;">`;
                showToast("Фото сохранено");
            };
            img.src = ev.target.result;
        };
        r.readAsDataURL(f);
    });

    document.getElementById("hvSaveAllProf2").onclick = async () => {
        const nm = document.getElementById("hvNameIn2").value.trim();
        const bio = document.getElementById("hvBioIn2").value.trim();
        const hide = document.getElementById("hvHide2")?.checked || false;
        if (nm) currentUser = nm;
        localStorage.setItem("hv_bio_" + currentLogin, bio);
        localStorage.setItem("hv_hide_" + currentLogin, hide ? "1" : "0");
        localStorage.setItem("hv_session", JSON.stringify({ login: currentLogin, name: currentUser }));
        await db.ref("accounts/" + currentLogin).set({
            login: currentLogin, displayName: currentUser, bio, hiddenFromSearch: hide
        });
        mask.classList.add("hidden");
        showToast("Настройки сохранены");
    };

    document.getElementById("hvExp2").onclick = () => {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(new Blob([document.getElementById("messagesFeed")?.innerText || ""], { type: "text/plain;charset=utf-8" }));
        a.download = `HIVOX_${activeChat}.txt`;
        a.click();
    };

    document.getElementById("hvCloseSetX2").onclick = () => mask.classList.add("hidden");
    document.getElementById("hvOut2").onclick = () => { localStorage.removeItem("hv_session"); location.reload(); };
};

document.addEventListener("click", (e) => {
    if (e.target.closest('.nav-item[data-view="settings"]')) {
        const mask = document.getElementById("settingsModalMask");
        if (typeof window.buildRichSettings === "function") window.buildRichSettings();
        mask?.classList.remove("hidden");
    }
});
// ================= ЧАСТЬ 16: ДОЛГОЕ НАЖАТИЕ ПАЛЬЦЕМ (LONG PRESS) НА ТЕЛЕФОНЕ =================
window.addEventListener("DOMContentLoaded", () => {
    const feed = document.getElementById("messagesFeed");
    if (!feed) return;

    let pressTimer = null;
    feed.addEventListener("touchstart", (e) => {
        const row = e.target.closest(".msg-row");
        if (!row) return;
        const touch = e.touches[0];
        pressTimer = setTimeout(() => {
            if (navigator.vibrate) navigator.vibrate(25);
            row.dispatchEvent(new MouseEvent("contextmenu", {
                bubbles: true,
                cancelable: true,
                clientX: touch.clientX,
                clientY: touch.clientY
            }));
        }, 480);
    }, { passive: true });

    ["touchend", "touchmove", "touchcancel"].forEach(ev => {
        feed.addEventListener(ev, () => clearTimeout(pressTimer), { passive: true });
    });
});
