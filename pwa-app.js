// ================= ПРЕВРАЩЕНИЕ HIVOX В УСТАНАВЛИВАЕМОЕ ПРИЛОЖЕНИЕ (PWA) =================
window.addEventListener("DOMContentLoaded", () => {
    // 1. Генерируем фирменную иконку HIVOX (512x512) в кофейно-карамельном стиле
    const iconCanvas = document.createElement("canvas");
    iconCanvas.width = 512;
    iconCanvas.height = 512;
    const ctx = iconCanvas.getContext("2d");

    const grad = ctx.createLinearGradient(0, 0, 512, 512);
    grad.addColorStop(0, "#3A251A");
    grad.addColorStop(1, "#8C583A");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.roundRect(0, 0, 512, 512, 112);
    ctx.fill();

    ctx.fillStyle = "#FFFDF9";
    ctx.font = "bold 280px -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("H", 256, 272);

    const iconUrl = iconCanvas.toDataURL("image/png");

    // 2. Устанавливаем фавиконку и иконку для Apple iOS (экран «Домой»)
    const setLink = (rel, href) => {
        let el = document.querySelector(`link[rel="${rel}"]`);
        if (!el) {
            el = document.createElement("link");
            el.rel = rel;
            document.head.appendChild(el);
        }
        el.href = href;
    };
    setLink("icon", iconUrl);
    setLink("apple-touch-icon", iconUrl);

    // 3. Добавляем мета-теги полноэкранного режима без адресной строки браузера
    const addMeta = (name, content) => {
        if (!document.querySelector(`meta[name="${name}"]`)) {
            const m = document.createElement("meta");
            m.name = name;
            m.content = content;
            document.head.appendChild(m);
        }
    };
    addMeta("apple-mobile-web-app-capable", "yes");
    addMeta("apple-mobile-web-app-status-bar-style", "default");
    addMeta("apple-mobile-web-app-title", "HIVOX");
    addMeta("theme-color", "#EFE6DC");

    // 4. Формируем динамический Web App Manifest
    const manifestObj = {
        name: "HIVOX Messenger",
        short_name: "HIVOX",
        description: "Приватный мессенджер со сквозным шифрованием, звонками и общей доской",
        start_url: "./index.html",
        display: "standalone",
        background_color: "#EFE6DC",
        theme_color: "#8C583A",
        icons: [
            { src: iconUrl, sizes: "192x192", type: "image/png" },
            { src: iconUrl, sizes: "512x512", type: "image/png" }
        ]
    };
    const manifestBlob = new Blob([JSON.stringify(manifestObj)], { type: "application/manifest+json" });
    setLink("manifest", URL.createObjectURL(manifestBlob));

    // 5. Ловим системное событие установки приложения (Android / Chrome / Edge)
    let deferredPrompt = null;
    window.addEventListener("beforeinstallprompt", (e) => {
        e.preventDefault();
        deferredPrompt = e;
    });

    // Добавляем кнопку «Установить приложение HIVOX» в окно Настроек
    document.addEventListener("click", (e) => {
        if (e.target.closest("#openSettingsBtn")) {
            setTimeout(() => {
                const mainView = document.getElementById("kvModalMainView");
                if (!mainView || document.getElementById("kvInstallPwaRow")) return;
                const btn = document.createElement("button");
                btn.id = "kvInstallPwaRow";
                btn.className = "kv-set-item";
                btn.innerHTML = `
                    <svg viewBox="0 0 24 24"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
                    <span class="label" style="font-weight:600;color:var(--coffee-accent);">Установить приложение HIVOX</span>
                `;
                mainView.insertBefore(btn, mainView.lastElementChild);

                btn.addEventListener("click", async () => {
                    if (deferredPrompt) {
                        deferredPrompt.prompt();
                        await deferredPrompt.userChoice;
                        deferredPrompt = null;
                    } else {
                        if (typeof kvToast === "function") {
                            kvToast("Нажмите «Поделиться» → «На экран Домой» в меню браузера");
                        }
                    }
                });
            }, 30);
        }
    });
});
