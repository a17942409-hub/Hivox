// ================= ПРИВАТНОСТЬ АККАУНТА И АВТОВХОД В HIVOX =================
window.addEventListener("DOMContentLoaded", () => {
    const authScreen = document.getElementById("authScreen");
    const appScreen = document.getElementById("appScreen");
    const loginInput = document.getElementById("authLogin");
    const passInput = document.getElementById("authPassword");
    const submitBtn = document.getElementById("authSubmitBtn");

    // 1. Добавляем галочку «Запомнить вход и пароль» на экран авторизации
    if (passInput && submitBtn && !document.getElementById("hvRememberRow")) {
        const remRow = document.createElement("label");
        remRow.id = "hvRememberRow";
        remRow.style.cssText = "display:flex;align-items:center;gap:8px;font-size:13px;color:var(--text-mocha);cursor:pointer;margin:2px 0 6px;";
        remRow.innerHTML = `<input type="checkbox" id="hvRememberMe" checked> <span>Запомнить логин и пароль</span>`;
        submitBtn.insertAdjacentElement("beforebegin", remRow);
    }

    // 2. Подставляем сохранённые логин и пароль, если пользователь ранее выходил
    const savedCreds = JSON.parse(localStorage.getItem("hivox_saved_credentials") || "null");
    if (savedCreds && loginInput && passInput) {
        loginInput.value = savedCreds.login || "";
        passInput.value = savedCreds.pass || "";
    }

    // 3. Автоматический вход при открытии сайта, если сессия активна
    const activeSessionUser = localStorage.getItem("kivox_user");
    const activeSessionKey = localStorage.getItem("kivox_login_key");
    if (activeSessionUser && activeSessionKey && authScreen && appScreen) {
        currentUser = activeSessionUser;
        authScreen.classList.add("hidden");
        appScreen.classList.remove("hidden");
        if (typeof loadIsolatedAccountState === "function") loadIsolatedAccountState();
    }

    // 4. Сохраняем логин/пароль при входе и изолируем данные аккаунта
    document.addEventListener("click", (e) => {
        if (e.target.closest("#authSubmitBtn")) {
            const remember = document.getElementById("hvRememberMe")?.checked ?? true;
            const loginVal = loginInput?.value.trim() || "";
            const passVal = passInput?.value.trim() || "";
            if (remember && loginVal && passVal) {
                localStorage.setItem("hivox_saved_credentials", JSON.stringify({ login: loginVal, pass: passVal }));
            } else if (!remember) {
                localStorage.removeItem("hivox_saved_credentials");
            }
            setTimeout(() => {
                if (typeof loadIsolatedAccountState === "function") loadIsolatedAccountState();
            }, 350);
        }
    });
});
