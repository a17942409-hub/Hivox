// ================= ЧАСТЬ 1: ФИКС ВХОДА В ЧАТ И УПРАВЛЕНИЕ КАНАЛОМ =================
window.addEventListener("DOMContentLoaded", () => {
    const appScreen = document.getElementById("appScreen");
    const inputBar = document.querySelector(".input-bar");
    const chatHeaderActions = document.querySelector(".chat-header > div:last-child") || document.querySelector(".chat-header");

    // 1. Жёсткий фикс входа в чат на телефоне и ПК
    if (typeof window.openChat === "function") {
        const origOpenChat = window.openChat;
        window.openChat = function(chatName) {
            origOpenChat(chatName);
            if (window.innerWidth <= 768 && appScreen) {
                appScreen.classList.add("mobile-chat-open");
            }
            applyChannelPermissions(chatName);
        };
    }

    document.getElementById("openSettingsBtn")?.addEventListener("click", () => {
        appScreen?.classList.remove("mobile-chat-open");
    });

    // 2. Настройки канала для владельца
    const channelManageBtn = document.createElement("button");
    channelManageBtn.className = "icon-btn hidden";
    channelManageBtn.title = "Управление каналом";
    channelManageBtn.innerHTML = "⚙️";
    chatHeaderActions?.prepend(channelManageBtn);

    const readonlyBanner = document.createElement("div");
    readonlyBanner.className = "channel-readonly-banner hidden";
    readonlyBanner.textContent = "📢 Публикация сообщений доступна только владельцу канала";
    inputBar?.insertAdjacentElement("afterend", readonlyBanner);

    const chModal = document.createElement("div");
    chModal.className = "modal-overlay hidden";
    chModal.innerHTML = `
        <div class="modal-card" style="width: 370px;">
            <div class="modal-header">
                <h3>Управление каналом</h3>
                <button class="icon-btn" id="closeChManageBtn">✕</button>
            </div>
            <div class="dlix-field"><label>Название канала</label><input type="text" id="chEditTitle"></div>
            <div class="dlix-field"><label>Описание канала</label><input type="text" id="chEditBio"></div>
            <div class="settings-item">
                <div><strong>Разрешить писать подписчикам</strong><div style="font-size:11px; color:var(--text-mocha);">Если выкл. — посты публикует только владелец</div></div>
                <input type="checkbox" id="chAllowPostToggle" class="kivox-switch">
            </div>
            <button class="btn-coral" id="saveChSettingsBtn" style="width:100%;">💾 Сохранить настройки канала</button>
        </div>
    `;
    document.body.appendChild(chModal);

    function applyChannelPermissions(chatName) {
        const chatObj = chatsData.find(c => c.name === chatName);
        const isChannel = chatName.startsWith("Канал:") || chatObj?.isChannel;
        if (!isChannel) {
            channelManageBtn.classList.add("hidden");
            inputBar?.classList.remove("hidden");
            readonlyBanner.classList.add("hidden");
            return;
        }
        if (!chatObj.owner) chatObj.owner = currentUser;
        const isOwner = chatObj.owner === currentUser;

        channelManageBtn.classList.toggle("hidden", !isOwner);
        const canWrite = isOwner || Boolean(chatObj.allowSubscribersPost);
        inputBar?.classList.toggle("hidden", !canWrite);
        readonlyBanner.classList.toggle("hidden", canWrite);
    }

    channelManageBtn.addEventListener("click", () => {
        const chatObj = chatsData.find(c => c.name === activeChat);
        if (!chatObj) return;
        document.getElementById("chEditTitle").value = chatObj.name.replace(/^Канал:\s*/, "");
        document.getElementById("chEditBio").value = chatObj.bio || "";
        document.getElementById("chAllowPostToggle").checked = Boolean(chatObj.allowSubscribersPost);
        chModal.classList.remove("hidden");
    });

    document.getElementById("closeChManageBtn")?.addEventListener("click", () => chModal.classList.add("hidden"));

    document.getElementById("saveChSettingsBtn")?.addEventListener("click", () => {
        const chatObj = chatsData.find(c => c.name === activeChat);
        if (!chatObj) return;
        const newTitle = document.getElementById("chEditTitle").value.trim();
        if (newTitle) {
            chatObj.name = "Канал: " + newTitle;
            activeChat = chatObj.name;
        }
        chatObj.bio = document.getElementById("chEditBio").value.trim();
        chatObj.allowSubscribersPost = document.getElementById("chAllowPostToggle").checked;
        if (typeof saveUserPersonalChats === "function") saveUserPersonalChats();
        chModal.classList.add("hidden");
        renderChats();
        openChat(activeChat);
    });
});
// ================= ЧАСТЬ 2: НАСТОЯЩИЕ ГОЛОСОВЫЕ ЗВОНКИ (WEBRTC) =================
window.addEventListener("DOMContentLoaded", () => {
    let peerConn = null, localStream = null, activeCallRoom = null;
    const remoteAudio = document.createElement("audio");
    remoteAudio.autoplay = true;
    document.body.appendChild(remoteAudio);

    const rtcConfig = { iceServers: [{ urls: "stun:://google.com" }] };

    async function setupPeerConnection(roomId, isCaller) {
        peerConn = new RTCPeerConnection(rtcConfig);
        localStream = await navigator.mediaDevices.getUserMedia({ audio: true });
        localStream.getTracks().forEach(track => peerConn.addTrack(track, localStream));

        peerConn.ontrack = (e) => { remoteAudio.srcObject = e.streams[0]; };
        peerConn.onicecandidate = (e) => {
            if (e.candidate) db.ref(`calls/${roomId}/ice_${isCaller ? "caller" : "callee"}_${Date.now()}`).set(e.candidate.toJSON());
        };

        db.ref(`calls/${roomId}`).on("value", async (snap) => {
            const data = snap.val();
            if (!data || !peerConn) return;
            for (const [k, val] of Object.entries(data)) {
                if (isCaller && k === "answer" && !peerConn.currentRemoteDescription) {
                    await peerConn.setRemoteDescription(new RTCSessionDescription(val));
                    const st = document.getElementById("callStatusText");
                    if (st) st.textContent = "🔊 Идёт голосовой разговор";
                }
                if (k.startsWith(isCaller ? "ice_callee_" : "ice_caller_")) {
                    try { await peerConn.addIceCandidate(new RTCIceCandidate(val)); } catch (err) {}
                }
            }
        });
    }

    function stopWebRTCCall() {
        if (localStream) localStream.getTracks().forEach(t => t.stop());
        if (peerConn) peerConn.close();
        if (activeCallRoom) db.ref(`calls/${activeCallRoom}`).remove();
        localStream = null; peerConn = null; activeCallRoom = null;
    }

    const oldCallBtn = document.getElementById("startCallBtn");
    if (oldCallBtn) {
        const realCallBtn = oldCallBtn.cloneNode(true);
        oldCallBtn.replaceWith(realCallBtn);
        realCallBtn.addEventListener("click", async () => {
            if (!activeChat || activeChat === "Общий чат") return alert("Выберите личный чат для звонка!");
            const roomId = typeof getRoomId === "function" ? getRoomId(activeChat) : activeChat;
            activeCallRoom = roomId;

            document.getElementById("callModal")?.classList.remove("hidden");
            document.getElementById("callTargetName").textContent = activeChat;
            document.getElementById("callStatusText").textContent = "📞 Подключение микрофона...";

            try {
                await setupPeerConnection(roomId, true);
                const offer = await peerConn.createOffer();
                await peerConn.setLocalDescription(offer);
                await db.ref(`calls/${roomId}/offer`).set({ sdp: offer.sdp, type: offer.type, from: currentUser, to: activeChat, ts: Date.now() });
                document.getElementById("callStatusText").textContent = "🔔 Вызов отправлен...";
            } catch (err) {
                alert("Разрешите доступ к микрофону для звонка!");
                stopWebRTCCall();
                document.getElementById("callModal")?.classList.add("hidden");
            }
        });
    }

    setInterval(async () => {
        if (!currentUser || peerConn) return;
        try {
            const res = await fetch(`${SUPABASE_URL}/rest/v1/kivox_store?path=like.calls/%25/offer`, { headers: supaHeaders });
            if (!res.ok) return;
            const rows = await res.json();
            const incoming = rows.find(r => r.data && r.data.to === currentUser && (Date.now() - r.data.ts) < 25000);
            if (incoming) {
                const roomId = incoming.path.split("/")[1];
                if (confirm(`📞 Входящий звонок от ${incoming.data.from}! Ответить?`)) {
                    activeCallRoom = roomId;
                    document.getElementById("callModal")?.classList.remove("hidden");
                    document.getElementById("callTargetName").textContent = incoming.data.from;
                    document.getElementById("callStatusText").textContent = "🔊 Соединение...";

                    await setupPeerConnection(roomId, false);
                    await peerConn.setRemoteDescription(new RTCSessionDescription(incoming.data));
                    const answer = await peerConn.createAnswer();
                    await peerConn.setLocalDescription(answer);
                    await db.ref(`calls/${roomId}/answer`).set({ sdp: answer.sdp, type: answer.type });
                    document.getElementById("callStatusText").textContent = "🔊 Идёт голосовой разговор";
                } else {
                    db.ref(`calls/${roomId}`).remove();
                }
            }
        } catch (e) {}
    }, 2500);

    document.getElementById("endCallBtn")?.addEventListener("click", () => {
        stopWebRTCCall();
        document.getElementById("callModal")?.classList.add("hidden");
    });
});
