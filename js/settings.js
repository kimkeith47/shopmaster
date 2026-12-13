/* =====================================
   SHOPMASTER — SHOP SETTINGS
===================================== */

(() => {
  const formFields = ["shop-name", "shop-phone", "shop-email", "shop-address"];

  document.getElementById("save-shop-settings")?.addEventListener("click", async () => {
    const message = document.getElementById("settings-message");
    const settings = {
      shopName: document.getElementById("shop-name").value.trim(),
      phone: document.getElementById("shop-phone").value.trim(),
      email: document.getElementById("shop-email").value.trim(),
      address: document.getElementById("shop-address").value.trim()
    };

    if (!settings.shopName) {
      message.textContent = "Enter your shop name.";
      return;
    }

    message.textContent =
      "The shop-settings update operation must be connected to the secure backend.";

    // Do not write shop settings directly from the browser.
    // The backend must verify the current admin and shop ownership.
  });
})();