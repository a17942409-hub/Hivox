// ================= ВЕРТИКАЛЬНОЕ ОКНО НАСТРОЕК KIVOX =================
window.addEventListener("DOMContentLoaded", () => {
    const backdrop = document.createElement("div");
    backdrop.id = "kvModalSettings";
    backdrop.className = "kv-set-backdrop hidden";
    backdrop.innerHTML = `
        <div class="kv-set-window">
            <div class="kv-set-topbar">
                <div class="kv-set-topbar-left">
                    <button id="kvModalBackBtn" class="kv-set-icon-btn hidden" title="Назад">←</button>
                    <h3 id="kvModalHeading">Настройки</h3>
                </div>
                <div class="kv-set-tools">
                    <button id="kvModalSearchToggle" class="kv-set-icon-btn" title="Поиск">
                        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
                    </button>
                    <button id="kvModalLogoutMenu" class="kv-set-icon-btn" title="Выйти из аккаунта">
                        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="5" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="12" cy="19" r="1.5"/></svg>
                    </button>
                    <button id="kvModalCloseBtn" class="kv-set-icon-btn" title="Закрыть">✕</button>
                </div>
            </div>

            <div id="kvModalSearchWrap" class="kv-set-search-bar hidden">
                <input type="text" id="kvModalSearchInput" placeholder="Поиск по настройкам...">
            </div>

            <!-- Главный список разделов -->
            <div id="kvModalMainView" class="kv-set-scroll">
                <div class="kv-set-profile-block" data-pane="account">
                    <div class="kv-set-avatar" id="kvModalAvatar">K</div>
                    <div class="kv-set-user-meta">
                        <div class="kv-set-user-name" id="kvModalName">Пользователь</div>
                        <div class="kv-set-user-phone" id="kvModalBio">На связи в KIVOX</div>
                        <div class="kv-set-user-handle" id="kvModalHandle">@username</div>
                    </div>
                    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="var(--coffee-accent)" stroke-width="2"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><path d="M14 14h3v3h-3zM18 18h3v3h-3z"/></svg>
                </div>

                <div class="kv-set-divider"></div>

                <button class="kv-set-item" data-pane="account">
                    <svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 20c0-4 3.6-7 8-7s8 3 8 7"/></svg>
                    <span class="label">Мой аккаунт</span>
                </button>
                <button class="kv-set-item" data-pane="notif">
                    <svg viewBox="0 0 24 24"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>
                    <span class="label">Уведомления и звуки</span>
                </button>
                <button class="kv-set-item" data-pane="privacy">
                    <svg viewBox="0 0 24 24"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
                    <span class="label">Конфиденциальность</span>
                </button>
                <button class="kv-set-item" data-pane="chats">
                    <svg viewBox="0 0 24 24"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
                    <span class="label">Настройки чатов</span>
                </button>
                <button class="kv-set-item" data-pane="folders">
                    <svg viewBox="0 0 24 24"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>
                    <span class="label">Папки с чатами</span>
                </button>
                <button class="kv-set-item" data-pane="devices">
                    <svg viewBox="0 0 24 24"><rect x="2" y="3" width="20" height="14" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/></svg>
                    <span class="label">Звук и камера</span>
                </button>
                <button class="kv-set-item" id="kvLangRow">
                    <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>
                    <span class="label">Язык</span>
                    <span class="val">Русский</span>
                </button>

                <div class="kv-set-divider"></div>

                <!-- Блок масштаба интерфейса как на скриншоте -->
                <div class="kv-set-scale-box">
                    <div class="kv-set-scale-top">
                        <span>Масштаб по умолчанию</span>
                        <input type="checkbox" id="kvDefaultScaleCheck" checked>
                    </div>
                    <div class="kv-set-scale-slider-row">
                        <input type="range" id="kvScaleRange" min="85" max="120" step="5" value="100">
                        <span id="kvScaleValue" style="font-size:13px;font-weight:600;color:var(--coffee-accent);min-width:38px;">100%</span>
                    </div>
                </div>

                <div class="kv-set-divider"></div>

                <button class="kv-set-item" id="kvModalLogoutBtn">
                    <svg viewBox="0 0 24 24" style="stroke:#A83820;"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/></svg>
                    <span class="label" style="color:#A83820;font-weight:600;">Выйти из аккаунта</span>
                </button>
            </div>

            <!-- Подразделы при клике на пункт -->
            <div id="kvModalSubView" class="kv-set-scroll hidden"></div>
        </div>
    `;
    document.body.appendChild(backdrop);
});
// ================= ЧАСТЬ 2: ЛОГИКА ОКОН, МАСШТАБА И ПОДРАЗДЕЛОВ =================
window.addEventListener("DOMContentLoaded", () => {
    const backdrop = document.getElementById("kvModalSettings");
    const mainView = document.getElementById("kvModalMainView");
    const subView = document.getElementById("kvModalSubView");
    const backBtn = document.getElementById("kvModalBackBtn");
    const heading = document.getElementById("kvModalHeading");
    const scaleRange = document.getElementById("kvScaleRange");
    const scaleVal = document.getElementById("kvScaleValue");
    const defaultCheck = document.getElementById("kvDefaultScaleCheck");

    function refreshModalHeader() {
        document.getElementById("kvModalName").textContent = currentUser || "Пользователь";
        document.getElementById("kvModalHandle").textContent = "@" + (localStorage.getItem("kivox_login_key") || "user");
        document.getElementById("kvModalBio").textContent = (typeof myProfile !== "undefined" && myProfile.bio) ? myProfile.bio : "На связи в KIVOX";
        const av = document.getElementById("kvModalAvatar");
        if (typeof myProfile !== "undefined" && myProfile.avatarData) {
            av.innerHTML = `<img src="${myProfile.avatarData}">`;
        } else {
            av.textContent = (currentUser || "K")[0].toUpperCase();
        }
    }

    // Перехватываем кнопку Настройки в сайдбаре
    const oldOpenSet = document.getElementById("openSettingsBtn");
    if (oldOpenSet) {
        const cleanSetBtn = oldOpenSet.cloneNode(true);
        oldOpenSet.replaceWith(cleanSetBtn);
        cleanSetBtn.addEventListener("click", () => {
            refreshModalHeader();
            subView.classList.add("hidden");
            mainView.classList.remove("hidden");
            backBtn.classList.add("hidden");
            heading.textContent = "Настройки";
            backdrop.classList.remove("hidden");
        });
    }

    document.getElementById("kvModalCloseBtn")?.addEventListener("click", () => backdrop.classList.add("hidden"));
    backdrop?.addEventListener("click", (e) => { if (e.target === backdrop) backdrop.classList.add("hidden"); });

    // Поиск по настройкам
    document.getElementById("kvModalSearchToggle")?.addEventListener("click", () => {
        const wrap = document.getElementById("kvModalSearchWrap");
        wrap.classList.toggle("hidden");
        if (!wrap.classList.contains("hidden")) document.getElementById("kvModalSearchInput").focus();
    });

    document.getElementById("kvModalSearchInput")?.addEventListener("input", (e) => {
        const q = e.target.value.toLowerCase();
        document.querySelectorAll("#kvModalMainView .kv-set-item").forEach(row => {
            row.style.display = row.textContent.toLowerCase().includes(q) ? "flex" : "none";
        });
    });

    // Ползунок масштаба интерфейса (85% - 120%)
    function applyZoom(pct) {
        document.documentElement.style.zoom = (pct / 100);
        scaleVal.textContent = pct + "%";
        scaleRange.value = pct;
        defaultCheck.checked = (Number(pct) === 100);
        localStorage.setItem("kivox_ui_zoom", pct);
    }
    const savedZoom = localStorage.getItem("kivox_ui_zoom");
    if (savedZoom) applyZoom(savedZoom);

    scaleRange?.addEventListener("input", () => applyZoom(scaleRange.value));
    defaultCheck?.addEventListener("change", () => { if (defaultCheck.checked) applyZoom(100); });

    // Открытие подразделов
    const panes = {
        account: {
            title: "Мой аккаунт",
            html: `<div class="kv-set-sub-body">
                <label class="field-label">Отображаемое имя</label>
                <input type="text" id="kvSubName" class="field-input" value="${currentUser || ""}">
                <label class="field-label">О себе</label>
                <input type="text" id="kvSubBio" class="field-input" placeholder="Коротко о себе">
                <label class="field-label">Фото профиля</label>
                <input type="file" id="kvSubPhoto" accept="image/*" class="field-input">
                <button id="kvSubSaveAcc" class="btn-primary" style="width:100%;">Сохранить профиль</button>
            </div>`
        },
        notif: {
            title: "Уведомления и звуки",
            html: `<div class="kv-set-sub-body">
                <label style="display:flex;justify-content:space-between;font-size:14px;"><span>Звук сообщений</span><input type="checkbox" id="kvSubSound" checked></label>
                <label style="display:flex;justify-content:space-between;font-size:14px;"><span>Уведомления в браузере</span><input type="checkbox" id="kvSubPush" checked></label>
            </div>`
        },
        privacy: {
            title: "Конфиденциальность",
            html: `<div class="kv-set-sub-body">
                <div style="font-size:13px;color:var(--text-mocha);background:var(--milk-bg);padding:12px;border-radius:10px;">
                    Сквозное шифрование <strong>AES-256</strong> активно для всех переписок.
                </div>
                <button id="kvSubClearCache" class="btn-outline" style="width:100%;">Очистить локальный кеш</button>
            </div>`
        },
        chats: {
            title: "Настройки чатов",
            html: `<div class="kv-set-sub-body">
                <label class="field-label">Размер шрифта сообщений</label>
                <select id="kvSubFont" class="field-input">
                    <option value="13px">Мелкий (13px)</option>
                    <option value="14px" selected>Обычный (14px)</option>
                    <option value="16px">Крупный (16px)</option>
                </select>
            </div>`
        },
        folders: { title: "Папки с чатами", html: `<div class="kv-set-sub-body"><p style="font-size:13px;color:var(--text-mocha);">Активные вкладки: Все, Личные, Группы, Каналы.</p></div>` },
        devices: { title: "Звук и камера", html: `<div class="kv-set-sub-body"><p style="font-size:13px;color:var(--text-mocha);">Микрофон и аудиовыход используются по умолчанию системой для голосовых сообщений и звонков.</p></div>` }
    };

    document.querySelectorAll("#kvModalMainView [data-pane]").forEach(el => {
        el.addEventListener("click", () => {
            const p = panes[el.dataset.pane];
            if (!p) return;
            heading.textContent = p.title;
            subView.innerHTML = p.html;
            mainView.classList.add("hidden");
            subView.classList.remove("hidden");
            backBtn.classList.remove("hidden");

            document.getElementById("kvSubSaveAcc")?.addEventListener("click", () => {
                const newName = document.getElementById("kvSubName").value.trim();
                const newBio = document.getElementById("kvSubBio").value.trim();
                const file = document.getElementById("kvSubPhoto").files[0];
                if (newName) { currentUser = newName; localStorage.setItem("kivox_user", currentUser); }
                if (typeof myProfile !== "undefined") myProfile.bio = newBio;
                if (file) {
                    const r = new FileReader();
                    r.onload = ev => { if (typeof myProfile !== "undefined") myProfile.avatarData = ev.target.result; refreshModalHeader(); };
                    r.readAsDataURL(file);
                }
                refreshModalHeader();
                if (typeof kvToast === "function") kvToast("Профиль обновлён");
                backBtn.click();
            });

            document.getElementById("kvSubFont")?.addEventListener("change", (ev) => {
                document.querySelectorAll(".bubble").forEach(b => b.style.fontSize = ev.target.value);
            });

            document.getElementById("kvSubClearCache")?.addEventListener("click", () => {
                localStorage.clear();
                location.reload();
            });
        });
    });

    backBtn?.addEventListener("click", () => {
        subView.classList.add("hidden");
        mainView.classList.remove("hidden");
        backBtn.classList.add("hidden");
        heading.textContent = "Настройки";
    });

    const doLogout = () => { localStorage.removeItem("kivox_user"); location.reload(); };
    document.getElementById("kvModalLogoutBtn")?.addEventListener("click", doLogout);
    document.getElementById("kvModalLogoutMenu")?.addEventListener("click", doLogout);
});
