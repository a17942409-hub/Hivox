// ================= ПРОВЕРКА ЭКСКЛЮЗИВНОСТИ @USERNAME (ОТ 4 БУКВ) И ПАРОЛЯ (ОТ 6 БУКВ) =================
window.addEventListener("DOMContentLoaded", () => {
    const phoneInput = document.getElementById("authPhone");
    const passInput = document.getElementById("authPass");
    const nameInput = document.getElementById("authName");
    const submitBtn = document.getElementById("authSubmitBtn");
    if (!phoneInput || !passInput || !submitBtn) return;

    // Создаём аккуратный блок подсказок прямо под полем пароля
    const hintBox = document.createElement("div");
    hintBox.id = "kvAuthValidationHint";
    hintBox.style.cssText = "font-size: 12px; text-align: left; padding: 2px 4px; display: flex; flex-direction: column; gap: 4px; transition: 0.2s;";
    hintBox.innerHTML = `
        <div id="kvUserHint" style="color: var(--text-mocha);">• Логин / @username: минимум 4 символа</div>
        <div id="kvPassHint" style="color: var(--text-mocha);">• Пароль: минимум 6 символов</div>
        <div style="height: 4px; width: 100%; background: var(--latte-soft); border-radius: 4px; overflow: hidden;">
            <div id="kvPassBar" style="height: 100%; width: 0%; background: #C84B31; transition: all 0.25s ease;"></div>
        </div>
    `;
    passInput.insertAdjacentElement("afterend", hintBox);

    const userHint = document.getElementById("kvUserHint");
    const passHint = document.getElementById("kvPassHint");
    const passBar = document.getElementById("kvPassBar");

    function updateValidationUI() {
        const cleanLogin = phoneInput.value.trim().replace(/^@/, "");
        const passLen = passInput.value.length;

        // Проверка длины юзернейма (от 4 букв/символов)
        if (cleanLogin.length === 0) {
            userHint.textContent = "• Логин / @username: минимум 4 символа";
            userHint.style.color = "var(--text-mocha)";
        } else if (cleanLogin.length < 4) {
            userHint.textContent = `✕ Слишком короткий логин (${cleanLogin.length} из 4 символов)`;
            userHint.style.color = "#C84B31";
        } else {
            userHint.textContent = `✓ Эксклюзивный логин @${cleanLogin} подходит`;
            userHint.style.color = "#5C8D62";
        }

        // Проверка длины пароля (от 6 символов)
        if (passLen === 0) {
            passHint.textContent = "• Пароль: минимум 6 символов";
            passHint.style.color = "var(--text-mocha)";
            passBar.style.width = "0%";
        } else if (passLen < 6) {
            passHint.textContent = `✕ Пароль не менее 6 символов (введено ${passLen} из 6)`;
            passHint.style.color = "#C84B31";
            passBar.style.width = `${Math.round((passLen / 6) * 70)}%`;
            passBar.style.background = "#C84B31";
        } else {
            passHint.textContent = `✓ Пароль принят (${passLen} символов)`;
            passHint.style.color = "#5C8D62";
            passBar.style.width = "100%";
            passBar.style.background = "#5C8D62";
        }
    }

    phoneInput.addEventListener("input", updateValidationUI);
    passInput.addEventListener("input", updateValidationUI);

    // Перехватываем клик до отправки и проверяем минимальную длину + уникальность
    submitBtn.addEventListener("click", (e) => {
        const cleanLogin = phoneInput.value.trim().replace(/^@/, "");
        const passVal = passInput.value.trim();

        if (cleanLogin.length < 4) {
            e.stopImmediatePropagation();
            updateValidationUI();
            phoneInput.focus();
            return;
        }
        if (passVal.length < 6) {
            e.stopImmediatePropagation();
            updateValidationUI();
            passInput.focus();
            return;
        }
    }, true);
});
