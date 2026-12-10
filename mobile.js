// ================= ЛОГИКА ПЕРЕКЛЮЧЕНИЯ ЭКРАНОВ НА СМАРТФОНЕ =================
window.addEventListener("DOMContentLoaded", () => {
    const appScreen = document.getElementById("appScreen");
    const chatUserInfo = document.querySelector(".chat-user-info");
    if (!appScreen || !chatUserInfo) return;

    // Добавляем кнопку «←» в шапку чата (видна только на экране смартфона)
    const backBtn = document.createElement("button");
    backBtn.className = "icon-btn mobile-back-btn";
    backBtn.title = "К списку чатов";
    backBtn.textContent = "←";
    chatUserInfo.insertBefore(backBtn, chatUserInfo.firstChild);

    backBtn.addEventListener("click", () => {
        appScreen.classList.remove("mobile-chat-open");
    });

    // При клике на любой чат в списке на телефоне — открываем окно переписки на весь экран
    document.getElementById("chatList")?.addEventListener("click", (e) => {
        if (window.innerWidth <= 768 && e.target.closest(".chat-item")) {
            appScreen.classList.add("mobile-chat-open");
        }
    });

    // При возврате с широкого экрана на узкий сбрасываем лишние состояния
    window.addEventListener("resize", () => {
        if (window.innerWidth > 768) {
            appScreen.classList.remove("mobile-chat-open");
        }
    });
});
