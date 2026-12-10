// ================= ЧАСТЬ 1: ОТРИСОВКА РЕДАКТОРА ПРОФИЛЯ KIVOX =================
window.openCustomProfile = function() {
    const subView = document.getElementById("kvModalSubView");
    const mainView = document.getElementById("kvModalMainView");
    if (!subView || !mainView) return;

    const handle = "@" + (localStorage.getItem("kivox_login_key") || "kivox_user");
    const bio = (typeof myProfile !== "undefined" && myProfile.bio) ? myProfile.bio : "";
    const thought = (typeof myProfile !== "undefined" && myProfile.thought) ? myProfile.thought : "На связи";
    const track = (typeof myProfile !== "undefined" && myProfile.trackTitle) ? myProfile.trackTitle : "Night Synthwave";
    const av = (typeof myProfile !== "undefined" && myProfile.avatarData) ? `<img src="${myProfile.avatarData}">` : (currentUser || "K")[0].toUpperCase();

    document.getElementById("kvModalHeading").textContent = "Информация";
    mainView.classList.add("hidden");
    subView.classList.remove("hidden");
    document.getElementById("kvModalBackBtn")?.classList.remove("hidden");

    subView.innerHTML = `
        <div class="kv-clean-top">
            <div class="kv-clean-av">
                <div id="kvCleanAvBox" style="width:100%;height:100%;display:flex;align-items:center;justify-content:center;">${av}</div>
                <button type="button" id="kvCamTrigger" class="kv-cam-dot" title="Сменить фото">✎</button>
                <div id="kvAvDrop" class="kv-av-popover hidden">
                    <label for="kvCamTake" class="kv-av-opt">Сфоткать</label>
                    <label for="kvGalPick" class="kv-av-opt">Выбрать фото</label>
                </div>
            </div>
            <input type="file" id="kvCamTake" accept="image/*" capture="user" class="hidden">
            <input type="file" id="kvGalPick" accept="image/*" class="hidden">
            <div id="kvCleanTitle" style="font-size:17px;font-weight:700;">${currentUser || "Пользователь"}</div>
            <div style="font-size:12px;color:var(--text-mocha);margin-top:2px;">в сети</div>
        </div>
        <div class="kv-bio-section">
            <div class="kv-bio-head"><span>О себе</span><span id="kvBioCount">${140 - bio.length}</span></div>
            <textarea id="kvBioArea" class="kv-bio-input" rows="2" maxlength="140" placeholder="Расскажите коротко о себе...">${bio}</textarea>
        </div>
        <div class="kv-prop-row" data-edit="name"><span>Имя</span><span class="kv-prop-right" id="kvValName">${currentUser || "Пользователь"}</span></div>
        <div class="kv-prop-row" id="kvRowHandle"><span>Имя пользователя</span><span class="kv-prop-right">${handle}</span></div>
        <div class="kv-prop-row" data-edit="thought"><span>Мысль дня</span><span class="kv-prop-right" id="kvValThought">${thought}</span></div>
        <div class="kv-prop-row" data-edit="track"><span>Трек профиля</span><span class="kv-prop-right" id="kvValTrack">${track}</span></div>
        <div class="kv-prop-row" style="cursor:default;"><span>Акцент профиля</span>
            <div class="kv-swatches"><span class="kv-swatch active" data-clr="#8C583A" style="background:#8C583A;"></span><span class="kv-swatch" data-clr="#4E7A53" style="background:#4E7A53;"></span><span class="kv-swatch" data-clr="#4A5568" style="background:#4A5568;"></span></div>
        </div>
        <div id="kvInlineEditBar" class="hidden" style="padding:12px 18px;background:var(--milk-bg);display:flex;gap:8px;">
            <input type="text" id="kvInlineInput" class="field-input" style="margin:0;"><button id="kvInlineApplyBtn" class="btn-primary" style="padding:8px 14px;">Ок</button>
        </div>`;
    if (typeof bindProfileEvents === "function") bindProfileEvents(handle);
};
// ================= ЧАСТЬ 2: СОХРАНЕНИЕ ФОТО, ТЕКСТА И ЦВЕТА =================
window.bindProfileEvents = function(handle) {
    const drop = document.getElementById("kvAvDrop");
    document.getElementById("kvCamTrigger")?.addEventListener("click", e => { e.stopPropagation(); drop?.classList.toggle("hidden"); });

    const onPick = e => {
        drop?.classList.add("hidden");
        const f = e.target.files?.[0];
        if (!f) return;
        const r = new FileReader();
        r.onload = ev => {
            if (typeof myProfile !== "undefined") myProfile.avatarData = ev.target.result;
            document.getElementById("kvCleanAvBox").innerHTML = `<img src="${ev.target.result}">`;
            const mAv = document.getElementById("kvModalAvatar");
            if (mAv) mAv.innerHTML = `<img src="${ev.target.result}">`;
        };
        r.readAsDataURL(f);
    };
    document.getElementById("kvCamTake")?.addEventListener("change", onPick);
    document.getElementById("kvGalPick")?.addEventListener("change", onPick);

    const bioArea = document.getElementById("kvBioArea");
    bioArea?.addEventListener("input", () => {
        document.getElementById("kvBioCount").textContent = 140 - bioArea.value.length;
        if (typeof myProfile !== "undefined") myProfile.bio = bioArea.value;
    });

    document.getElementById("kvRowHandle")?.addEventListener("click", () => {
        navigator.clipboard?.writeText(handle);
        if (typeof kvToast === "function") kvToast("Имя пользователя скопировано");
    });

    let activeKey = "";
    const bar = document.getElementById("kvInlineEditBar"), inp = document.getElementById("kvInlineInput");
    document.querySelectorAll("[data-edit]").forEach(row => row.addEventListener("click", () => {
        activeKey = row.dataset.edit;
        inp.value = row.querySelector(".kv-prop-right").textContent;
        bar.classList.remove("hidden"); inp.focus();
    }));

    document.getElementById("kvInlineApplyBtn")?.addEventListener("click", () => {
        const v = inp.value.trim();
        if (!v) return;
        if (activeKey === "name") { currentUser = v; localStorage.setItem("kivox_user", v); document.getElementById("kvValName").textContent = v; document.getElementById("kvCleanTitle").textContent = v; }
        if (activeKey === "thought") { document.getElementById("kvValThought").textContent = v; if (typeof myProfile !== "undefined") myProfile.thought = v; }
        if (activeKey === "track") { document.getElementById("kvValTrack").textContent = v; if (typeof myProfile !== "undefined") myProfile.trackTitle = v; }
        bar.classList.add("hidden");
    });

    document.querySelectorAll(".kv-swatch").forEach(sw => sw.addEventListener("click", () => {
        document.querySelectorAll(".kv-swatch").forEach(x => x.classList.remove("active"));
        sw.classList.add("active");
        document.documentElement.style.setProperty("--coffee-accent", sw.dataset.clr);
    }));
};

window.addEventListener("DOMContentLoaded", () => {
    document.querySelectorAll('#kvModalMainView [data-pane="account"]').forEach(el => {
        el.addEventListener("click", e => { e.stopImmediatePropagation(); openCustomProfile(); }, true);
    });
});
