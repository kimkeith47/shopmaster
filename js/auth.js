
/* =====================================
   SHOPMASTER — AUTHENTICATION
===================================== */

(() => {
  const api = window.ShopMasterApi;
  const appwrite = window.ShopMasterAppwrite;

  async function login(email, password, role) {
    try {
      // Check whether this browser already has a session.
      let user = null;

      try {
        user = await appwrite.account.get();
      } catch (error) {
        user = null;
      }

      // Only create a session if one does not already exist.
      if (!user) {
        await appwrite.account.createEmailPasswordSession(
          email,
          password
        );

        user = await appwrite.account.get();
      }

      const result = await api.execute("verifyMember", {
        userId: user.$id,
        role
      });

      if (result.status === "pending") {
        await appwrite.account.deleteSession("current");
        throw new Error(
          "Your account is awaiting administrator approval."
        );
      }

      if (result.status === "suspended") {
        await appwrite.account.deleteSession("current");
        throw new Error("Your account has been suspended.");
      }

      if (!result.member) {
        await appwrite.account.deleteSession("current");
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
    } catch (error) {
      console.error("Logout error:", error);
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
      const input = document.querySelector(
        toggle.dataset.passwordToggle
      );

      if (input) {
        const show = input.type === "password";
        input.type = show ? "text" : "password";
        toggle.textContent = show
          ? "Hide password"
          : "Show password";
      }
    }

    if (event.target.closest("[data-logout]")) {
      logout();
    }
  });

  window.ShopMasterAuth = { login, logout };
})();
