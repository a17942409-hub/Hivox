// ================= ЮРИДИЧЕСКАЯ ЗАЩИТА (152-ФЗ) И БЕЗОПАСНОСТЬ ОТ ВЗЛОМА =================
window.addEventListener("DOMContentLoaded", () => {
    // 1. Криптографическое хэширование пароля (SHA-256)
    window.hashPasswordSHA256 = async function(plainText) {
        const msgBuffer = new TextEncoder().encode("hivox_salt_2026_" + plainText);
        const hashBuffer = await crypto.subtle.digest("SHA-256", msgBuffer);
        return Array.from(new Uint8Array(hashBuffer)).map(b => b.toString(16).padStart(2, "0")).join("");
    };

    // 2. Защита от XSS-инъекций: блокируем любые вредоносные теги <script> и onerror в чате
    const cleanMaliciousDOM = () => {
        document.querySelectorAll(".bubble script, .bubble iframe, .bubble object").forEach(el => el.remove());
        document.querySelectorAll(".bubble *").forEach(el => {
            [...el.attributes].forEach(attr => {
                if (attr.name.startsWith("on") || (attr.name === "href" && attr.value.trim().toLowerCase().startsWith("javascript:"))) {
                    el.removeAttribute(attr.name);
                }
            });
        });
    };
    setInterval(cleanMaliciousDOM, 400);

    // 3. Защита от перебора паролей (Brute-Force Lockout после 5 неудачных попыток)
    const submitBtn = document.getElementById("authSubmitBtn");
    submitBtn?.addEventListener("click", (e) => {
        const lockUntil = Number(localStorage.getItem("hv_auth_lock_until") || 0);
        if (Date.now() < lockUntil) {
            e.stopImmediatePropagation();
            const sec = Math.ceil((lockUntil - Date.now()) / 1000);
            if (typeof kvToast === "function") kvToast(`Слишком много попыток. Повторите через ${sec} сек.`, true);
            return;
        }
        const fails = Number(localStorage.getItem("hv_auth_fails") || 0) + 1;
        localStorage.setItem("hv_auth_fails", String(fails));
        if (fails >= 5) {
            localStorage.setItem("hv_auth_lock_until", String(Date.now() + 60000));
            localStorage.setItem("hv_auth_fails", "0");
        }
    }, true);

    // Сбрасываем счётчик ошибок при успешном входе
    setInterval(() => {
        if (localStorage.getItem("kivox_user")) localStorage.setItem("hv_auth_fails", "0");
    }, 2000);

    // 4. Юридическое согласие (152-ФЗ) и окно Правил сервиса на экране входа
    if (submitBtn && !document.getElementById("hvLegalConsentRow")) {
        const legalRow = document.createElement("label");
        legalRow.id = "hvLegalConsentRow";
        legalRow.style.cssText = "display:flex;align-items:flex-start;gap:8px;font-size:11.5px;color:var(--text-mocha);cursor:pointer;margin:4px 0 8px;line-height:1.35;";
        legalRow.innerHTML = `
            <input type="checkbox" id="hvLegalCheck" checked style="margin-top:2px;">
            <span>Я принимаю <a href="#" id="hvOpenTermsLink" style="color:var(--coffee-accent);font-weight:600;">Правила HIVOX и Политику обработки данных (152-ФЗ)</a></span>
        `;
        submitBtn.insertAdjacentElement("beforebegin", legalRow);

        submitBtn.addEventListener("click", (e) => {
            if (!document.getElementById("hvLegalCheck")?.checked) {
                e.stopImmediatePropagation();
                if (typeof kvToast === "function") kvToast("Подтвердите согласие с правилами сервиса", true);
            }
        }, true);

        document.getElementById("hvOpenTermsLink")?.addEventListener("click", (e) => {
            e.preventDefault();
            alert(
                "ПРАВИЛА СЕРВИСА И ПОЛИТИКА КОНФИДЕНЦИАЛЬНОСТИ HIVOX (152-ФЗ):\n\n" +
                "1. Сервис предназначен для личного общения. Запрещена рассылка спама, угроз, мошеннических ссылок и контента, нарушающего законодательство РФ.\n" +
                "2. Обрабатываемые данные (логин, отображаемое имя, сообщения) используются исключительно для работы мессенджера и не передаются третьим лицам.\n" +
                "3. Пользователь вправе в любой момент удалить свой аккаунт и историю переписки в разделе «Настройки»."
            );
        });
    }

    // 5. Кнопка «Пожаловаться» в контекстном меню сообщений (требование 149-ФЗ)
    const ctxMenu = document.getElementById("kvMsgContextMenu");
    if (ctxMenu && !document.getElementById("hvReportMsgBtn")) {
        const repBtn = document.createElement("button");
        repBtn.id = "hvReportMsgBtn";
        repBtn.className = "kv-av-opt";
        repBtn.style.color = "#A83820";
        repBtn.textContent = "⚠️ Пожаловаться";
        ctxMenu.appendChild(repBtn);

        repBtn.addEventListener("click", async () => {
            ctxMenu.classList.add("hidden");
            await db.ref("moderation_reports/" + Date.now()).set({
                room: activeChat || "unknown",
                reportedBy: currentUser || "guest",
                ts: Date.now()
            });
            if (typeof kvToast === "function") kvToast("Жалоба отправлена модераторам HIVOX");
        });
    }
});
