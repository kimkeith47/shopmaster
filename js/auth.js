
(() => {
  "use strict";

  const form = document.getElementById("adminLoginForm");
  const button = document.getElementById("adminLoginButton");
  const message = document.getElementById("adminLoginMessage");

  if (!form || !button || !message) {
    console.error("ShopMaster: Admin login elements not found.");
    return;
  }

  let loginInProgress = false;

  function showMessage(text, success = false) {
    message.textContent = text;
    message.style.display = "block";
    message.style.color = success ? "#d6ad61" : "#ff7777";
  }

  window.togglePassword = function (inputId, buttonElement) {
    const input = document.getElementById(inputId);
    if (!input) return;

    const showing = input.type === "password";
    input.type = showing ? "text" : "password";

    if (buttonElement) {
      buttonElement.setAttribute(
        "aria-label",
        showing ? "Hide password" : "Show password"
      );
    }
  };

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    event.stopPropagation();

    if (loginInProgress) return;

    const app = window.ShopMasterAppwrite;

    if (!app || !window.Appwrite) {
      showMessage("Appwrite is not initialized. Reload the page.");
      return;
    }

    const email = document
      .getElementById("adminIdentity")
      .value.trim()
      .toLowerCase();

    const password = document
      .getElementById("adminPassword")
      .value;

    if (!email || !password) {
      showMessage("Enter your email and password.");
      return;
    }

    loginInProgress = true;
    button.disabled = true;
    button.textContent = "Checking account...";

    try {
      await await app.account.createEmailPasswordSession({
  email: email,
  password: password
});

      const user = await app.account.get();

      const memberships = await app.databases.listDocuments(
        app.databaseId,
        app.collections.members,
        [
          app.Query.equal("userId", user.$id),
          app.Query.equal("status", "active"),
          app.Query.limit(100)
        ]
      );

      const membership = memberships.documents.find(member =>
        ["owner", "admin"].includes(member.role)
      );

      if (!membership) {
        await app.account.deleteSession("current");
        throw new Error("No active administrator access found.");
      }

      const jwt = await app.account.createJWT();

      sessionStorage.setItem("shopmasterAdminJWT", jwt.jwt);
      sessionStorage.setItem("shopmasterAdminShopId", membership.shopId);
      sessionStorage.setItem("shopmasterAdminUserId", user.$id);
      sessionStorage.setItem("shopmasterAdminRole", membership.role);

      showMessage("Admin authentication successful.", true);

      console.log("ShopMaster: Admin authentication successful.");

    } catch (error) {
      console.error("ShopMaster admin login error:", error);
      showMessage(error.message || "Admin login failed.");

    } finally {
      loginInProgress = false;
      button.disabled = false;
      button.textContent = "Login as Admin";
    }
  });

  console.log("ShopMaster authentication script loaded.");

})();
