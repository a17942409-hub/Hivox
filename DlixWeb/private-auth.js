// ================= НАДЁЖНАЯ АВТОРИЗАЦИЯ И ЗАЩИТА АККАУНТОВ HIVOX =================
window.addEventListener("DOMContentLoaded", () => {
    const authScreen = document.getElementById("authScreen");
    const appScreen = document.getElementById("appScreen");
    const loginInput = document.getElementById("authLogin");
    const passInput = document.getElementById("authPassword");
    const nameInput = document.getElementById("authDisplayName") || document.getElementById("authName");
    const submitBtn = document.getElementById("authSubmitBtn");

    // Безопасное хэширование (работает и по HTTPS, и по локальному HTTP)
    async function safeHash(str) {
        try {
            if (window.crypto && window.crypto.subtle) {
                const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("hivox_salt_" + str));
                return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, "0")).join("");
            }
        } catch (e) {}
        let h = 2166136261;
        const s = "hivox_salt_" + str;
        for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
        return "h_" + (h >>> 0).toString(16);
    }

    if (passInput && submitBtn && !document.getElementById("hvRememberRow")) {
        const remRow = document.createElement("label");
        remRow.id = "hvRememberRow";
        remRow.style.cssText = "display:flex;align-items:center;gap:8px;font-size:13px;color:var(--text-mocha);cursor:pointer;margin:4px 0 8px;";
        remRow.innerHTML = `<input type="checkbox" id="hvRememberMe" checked> <span>Запомнить логин и пароль</span>`;
        submitBtn.insertAdjacentElement("beforebegin", remRow);
    }

    const savedCreds = JSON.parse(localStorage.getItem("hivox_saved_credentials") || "null");
    if (savedCreds && loginInput && passInput) {
        loginInput.value = savedCreds.login || "";
        passInput.value = savedCreds.pass || "";
    }

    const activeUser = localStorage.getItem("kivox_user");
    const activeKey = localStorage.getItem("kivox_login_key");
    if (activeUser && activeKey && authScreen && appScreen) {
        currentUser = activeUser;
        authScreen.classList.add("hidden");
        appScreen.classList.remove("hidden");
        if (typeof loadIsolatedAccountState === "function") loadIsolatedAccountState();
    }

    submitBtn?.addEventListener("click", async (e) => {
        e.stopImmediatePropagation();
        e.preventDefault();

        const rawLogin = (loginInput?.value || "").trim().toLowerCase().replace(/^@/, "");
        const rawPass = (passInput?.value || "").trim();
        const dispName = (nameInput?.value || rawLogin).trim();

        if (rawLogin.length < 3) return typeof kvToast === "function" && kvToast("Логин должен быть от 3 символов", true);
        if (rawPass.length < 4) return typeof kvToast === "function" && kvToast("Пароль должен быть от 4 символов", true);

        submitBtn.disabled = true;
        const oldTxt = submitBtn.textContent;
        submitBtn.textContent = "Входим...";

        try {
            const passHash = await safeHash(rawPass);
            const localReg = JSON.parse(localStorage.getItem("kivox_accounts_registry") || "{}");
            let existing = localReg[rawLogin] || null;

            // Пробуем проверить аккаунт в облаке Supabase (с ограничением 4 секунды)
            if (typeof SUPABASE_URL !== "undefined" && typeof supaHeaders !== "undefined") {
                const ctrl = new AbortController();
                const timer = setTimeout(() => ctrl.abort(), 4000);
                try {
                    const res = await fetch(`${SUPABASE_URL}/rest/v1/kivox_store?path=eq.accounts/${encodeURIComponent(rawLogin)}`, { headers: supaHeaders, signal: ctrl.signal });
                    clearTimeout(timer);
                    if (res.ok) {
                        const rows = await res.json();
                        if (rows[0]?.data) existing = rows[0].data;
                    }
                } catch (netErr) { clearTimeout(timer); }
            }

            if (existing) {
                const storedHash = existing.passHash || existing.password || existing.pass;
                if (storedHash && storedHash !== passHash && storedHash !== rawPass) {
                    if (typeof kvToast === "function") kvToast("Неверный пароль от этого аккаунта", true);
                    submitBtn.disabled = false;
                    submitBtn.textContent = oldTxt;
                    return;
                }
                currentUser = existing.displayName || rawLogin;
            } else {
                currentUser = dispName || rawLogin;
                const newAcc = { login: rawLogin, displayName: currentUser, passHash, createdAt: Date.now() };
                localReg[rawLogin] = newAcc;
                localStorage.setItem("kivox_accounts_registry", JSON.stringify(localReg));
                if (typeof db !== "undefined") db.ref("accounts/" + rawLogin).set(newAcc);
            }

            localStorage.setItem("kivox_user", currentUser);
            localStorage.setItem("kivox_login_key", rawLogin);

            if (document.getElementById("hvRememberMe")?.checked ?? true) {
                localStorage.setItem("hivox_saved_credentials", JSON.stringify({ login: rawLogin, pass: rawPass }));
            } else {
                localStorage.removeItem("hivox_saved_credentials");
            }

            authScreen?.classList.add("hidden");
            appScreen?.classList.remove("hidden");
            if (typeof loadIsolatedAccountState === "function") loadIsolatedAccountState();
            if (typeof kvToast === "function") kvToast("Добро пожаловать, " + currentUser);
        } catch (err) {
            if (typeof kvToast === "function") kvToast("Ошибка входа, попробуйте ещё раз", true);
        } finally {
            submitBtn.disabled = false;
            submitBtn.textContent = oldTxt;
        }
    }, true);
});
