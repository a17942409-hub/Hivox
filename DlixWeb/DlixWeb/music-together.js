// ================= СОВМЕСТНОЕ ПРОСЛУШИВАНИЕ МУЗЫКИ В ЧАТЕ (LISTEN TOGETHER) =================
window.addEventListener("DOMContentLoaded", () => {
    const headerActions = document.querySelector(".chat-header-actions");
    const chatHeader = document.querySelector(".chat-header");
    if (!headerActions || !chatHeader) return;

    // 1. Кнопка наушников в шапке диалога
    const musicBtn = document.createElement("button");
    musicBtn.id = "kvMusicTogetherBtn";
    musicBtn.className = "icon-btn";
    musicBtn.title = "Совместная музыка";
    musicBtn.innerHTML = `<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 18v-6a9 9 0 0 1 18 0v6"/><path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z"/></svg>`;
    headerActions.prepend(musicBtn);

    // 2. Компактная панель общего плеера под шапкой чата
    const bar = document.createElement("div");
    bar.id = "kvMusicBar";
    bar.className = "hidden";
    bar.style.cssText = "display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 16px;background:var(--milk-bg,#F7F2EC);border-bottom:1px solid var(--border-latte,#E6D8C9);font-size:13px;";
    bar.innerHTML = `
        <div style="display:flex;align-items:center;gap:8px;min-width:0;flex:1;">
            <button id="kvMusicPlayBtn" class="btn-coral" style="padding:5px 11px;font-size:12px;">▶</button>
            <select id="kvTrackSelect" class="kivox-select" style="padding:4px 8px;font-size:12px;max-width:190px;">
                <option value="0">KIVOX Lo-Fi Coffee</option>
                <option value="1">Night Synthwave</option>
                <option value="2">Warm Acoustic Chill</option>
            </select>
            <span id="kvMusicHostLabel" style="font-size:11px;color:var(--text-mocha);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">Общий эфир</span>
        </div>
        <button id="kvCloseMusicBar" class="icon-btn" style="font-size:14px;">✕</button>
    `;
    chatHeader.insertAdjacentElement("afterend", bar);

    // 3. Встроенный полифонический синтезатор Web Audio (работает мгновенно без внешних ссылок)
    const presets = [
        { name: "KIVOX Lo-Fi Coffee", notes: [261.6, 329.6, 392.0, 493.9], tempo: 650 },
        { name: "Night Synthwave", notes: [220.0, 261.6, 329.6, 440.0], tempo: 420 },
        { name: "Warm Acoustic Chill", notes: [293.7, 349.2, 440.0, 523.3], tempo: 750 }
    ];

    let audioCtx = null, stepTimer = null, isPlaying = false, trackIdx = 0, noteStep = 0;

    function startSynth(idx) {
        stopSynth();
        trackIdx = Number(idx) || 0;
        const preset = presets[trackIdx] || presets[0];
        if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        if (audioCtx.state === "suspended") audioCtx.resume();

        isPlaying = true;
        document.getElementById("kvMusicPlayBtn").textContent = "⏸";
        stepTimer = setInterval(() => {
            if (!isPlaying) return;
            const osc = audioCtx.createOscillator();
            const gain = audioCtx.createGain();
            osc.type = trackIdx === 1 ? "triangle" : "sine";
            osc.frequency.value = preset.notes[noteStep % preset.notes.length];
            gain.gain.setValueAtTime(0.04, audioCtx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + (preset.tempo / 1000));
            osc.connect(gain);
            gain.connect(audioCtx.destination);
            osc.start();
            osc.stop(audioCtx.currentTime + (preset.tempo / 1000));
            noteStep++;
        }, preset.tempo);
    }

    function stopSynth() {
        isPlaying = false;
        clearInterval(stepTimer);
        const btn = document.getElementById("kvMusicPlayBtn");
        if (btn) btn.textContent = "▶";
    }

    const getRoom = () => (typeof getRoomId === "function" ? getRoomId(activeChat || "Общий чат") : "general_chat");

    async function pushMusicState(playing) {
        const room = getRoom();
        await db.ref(`music_room/${room}`).set({
            playing,
            trackIdx: Number(document.getElementById("kvTrackSelect").value),
            by: currentUser || "Участник",
            ts: Date.now()
        });
    }

    musicBtn.addEventListener("click", () => bar.classList.toggle("hidden"));
    document.getElementById("kvCloseMusicBar")?.addEventListener("click", () => { stopSynth(); bar.classList.add("hidden"); pushMusicState(false); });

    document.getElementById("kvMusicPlayBtn")?.addEventListener("click", () => {
        const sel = document.getElementById("kvTrackSelect").value;
        if (isPlaying) { stopSynth(); pushMusicState(false); }
        else { startSynth(sel); pushMusicState(true); }
    });

    document.getElementById("kvTrackSelect")?.addEventListener("change", (e) => {
        if (isPlaying) { startSynth(e.target.value); pushMusicState(true); }
    });

    // Синхронизация эфира с собеседником каждые 1.5 секунды
    setInterval(async () => {
        if (!currentUser || !activeChat) return;
        const room = getRoom();
        try {
            const res = await fetch(`${SUPABASE_URL}/rest/v1/kivox_store?path=eq.music_room/${encodeURIComponent(room)}`, { headers: supaHeaders });
            if (!res.ok) return;
            const rows = await res.json();
            if (!rows.length || !rows[0].data) return;
            const st = rows[0].data;
            if (st.by === currentUser || (Date.now() - st.ts) > 120000) return;

            const lbl = document.getElementById("kvMusicHostLabel");
            if (st.playing) {
                bar.classList.remove("hidden");
                document.getElementById("kvTrackSelect").value = st.trackIdx;
                if (lbl) lbl.textContent = `Слушаете с ${st.by}`;
                if (!isPlaying || trackIdx !== Number(st.trackIdx)) startSynth(st.trackIdx);
            } else if (isPlaying) {
                stopSynth();
                if (lbl) lbl.textContent = `${st.by} поставил на паузу`;
            }
        } catch (e) {}
    }, 1500);
});
