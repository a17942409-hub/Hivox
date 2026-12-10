// ================= НАСТОЯЩИЕ ГОЛОСОВЫЕ ЗВОНКИ KIVOX (WEBRTC + SUPABASE) =================
window.addEventListener("DOMContentLoaded", () => {
    // 1. Встроенный экран звонка с таймером и кнопкой микрофона
    const overlay = document.createElement("div");
    overlay.id = "kvRealCallOverlay";
    overlay.style.cssText = "position:fixed;inset:0;background:rgba(28,19,14,0.65);backdrop-filter:blur(6px);z-index:6000;display:none;align-items:center;justify-content:center;";
    overlay.innerHTML = `
        <div style="width:320px;max-width:92vw;background:var(--cream-panel,#FFFDF9);border:1px solid var(--border-latte,#E6D8C9);border-radius:20px;padding:24px 20px;text-align:center;box-shadow:0 20px 50px rgba(0,0,0,0.35);">
            <div id="kvCallAv" style="width:76px;height:76px;border-radius:50%;background:var(--latte-soft,#EFE5DA);color:var(--coffee-accent,#8C583A);font-size:28px;font-weight:700;display:flex;align-items:center;justify-content:center;margin:0 auto 12px;">K</div>
            <h3 id="kvCallName" style="margin:0;font-size:18px;">Собеседник</h3>
            <div id="kvCallTimer" style="font-size:13px;color:var(--coffee-accent,#8C583A);font-weight:600;margin:6px 0 20px;">Соединение...</div>
            <div style="display:flex;justify-content:center;gap:14px;">
                <button id="kvCallMuteMic" class="btn-outline" style="border-radius:50%;width:48px;height:48px;padding:0;font-size:18px;" title="Микрофон">🎙</button>
                <button id="kvCallAnswerBtn" class="btn-primary hidden" style="background:#4E7A53 !important;border-radius:24px;padding:0 20px;height:48px;">Ответить</button>
                <button id="kvCallDropBtn" class="btn-primary" style="background:#A83820 !important;border-radius:24px;padding:0 20px;height:48px;">Сбросить</button>
            </div>
        </div>
    `;
    document.body.appendChild(overlay);

    const remoteAudio = document.createElement("audio");
    remoteAudio.autoplay = true;
    remoteAudio.playsInline = true;
    document.body.appendChild(remoteAudio);

    let pc = null, localStream = null, activeRoom = null, timerInt = null, seconds = 0, micMuted = false;

    const rtcCfg = {
        iceServers: [
            { urls: "stun:https://google.com" },
            { urls: "stun:https://google.com" }
        ]
    };

    function startTimer() {
        clearInterval(timerInt);
        seconds = 0;
        timerInt = setInterval(() => {
            seconds++;
            const m = String(Math.floor(seconds / 60)).padStart(2, "0");
            const s = String(seconds % 60).padStart(2, "0");
            document.getElementById("kvCallTimer").textContent = `Идёт разговор • ${m}:${s}`;
        }, 1000);
    }

    function stopEverything(sendHangup = true) {
        clearInterval(timerInt);
        if (localStream) localStream.getTracks().forEach(t => t.stop());
        if (pc) { try { pc.close(); } catch (e) {} }
        if (sendHangup && activeRoom) db.ref(`webrtc_calls/${activeRoom}`).remove();
        pc = null; localStream = null; activeRoom = null; micMuted = false;
        document.getElementById("kvCallMuteMic").style.opacity = "1";
        overlay.style.display = "none";
    }

    async function createPeer(room, isCaller) {
        pc = new RTCPeerConnection(rtcCfg);
        localStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
        localStream.getTracks().forEach(track => pc.addTrack(track, localStream));

        pc.ontrack = (e) => {
            if (e.streams && e.streams[0]) remoteAudio.srcObject = e.streams[0];
        };

        pc.onicecandidate = (e) => {
            if (e.candidate) {
                const tag = isCaller ? "c_ice" : "a_ice";
                db.ref(`webrtc_calls/${room}/${tag}_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`).set(e.candidate.toJSON());
            }
        };

        // Поллинг сигналов WebRTC из Supabase каждые 900 мс
        const sigLoop = setInterval(async () => {
            if (!pc || !activeRoom) { clearInterval(sigLoop); return; }
            try {
                const res = await fetch(`${SUPABASE_URL}/rest/v1/kivox_store?path=like.webrtc_calls/${encodeURIComponent(room)}/%25`, { headers: supaHeaders });
                if (!res.ok) return;
                const rows = await res.json();
                if (rows.length === 0 && seconds > 0) {
                    clearInterval(sigLoop);
                    stopEverything(false);
                    if (typeof kvToast === "function") kvToast("Звонок завершён");
                    return;
                }
                for (const r of rows) {
                    const key = r.path.split("/").pop();
                    if (isCaller && key === "answer" && !pc.currentRemoteDescription && r.data) {
                        await pc.setRemoteDescription(new RTCSessionDescription(r.data));
                        startTimer();
                    }
                    const targetPrefix = isCaller ? "a_ice_" : "c_ice_";
                    if (key.startsWith(targetPrefix) && r.data && !r.data._used) {
                        r.data._used = true;
                        try { await pc.addIceCandidate(new RTCIceCandidate(r.data)); } catch (err) {}
                    }
                }
            } catch (e) {}
        }, 900);
    }

    // Перехватываем клик по кнопке трубки #callBtn
    document.addEventListener("click", async (e) => {
        const btn = e.target.closest("#callBtn");
        if (!btn) return;
        e.stopImmediatePropagation();

        if (!activeChat || activeChat === "Общий чат" || activeChat === "Избранное" || activeChat.startsWith("Группа:") || activeChat.startsWith("Канал:")) {
            if (typeof kvToast === "function") kvToast("Выберите личный чат для звонка", true);
            return;
        }

        const room = typeof getRoomId === "function" ? getRoomId(activeChat) : activeChat.toLowerCase();
        activeRoom = room;
        document.getElementById("kvCallAv").textContent = (activeChat[0] || "K").toUpperCase();
        document.getElementById("kvCallName").textContent = activeChat;
        document.getElementById("kvCallTimer").textContent = "Запрос микрофона...";
        document.getElementById("kvCallAnswerBtn").classList.add("hidden");
        overlay.style.display = "flex";

        try {
            await db.ref(`webrtc_calls/${room}`).remove();
            await createPeer(room, true);
            const offer = await pc.createOffer();
            await pc.setLocalDescription(offer);
            await db.ref(`webrtc_calls/${room}/offer`).set({
                sdp: offer.sdp,
                type: offer.type,
                from: currentUser,
                to: activeChat,
                ts: Date.now()
            });
            document.getElementById("kvCallTimer").textContent = "Вызов собеседника...";
        } catch (err) {
            if (typeof kvToast === "function") kvToast("Разрешите доступ к микрофону в браузере", true);
            stopEverything(true);
        }
    }, true);

    // Ожидание входящих звонков каждые 1.5 секунды
    setInterval(async () => {
        if (!currentUser || pc) return;
        try {
            const res = await fetch(`${SUPABASE_URL}/rest/v1/kivox_store?path=like.webrtc_calls/%25/offer`, { headers: supaHeaders });
            if (!res.ok) return;
            const rows = await res.json();
            const me = currentUser.trim().toLowerCase();
            const call = rows.find(r => r.data && r.data.to && r.data.to.trim().toLowerCase() === me && (Date.now() - r.data.ts) < 30000);
            if (call) {
                const room = call.path.split("/")[1];
                activeRoom = room;
                document.getElementById("kvCallAv").textContent = (call.data.from[0] || "K").toUpperCase();
                document.getElementById("kvCallName").textContent = call.data.from;
                document.getElementById("kvCallTimer").textContent = "Входящий голосовой звонок...";
                const ansBtn = document.getElementById("kvCallAnswerBtn");
                ansBtn.classList.remove("hidden");
                overlay.style.display = "flex";

                ansBtn.onclick = async () => {
                    ansBtn.classList.add("hidden");
                    document.getElementById("kvCallTimer").textContent = "Подключение звука...";
                    try {
                        await createPeer(room, false);
                        await pc.setRemoteDescription(new RTCSessionDescription(call.data));
                        const answer = await pc.createAnswer();
                        await pc.setLocalDescription(answer);
                        await db.ref(`webrtc_calls/${room}/answer`).set({ sdp: answer.sdp, type: answer.type });
                        startTimer();
                    } catch (err) {
                        if (typeof kvToast === "function") kvToast("Нет доступа к микрофону", true);
                        stopEverything(true);
                    }
                };
            }
        } catch (e) {}
    }, 1500);

    document.getElementById("kvCallMuteMic")?.addEventListener("click", (e) => {
        if (!localStream) return;
        micMuted = !micMuted;
        localStream.getAudioTracks().forEach(t => t.enabled = !micMuted);
        e.target.style.opacity = micMuted ? "0.45" : "1";
        if (typeof kvToast === "function") kvToast(micMuted ? "Микрофон выключен" : "Микрофон включён");
    });

    document.getElementById("kvCallDropBtn")?.addEventListener("click", () => stopEverything(true));
});
