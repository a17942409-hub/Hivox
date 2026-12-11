// ================= ЧАСТЬ 1: ЭКРАН ЗВОНКА, ЗВУК ГУДКОВ И WEBRTC =================
window.addEventListener("DOMContentLoaded", () => {
    const getMyLogin = () => (localStorage.getItem("kivox_login_key") || "").trim().toLowerCase().replace(/^@/, "");

    const overlay = document.createElement("div");
    overlay.id = "hvCallScreen";
    overlay.style.cssText = "position:fixed;inset:0;background:rgba(28,19,14,0.78);backdrop-filter:blur(10px);z-index:7000;display:none;align-items:center;justify-content:center;";
    overlay.innerHTML = `
        <div style="width:350px;max-width:94vw;background:var(--cream-panel,#FFFDF9);border:1px solid var(--border-latte,#E6D8C9);border-radius:24px;padding:24px 20px;text-align:center;box-shadow:0 24px 60px rgba(0,0,0,0.45);display:flex;flex-direction:column;gap:12px;">
            <div id="hvCallVideoWrap" class="hidden" style="position:relative;width:100%;height:210px;background:#1C130E;border-radius:16px;overflow:hidden;">
                <video id="hvRemoteVideo" autoplay playsinline style="width:100%;height:100%;object-fit:cover;"></video>
                <video id="hvLocalVideo" autoplay muted playsinline style="position:absolute;right:10px;bottom:10px;width:82px;height:110px;object-fit:cover;border-radius:10px;border:2px solid #FFFDF9;background:#000;"></video>
            </div>
            <div id="hvCallAvatar" style="width:84px;height:84px;border-radius:50%;background:var(--latte-soft,#EFE5DA);color:var(--coffee-accent,#8C583A);font-size:32px;font-weight:700;display:flex;align-items:center;justify-content:center;margin:4px auto;">H</div>
            <div>
                <h3 id="hvCallPeerName" style="margin:0;font-size:19px;">Собеседник</h3>
                <div id="hvCallStatus" style="font-size:13px;color:var(--coffee-accent,#8C583A);font-weight:600;margin-top:4px;">Вызов...</div>
            </div>
            <div style="display:flex;justify-content:center;gap:14px;margin-top:8px;">
                <button id="hvCallMicBtn" class="btn-outline" style="border-radius:50%;width:50px;height:50px;padding:0;font-size:19px;" title="Микрофон">🎙</button>
                <button id="hvCallCamBtn" class="btn-outline" style="border-radius:50%;width:50px;height:50px;padding:0;font-size:19px;" title="Камера">📹</button>
                <button id="hvCallAcceptBtn" class="btn-primary hidden" style="background:#4E7A53 !important;border-radius:25px;padding:0 22px;height:50px;font-size:14px;">Ответить</button>
                <button id="hvCallHangupBtn" class="btn-primary" style="background:#A83820 !important;border-radius:25px;padding:0 22px;height:50px;font-size:14px;">Завершить</button>
            </div>
        </div>
    `;
    document.body.appendChild(overlay);

    const remoteAudio = document.createElement("audio");
    remoteAudio.autoplay = true;
    remoteAudio.playsInline = true;
    document.body.appendChild(remoteAudio);

    const state = {
        pc: null, localStream: null, activeCallRoom: null, timerInt: null,
        ringtoneInt: null, seconds: 0, micOff: false, camOff: true,
        overlay, remoteAudio, getMyLogin
    };

    const stunHost = "stun.l.google" + ".com:19302";
const rtcConfig = {
    iceServers: [
        { urls: "stun:" + stunHost }
    ]
};


    state.startRingSound = function (isIncoming) {
        state.stopRingSound();
        state.ringtoneInt = setInterval(() => {
            try {
                const ctx = new (window.AudioContext || window.webkitAudioContext)();
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();
                osc.type = "sine";
                osc.frequency.value = isIncoming ? 659.25 : 425;
                gain.gain.setValueAtTime(0.06, ctx.currentTime);
                gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + (isIncoming ? 0.45 : 0.7));
                osc.connect(gain);
                gain.connect(ctx.destination);
                osc.start();
                osc.stop(ctx.currentTime + (isIncoming ? 0.45 : 0.7));
            } catch (e) {}
        }, isIncoming ? 1400 : 2400);
    };

    state.stopRingSound = function () {
        clearInterval(state.ringtoneInt);
        state.ringtoneInt = null;
    };

    state.startCallTimer = function () {
        state.stopRingSound();
        clearInterval(state.timerInt);
        state.seconds = 0;
        state.timerInt = setInterval(() => {
            state.seconds++;
            const m = String(Math.floor(state.seconds / 60)).padStart(2, "0");
            const s = String(state.seconds % 60).padStart(2, "0");
            document.getElementById("hvCallStatus").textContent = `В разговоре • ${m}:${s}`;
        }, 1000);
    };

    state.cleanupCall = function (notifyServer = true) {
        state.stopRingSound();
        clearInterval(state.timerInt);
        if (state.localStream) state.localStream.getTracks().forEach(t => t.stop());
        if (state.pc) { try { state.pc.close(); } catch (e) {} }
        if (notifyServer && state.activeCallRoom && typeof db !== "undefined") {
            db.ref(`hv_calls/${state.activeCallRoom}`).remove();
        }
        state.pc = null; state.localStream = null; state.activeCallRoom = null;
        state.micOff = false; state.camOff = true;
        document.getElementById("hvCallMicBtn").style.opacity = "1";
        document.getElementById("hvCallVideoWrap").classList.add("hidden");
        document.getElementById("hvCallAvatar").classList.remove("hidden");
        overlay.style.display = "none";
    };

    state.setupWebRTC = async function (room, isCaller, withVideo) {
        state.pc = new RTCPeerConnection(rtcConfig);
        state.localStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: withVideo });
        state.localStream.getTracks().forEach(track => state.pc.addTrack(track, state.localStream));

        state.pc.ontrack = (ev) => {
            const stream = ev.streams[0];
            if (!stream) return;
            remoteAudio.srcObject = stream;
            if (stream.getVideoTracks().length > 0) {
                document.getElementById("hvCallVideoWrap").classList.remove("hidden");
                document.getElementById("hvCallAvatar").classList.add("hidden");
                document.getElementById("hvRemoteVideo").srcObject = stream;
            }
        };

        state.pc.onicecandidate = (ev) => {
            if (ev.candidate && typeof db !== "undefined") {
                const side = isCaller ? "caller_ice" : "callee_ice";
                db.ref(`hv_calls/${room}/${side}_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`).set(ev.candidate.toJSON());
            }
        };

        const seenCandidates = new Set();
        const pollLoop = setInterval(async () => {
            if (!state.pc || !state.activeCallRoom) { clearInterval(pollLoop); return; }
            try {
                const res = await fetch(`${SUPABASE_URL}/rest/v1/kivox_store?path=like.hv_calls/${encodeURIComponent(room)}/%25`, { headers: supaHeaders });
                if (!res.ok) return;
                const rows = await res.json();
                if (rows.length === 0 && state.seconds > 0) {
                    clearInterval(pollLoop);
                    state.cleanupCall(false);
                    if (typeof kvToast === "function") kvToast("Собеседник завершил звонок");
                    return;
                }
                for (const r of rows) {
                    const key = r.path.split("/").pop();
                    if (isCaller && key === "answer" && !state.pc.currentRemoteDescription && r.data) {
                        await state.pc.setRemoteDescription(new RTCSessionDescription(r.data));
                        state.startCallTimer();
                    }
                    const expectedIce = isCaller ? "callee_ice_" : "caller_ice_";
                    if (key.startsWith(expectedIce) && r.data && !seenCandidates.has(key)) {
                        seenCandidates.add(key);
                        try { await state.pc.addIceCandidate(new RTCIceCandidate(r.data)); } catch (e) {}
                    }
                }
            } catch (e) {}
        }, 850);
    };

    window._hvCallState = state;
});
// ================= ЧАСТЬ 2: ИСХОДЯЩИЙ И ВХОДЯЩИЙ ВЫЗОВ, МИКРОФОН И КАМЕРА =================
window.addEventListener("DOMContentLoaded", () => {
    const st = window._hvCallState;
    if (!st) return;

    // 1. Исходящий звонок по кнопке трубки #callBtn
    document.addEventListener("click", async (e) => {
        const btn = e.target.closest("#callBtn");
        if (!btn) return;
        e.stopImmediatePropagation();

        const myLogin = st.getMyLogin();
        const chatObj = (typeof chatsData !== "undefined" ? chatsData : []).find(c => c.name === activeChat);
        const peerLogin = (chatObj?.peerLogin || activeChat || "").trim().toLowerCase().replace(/^@/, "");


        if (!peerLogin || peerLogin === myLogin || activeChat === "Общий чат" || activeChat === "Избранное") {
            if (typeof kvToast === "function") kvToast("Откройте личный диалог с реальным пользователем для звонка", true);
            return;
        }

        const room = [myLogin, peerLogin].sort().join("__");
        st.activeCallRoom = room;
        document.getElementById("hvCallAvatar").textContent = (activeChat[0] || "H").toUpperCase();
        document.getElementById("hvCallPeerName").textContent = activeChat;
        document.getElementById("hvCallStatus").textContent = "Подключение микрофона...";
        document.getElementById("hvCallAcceptBtn").classList.add("hidden");
        st.overlay.style.display = "flex";

        try {
            await db.ref(`hv_calls/${room}`).remove();
            await st.setupWebRTC(room, true, false);
            const offer = await st.pc.createOffer();
            await st.pc.setLocalDescription(offer);

            await db.ref(`hv_calls/${room}/offer`).set({
                sdp: offer.sdp,
                type: offer.type,
                fromLogin: myLogin,
                fromName: currentUser || myLogin,
                toLogin: peerLogin,
                ts: Date.now()
            });
            document.getElementById("hvCallStatus").textContent = "Идёт вызов...";
            st.startRingSound(false);
        } catch (err) {
            if (typeof kvToast === "function") kvToast("Нет доступа к микрофону (проверьте HTTPS и разрешения)", true);
            st.cleanupCall(true);
        }
    }, true);

    // 2. Ожидание входящего вызова по своему точному @login
    setInterval(async () => {
        const myLogin = st.getMyLogin();
        if (!myLogin || st.pc || typeof SUPABASE_URL === "undefined") return;
        try {
            const res = await fetch(`${SUPABASE_URL}/rest/v1/kivox_store?path=like.hv_calls/%25/offer`, { headers: supaHeaders });
            if (!res.ok) return;
            const rows = await res.json();
            const incoming = rows.find(r => r.data && r.data.toLogin === myLogin && (Date.now() - r.data.ts) < 35000);
            if (incoming) {
                const room = incoming.path.split("/")[1];
                st.activeCallRoom = room;
                document.getElementById("hvCallAvatar").textContent = (incoming.data.fromName?.[0] || "H").toUpperCase();
                document.getElementById("hvCallPeerName").textContent = incoming.data.fromName;
                document.getElementById("hvCallStatus").textContent = "Входящий звонок HIVOX...";
                const accBtn = document.getElementById("hvCallAcceptBtn");
                accBtn.classList.remove("hidden");
                st.overlay.style.display = "flex";
                st.startRingSound(true);

                accBtn.onclick = async () => {
                    st.stopRingSound();
                    accBtn.classList.add("hidden");
                    document.getElementById("hvCallStatus").textContent = "Соединение...";
                    try {
                        await st.setupWebRTC(room, false, false);
                        await st.pc.setRemoteDescription(new RTCSessionDescription(incoming.data));
                        const answer = await st.pc.createAnswer();
                        await st.pc.setLocalDescription(answer);
                        await db.ref(`hv_calls/${room}/answer`).set({ sdp: answer.sdp, type: answer.type });
                        st.startCallTimer();
                    } catch (err) {
                        if (typeof kvToast === "function") kvToast("Разрешите доступ к микрофону", true);
                        st.cleanupCall(true);
                    }
                };
            }
        } catch (e) {}
    }, 1500);

    // 3. Кнопка отключения/включения микрофона
    document.getElementById("hvCallMicBtn")?.addEventListener("click", (e) => {
        if (!st.localStream) return;
        st.micOff = !st.micOff;
        st.localStream.getAudioTracks().forEach(t => t.enabled = !st.micOff);
        e.target.style.opacity = st.micOff ? "0.45" : "1";
        if (typeof kvToast === "function") kvToast(st.micOff ? "Микрофон выключен" : "Микрофон включён");
    });

    // 4. Кнопка включения камеры прямо во время разговора
    document.getElementById("hvCallCamBtn")?.addEventListener("click", async () => {
        if (!st.pc || !st.localStream) return;
        if (st.camOff) {
            try {
                const vidStream = await navigator.mediaDevices.getUserMedia({ video: true });
                const vTrack = vidStream.getVideoTracks()[0];
                st.localStream.addTrack(vTrack);
                st.pc.addTrack(vTrack, st.localStream);
                document.getElementById("hvCallVideoWrap").classList.remove("hidden");
                document.getElementById("hvCallAvatar").classList.add("hidden");
                document.getElementById("hvLocalVideo").srcObject = st.localStream;
                st.camOff = false;
            } catch (e) {
                if (typeof kvToast === "function") kvToast("Камера недоступна", true);
            }
        } else {
            st.localStream.getVideoTracks().forEach(t => { t.stop(); st.localStream.removeTrack(t); });
            document.getElementById("hvCallVideoWrap").classList.add("hidden");
            document.getElementById("hvCallAvatar").classList.remove("hidden");
            st.camOff = true;
        }
    });

    document.getElementById("hvCallHangupBtn")?.addEventListener("click", () => st.cleanupCall(true));
});
