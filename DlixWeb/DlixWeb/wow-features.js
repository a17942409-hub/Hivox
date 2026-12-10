// ================= ЧАСТЬ 1: СОВМЕСТНЫЙ КИНОЗАЛ (WATCH PARTY) И ЖИВАЯ АТМОСФЕРА =================
window.addEventListener("DOMContentLoaded", () => {
    const messagesBox = document.getElementById("messagesContainer");
    const chatArea = document.querySelector(".chat-area");
    if (!messagesBox || !chatArea) return;

    // 1. Встраиваем блок совместного кинозала над лентой сообщений
    const cinemaBar = document.createElement("div");
    cinemaBar.id = "kvWatchPartyBox";
    cinemaBar.className = "hidden";
    cinemaBar.style.cssText = "background:#1C130E;color:#FFFDF9;padding:10px 14px;border-bottom:1px solid var(--border-latte);display:flex;flex-direction:column;gap:8px;z-index:20;";
    cinemaBar.innerHTML = `
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
            <span style="font-size:12px;font-weight:600;color:#E6B89C;">🎬 Совместный кинозал KIVOX</span>
            <div style="display:flex;gap:6px;flex:1;max-width:340px;">
                <input type="text" id="kvVideoUrlIn" placeholder="Вставьте прямую ссылку на .mp4 видео..." style="flex:1;padding:4px 8px;border-radius:6px;border:1px solid #4A3225;background:#2C1E16;color:#fff;font-size:12px;">
                <button id="kvLoadVideoBtn" class="btn-coral" style="padding:4px 10px;font-size:11px;">Запустить</button>
            </div>
            <button id="kvCloseCinemaBtn" class="icon-btn" style="color:#fff !important;">✕</button>
        </div>
        <video id="kvSharedVideo" controls playsinline style="width:100%;max-height:220px;border-radius:10px;background:#000;"></video>
    `;
    messagesBox.insertAdjacentElement("beforebegin", cinemaBar);

    const videoEl = document.getElementById("kvSharedVideo");
    let ignoreSync = false;
    const getRoom = () => (typeof getRoomId === "function" ? getRoomId(activeChat || "Общий чат") : "general_chat");

    // Добавляем кнопку «🎬 Кинозал» в выезжающую шторку настроек чата
    document.addEventListener("click", (e) => {
        if (e.target.closest("#toggleProfileBtn") || e.target.closest(".chat-header-info")) {
            setTimeout(() => {
                const grid = document.querySelector("#kvSlideDrawerBox [style*='grid-template-columns']");
                if (grid && !document.getElementById("kvDrCinemaBtn")) {
                    const btn = document.createElement("button");
                    btn.id = "kvDrCinemaBtn";
                    btn.className = "btn-outline";
                    btn.style.cssText = "padding:8px 4px;font-size:11px;grid-column:span 3;";
                    btn.textContent = "🎬 Совместный просмотр видео (Watch Party)";
                    btn.onclick = () => {
                        document.getElementById("kvDrawerCloseX")?.click();
                        cinemaBar.classList.remove("hidden");
                    };
                    grid.appendChild(btn);
                }
            }, 30);
        }
    });

    document.getElementById("kvCloseCinemaBtn")?.addEventListener("click", () => {
        videoEl.pause();
        cinemaBar.classList.add("hidden");
    });

    document.getElementById("kvLoadVideoBtn")?.addEventListener("click", () => {
        const url = document.getElementById("kvVideoUrlIn").value.trim();
        if (!url) return;
        videoEl.src = url;
        videoEl.play();
        db.ref(`watch_party/${getRoom()}`).set({ url, playing: true, time: 0, by: currentUser, ts: Date.now() });
    });

    ["play", "pause", "seeked"].forEach(ev => {
        videoEl.addEventListener(ev, () => {
            if (ignoreSync || !videoEl.src) return;
            db.ref(`watch_party/${getRoom()}`).set({
                url: videoEl.src, playing: !videoEl.paused, time: videoEl.currentTime, by: currentUser, ts: Date.now()
            });
        });
    });

    setInterval(async () => {
        if (!currentUser || !activeChat) return;
        try {
            const res = await fetch(`${SUPABASE_URL}/rest/v1/kivox_store?path=eq.watch_party/${encodeURIComponent(getRoom())}`, { headers: supaHeaders });
            if (!res.ok) return;
            const rows = await res.json();
            const d = rows[0]?.data;
            if (!d || d.by === currentUser || (Date.now() - d.ts) > 180000) return;
            cinemaBar.classList.remove("hidden");
            ignoreSync = true;
            if (videoEl.src !== d.url) videoEl.src = d.url;
            if (Math.abs(videoEl.currentTime - d.time) > 1.8) videoEl.currentTime = d.time;
            if (d.playing && videoEl.paused) videoEl.play().catch(() => {});
            if (!d.playing && !videoEl.paused) videoEl.pause();
            setTimeout(() => { ignoreSync = false; }, 300);
        } catch (e) {}
    }, 1500);

    // 2. Живые обои: мягкий эффект зимнего снегопада и вечернего освещения в окне переписки
    const weatherCanvas = document.createElement("canvas");
    weatherCanvas.style.cssText = "position:absolute;inset:0;pointer-events:none;z-index:1;opacity:0.55;";
    chatArea.appendChild(weatherCanvas);
    const wCtx = weatherCanvas.getContext("2d");
    const flakes = Array.from({ length: 28 }, () => ({ x: Math.random() * 800, y: Math.random() * 600, r: 1.5 + Math.random() * 2.5, s: 0.4 + Math.random() * 0.8 }));

    function animateAtmosphere() {
        weatherCanvas.width = chatArea.clientWidth;
        weatherCanvas.height = chatArea.clientHeight;
        wCtx.clearRect(0, 0, weatherCanvas.width, weatherCanvas.height);
        wCtx.fillStyle = "#FFFDF9";
        flakes.forEach(f => {
            f.y += f.s;
            f.x += Math.sin(f.y * 0.02) * 0.4;
            if (f.y > weatherCanvas.height) { f.y = -5; f.x = Math.random() * weatherCanvas.width; }
            wCtx.beginPath(); wCtx.arc(f.x, f.y, f.r, 0, Math.PI * 2); wCtx.fill();
        });
        requestAnimationFrame(animateAtmosphere);
    }
    animateAtmosphere();
});
// ================= ЧАСТЬ 2: VOICEFX (ИЗМЕНЕНИЕ ГОЛОСА) И КОНСТРУКТОР МЕМОВ =================
window.addEventListener("DOMContentLoaded", () => {
    const recBar = document.getElementById("voiceRecordingBar");
    const messagesBox = document.getElementById("messagesContainer");

    // 1. Селектор фильтра голоса в панели записи голосового сообщения
    if (recBar && !document.getElementById("kvVoiceFxSel")) {
        const fxSel = document.createElement("select");
        fxSel.id = "kvVoiceFxSel";
        fxSel.className = "kivox-select";
        fxSel.style.cssText = "padding:4px 6px;font-size:11px;border-radius:8px;";
        fxSel.innerHTML = `
            <option value="1.0">Обычный голос</option>
            <option value="1.45">Бурундук (высокий)</option>
            <option value="0.72">Киношный бас</option>
            <option value="1.18">Радио-эфир</option>
        `;
        recBar.insertBefore(fxSel, document.getElementById("cancelVoiceBtn"));

        // Применяем выбранную скорость/тон (playbackRate) при воспроизведении голосовых в чате
        setInterval(() => {
            document.querySelectorAll("#messagesContainer audio").forEach(aud => {
                if (!aud.dataset.fxApplied) {
                    const rate = Number(fxSel.value) || 1.0;
                    aud.preservesPitch = false;
                    aud.playbackRate = rate;
                    aud.dataset.fxApplied = "1";
                }
            });
        }, 500);
    }

    // 2. Конструктор мемов по клику на любую картинку в переписке (или через кнопку)
    const memeModal = document.createElement("div");
    memeModal.id = "kvMemeModal";
    memeModal.className = "modal-overlay hidden";
    memeModal.style.cssText = "position:fixed;inset:0;background:rgba(28,19,14,0.55);display:flex;align-items:center;justify-content:center;z-index:4800;";
    memeModal.innerHTML = `
        <div class="modal-panel" style="width:360px;max-width:92vw;background:var(--cream-panel,#FFFDF9);padding:16px;border-radius:16px;display:flex;flex-direction:column;gap:8px;">
            <div style="display:flex;justify-content:space-between;align-items:center;">
                <h3 style="margin:0;font-size:15px;">Конструктор мемов KIVOX</h3>
                <button id="kvCloseMemeBtn" class="icon-btn">✕</button>
            </div>
            <input type="text" id="kvMemeTopText" class="field-input" placeholder="Текст сверху..." style="margin:0;">
            <input type="text" id="kvMemeBotText" class="field-input" placeholder="Текст снизу..." style="margin:0;">
            <canvas id="kvMemeCanvas" width="320" height="240" style="width:100%;border-radius:10px;background:#1C130E;"></canvas>
            <button id="kvSendMemeBtn" class="btn-primary" style="width:100%;">Отправить мем в чат</button>
        </div>
    `;
    document.body.appendChild(memeModal);

    const mCanvas = document.getElementById("kvMemeCanvas");
    const mCtx = mCanvas.getContext("2d");
    let baseImg = null;

    function renderMemePreview() {
        mCtx.fillStyle = "#1C130E";
        mCtx.fillRect(0, 0, mCanvas.width, mCanvas.height);
        if (baseImg) mCtx.drawImage(baseImg, 0, 0, mCanvas.width, mCanvas.height);

        const topTxt = (document.getElementById("kvMemeTopText").value || "").toUpperCase();
        const botTxt = (document.getElementById("kvMemeBotText").value || "").toUpperCase();

        mCtx.font = "bold 22px Impact, Arial, sans-serif";
        mCtx.textAlign = "center";
        mCtx.lineWidth = 4;
        mCtx.strokeStyle = "#000000";
        mCtx.fillStyle = "#FFFFFF";

        if (topTxt) { mCtx.strokeText(topTxt, 160, 32); mCtx.fillText(topTxt, 160, 32); }
        if (botTxt) { mCtx.strokeText(botTxt, 160, 224); mCtx.fillText(botTxt, 160, 224); }
    }

    // Двойной клик по любой картинке в чате открывает её в конструкторе мемов
    messagesBox?.addEventListener("dblclick", (e) => {
        const img = e.target.closest("img");
        if (!img) return;
        const pic = new Image();
        pic.crossOrigin = "anonymous";
        pic.onload = () => {
            baseImg = pic;
            document.getElementById("kvMemeTopText").value = "";
            document.getElementById("kvMemeBotText").value = "";
            renderMemePreview();
            memeModal.classList.remove("hidden");
        };
        pic.src = img.src;
    });

    document.getElementById("kvMemeTopText")?.addEventListener("input", renderMemePreview);
    document.getElementById("kvMemeBotText")?.addEventListener("input", renderMemePreview);
    document.getElementById("kvCloseMemeBtn")?.addEventListener("click", () => memeModal.classList.add("hidden"));

    document.getElementById("kvSendMemeBtn")?.addEventListener("click", () => {
        const dataUrl = mCanvas.toDataURL("image/jpeg", 0.8);
        const room = typeof getRoomId === "function" ? getRoomId(activeChat) : activeChat;
        db.ref("messages/" + room).push({
            sender: currentUser || "Пользователь",
            text: "",
            image: dataUrl,
            photo: dataUrl,
            time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
        });
        memeModal.classList.add("hidden");
        if (typeof kvToast === "function") kvToast("Мем отправлен в чат");
    });
});
