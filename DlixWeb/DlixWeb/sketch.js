// ================= ЖИВАЯ ДОСКА ДЛЯ ДВОИХ С ПОСТОЯННЫМ СОХРАНЕНИЕМ =================
window.addEventListener("DOMContentLoaded", () => {
    const inputBar = document.querySelector(".input-bar");
    const msgInput = document.getElementById("messageInput");
    if (!inputBar || !msgInput) return;

    const sketchBtn = document.createElement("button");
    sketchBtn.id = "openSketchBtn";
    sketchBtn.className = "tool-btn";
    sketchBtn.title = "Общая доска";
    sketchBtn.style.cssText = "display:flex;align-items:center;justify-content:center;";
    sketchBtn.innerHTML = `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 19l7-7 3 3-7 7-3-3z"/><path d="M18 13l-1.5-7.5L2 2l3.5 14.5L13 18l5-5z"/></svg>`;
    inputBar.insertBefore(sketchBtn, msgInput);

    const modal = document.createElement("div");
    modal.id = "kvSketchModal";
    modal.className = "modal-overlay hidden";
    modal.style.cssText = "position:fixed;inset:0;background:rgba(28,19,14,0.45);display:flex;align-items:center;justify-content:center;z-index:4000;";
    modal.innerHTML = `
        <div class="modal-panel" style="width: 370px; max-width: calc(100vw - 24px); background: var(--cream-panel, #FFFDF9); padding: 16px; border-radius: 16px; display: flex; flex-direction: column; gap: 10px;">
            <div style="display:flex;align-items:center;justify-content:space-between;">
                <div><h3 style="margin:0;font-size:16px;">Общая доска</h3><span style="font-size:11px;color:var(--coffee-accent);">Рисунок сохраняется автоматически</span></div>
                <button id="closeSketchBtn" class="icon-btn">✕</button>
            </div>
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                <div id="sketchColors" style="display:flex;gap:6px;">
                    <button class="kv-swatch active" data-c="#2C1E16" style="background:#2C1E16;width:22px;height:22px;border-radius:50%;"></button>
                    <button class="kv-swatch" data-c="#8C583A" style="background:#8C583A;width:22px;height:22px;border-radius:50%;"></button>
                    <button class="kv-swatch" data-c="#4E7A53" style="background:#4E7A53;width:22px;height:22px;border-radius:50%;"></button>
                    <button class="kv-swatch" data-c="#A83820" style="background:#A83820;width:22px;height:22px;border-radius:50%;"></button>
                    <button class="kv-swatch" data-c="#FFFDF9" style="background:#FFFDF9;border:1px solid #C8B6A6;width:22px;height:22px;border-radius:50%;"></button>
                </div>
                <select id="sketchSizeSel" class="kivox-select" style="padding:4px 8px;font-size:12px;">
                    <option value="3">Тонкая</option><option value="6" selected>Средняя</option><option value="12">Толстая</option>
                </select>
                <button id="clearSketchBtn" class="btn-outline" style="padding:4px 10px;font-size:12px;">Очистить</button>
            </div>
            <canvas id="kvSketchCanvas" width="330" height="250" style="width:100%;height:250px;background:#FFFDF9;border:1px solid var(--border-latte);border-radius:12px;touch-action:none;cursor:crosshair;"></canvas>
        </div>
    `;
    document.body.appendChild(modal);

    const canvas = document.getElementById("kvSketchCanvas"), ctx = canvas.getContext("2d");
    let drawing = false, brushColor = "#2C1E16", brushSize = 6, lastPt = null, currentStroke = [], renderedIds = new Set(), syncTimer = null;

    const getRoom = () => (typeof getRoomId === "function" ? getRoomId(activeChat || "Общий чат") : (activeChat || "general_chat"));
    const getLocalKey = (room) => "kivox_board_strokes_" + room;

    function clearCanvasPixels() { ctx.fillStyle = "#FFFDF9"; ctx.fillRect(0, 0, canvas.width, canvas.height); }
    clearCanvasPixels();

    function drawSegment(pts, color, size) {
        if (!pts || pts.length < 2) return;
        ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
        ctx.strokeStyle = color || "#2C1E16"; ctx.lineWidth = size || 6; ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.stroke();
    }

    function loadLocalBoard(room) {
        const saved = JSON.parse(localStorage.getItem(getLocalKey(room)) || "{}");
        Object.entries(saved).forEach(([id, st]) => {
            if (!renderedIds.has(id)) { renderedIds.add(id); drawSegment(st.pts, st.c, st.s); }
        });
    }

    function getPos(e) {
        const r = canvas.getBoundingClientRect();
        const cx = e.touches ? e.touches[0].clientX : e.clientX, cy = e.touches ? e.touches[0].clientY : e.clientY;
        return { x: Math.round((cx - r.left) * (canvas.width / r.width)), y: Math.round((cy - r.top) * (canvas.height / r.height)) };
    }

    const startDraw = e => { drawing = true; lastPt = getPos(e); currentStroke = [lastPt]; };
    const moveDraw = e => { if (!drawing) return; e.preventDefault(); const pt = getPos(e); drawSegment([lastPt, pt], brushColor, brushSize); lastPt = pt; currentStroke.push(pt); };
    const endDraw = () => {
        if (!drawing) return; drawing = false;
        if (currentStroke.length > 1) {
            const room = getRoom(), id = Date.now() + "_" + Math.random().toString(36).slice(2, 6);
            const strokeObj = { pts: currentStroke, c: brushColor, s: brushSize };
            renderedIds.add(id);
            const localSaved = JSON.parse(localStorage.getItem(getLocalKey(room)) || "{}");
            localSaved[id] = strokeObj;
            localStorage.setItem(getLocalKey(room), JSON.stringify(localSaved));
            db.ref(`sketch_live/${room}/${id}`).set(strokeObj);
        }
        currentStroke = [];
    };

    canvas.addEventListener("mousedown", startDraw); canvas.addEventListener("mousemove", moveDraw); window.addEventListener("mouseup", endDraw);
    canvas.addEventListener("touchstart", startDraw, { passive: false }); canvas.addEventListener("touchmove", moveDraw, { passive: false }); canvas.addEventListener("touchend", endDraw);

    async function syncLiveCanvas() {
        if (modal.classList.contains("hidden")) return;
        const room = getRoom();
        loadLocalBoard(room);
        try {
            const res = await fetch(`${SUPABASE_URL}/rest/v1/kivox_store?path=like.sketch_live/${encodeURIComponent(room)}/%25`, { headers: supaHeaders });
            if (!res.ok) return;
            const rows = await res.json();
            const localSaved = JSON.parse(localStorage.getItem(getLocalKey(room)) || "{}");
            rows.forEach(r => {
                const id = r.path.split("/").pop();
                if (!renderedIds.has(id) && r.data && r.data.pts) {
                    renderedIds.add(id); localSaved[id] = r.data; drawSegment(r.data.pts, r.data.c, r.data.s);
                }
            });
            localStorage.setItem(getLocalKey(room), JSON.stringify(localSaved));
        } catch (e) {}
    }

    sketchBtn.addEventListener("click", () => {
        renderedIds.clear(); clearCanvasPixels(); modal.classList.remove("hidden");
        loadLocalBoard(getRoom()); syncLiveCanvas();
        clearInterval(syncTimer); syncTimer = setInterval(syncLiveCanvas, 400);
    });

    document.getElementById("closeSketchBtn")?.addEventListener("click", () => { modal.classList.add("hidden"); clearInterval(syncTimer); });
    document.getElementById("clearSketchBtn")?.addEventListener("click", async () => {
        const room = getRoom(); renderedIds.clear(); clearCanvasPixels();
        localStorage.removeItem(getLocalKey(room));
        await db.ref(`sketch_live/${room}`).remove();
    });
    document.querySelectorAll("#sketchColors .kv-swatch").forEach(btn => btn.addEventListener("click", () => {
        document.querySelectorAll("#sketchColors .kv-swatch").forEach(b => b.classList.remove("active"));
        btn.classList.add("active"); brushColor = btn.dataset.c;
    }));
    document.getElementById("sketchSizeSel")?.addEventListener("change", e => { brushSize = Number(e.target.value); });
});
