/* =====================================
   SHOPMASTER — AUTHENTICATION
===================================== */

(() => {
  const api = window.ShopMasterApi;
  const appwrite = window.ShopMasterAppwrite;

  async function login(email, password, role) {
    try {
      await appwrite.account.createEmailPasswordSession(email, password);

      const user = await appwrite.account.get();

      const result = await api.execute("verifyMember", {
        userId: user.$id,
        role
      });

      if (result.status === "pending") {
        await appwrite.account.deleteSession("current");
        throw new Error("Your account is awaiting administrator approval.");
      }

      if (result.status === "suspended") {
        await appwrite.account.deleteSession("current");
        throw new Error("Your account has been suspended.");
      }

      if (!result.member) {
        throw new Error("Your account could not be verified.");
      }

      sessionStorage.setItem(
        "shopmaster-member",
        JSON.stringify(result.member)
      );

      location.href =
        role === "admin"
          ? "dashboard.html"
          : "employee-dashboard.html";

    } catch (error) {
      showMessage(error.message);
    }
  }

  async function logout() {
    try {
      await api.logout();
    } finally {
      sessionStorage.removeItem("shopmaster-member");
      location.href = "index.html";
    }
  }

  function showMessage(message) {
    const element = document.querySelector("#form-message");

    if (element) {
      element.textContent = message;
      element.style.display = "block";
    } else {
      alert(message);
    }
  }

  document.addEventListener("submit", event => {
    const form = event.target;

    if (form.id === "admin-login-form") {
      event.preventDefault();
      login(
        form.email.value.trim(),
        form.password.value,
        "admin"
      );
    }

    if (form.id === "employee-login-form") {
      event.preventDefault();
      login(
        form.email.value.trim(),
        form.password.value,
        "employee"
      );
    }
  });

  
document.addEventListener("click", event => {
  const toggle = event.target.closest("[data-password-toggle]");

  if (toggle) {
    const selector = toggle.dataset.passwordToggle;
    const input = document.querySelector(selector);

    if (input) {
      const show = input.type === "password";
      input.type = show ? "text" : "password";
      toggle.textContent = show ? "Hide password" : "Show password";
    }
  }

  if (event.target.closest("[data-logout]")) {
    logout();
  }
});


  window.ShopMasterAuth = { login, logout };
})();