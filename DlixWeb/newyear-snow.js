// ================= НОВОГОДНИЙ СНЕГОПАД И СУГРОБЫ ПО ВСЕМУ ЭКРАНУ KIVOX =================
window.addEventListener("DOMContentLoaded", () => {
    const appScreen = document.getElementById("appScreen") || document.body;
    const chatHeader = document.querySelector(".chat-header");
    const listHeader = document.querySelector(".chat-list-panel .search-box");
    const inputBar = document.querySelector(".input-bar");

    const snowCanvas = document.createElement("canvas");
    snowCanvas.id = "kvNewYearSnow";
    snowCanvas.style.cssText = "position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:250;";
    document.body.appendChild(snowCanvas);

    const ctx = snowCanvas.getContext("2d");
    const STEP = 4;
    let bottomDrift = [], inputDrift = [], headerDrift = [], listDrift = [];

    function ensureArrays(w) {
        const cols = Math.ceil(w / STEP) + 2;
        if (bottomDrift.length !== cols && cols > 10) {
            bottomDrift = new Array(cols).fill(3);
            inputDrift = new Array(cols).fill(2);
            headerDrift = new Array(cols).fill(2);
            listDrift = new Array(cols).fill(2);
        }
    }

    function addSnow(arr, idx, amt, maxH) {
        for (let k = -3; k <= 3; k++) {
            const i = idx + k;
            if (i >= 0 && i < arr.length) {
                arr[i] = Math.min(maxH, arr[i] + amt * (1 - Math.abs(k) * 0.22));
            }
        }
    }

    function drawDrift(arr, baseY, x1, x2, invert = false) {
        if (x2 <= x1 || arr.length === 0) return;
        ctx.beginPath();
        ctx.moveTo(x1, baseY);
        const c1 = Math.max(0, Math.floor(x1 / STEP));
        const c2 = Math.min(arr.length - 1, Math.ceil(x2 / STEP));
        for (let i = c1; i <= c2; i++) {
            ctx.lineTo(i * STEP, invert ? (baseY + arr[i]) : (baseY - arr[i]));
        }
        ctx.lineTo(x2, baseY);
        ctx.closePath();

        ctx.fillStyle = "#FFFFFF";
        ctx.fill();
        ctx.lineWidth = 1.2;
        ctx.strokeStyle = "rgba(165, 188, 210, 0.65)";
        ctx.stroke();
    }

    const flakes = Array.from({ length: 55 }, () => ({
        x: Math.random() * 1400, y: Math.random() * -600, r: 1.8 + Math.random() * 2.2, vy: 0.9 + Math.random() * 1.2, ph: Math.random() * 6
    }));

    function tick() {
        const w = window.innerWidth, h = window.innerHeight;
        if (snowCanvas.width !== w || snowCanvas.height !== h) {
            snowCanvas.width = w; snowCanvas.height = h;
        }
        ensureArrays(w);
        ctx.clearRect(0, 0, w, h);

        // Показываем снег только когда открыт основной экран мессенджера
        if (!appScreen.classList.contains("hidden")) {
            let hRect = { left: 0, right: 0, bottom: 0 };
            if (chatHeader) hRect = chatHeader.getBoundingClientRect();

            let lRect = { left: 0, right: 0, bottom: 0 };
            if (listHeader) lRect = listHeader.getBoundingClientRect();

            let bRect = { left: 0, right: 0, top: -100, height: 0 };
            if (inputBar) bRect = inputBar.getBoundingClientRect();

            flakes.forEach(f => {
                f.ph += 0.03; f.y += f.vy; f.x += Math.sin(f.ph) * 0.45;
                if (f.x < 0) f.x = w; if (f.x > w) f.x = 0;
                const col = Math.floor(f.x / STEP);

                // 1. Сугроб под поиском в списке всех чатов
                if (lRect.bottom > 0 && f.x >= lRect.left && f.x <= lRect.right && Math.abs(f.y - lRect.bottom) < 4 && Math.random() < 0.08) {
                    addSnow(listDrift, col, 0.22, 9); f.y = -10; f.x = Math.random() * w; return;
                }
                // 2. Сугроб под верхней шапкой диалога
                if (hRect.bottom > 0 && f.x >= hRect.left && f.x <= hRect.right && Math.abs(f.y - hRect.bottom) < 4 && Math.random() < 0.08) {
                    addSnow(headerDrift, col, 0.22, 9); f.y = -10; f.x = Math.random() * w; return;
                }
                // 3. Сугроб на строке ввода сообщения
                if (bRect.height > 0 && f.x >= bRect.left + 8 && f.x <= bRect.right - 8 && f.y >= bRect.top - (inputDrift[col] || 0) && f.y <= bRect.top + 6) {
                    addSnow(inputDrift, col, 0.16, 11); f.y = -10; f.x = Math.random() * w; return;
                }
                // 4. Нижний сугроб во всю ширину окна (и под чатами, и под перепиской)
                if (f.y >= h - (bottomDrift[col] || 0)) {
                    addSnow(bottomDrift, col, 0.18, 14); f.y = -10; f.x = Math.random() * w; return;
                }

                ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
                ctx.fillStyle = "#FFFFFF"; ctx.fill();
                ctx.strokeStyle = "rgba(140, 165, 190, 0.45)"; ctx.lineWidth = 0.8; ctx.stroke();
            });

            if (lRect.bottom > 0) drawDrift(listDrift, lRect.bottom, lRect.left, lRect.right, true);
            if (hRect.bottom > 0) drawDrift(headerDrift, hRect.bottom, hRect.left, hRect.right, true);
            if (bRect.height > 0) drawDrift(inputDrift, bRect.top + 2, bRect.left + 8, bRect.right - 8, false);
            drawDrift(bottomDrift, h, 0, w, false);
        }
        requestAnimationFrame(tick);
    }
    tick();
});
