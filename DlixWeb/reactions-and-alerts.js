// ================= ЧАСТЬ 1: БЫСТРЫЕ РЕАКЦИИ НА СООБЩЕНИЯ В HIVOX =================
window.addEventListener("DOMContentLoaded", () => {
    const messagesBox = document.getElementById("messagesContainer");
    if (!messagesBox) return;

    const EMOJIS = ["❤️", "🔥", "👍", "😂", "😮"];

    // Всплывающая панель выбора реакции
    const picker = document.createElement("div");
    picker.id = "kvReactionPicker";
    picker.className = "hidden";
    picker.style.cssText = "position:fixed;background:var(--cream-panel,#FFFDF9);border:1px solid var(--border-latte,#E6D8C9);border-radius:20px;padding:4px 8px;box-shadow:0 8px 24px rgba(28,19,14,0.18);display:flex;gap:4px;z-index:5200;";
    EMOJIS.forEach(em => {
        const b = document.createElement("button");
        b.type = "button";
        b.textContent = em;
        b.style.cssText = "border:none;background:transparent;font-size:18px;cursor:pointer;padding:4px 6px;border-radius:50%;transition:transform 0.15s;";
        b.onmouseenter = () => b.style.transform = "scale(1.25)";
        b.onmouseleave = () => b.style.transform = "scale(1)";
        b.dataset.emoji = em;
        picker.appendChild(b);
    });
    document.body.appendChild(picker);

    let targetRow = null;

    function openPickerForRow(row, x, y) {
        targetRow = row;
        picker.style.left = Math.min(Math.max(12, x - 90), window.innerWidth - 210) + "px";
        picker.style.top = Math.max(12, y - 48) + "px";
        picker.classList.remove("hidden");
    }

    // Двойной клик или двойной тап по тексту сообщения открывает панель реакций
    messagesBox.addEventListener("dblclick", (e) => {
        if (e.target.closest("img")) return; // Двойной клик по картинке оставляем конструктору мемов
        const row = e.target.closest(".message-row");
        if (row) openPickerForRow(row, e.clientX, e.clientY);
    });

    document.addEventListener("click", (e) => {
        if (!e.target.closest("#kvReactionPicker")) picker.classList.add("hidden");
    });

    picker.addEventListener("click", (e) => {
        const em = e.target.closest("[data-emoji]")?.dataset.emoji;
        if (!em || !targetRow) return;
        const bubble = targetRow.querySelector(".bubble");
        if (!bubble) return;

        let bar = bubble.querySelector(".kv-reactions-bar");
        if (!bar) {
            bar = document.createElement("div");
            bar.className = "kv-reactions-bar";
            bar.style.cssText = "display:flex;flex-wrap:wrap;gap:4px;margin-top:6px;";
            bubble.appendChild(bar);
        }

        let chip = bar.querySelector(`[data-r="${em}"]`);
        if (chip) {
            const cnt = Number(chip.dataset.cnt || 1) + 1;
            chip.dataset.cnt = cnt;
            chip.textContent = `${em} ${cnt}`;
        } else {
            chip = document.createElement("span");
            chip.dataset.r = em;
            chip.dataset.cnt = "1";
            chip.textContent = `${em} 1`;
            chip.style.cssText = "font-size:11px;padding:2px 7px;border-radius:10px;background:rgba(140,88,58,0.12);color:var(--text-espresso,#2C1E16);cursor:pointer;font-weight:600;";
            chip.onclick = (ev) => {
                ev.stopPropagation();
                const c = Number(chip.dataset.cnt) - 1;
                if (c <= 0) chip.remove();
                else { chip.dataset.cnt = c; chip.textContent = `${em} ${c}`; }
            };
            bar.appendChild(chip);
        }
        picker.classList.add("hidden");
    });
});

// ================= ЧАСТЬ 2: ЗВУК УВЕДОМЛЕНИЙ И СЧЁТЧИК НЕПРОЧИТАННЫХ =================
window.addEventListener("DOMContentLoaded", () => {
    const messagesBox = document.getElementById("messagesContainer");
    if (!messagesBox) return;

    let unreadCount = 0;
    let lastKnownCount = document.querySelectorAll("#messagesContainer .message-row").length;

    // Мягкий кофейный «дзинь» через Web Audio API (без внешних аудиофайлов)
    function playNotificationChime() {
        const muted = localStorage.getItem("kv_mute_" + (activeChat || "")) === "1";
        if (muted) return;
        try {
            const ctx = new (window.AudioContext || window.webkitAudioContext)();
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = "sine";
            osc.frequency.setValueAtTime(587.33, ctx.currentTime); // Ре5
            osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.12); // Ля5
            gain.gain.setValueAtTime(0.08, ctx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.35);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start();
            osc.stop(ctx.currentTime + 0.35);
        } catch (e) {}
    }

    // Отслеживаем появление новых входящих сообщений
    const observer = new MutationObserver(() => {
        const rows = document.querySelectorAll("#messagesContainer .message-row");
        if (rows.length > lastKnownCount) {
            const newest = rows[rows.length - 1];
            const isIncoming = newest && !newest.classList.contains("my");
            if (isIncoming) {
                playNotificationChime();
                if (document.hidden) {
                    unreadCount++;
                    document.title = `(${unreadCount}) HIVOX`;
                }
            }
        }
        lastKnownCount = rows.length;
    });

    observer.observe(messagesBox, { childList: true });

    // Сбрасываем счётчик во вкладке, когда пользователь вернулся в окно HIVOX
    document.addEventListener("visibilitychange", () => {
        if (!document.hidden && unreadCount > 0) {
            unreadCount = 0;
            document.title = "HIVOX";
        }
    });
});
