/* =====================================
   SHOPMASTER — NOTIFICATIONS
===================================== */

(async () => {
  const container = document.getElementById("notification-list");

  const safe = value =>
    String(value ?? "").replace(/[&<>"']/g, c => ({
      "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
    })[c]);

  try {
    const result = await window.ShopMasterApi.getCollection("notifications");
    const notifications = result.documents || [];

    if (!notifications.length) {
      container.innerHTML = `<p class="muted">You have no notifications.</p>`;
      return;
    }

    container.innerHTML = notifications.map(item => `
      <article class="notification-item">
        <strong>${safe(item.title || "ShopMaster update")}</strong>
        <p>${safe(item.message || "")}</p>
        <small class="muted">${safe(item.$createdAt || "")}</small>
      </article>
    `).join("");

  } catch (error) {
    container.innerHTML =
      `<p class="muted">Notifications could not be loaded.</p>`;
    console.error(error);
  }
})();