// ================= КУСОЧЕК А: МОБИЛЬНЫЙ ЧАТ И УПРАВЛЕНИЕ КАНАЛОМ =================
window.addEventListener("DOMContentLoaded", () => {
    const appScreen = document.getElementById("appScreen");
    const headerInfo = document.querySelector(".chat-header-info");
    const headerActions = document.querySelector(".chat-header-actions");
    const inputBar = document.querySelector(".input-bar");

    if (headerInfo && !document.getElementById("kvMobileBack")) {
        const backBtn = document.createElement("button");
        backBtn.id = "kvMobileBack";
        backBtn.className = "icon-action mobile-only";
        backBtn.textContent = "←";
        backBtn.style.marginRight = "8px";
        backBtn.addEventListener("click", () => appScreen?.classList.remove("mobile-chat-open"));
        headerInfo.prepend(backBtn);
    }

    if (typeof window.openChat === "function") {
        const origOpen = window.openChat;
        window.openChat = function(chatName) {
            origOpen(chatName);
            if (window.innerWidth <= 768) appScreen?.classList.add("mobile-chat-open");
            updateChannelUI(chatName);
        };
    }

    const chBtn = document.createElement("button");
    chBtn.className = "icon-btn hidden";
    chBtn.textContent = "⚙";
    headerActions?.prepend(chBtn);

    const readonlyNote = document.createElement("div");
    readonlyNote.className = "hidden";
    readonlyNote.style.cssText = "padding:12px;text-align:center;font-size:13px;color:var(--text-mocha);background:var(--milk-bg);border-top:1px solid var(--border-latte);";
    readonlyNote.textContent = "Публикация постов доступна только владельцу канала";
    inputBar?.insertAdjacentElement("afterend", readonlyNote);

    const chModal = document.createElement("div");
    chModal.className = "modal-mask hidden";
    chModal.innerHTML = `<div class="modal-panel" style="width:350px;"><header class="modal-top"><h3>Управление каналом</h3><button id="kvCloseChModal" class="icon-action">✕</button></header><input type="text" id="kvChNameInput" class="field-input" placeholder="Название"><input type="text" id="kvChBioInput" class="field-input" placeholder="Описание"><label style="display:flex;justify-content:space-between;font-size:13px;padding:6px 0;"><span>Разрешить писать подписчикам</span><input type="checkbox" id="kvChAllowWrite"></label><button id="kvSaveChBtn" class="btn-primary" style="width:100%;">Сохранить</button></div>`;
    document.body.appendChild(chModal);

    function updateChannelUI(name) {
        const chatObj = chatsData.find(c => c.name === name);
        const isCh = name.startsWith("Канал:") || chatObj?.isChannel;
        chBtn.classList.toggle("hidden", !isCh || (chatObj.owner && chatObj.owner !== currentUser));
        if (!isCh) { inputBar?.classList.remove("hidden"); readonlyNote.classList.add("hidden"); return; }
        if (!chatObj.owner) chatObj.owner = currentUser;
        const canPost = (chatObj.owner === currentUser) || Boolean(chatObj.allowSubscribersPost);
        inputBar?.classList.toggle("hidden", !canPost);
        readonlyNote.classList.toggle("hidden", canPost);
    }

    chBtn.addEventListener("click", () => {
        const c = chatsData.find(x => x.name === activeChat);
        if (!c) return;
        document.getElementById("kvChNameInput").value = c.name.replace(/^Канал:\s*/, "");
        document.getElementById("kvChBioInput").value = c.bio || "";
        document.getElementById("kvChAllowWrite").checked = Boolean(c.allowSubscribersPost);
        chModal.classList.remove("hidden");
    });
    document.getElementById("kvCloseChModal")?.addEventListener("click", () => chModal.classList.add("hidden"));
    document.getElementById("kvSaveChBtn")?.addEventListener("click", () => {
        const c = chatsData.find(x => x.name === activeChat);
        if (!c) return;
        const t = document.getElementById("kvChNameInput").value.trim();
        if (t) { c.name = "Канал: " + t; activeChat = c.name; }
        c.bio = document.getElementById("kvChBioInput").value.trim();
        c.allowSubscribersPost = document.getElementById("kvChAllowWrite").checked;
        if (typeof saveUserPersonalChats === "function") saveUserPersonalChats();
        chModal.classList.add("hidden"); renderChats(); openChat(activeChat);
    });
});
// ================= КУСОЧЕК Б: НАСТОЯЩИЕ ГОЛОСОВЫЕ ЗВОНКИ =================
window.addEventListener("DOMContentLoaded", () => {
    const callModal = document.createElement("div");
    callModal.className = "modal-mask hidden";
    callModal.innerHTML = `<div class="modal-panel" style="width:300px;text-align:center;"><h3 id="kvCallPeer">Собеседник</h3><p id="kvCallState" style="font-size:13px;color:var(--text-mocha);margin:8px 0 14px;">Соединение...</p><div style="display:flex;gap:10px;justify-content:center;"><button id="kvCallAccept" class="btn-primary hidden" style="background:#4E7A53;">Ответить</button><button id="kvCallEnd" class="btn-primary" style="background:#8C2D19;">Завершить</button></div></div>`;
    document.body.appendChild(callModal);

    let pc = null, stream = null, callRoom = null;
    const audioEl = document.createElement("audio");
    audioEl.autoplay = true;
    document.body.appendChild(audioEl);

    async function initRTC(room, caller) {
        pc = new RTCPeerConnection({ iceServers: [{ urls: "stun:://google.com" }] });
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        stream.getTracks().forEach(tr => pc.addTrack(tr, stream));
        pc.ontrack = e => { audioEl.srcObject = e.streams[0]; };
        pc.onicecandidate = e => { if (e.candidate) db.ref(`calls/${room}/ice_${caller ? "c" : "a"}_${Date.now()}`).set(e.candidate.toJSON()); };
        db.ref(`calls/${room}`).on("value", async snap => {
            const d = snap.val();
            if (!d || !pc) return;
            for (const [k, v] of Object.entries(d)) {
                if (caller && k === "answer" && !pc.currentRemoteDescription) {
                    await pc.setRemoteDescription(new RTCSessionDescription(v));
                    document.getElementById("kvCallState").textContent = "Идёт голосовой звонок";
                }
                if (k.startsWith(caller ? "ice_a_" : "ice_c_")) try { await pc.addIceCandidate(new RTCIceCandidate(v)); } catch (e) {}
            }
        });
    }

    function endCall() {
        stream?.getTracks().forEach(t => t.stop());
        pc?.close();
        if (callRoom) db.ref(`calls/${callRoom}`).remove();
        stream = null; pc = null; callRoom = null;
        callModal.classList.add("hidden");
    }

    const oldCall = document.getElementById("callBtn");
    if (oldCall) {
        const newCall = oldCall.cloneNode(true);
        oldCall.replaceWith(newCall);
        newCall.addEventListener("click", async () => {
            if (!activeChat || activeChat === "Общий чат") return kvToast("Выберите личный чат для звонка", true);
            callRoom = typeof getRoomId === "function" ? getRoomId(activeChat) : activeChat;
            document.getElementById("kvCallPeer").textContent = activeChat;
            document.getElementById("kvCallState").textContent = "Вызов собеседника...";
            document.getElementById("kvCallAccept").classList.add("hidden");
            callModal.classList.remove("hidden");
            try {
                await initRTC(callRoom, true);
                const offer = await pc.createOffer();
                await pc.setLocalDescription(offer);
                await db.ref(`calls/${callRoom}/offer`).set({ sdp: offer.sdp, type: offer.type, from: currentUser, to: activeChat, ts: Date.now() });
            } catch (e) { kvToast("Нет доступа к микрофону", true); endCall(); }
        });
    }

    setInterval(async () => {
        if (!currentUser || pc) return;
        try {
            const res = await fetch(`${SUPABASE_URL}/rest/v1/kivox_store?path=like.calls/%25/offer`, { headers: supaHeaders });
            if (!res.ok) return;
            const rows = await res.json();
            const inc = rows.find(r => r.data && r.data.to === currentUser && (Date.now() - r.data.ts) < 25000);
            if (inc) {
                callRoom = inc.path.split("/")[1];
                document.getElementById("kvCallPeer").textContent = inc.data.from;
                document.getElementById("kvCallState").textContent = "Входящий голосовой звонок";
                const accBtn = document.getElementById("kvCallAccept");
                accBtn.classList.remove("hidden");
                callModal.classList.remove("hidden");
                accBtn.onclick = async () => {
                    accBtn.classList.add("hidden");
                    document.getElementById("kvCallState").textContent = "Подключение...";
                    await initRTC(callRoom, false);
                    await pc.setRemoteDescription(new RTCSessionDescription(inc.data));
                    const ans = await pc.createAnswer();
                    await pc.setLocalDescription(ans);
                    await db.ref(`calls/${callRoom}/answer`).set({ sdp: ans.sdp, type: ans.type });
                    document.getElementById("kvCallState").textContent = "Идёт голосовой звонок";
                };
            }
        } catch (e) {}
    }, 2500);

    document.getElementById("kvCallEnd")?.addEventListener("click", endCall);
});
// ================= ПРИНУДИТЕЛЬНАЯ УСТАНОВКА ФОНА С ИГРУШКАМИ И ЗВЕРЯТАМИ =================
window.addEventListener("DOMContentLoaded", () => {
    const svgPattern = `url("data:image/svg+xml,%3Csvg xmlns='http://w3.org' width='220' height='220' viewBox='0 0 220 220'%3E%3Cg fill='none' stroke='%238C583A' stroke-width='2' stroke-opacity='0.38' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M30 45 L25 32 L36 38 Q42 36 48 38 L59 32 L54 45 Q58 54 52 61 Q42 66 32 61 Q26 54 30 45 Z'/%3E%3Ccircle cx='37' cy='48' r='1.6' fill='%238C583A'/%3E%3Ccircle cx='47' cy='48' r='1.6' fill='%238C583A'/%3E%3Crect x='125' y='28' width='44' height='26' rx='12'/%3E%3Cpath d='M137 37 v8 M133 41 h8'/%3E%3Ccircle cx='156' cy='38' r='1.8' fill='%238C583A'/%3E%3Ccircle cx='161' cy='43' r='1.8' fill='%238C583A'/%3E%3Ccircle cx='155' cy='145' r='14'/%3E%3Ccircle cx='143' cy='133' r='5'/%3E%3Ccircle cx='167' cy='133' r='5'/%3E%3Ccircle cx='155' cy='148' r='4'/%3E%3Crect x='35' y='130' width='28' height='28' rx='6' transform='rotate(-12 49 144)'/%3E%3Ccircle cx='44' cy='139' r='1.8' fill='%238C583A'/%3E%3Ccircle cx='54' cy='149' r='1.8' fill='%238C583A'/%3E%3Cpath d='M95 95 Q105 75 115 95 L112 112 L98 112 Z'/%3E%3Ccircle cx='105' cy='96' r='2.5'/%3E%3Ccircle cx='185' cy='92' r='9'/%3E%3Cpath d='M177 89 Q185 95 193 89'/%3E%3Cpath d='M85 182 l2 5 h5 l-4 3 l1.5 5 l-4.5 -3 l-4.5 3 l1.5 -5 l-4 -3 h5 z'/%3E%3C/g%3E%3C/svg%3E")`;
    const styleTag = document.createElement("style");
    styleTag.textContent = `
        body, #appScreen { background: #EFE6DC ${svgPattern} repeat !important; }
        .messages-container { background: transparent !important; }
        .chat-area, .chat-list-panel, .sidebar { background: rgba(255, 253, 249, 0.65) !important; backdrop-filter: blur(6px) !important; }
    `;
    document.head.appendChild(styleTag);
});
