// ================= ОБЛАЧНАЯ БАЗА KIVOX (SUPABASE + ЛОКАЛЬНЫЙ КЕШ) =================
const SUPABASE_URL = "https://supabase.co";
const SUPABASE_KEY = "sb_publishable_5MRQYwHOvPDDjsQVX0MyxQ_t4CEOiJb";
const localBus = new BroadcastChannel("kivox_realtime_bus");

const supaHeaders = {
    "apikey": SUPABASE_KEY,
    "Authorization": "Bearer " + SUPABASE_KEY,
    "Content-Type": "application/json",
    "Prefer": "resolution=merge-duplicates"
};

function readCache() {
    return JSON.parse(localStorage.getItem("kivox_db_cache") || "{}");
}
function writeCache(cache) {
    localStorage.setItem("kivox_db_cache", JSON.stringify(cache));
    localBus.postMessage("SYNC");
}

const db = {
    ref(path) {
        const cleanPath = path.replace(/^\/+|\/+$/g, "");
        return {
            _getLocalByPrefix(prefix) {
                const cache = readCache();
                const res = {};
                Object.keys(cache).forEach(k => {
                    if (k === prefix) Object.assign(res, cache[k]);
                    else if (k.startsWith(prefix + "/")) res[k.slice(prefix.length + 1)] = cache[k];
                });
                return Object.keys(res).length ? res : null;
            },
                        async set(data) {
                const cache = readCache();
                if (cleanPath.endsWith("/reactions")) {
                    const msgPath = cleanPath.slice(0, -10);
                    if (cache[msgPath]) cache[msgPath].reactions = data;
                } else {
                    cache[cleanPath] = data;
                }
                writeCache(cache);

                try {
                    await fetch(`${SUPABASE_URL}/rest/v1/kivox_store`, {
                        method: "POST",
                        headers: supaHeaders,
                        body: JSON.stringify({ path: cleanPath, data })
                    });
                } catch (e) {}
            },
            async update(data) {
                const cache = readCache();
                cache[cleanPath] = { ...(cache[cleanPath] || {}), ...data };
                writeCache(cache);
                try {
                    await fetch(`${SUPABASE_URL}/rest/v1/kivox_store`, {
                        method: "POST",
                        headers: supaHeaders,
                        body: JSON.stringify({ path: cleanPath, data: cache[cleanPath] })
                    });
                } catch (e) {}
            },
            async push(data) {
                const id = "m_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6);
                await db.ref(`${cleanPath}/${id}`).set(data);
            },
            async remove() {
                const cache = readCache();
                delete cache[cleanPath];
                writeCache(cache);
                try {
                    await fetch(`${SUPABASE_URL}/rest/v1/kivox_store?path=eq.${encodeURIComponent(cleanPath)}`, {
                        method: "DELETE",
                        headers: supaHeaders
                    });
                } catch (e) {}
            },
            limitToLast() { return this; },
            on(event, callback) {
                const sync = async () => {
                    try {
                        const res = await fetch(`${SUPABASE_URL}/rest/v1/kivox_store?path=like.${encodeURIComponent(cleanPath)}*`, { headers: supaHeaders });
                        if (res.ok) {
                            const rows = await res.json();
                            const cache = readCache();
                            rows.forEach(r => { cache[r.path] = r.data; });
                            localStorage.setItem("kivox_db_cache", JSON.stringify(cache));
                        }
                    } catch (e) {}
                    callback({ val: () => this._getLocalByPrefix(cleanPath) });
                };
                sync();
                localBus.onmessage = () => callback({ val: () => this._getLocalByPrefix(cleanPath) });
                this._timer = setInterval(sync, 2500);
            },
            off() { if (this._timer) clearInterval(this._timer); }
        };
    }
};



let currentUser = localStorage.getItem("kivox_user") || "";
let isRegisterMode = false;
let activeChat = "Общий чат";
let replyDraftText = "";
let contextMsgIndex = -1;

let myProfile = JSON.parse(localStorage.getItem("kivox_profile") || "null") || {
    status: "🟢 В сети",
    thought: "💭 На связи в KIVOX!",
    bio: "Пользователь KIVOX",
    ring: "ring-coral",
    avatarData: ""
};

const chatsData = [
    {
        name: "Общий чат",
        status: "🟢 В сети",
        bio: "Общая комната для всех участников KIVOX",
        thought: "💭 Добро пожаловать в KIVOX!",
        ring: "ring-coral",
        avatarData: "",
        isGroup: true,
        unread: 0,
        messages: []
    }
];

function getNowTime() {
    const now = new Date();
    return now.getHours().toString().padStart(2, "0") + ":" + now.getMinutes().toString().padStart(2, "0");
}

function getRoomId(chatName) {
    if (chatName === "Общий чат") return "general_chat";
    return "dm_" + [currentUser, chatName].sort().join("_").replace(/[.#$\[\]]/g, "_");
}

// Авторизация
const authScreen = document.getElementById("authScreen");
const appScreen = document.getElementById("appScreen");
const authName = document.getElementById("authName");
const authLogin = document.getElementById("authLogin");
const authPassword = document.getElementById("authPassword");
const authSubmitBtn = document.getElementById("authSubmitBtn");
const authSwitchBtn = document.getElementById("authSwitchBtn");
const authSubtitle = document.getElementById("authSubtitle");

authSwitchBtn.addEventListener("click", () => {
    isRegisterMode = !isRegisterMode;
    authName.classList.toggle("hidden", !isRegisterMode);
    authSubtitle.textContent = isRegisterMode ? "Создание аккаунта KIVOX" : "Вход в мессенджер";
    authSubmitBtn.textContent = isRegisterMode ? "Зарегистрироваться" : "Войти";
    authSwitchBtn.textContent = isRegisterMode ? "Уже есть аккаунт? Войти" : "Создать аккаунт";
});
// ================= СПИСОК ЧАТОВ И ОБЛАЧНАЯ СИНХРОНИЗАЦИЯ =================
const chatListEl = document.getElementById("chatList");
const searchInput = document.getElementById("chatSearchInput");
const messagesContainer = document.getElementById("messagesContainer");
const currentChatTitle = document.getElementById("currentChatTitle");
const currentChatStatus = document.getElementById("currentChatStatus");

let currentRoomRef = null;

let activeFolder = "all";

document.querySelectorAll(".folder-tab").forEach(tab => {
    tab.addEventListener("click", () => {
        document.querySelectorAll(".folder-tab").forEach(t => t.classList.remove("active"));
        tab.classList.add("active");
        activeFolder = tab.dataset.folder;
        renderChats(searchInput.value);
    });
});

function renderChats(filter = "") {
    chatListEl.innerHTML = "";

    // Обновляем счётчики на папках
    const dmCount = chatsData.filter(c => !c.isGroup && !c.isChannel).length;
    const grpCount = chatsData.filter(c => c.isGroup).length;
    const chCount = chatsData.filter(c => c.isChannel).length + 1;
    if (document.getElementById("cnt-all")) document.getElementById("cnt-all").textContent = chatsData.length;
    if (document.getElementById("cnt-dm")) document.getElementById("cnt-dm").textContent = dmCount;
    if (document.getElementById("cnt-groups")) document.getElementById("cnt-groups").textContent = grpCount;
    if (document.getElementById("cnt-channels")) document.getElementById("cnt-channels").textContent = chCount;

    if (activeFolder === "channels") {
        chatListEl.innerHTML = `<div class="chat-item"><div class="avatar">📢</div><div class="chat-item-info"><div class="chat-item-name">Новости KIVOX</div><div class="chat-item-last">Официальный канал обновлений</div></div></div>`;
        return;
    }

    chatsData
        .filter(c => {
            if (activeFolder === "dm") return !c.isGroup && !c.isChannel;
            if (activeFolder === "groups") return c.isGroup;
            return true;
        })
        .filter(c => c.name.toLowerCase().includes(filter.toLowerCase()))
        .forEach(chat => {
            const last = chat.messages.length ? chat.messages[chat.messages.length - 1] : null;
            const lastText = last
                ? (kivoxSettings.hidePreview ? "🔒 Новое сообщение" : (last.audio ? "🎤 Голосовое сообщение" : (last.image ? "📷 Фотография" : last.text)))
                : chat.status;

            const div = document.createElement("div");
            div.className = "chat-item" + (chat.name === activeChat ? " active" : "");
            div.innerHTML = `
                <div class="avatar">${chat.isGroup ? "👥" : "👤"}</div>
                <div class="chat-item-info" style="flex:1;">
                    <div class="chat-item-name">${chat.name}</div>
                    <div class="chat-item-last">${lastText}</div>
                </div>
            `;
            div.addEventListener("click", () => openChat(chat.name));
            chatListEl.appendChild(div);
        });
}



searchInput.addEventListener("input", (e) => renderChats(e.target.value));

let lastRenderedJson = "";

function openChat(chatName) {
    activeChat = chatName;
    const chat = chatsData.find(c => c.name === chatName);
    if (!chat) return;

    currentChatTitle.textContent = chat.name;
    currentChatStatus.textContent = chat.status;
    renderChats(searchInput.value);
    updateRightProfilePanel(chatName);

    if (currentRoomRef) currentRoomRef.off();
    const roomId = getRoomId(chatName);
    currentRoomRef = db.ref("messages/" + roomId);

        

    currentRoomRef.on("value", (snapshot) => {
        const val = snapshot.val() || {};
        const prevCount = chat.messages.length;

        const nextMessages = Object.entries(val)
            .filter(([key, m]) => m && typeof m === "object" && (m.text || m.image || m.audio))
            .map(([key, m]) => ({
                id: key,
                sender: m.sender || currentUser || "Пользователь",
                text: m.text || "",
                image: m.image || "",
                audio: m.audio || "",
                time: m.time || "",
                replyTo: m.replyTo || "",
                reactions: m.reactions || [],
                isMy: m.sender === currentUser
            }));

        const nextJson = JSON.stringify(nextMessages);
        if (nextJson === lastRenderedJson) return; // Если ничего не менялось — не дёргаем анимацию!
        lastRenderedJson = nextJson;

        chat.messages = nextMessages;

        if (chat.messages.length > prevCount && prevCount > 0) {
            const newest = chat.messages[chat.messages.length - 1];
            if (!newest.isMy) playMsgSound();
        }

        if (activeChat === chatName) {
            renderMessages(chat);
            renderChats(searchInput.value);
            updateRightProfilePanel(chatName);
        }
    });

}
function renderMessages(chat) {
    messagesContainer.innerHTML = "";
    chat.messages.forEach((msg, index) => {
        const row = document.createElement("div");
        row.className = "message-row " + (msg.isMy ? "my" : "other");
        row.dataset.index = index;

        const senderHeader = (!msg.isMy && chat.isGroup)
            ? `<div style="font-size:11px; font-weight:bold; color:#FF5A5F; margin-bottom:3px;">${msg.sender}</div>`
            : "";

        const replyHtml = msg.replyTo
            ? `<div class="reply-quote-box">↩ ${msg.replyTo}</div>`
            : "";

        const imageHtml = msg.image
            ? `<img src="${msg.image}" class="chat-msg-image" onclick="openImageViewer('${msg.image}')">`
            : "";

        const audioHtml = msg.audio
            ? `<audio controls src="${msg.audio}" class="voice-audio-player"></audio>`
            : "";

        const reactionsHtml = (msg.reactions && msg.reactions.length)
            ? `<div class="msg-reactions-row">${msg.reactions.map(r => `<span class="reaction-badge">${r}</span>`).join("")}</div>`
            : "";

        row.innerHTML = `
            <div class="bubble">
                ${senderHeader}
                ${replyHtml}
                ${imageHtml}
                ${audioHtml}
                ${msg.text ? `<div>${msg.text}</div>` : ""}
                ${reactionsHtml}
                <span class="msg-time">${msg.time} ${msg.isMy ? "✓✓" : ""}</span>
            </div>
        `;

        row.querySelector(".bubble").addEventListener("contextmenu", (e) => {
            e.preventDefault();
            contextMsgIndex = index;
            const menu = document.getElementById("msgContextMenu");
            menu.classList.remove("hidden");
            menu.style.left = Math.min(e.clientX, window.innerWidth - 235) + "px";
            menu.style.top = Math.min(e.clientY, window.innerHeight - 240) + "px";
        });

        messagesContainer.appendChild(row);
    });
    messagesContainer.scrollTop = messagesContainer.scrollHeight;
}

// Отправка текста
const messageInput = document.getElementById("messageInput");
const sendBtn = document.getElementById("sendBtn");

function sendMessage() {
    const text = messageInput.value.trim();
    if (!text) return;

    db.ref("messages/" + getRoomId(activeChat)).push({
        sender: currentUser,
        text: text,
        time: getNowTime(),
        replyTo: replyDraftText,
        reactions: []
    });

    replyDraftText = "";
    document.getElementById("replyBar").classList.add("hidden");
    messageInput.value = "";
    playMsgSound();
}

sendBtn.addEventListener("click", sendMessage);
messageInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") sendMessage();
});
// ================= ЗАПИСЬ ГОЛОСА С ТАЙМЕРОМ И АНИМАЦИЕЙ =================
const voiceRecordBtn = document.getElementById("voiceRecordBtn");
const voiceRecordingBar = document.getElementById("voiceRecordingBar");
const voiceRecTimer = document.getElementById("voiceRecTimer");
const cancelVoiceBtn = document.getElementById("cancelVoiceBtn");
const sendVoiceBtn = document.getElementById("sendVoiceBtn");
const normalInputBar = document.querySelector(".input-bar");

let mediaRecorder = null, audioChunks = [], voiceStream = null, voiceTimerInterval = null, voiceSeconds = 0, shouldSendVoice = false;

function stopVoiceUI() {
    clearInterval(voiceTimerInterval);
    voiceRecordingBar?.classList.add("hidden");
    normalInputBar?.classList.remove("hidden");
    voiceRecordBtn?.classList.remove("recording");
    if (voiceStream) {
        voiceStream.getTracks().forEach(track => track.stop());
        voiceStream = null;
    }
}

voiceRecordBtn?.addEventListener("click", async () => {
    try {
        voiceStream = await navigator.mediaDevices.getUserMedia({ audio: true });
        mediaRecorder = new MediaRecorder(voiceStream);
        audioChunks = [];
        shouldSendVoice = false;

        mediaRecorder.ondataavailable = (e) => { if (e.data.size > 0) audioChunks.push(e.data); };
        mediaRecorder.onstop = () => {
            stopVoiceUI();
            if (!shouldSendVoice || audioChunks.length === 0) return;
            const reader = new FileReader();
            reader.onload = async () => {
                await db.ref("messages/" + getRoomId(activeChat)).push({ sender: currentUser, audio: reader.result, time: getNowTime(), reactions: [] });
                playMsgSound();
            };
            reader.readAsDataURL(new Blob(audioChunks, { type: "audio/webm" }));
        };

        mediaRecorder.start(200);
        normalInputBar?.classList.add("hidden");
        voiceRecordingBar?.classList.remove("hidden");
        voiceRecordBtn.classList.add("recording");

        voiceSeconds = 0;
        voiceRecTimer.textContent = "00:00";
        voiceTimerInterval = setInterval(() => {
            voiceSeconds++;
            voiceRecTimer.textContent = `${Math.floor(voiceSeconds / 60).toString().padStart(2, "0")}:${(voiceSeconds % 60).toString().padStart(2, "0")}`;
        }, 1000);
    } catch (err) {
        alert("Разрешите доступ к микрофону в браузере!");
    }
});

cancelVoiceBtn?.addEventListener("click", () => { shouldSendVoice = false; mediaRecorder?.stop(); });
sendVoiceBtn?.addEventListener("click", () => { shouldSendVoice = true; mediaRecorder?.stop(); });
// ================= ФОТО, ЗВУК, ВКЛАДКИ И ПРАВЫЙ ПРОФИЛЬ =================
function openImageViewer(src) {
    const overlay = document.createElement("div");
    overlay.className = "image-lightbox";
    overlay.innerHTML = `<img src="${src}" alt="Фото">`;
    overlay.addEventListener("click", () => overlay.remove());
    document.body.appendChild(overlay);
}

function playMsgSound() {
    try {
        const ctx = new (window.AudioContext || window.webkitAudioContext)();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        if (kivoxSettings.soundType === "none") return;
const freq1 = kivoxSettings.soundType === "cyber" ? 420 : (kivoxSettings.soundType === "crystal" ? 880 : 580);
const freq2 = kivoxSettings.soundType === "cyber" ? 960 : (kivoxSettings.soundType === "crystal" ? 1320 : 880);
osc.frequency.setValueAtTime(freq1, ctx.currentTime);
osc.frequency.exponentialRampToValueAtTime(freq2, ctx.currentTime + 0.08);

        osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.08);
        gain.gain.setValueAtTime(0.08, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.12);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.12);
    } catch (e) {}
}

document.getElementById("chatImageInput")?.addEventListener("change", (e) => {
    const file = e.target.files.item(0);
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
        db.ref("messages/" + getRoomId(activeChat)).push({ sender: currentUser, image: reader.result, time: getNowTime(), reactions: [] });
        playMsgSound();
    };
    reader.readAsDataURL(file);
    e.target.value = "";
});

const emojiBtn = document.getElementById("emojiBtn");
const emojiPicker = document.getElementById("emojiPicker");
emojiBtn?.addEventListener("click", () => emojiPicker.classList.toggle("hidden"));
emojiPicker?.querySelectorAll("span").forEach(span => {
    span.addEventListener("click", () => {
        const symbol = span.dataset.rawEmoji || span.textContent.trim();
        if (symbol) {
            messageInput.value += symbol;
            emojiPicker.classList.add("hidden");
            messageInput.focus();
        }
    });
});

const profilePanel = document.getElementById("profilePanel");
document.getElementById("toggleProfileBtn")?.addEventListener("click", () => profilePanel.classList.toggle("hidden"));
document.getElementById("closeProfileBtn")?.addEventListener("click", () => profilePanel.classList.add("hidden"));


const sideBtns = document.querySelectorAll(".side-btn[data-tab]");
const panelTitle = document.querySelector(".panel-header h2");
sideBtns.forEach(btn => {
    btn.addEventListener("click", () => {
        sideBtns.forEach(b => b.classList.remove("active"));
        btn.classList.add("active");
        const tab = btn.dataset.tab;
        if (tab === "chats") {
            panelTitle.textContent = "Kivox";
            renderChats(searchInput.value);
        } else if (tab === "contacts") {
            panelTitle.textContent = "Контакты";
            chatListEl.innerHTML = "";
            chatsData.filter(c => !c.isGroup).forEach(contact => {
                const div = document.createElement("div");
                div.className = "chat-item";
                div.innerHTML = `<div class="avatar">👤</div><div class="chat-item-info"><div class="chat-item-name">${contact.name}</div><div class="chat-item-last">${contact.status}</div></div>`;
                div.addEventListener("click", () => { sideBtns.item(0).click(); openChat(contact.name); });
                chatListEl.appendChild(div);
            });
        } else if (tab === "channels") {
            panelTitle.textContent = "Каналы";
            chatListEl.innerHTML = `<div class="chat-item"><div class="avatar coral-avatar">📢</div><div class="chat-item-info"><div class="chat-item-name">Новости KIVOX</div><div class="chat-item-last">Официальный канал</div></div></div>`;
        }
    });
});
// ================= ПОЛНЫЙ ПУЛЬТ УПРАВЛЕНИЯ KIVOX (4 РАЗДЕЛА) =================
let kivoxSettings = JSON.parse(localStorage.getItem("kivox_settings") || "null") || {
    accent: "#FF5A5F",
    chatBg: "default",
    customBgImage: "",
    fontSize: "15px",
    bubbleRadius: "18px",
    soundType: "chime",
    invisible: false,
    hidePreview: false,
    pinCode: ""
};

const settingsModal = document.getElementById("settingsModal");
const settingsAvatarPreview = document.getElementById("settingsAvatarPreview");
const setEditName = document.getElementById("setEditName");
const setEditUsername = document.getElementById("setEditUsername");
const setEditThought = document.getElementById("setEditThought");
const setEditBio = document.getElementById("setEditBio");

// Переключение 4 вкладок внутри настроек
document.querySelectorAll(".s-tab-btn").forEach(btn => {
    btn.addEventListener("click", () => {
        document.querySelectorAll(".s-tab-btn").forEach(b => b.classList.remove("active"));
        document.querySelectorAll(".s-tab-pane").forEach(p => p.classList.add("hidden"));
        btn.classList.add("active");
        document.getElementById("stab-" + btn.dataset.stab)?.classList.remove("hidden");
    });
});

// Применение настроек внешнего вида и чата
function applyKivoxSettings() {
    document.documentElement.style.setProperty("--kivox-accent", kivoxSettings.accent);

    messagesContainer.classList.remove("bg-dots", "bg-glow");
    messagesContainer.style.backgroundImage = "";
    if (kivoxSettings.chatBg === "dots") messagesContainer.classList.add("bg-dots");
    else if (kivoxSettings.chatBg === "glow") messagesContainer.classList.add("bg-glow");
    else if (kivoxSettings.chatBg === "custom" && kivoxSettings.customBgImage) {
        messagesContainer.style.backgroundImage = `url(${kivoxSettings.customBgImage})`;
        messagesContainer.style.backgroundSize = "cover";
        messagesContainer.style.backgroundPosition = "center";
    }

    let dynStyle = document.getElementById("kivoxDynamicStyle");
    if (!dynStyle) {
        dynStyle = document.createElement("style");
        dynStyle.id = "kivoxDynamicStyle";
        document.head.appendChild(dynStyle);
    }
    dynStyle.textContent = `.bubble { font-size: ${kivoxSettings.fontSize} !important; border-radius: ${kivoxSettings.bubbleRadius} !important; }`;
}
applyKivoxSettings();

function applyAvatarToElement(el, avatarData, ringClass) {
    if (!el) return;
    el.className = "profile-avatar-big " + (ringClass || "ring-coral");
    if (avatarData) {
        el.textContent = "";
        el.style.backgroundImage = `url(${avatarData})`;
    } else {
        el.style.backgroundImage = "none";
        el.textContent = "👤";
    }
}

function updateRightProfilePanel(chatName) {
    const chat = chatsData.find(c => c.name === chatName);
    if (!chat) return;
    const mySentCount = chat.messages.filter(m => m.isMy).length;
    const rank = mySentCount >= 20 ? "👑 Легенда KIVOX" : (mySentCount >= 5 ? "🔥 Активист" : "⚡ Новичок");

    document.getElementById("profileName").textContent = chat.name;
    document.getElementById("profileStatus").textContent = chat.status;
    document.getElementById("profileBio").textContent = chat.bio || "Участник KIVOX";
    document.getElementById("profileThoughtBubble").textContent = chat.thought || "💭 На связи в KIVOX!";
    document.getElementById("profileMsgCount").textContent = chat.messages.length;
    document.getElementById("profileRank").textContent = rank;
    applyAvatarToElement(document.getElementById("profileBigAvatar"), chat.avatarData, chat.ring);
}
const chatsListSection = document.querySelector(".chat-list-panel:not(#tgSettingsPanel)");
const tgSettingsPanel = document.getElementById("tgSettingsPanel");
const tgSettingsMainMenu = document.getElementById("tgSettingsMainMenu");
const tgSettingsSubViews = document.getElementById("tgSettingsSubViews");
const tgSettingsHeaderTitle = document.getElementById("tgSettingsHeaderTitle");

const tgSubTitles = {
    profile: "Мой профиль",
    design: "Настройки чатов",
    sound: "Уведомления и звуки",
    privacy: "Конфиденциальность"
};

function openTgSubSection(subKey) {
    tgSettingsMainMenu.classList.add("hidden");
    tgSettingsSubViews.classList.remove("hidden");
    document.querySelectorAll(".tg-sub-pane").forEach(p => p.classList.add("hidden"));
    document.getElementById("tgsub-" + subKey)?.classList.remove("hidden");
    tgSettingsHeaderTitle.textContent = tgSubTitles[subKey] || "Настройки";
}

// Открываем Настройки вместо списка чатов (как в Telegram)
document.getElementById("openSettingsBtn")?.addEventListener("click", () => {
    setEditName.value = currentUser;
    setEditUsername.value = myProfile.username || ("@" + currentUser.toLowerCase());
    setEditThought.value = myProfile.thought;
    setEditBio.value = myProfile.bio;
    applyAvatarToElement(settingsAvatarPreview, myProfile.avatarData, myProfile.ring);
    applyAvatarToElement(document.getElementById("tgHeroAvatar"), myProfile.avatarData, myProfile.ring);

    document.getElementById("tgHeroName").textContent = currentUser;
    document.getElementById("tgHeroUsername").textContent = myProfile.username || ("@" + currentUser.toLowerCase());
    document.getElementById("tgHeroStatus").textContent = myProfile.status;

    document.getElementById("chatBgSelect").value = kivoxSettings.chatBg;
    document.getElementById("fontSizeSelect").value = kivoxSettings.fontSize;
    document.getElementById("bubbleRadiusSelect").value = kivoxSettings.bubbleRadius;
    document.getElementById("soundTypeSelect").value = kivoxSettings.soundType;
    document.getElementById("invisibleToggle").checked = kivoxSettings.invisible;
    document.getElementById("hidePreviewToggle").checked = kivoxSettings.hidePreview;
    document.getElementById("pinCodeInput").value = kivoxSettings.pinCode;

    tgSettingsMainMenu.classList.remove("hidden");
    tgSettingsSubViews.classList.add("hidden");
    tgSettingsHeaderTitle.textContent = "Настройки";

    chatsListSection?.classList.add("hidden");
    tgSettingsPanel?.classList.remove("hidden");
});

// Кнопка «← Назад»: из подраздела возвращает в меню настроек, из меню — обратно в чаты
document.getElementById("tgSettingsBackBtn")?.addEventListener("click", () => {
    if (!tgSettingsSubViews.classList.contains("hidden")) {
        tgSettingsSubViews.classList.add("hidden");
        tgSettingsMainMenu.classList.remove("hidden");
        tgSettingsHeaderTitle.textContent = "Настройки";
    } else {
        tgSettingsPanel?.classList.add("hidden");
        chatsListSection?.classList.remove("hidden");
    }
});

// Клик по карточке профиля или по любому пункту меню
document.getElementById("tgOpenProfileSubBtn")?.addEventListener("click", () => openTgSubSection("profile"));
document.querySelectorAll(".tg-menu-row[data-tgsub]").forEach(btn => {
    btn.addEventListener("click", () => openTgSubSection(btn.dataset.tgsub));
});

// Выход из аккаунта внизу меню Telegram-настроек
document.getElementById("tgLogoutBtn")?.addEventListener("click", () => {
    localStorage.removeItem("kivox_user");
    location.reload();
});

// Фото профиля и рамки
document.getElementById("avatarUploadInput")?.addEventListener("change", (e) => {
    const file = e.target.files.item(0);
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
        myProfile.avatarData = reader.result;
        applyAvatarToElement(settingsAvatarPreview, myProfile.avatarData, myProfile.ring);
    };
    reader.readAsDataURL(file);
});

document.querySelectorAll("#stab-profile .ring-dot").forEach(dot => {
    dot.addEventListener("click", () => {
        document.querySelectorAll("#stab-profile .ring-dot").forEach(d => d.classList.remove("active"));
        dot.classList.add("active");
        myProfile.ring = dot.dataset.ring;
        applyAvatarToElement(settingsAvatarPreview, myProfile.avatarData, myProfile.ring);
    });
});

document.querySelectorAll("#statusPills .pill").forEach(pill => {
    pill.addEventListener("click", () => {
        document.querySelectorAll("#statusPills .pill").forEach(p => p.classList.remove("active"));
        pill.classList.add("active");
        myProfile.status = pill.dataset.status;
    });
});

// Акцентные цвета, обои чата и мелодии
document.querySelectorAll("#accentColorSelector .ring-dot").forEach(dot => {
    dot.addEventListener("click", () => {
        document.querySelectorAll("#accentColorSelector .ring-dot").forEach(d => d.classList.remove("active"));
        dot.classList.add("active");
        kivoxSettings.accent = dot.dataset.accent;
        applyKivoxSettings();
    });
});

document.getElementById("chatBgUpload")?.addEventListener("change", (e) => {
    const file = e.target.files.item(0);
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
        kivoxSettings.customBgImage = reader.result;
        kivoxSettings.chatBg = "custom";
        document.getElementById("chatBgSelect").value = "custom";
        applyKivoxSettings();
    };
    reader.readAsDataURL(file);
});

document.getElementById("testSoundBtn")?.addEventListener("click", () => {
    kivoxSettings.soundType = document.getElementById("soundTypeSelect").value;
    playMsgSound();
});

document.getElementById("enableDesktopNotifBtn")?.addEventListener("click", () => {
    if ("Notification" in window) {
        Notification.requestPermission().then(perm => {
            alert(perm === "granted" ? "Уведомления KIVOX включены!" : "Браузер запретил уведомления.");
        });
    }
});

document.getElementById("clearCacheBtn")?.addEventListener("click", () => {
    if (confirm("Очистить локальный кеш сообщений на этом компьютере?")) {
        localStorage.removeItem("kivox_db_cache");
        location.reload();
    }
});

// Сохранение всех 4 разделов настроек
document.getElementById("saveProfileBtn")?.addEventListener("click", () => {
    if (setEditName.value.trim()) currentUser = setEditName.value.trim();
    myProfile.username = setEditUsername.value.trim() || ("@" + currentUser.toLowerCase());
    myProfile.thought = setEditThought.value.trim() || "💭 На связи в KIVOX!";
    myProfile.bio = setEditBio.value.trim() || "Пользователь KIVOX";

    kivoxSettings.chatBg = document.getElementById("chatBgSelect").value;
    kivoxSettings.fontSize = document.getElementById("fontSizeSelect").value;
    kivoxSettings.bubbleRadius = document.getElementById("bubbleRadiusSelect").value;
    kivoxSettings.soundType = document.getElementById("soundTypeSelect").value;
    kivoxSettings.invisible = document.getElementById("invisibleToggle").checked;
    kivoxSettings.hidePreview = document.getElementById("hidePreviewToggle").checked;
    kivoxSettings.pinCode = document.getElementById("pinCodeInput").value.trim();

    localStorage.setItem("kivox_user", currentUser);
    localStorage.setItem("kivox_profile", JSON.stringify(myProfile));
    localStorage.setItem("kivox_settings", JSON.stringify(kivoxSettings));

    applyKivoxSettings();
    renderChats(searchInput.value);

    const safeUserKey = currentUser.replace(/[.#$\[\]]/g, "_");
    db.ref("users/" + safeUserKey).update({
        name: currentUser,
        status: kivoxSettings.invisible ? "⚫ Не в сети" : myProfile.status,
        thought: myProfile.thought,
        bio: myProfile.bio,
        ring: myProfile.ring,
        avatarData: myProfile.avatarData,
        online: !kivoxSettings.invisible
    });

    settingsModal.classList.add("hidden");
    updateRightProfilePanel(activeChat);
});

document.getElementById("themeToggleBtn")?.addEventListener("click", () => document.body.classList.toggle("light-theme"));
document.getElementById("logoutBtn")?.addEventListener("click", () => {
    localStorage.removeItem("kivox_user");
    location.reload();
});

// Блокировка ПИН-кодом при запуске
if (kivoxSettings.pinCode && kivoxSettings.pinCode.length === 4) {
    document.getElementById("pinLockOverlay")?.classList.remove("hidden");
}
document.getElementById("unlockPinBtn")?.addEventListener("click", () => {
    const entered = document.getElementById("unlockPinInput").value.trim();
    if (entered === kivoxSettings.pinCode) {
        document.getElementById("pinLockOverlay").classList.add("hidden");
        document.getElementById("unlockPinInput").value = "";
    } else {
        alert("Неверный ПИН-код!");
    }
});

// ================= МЕНЮ СООБЩЕНИЙ, ЗВОНКИ И ЗАПУСК ВХОДА KIVOX =================
const msgContextMenu = document.getElementById("msgContextMenu");
document.addEventListener("click", (e) => {
    if (msgContextMenu && !msgContextMenu.contains(e.target)) msgContextMenu.classList.add("hidden");
});

document.querySelectorAll("#ctxReactions span").forEach(span => {
    span.addEventListener("click", () => {
        const chat = chatsData.find(c => c.name === activeChat);
        const msg = chat?.messages[contextMsgIndex];
        if (msg && msg.id) {
            const emoji = span.textContent;
            let list = msg.reactions ? [...msg.reactions] : [];
            list = list.includes(emoji) ? list.filter(r => r !== emoji) : [...list, emoji];
            msg.reactions = list;

            // Обновляем только значки реакций у этого сообщения без перерисовки всех сообщений
            const bubble = messagesContainer.querySelector(`.message-row[data-index="${contextMsgIndex}"] .bubble`);
            if (bubble) {
                let rowEl = bubble.querySelector(".msg-reactions-row");
                if (!rowEl && list.length) {
                    rowEl = document.createElement("div");
                    rowEl.className = "msg-reactions-row";
                    bubble.insertBefore(rowEl, bubble.querySelector(".msg-time"));
                }
                if (rowEl) {
                    if (list.length) rowEl.innerHTML = list.map(r => `<span class="reaction-badge">${r}</span>`).join("");
                    else rowEl.remove();
                }
            }

            lastRenderedJson = JSON.stringify(chat.messages);
            db.ref(`messages/${getRoomId(activeChat)}/${msg.id}/reactions`).set(list);


            db.ref(`messages/${getRoomId(activeChat)}/${msg.id}/reactions`).set(list);
        }
        msgContextMenu.classList.add("hidden");
    });
});


document.getElementById("ctxReplyBtn")?.addEventListener("click", () => {
    const chat = chatsData.find(c => c.name === activeChat);
    const msg = chat?.messages[contextMsgIndex];
    if (msg) {
        replyDraftText = (msg.text || "Медиа").slice(0, 45);
        document.getElementById("replyText").textContent = "↩ Ответ на: " + replyDraftText;
        document.getElementById("replyBar").classList.remove("hidden");
        messageInput.focus();
    }
    msgContextMenu.classList.add("hidden");
});

document.getElementById("cancelReplyBtn")?.addEventListener("click", () => {
    replyDraftText = "";
    document.getElementById("replyBar").classList.add("hidden");
});

document.getElementById("ctxPinBtn")?.addEventListener("click", () => {
    const chat = chatsData.find(c => c.name === activeChat);
    const msg = chat?.messages[contextMsgIndex];
    if (msg) {
        document.getElementById("pinnedText").textContent = "📌 Закреплено: " + (msg.text || "Голосовое/Фото").slice(0, 50);
        document.getElementById("pinnedBar").classList.remove("hidden");
    }
    msgContextMenu.classList.add("hidden");
});

document.getElementById("closePinBtn")?.addEventListener("click", () => document.getElementById("pinnedBar").classList.add("hidden"));

document.getElementById("ctxCopyBtn")?.addEventListener("click", () => {
    const chat = chatsData.find(c => c.name === activeChat);
    const msg = chat?.messages[contextMsgIndex];
    if (msg && msg.text) navigator.clipboard.writeText(msg.text);
    msgContextMenu.classList.add("hidden");
});

document.getElementById("ctxDeleteBtn")?.addEventListener("click", () => {
    const chat = chatsData.find(c => c.name === activeChat);
    const msg = chat?.messages[contextMsgIndex];
    const row = messagesContainer.querySelector(`.message-row[data-index="${contextMsgIndex}"]`);
    msgContextMenu.classList.add("hidden");
    if (msg && msg.id && row) {
        row.classList.add("msg-deleting");
        setTimeout(() => db.ref(`messages/${getRoomId(activeChat)}/${msg.id}`).remove(), 320);
    }
});

// Окно звонка
const callModal = document.getElementById("callModal");
let callInterval = null, callSeconds = 0, micOn = true;

document.getElementById("callBtn")?.addEventListener("click", () => {
    document.getElementById("callTargetName").textContent = activeChat;
    document.getElementById("callStatusText").textContent = "📞 Идёт вызов...";
    document.getElementById("callTimerText").classList.add("hidden");
    document.getElementById("acceptCallBtn").classList.remove("hidden");
    document.getElementById("micToggleBtn").classList.add("hidden");
    callModal.classList.remove("hidden");
});

document.getElementById("acceptCallBtn")?.addEventListener("click", () => {
    document.getElementById("callStatusText").textContent = "🎤 Разговор начался";
    document.getElementById("acceptCallBtn").classList.add("hidden");
    document.getElementById("micToggleBtn").classList.remove("hidden");
    callSeconds = 0;
    document.getElementById("callTimerText").textContent = "00:00";
    document.getElementById("callTimerText").classList.remove("hidden");
    clearInterval(callInterval);
    callInterval = setInterval(() => {
        callSeconds++;
        const m = Math.floor(callSeconds / 60).toString().padStart(2, "0");
        const s = (callSeconds % 60).toString().padStart(2, "0");
        document.getElementById("callTimerText").textContent = `${m}:${s}`;
    }, 1000);
});

document.getElementById("micToggleBtn")?.addEventListener("click", function() {
    micOn = !micOn;
    this.textContent = micOn ? "🎙" : "🔇";
});

document.getElementById("endCallBtn")?.addEventListener("click", () => {
    clearInterval(callInterval);
    callModal.classList.add("hidden");
});

// Запуск входа и облачных пользователей
function listenCloudUsers() {
    db.ref("users").on("value", (snapshot) => {
        const users = snapshot.val() || {};
        Object.values(users).forEach(u => {
            if (!u.name || u.name === currentUser) return;
            let chat = chatsData.find(c => c.name === u.name);
            if (!chat) {
                chat = {
                    name: u.name,
                    status: u.online ? (u.status || "🟢 В сети") : "⚫ Не в сети",
                    bio: u.bio || "Участник KIVOX",
                    thought: u.thought || "💭 На связи в KIVOX!",
                    ring: u.ring || "ring-coral",
                    avatarData: u.avatarData || "",
                    isGroup: false,
                    unread: 0,
                    messages: []
                };
                chatsData.push(chat);
            } else {
                chat.status = u.online ? (u.status || "🟢 В сети") : "⚫ Не в сети";
                chat.bio = u.bio || chat.bio;
                chat.thought = u.thought || chat.thought;
                chat.ring = u.ring || chat.ring;
                chat.avatarData = u.avatarData || "";
            }
        });
        renderChats(searchInput.value);
        if (activeChat !== "Общий чат") updateRightProfilePanel(activeChat);
    });
}

function startKivoxSession(userName) {
    currentUser = userName;
    localStorage.setItem("kivox_user", currentUser);

    authScreen.classList.add("hidden");
    appScreen.classList.remove("hidden");

    const safeUserKey = currentUser.replace(/[.#$\[\]]/g, "_");
    db.ref("users/" + safeUserKey).set({
        name: currentUser,
        status: myProfile.status,
        thought: myProfile.thought,
        bio: myProfile.bio,
        ring: myProfile.ring,
        avatarData: myProfile.avatarData,
        online: true
    });

    listenCloudUsers();
    renderChats();
    openChat("Общий чат");
}

authSubmitBtn.addEventListener("click", () => {
    const login = authLogin.value.trim();
    const pass = authPassword.value.trim();
    if (!login || !pass) {
        alert("Заполните логин и пароль!");
        return;
    }
    const name = isRegisterMode && authName.value.trim() ? authName.value.trim() : login;
    startKivoxSession(name);
});

if (currentUser) {
    startKivoxSession(currentUser);
}
// ================= КНОПКА РЕДАКТИРОВАНИЯ И ТРЕК ПРОФИЛЯ =================
document.getElementById("profQuickEditBtn")?.addEventListener("click", () => {
    document.getElementById("openSettingsBtn")?.click();
});

let trackPlaying = false;
let trackInterval = null;
const playProfileTrackBtn = document.getElementById("playProfileTrackBtn");

playProfileTrackBtn?.addEventListener("click", () => {
    if (!trackPlaying) {
        trackPlaying = true;
        playProfileTrackBtn.textContent = "⏸ Пауза";
        const notes = [220, 261.63, 329.63, 392.00, 329.63, 261.63];
        let step = 0;
        trackInterval = setInterval(() => {
            try {
                const ctx = new (window.AudioContext || window.webkitAudioContext)();
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();
                osc.type = "triangle";
                osc.frequency.setValueAtTime(notes[step % notes.length], ctx.currentTime);
                gain.gain.setValueAtTime(0.06, ctx.currentTime);
                gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
                osc.connect(gain);
                gain.connect(ctx.destination);
                osc.start();
                osc.stop(ctx.currentTime + 0.35);
                step++;
            } catch (e) {}
        }, 380);
    } else {
        trackPlaying = false;
        playProfileTrackBtn.textContent = "▶ Играть";
        clearInterval(trackInterval);
    }
});
// ================= ФИКС СТРОКИ ВВОДА, НАСТРОЕК И ПОИСКА КОНТАКТА =================
document.querySelector(".input-bar")?.classList.remove("hidden");
document.getElementById("voiceRecordingBar")?.classList.add("hidden");

// Универсальное открытие панели настроек (работает с любым ID: kv или tg)
const settingsBtnFixed = document.getElementById("openSettingsBtn");
const settingsPanelFixed = document.getElementById("kvSettingsPanel") || document.getElementById("tgSettingsPanel");
const chatPanelFixed = document.querySelector(".chat-list-panel:not(#kvSettingsPanel):not(#tgSettingsPanel)");

settingsBtnFixed?.addEventListener("click", () => {
    if (!settingsPanelFixed) return;
    chatPanelFixed?.classList.add("hidden");
    settingsPanelFixed.classList.remove("hidden");

    const mainM = document.getElementById("kvSettingsMainMenu") || document.getElementById("tgSettingsMainMenu");
    const subM = document.getElementById("kvSettingsSubViews") || document.getElementById("tgSettingsSubViews");
    mainM?.classList.remove("hidden");
    subM?.classList.add("hidden");
});

(document.getElementById("kvSettingsBackBtn") || document.getElementById("tgSettingsBackBtn"))?.addEventListener("click", () => {
    const subM = document.getElementById("kvSettingsSubViews") || document.getElementById("tgSettingsSubViews");
    const mainM = document.getElementById("kvSettingsMainMenu") || document.getElementById("tgSettingsMainMenu");
    if (subM && !subM.classList.contains("hidden")) {
        subM.classList.add("hidden");
        mainM?.classList.remove("hidden");
    } else {
        settingsPanelFixed?.classList.add("hidden");
        chatPanelFixed?.classList.remove("hidden");
    }
});

// Красивое добавление контакта по @username или номеру телефона
const addContactModal = document.getElementById("addContactModal");
const contactQueryInput = document.getElementById("contactQueryInput");
const contactAliasInput = document.getElementById("contactAliasInput");

document.getElementById("newChatBtn")?.replaceWith(document.getElementById("newChatBtn").cloneNode(true));
document.getElementById("newChatBtn")?.addEventListener("click", () => {
    contactQueryInput.value = "";
    contactAliasInput.value = "";
    addContactModal?.classList.remove("hidden");
    contactQueryInput?.focus();
});

document.getElementById("closeAddContactBtn")?.addEventListener("click", () => {
    addContactModal?.classList.add("hidden");
});

document.getElementById("confirmAddContactBtn")?.addEventListener("click", () => {
    const query = contactQueryInput.value.trim();
    if (!query) {
        alert("Введите @username или номер телефона!");
        return;
    }
    const isPhone = /^[+\d\s()-]{6,}$/.test(query);
    const cleanHandle = isPhone ? query : (query.startsWith("@") ? query : "@" + query);
    const displayName = contactAliasInput.value.trim() || cleanHandle;

    let existing = chatsData.find(c => c.name === displayName || c.handle === cleanHandle);
    if (!existing) {
        existing = {
            name: displayName,
            handle: cleanHandle,
            status: "🟢 В сети",
            bio: isPhone ? `Телефон: ${cleanHandle}` : `Username: ${cleanHandle}`,
            thought: "💭 На связи в KIVOX!",
            ring: "ring-coral",
            avatarData: "",
            isGroup: false,
            messages: []
        };
        chatsData.push(existing);
    }

    addContactModal?.classList.add("hidden");
    openChat(existing.name);
});
// ================= ОТДЕЛЬНОЕ ОКНО НАСТРОЕК И УМНЫЕ КОНТАКТЫ KIVOX =================
const kvSettingsModal = document.getElementById("kvSettingsModal");
const kvModalSectionTitle = document.getElementById("kvModalSectionTitle");
const kvSectionNames = {
    profile: "Мой профиль",
    design: "Чаты и вид",
    sound: "Звуки и уведомления",
    privacy: "Конфиденциальность",
    system: "Память и клавиши"
};

// Переключение разделов в левом меню отдельного окна настроек
document.querySelectorAll(".kv-nav-btn[data-kvtab]").forEach(btn => {
    btn.addEventListener("click", () => {
        document.querySelectorAll(".kv-nav-btn").forEach(b => b.classList.remove("active"));
        btn.classList.add("active");
        const tabKey = btn.dataset.kvtab;
        document.querySelectorAll(".kv-tab-pane").forEach(p => p.classList.add("hidden"));
        document.getElementById("kvtab-" + tabKey)?.classList.remove("hidden");
        if (kvModalSectionTitle) kvModalSectionTitle.textContent = kvSectionNames[tabKey] || "Настройки";
    });
});

// Открытие и закрытие отдельного окна настроек
const openSetBtn = document.getElementById("openSettingsBtn");
if (openSetBtn) {
    const cleanSetBtn = openSetBtn.cloneNode(true);
    openSetBtn.replaceWith(cleanSetBtn);
    cleanSetBtn.addEventListener("click", () => {
        setEditName.value = currentUser;
        setEditUsername.value = myProfile.username || ("@" + currentUser.toLowerCase());
        setEditThought.value = myProfile.thought;
        setEditBio.value = myProfile.bio;
        applyAvatarToElement(settingsAvatarPreview, myProfile.avatarData, myProfile.ring);
        applyAvatarToElement(document.getElementById("kvHeroAvatar"), myProfile.avatarData, myProfile.ring);

        document.getElementById("kvHeroName").textContent = currentUser;
        document.getElementById("kvHeroUsername").textContent = myProfile.username || ("@" + currentUser.toLowerCase());

        document.getElementById("chatBgSelect").value = kivoxSettings.chatBg;
        document.getElementById("fontSizeSelect").value = kivoxSettings.fontSize;
        document.getElementById("bubbleRadiusSelect").value = kivoxSettings.bubbleRadius;
        document.getElementById("soundTypeSelect").value = kivoxSettings.soundType;
        document.getElementById("invisibleToggle").checked = kivoxSettings.invisible;
        document.getElementById("hidePreviewToggle").checked = kivoxSettings.hidePreview;
        document.getElementById("pinCodeInput").value = kivoxSettings.pinCode;

        kvSettingsModal?.classList.remove("hidden");
    });
}

document.getElementById("closeKvSettingsBtn")?.addEventListener("click", () => kvSettingsModal?.classList.add("hidden"));
document.getElementById("kvLogoutBtn")?.addEventListener("click", () => { localStorage.removeItem("kivox_user"); location.reload(); });
document.getElementById("saveProfileBtn")?.addEventListener("click", () => kvSettingsModal?.classList.add("hidden"));

// Скачать текущий чат в текстовый файл (.txt)
document.getElementById("exportChatTxtBtn")?.addEventListener("click", () => {
    const chat = chatsData.find(c => c.name === activeChat);
    if (!chat || !chat.messages.length) {
        alert("В этом чате пока нет сообщений для экспорта!");
        return;
    }
    const lines = chat.messages.map(m => `[${m.time}] ${m.sender}: ${m.text || (m.audio ? "[Голосовое]" : "[Фото]")}`);
    const blob = new Blob([lines.join("\n")], { type: "text/plain;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `KIVOX_${activeChat}.txt`;
    a.click();
});

// Умное окно добавления контакта (переключение @username / телефон + живой предпросмотр)
let contactSearchMode = "username";
const modeUserBtn = document.getElementById("modeUserBtn");
const modePhoneBtn = document.getElementById("modePhoneBtn");
const contactQueryLabel = document.getElementById("contactQueryLabel");
const contactTagSelect = document.getElementById("contactTagSelect");

function updateContactPreview() {
    const q = contactQueryInput?.value.trim() || (contactSearchMode === "username" ? "@username" : "+7 999 000-00-00");
    const alias = contactAliasInput?.value.trim() || "Новый собеседник";
    const tag = contactTagSelect?.value || "Друг";
    if (document.getElementById("previewContactName")) document.getElementById("previewContactName").textContent = alias;
    if (document.getElementById("previewContactSub")) document.getElementById("previewContactSub").textContent = `${q} • ${tag}`;
}

modeUserBtn?.addEventListener("click", () => {
    contactSearchMode = "username";
    modeUserBtn.classList.add("active");
    modePhoneBtn?.classList.remove("active");
    if (contactQueryLabel) contactQueryLabel.textContent = "Введите @username собеседника";
    if (contactQueryInput) contactQueryInput.placeholder = "@alex_kivox";
    updateContactPreview();
});

modePhoneBtn?.addEventListener("click", () => {
    contactSearchMode = "phone";
    modePhoneBtn.classList.add("active");
    modeUserBtn?.classList.remove("active");
    if (contactQueryLabel) contactQueryLabel.textContent = "Введите номер телефона";
    if (contactQueryInput) contactQueryInput.placeholder = "+7 999 123-45-67";
    updateContactPreview();
});

contactQueryInput?.addEventListener("input", updateContactPreview);
contactAliasInput?.addEventListener("input", updateContactPreview);
contactTagSelect?.addEventListener("change", updateContactPreview);
// ================= ГАРАНТИРОВАННОЕ КОНТЕКСТНОЕ МЕНЮ ПО ПРАВОМУ КЛИКУ =================
messagesContainer.addEventListener("contextmenu", (e) => {
    const row = e.target.closest(".message-row");
    if (!row) return;
    e.preventDefault();
    e.stopPropagation();

    contextMsgIndex = Number(row.dataset.index);
    const menu = document.getElementById("msgContextMenu");
    if (!menu) return;

    menu.classList.remove("hidden");
    menu.style.display = "flex";
    menu.style.left = Math.min(e.clientX, window.innerWidth - 230) + "px";
    menu.style.top = Math.min(e.clientY, window.innerHeight - 250) + "px";
});

document.addEventListener("click", (e) => {
    const menu = document.getElementById("msgContextMenu");
    if (menu && !menu.contains(e.target)) {
        menu.classList.add("hidden");
        menu.style.display = "none";
    }
});

// Исправляем клик по реакциям в контекстном меню (с учётом SVG-иконок)
document.querySelectorAll("#ctxReactions span").forEach(span => {
    const cleanSpan = span.cloneNode(true);
    span.replaceWith(cleanSpan);
    cleanSpan.addEventListener("click", () => {
        const chat = chatsData.find(c => c.name === activeChat);
        const msg = chat?.messages[contextMsgIndex];
        const emoji = cleanSpan.dataset.rawEmoji || cleanSpan.textContent.trim();
        if (msg && msg.id && emoji) {
            let list = msg.reactions ? [...msg.reactions] : [];
            list = list.includes(emoji) ? list.filter(r => r !== emoji) : [...list, emoji];
            msg.reactions = list;
            lastRenderedJson = JSON.stringify(chat.messages);
            renderMessages(chat);
            db.ref(`messages/${getRoomId(activeChat)}/${msg.id}/reactions`).set(list);
        }
        const menu = document.getElementById("msgContextMenu");
        if (menu) { menu.classList.add("hidden"); menu.style.display = "none"; }
    });
});
// ================= ЖЕЛЕЗОБЕТОННОЕ МЕНЮ ПО ПРАВОМУ И ДВОЙНОМУ КЛИКУ =================
function ensureKivoxMsgMenu() {
    let menu = document.getElementById("msgContextMenu");
    if (!menu) {
        menu = document.createElement("div");
        menu.id = "msgContextMenu";
        menu.className = "msg-context-menu hidden";
        menu.innerHTML = `
            <div class="ctx-reactions" id="ctxReactions">
                <span data-raw-emoji="❤️">❤️</span>
                <span data-raw-emoji="👍">👍</span>
                <span data-raw-emoji="🔥">🔥</span>
                <span data-raw-emoji="😂">😂</span>
                <span data-raw-emoji="😮">😮</span>
                <span data-raw-emoji="😢">😢</span>
            </div>
            <div class="ctx-divider"></div>
            <button id="ctxReplyBtn">↩ Ответить</button>
            <button id="ctxPinBtn">📌 Закрепить</button>
            <button id="ctxCopyBtn">📋 Копировать</button>
            <button id="ctxDeleteBtn" class="danger">🗑 Удалить</button>
        `;
        document.body.appendChild(menu);

        // Реакции
        menu.querySelectorAll("#ctxReactions span").forEach(span => {
            span.addEventListener("click", () => {
                const chat = chatsData.find(c => c.name === activeChat);
                const msg = chat?.messages[contextMsgIndex];
                const emoji = span.dataset.rawEmoji || span.textContent.trim();
                if (msg && msg.id && emoji) {
                    let list = msg.reactions ? [...msg.reactions] : [];
                    list = list.includes(emoji) ? list.filter(r => r !== emoji) : [...list, emoji];
                    msg.reactions = list;
                    lastRenderedJson = JSON.stringify(chat.messages);
                    renderMessages(chat);
                    db.ref(`messages/${getRoomId(activeChat)}/${msg.id}/reactions`).set(list);
                }
                menu.classList.add("hidden");
                menu.style.display = "none";
            });
        });

        // Ответить
        menu.querySelector("#ctxReplyBtn").addEventListener("click", () => {
            const chat = chatsData.find(c => c.name === activeChat);
            const msg = chat?.messages[contextMsgIndex];
            if (msg) {
                replyDraftText = (msg.text || "Медиа").slice(0, 45);
                document.getElementById("replyText").textContent = "↩ Ответ на: " + replyDraftText;
                document.getElementById("replyBar").classList.remove("hidden");
                messageInput.focus();
            }
            menu.classList.add("hidden");
            menu.style.display = "none";
        });

        // Закрепить
        menu.querySelector("#ctxPinBtn").addEventListener("click", () => {
            const chat = chatsData.find(c => c.name === activeChat);
            const msg = chat?.messages[contextMsgIndex];
            if (msg) {
                document.getElementById("pinnedText").textContent = "📌 Закреплено: " + (msg.text || "Голосовое/Фото").slice(0, 50);
                document.getElementById("pinnedBar").classList.remove("hidden");
            }
            menu.classList.add("hidden");
            menu.style.display = "none";
        });

        // Копировать
        menu.querySelector("#ctxCopyBtn").addEventListener("click", () => {
            const chat = chatsData.find(c => c.name === activeChat);
            const msg = chat?.messages[contextMsgIndex];
            if (msg && msg.text) navigator.clipboard.writeText(msg.text);
            menu.classList.add("hidden");
            menu.style.display = "none";
        });

        // Удалить
        menu.querySelector("#ctxDeleteBtn").addEventListener("click", () => {
            const chat = chatsData.find(c => c.name === activeChat);
            const msg = chat?.messages[contextMsgIndex];
            const row = messagesContainer.querySelector(`.message-row[data-index="${contextMsgIndex}"]`);
            menu.classList.add("hidden");
            menu.style.display = "none";
            if (msg && msg.id) {
                row?.classList.add("msg-deleting");
                setTimeout(() => db.ref(`messages/${getRoomId(activeChat)}/${msg.id}`).remove(), 250);
            }
        });
    }
    return menu;
}

function showKivoxMsgMenu(x, y, row) {
    const menu = ensureKivoxMsgMenu();
    const allRows = Array.from(messagesContainer.querySelectorAll(".message-row"));
    contextMsgIndex = row.dataset.index !== undefined ? Number(row.dataset.index) : allRows.indexOf(row);

    menu.classList.remove("hidden");
    menu.style.setProperty("display", "flex", "important");
    menu.style.setProperty("z-index", "99999", "important");
    menu.style.left = Math.min(x, window.innerWidth - 235) + "px";
    menu.style.top = Math.min(y, window.innerHeight - 260) + "px";
}


// Перехватываем правый клик на самом верхнем уровне (фаза capture = true)
document.addEventListener("contextmenu", (e) => {
    const row = e.target.closest(".message-row, .bubble");
    if (!row) return;
    const msgRow = row.classList.contains("message-row") ? row : row.closest(".message-row");
    if (!msgRow) return;

    e.preventDefault();
    e.stopImmediatePropagation();
    showKivoxMsgMenu(e.clientX, e.clientY, msgRow);
}, true);

// Дополнительно: открытие того же меню по двойному клику на сообщение
document.addEventListener("dblclick", (e) => {
    const row = e.target.closest(".message-row, .bubble");
    if (!row) return;
    const msgRow = row.classList.contains("message-row") ? row : row.closest(".message-row");
    if (msgRow) showKivoxMsgMenu(e.clientX, e.clientY, msgRow);
}, true);
