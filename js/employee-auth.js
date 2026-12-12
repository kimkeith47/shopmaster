(() => {
  "use strict";

  const form = document.getElementById("employeeLoginForm");
  const button = document.getElementById("employeeLoginButton");
  const message = document.getElementById("employeeLoginMessage");
  const emailInput = document.getElementById("employeeIdentity");
  const passwordInput = document.getElementById("employeePassword");

  if (!form || !button || !message || !emailInput || !passwordInput) {
    console.error("ShopMaster: Employee login elements not found.");
    return;
  }

  window.togglePassword = function(inputId, buttonElement) {
    const input = document.getElementById(inputId);
    if (!input) return;

    const showing = input.type === "password";
    input.type = showing ? "text" : "password";
    buttonElement?.setAttribute(
      "aria-label",
      showing ? "Hide password" : "Show password"
    );
    buttonElement?.setAttribute(
      "title",
      showing ? "Hide password" : "Show password"
    );
  };

  form.addEventListener("submit", async event => {
    event.preventDefault();
    message.textContent = "";
    message.classList.remove("is-error", "is-success");
    button.disabled = true;
    button.textContent = "Signing in...";

    const app = window.ShopMasterAppwrite;
    try {
      if (!app?.account) {
        throw new Error("Appwrite is not initialized. Reload the page.");
      }

      await app.account.createEmailPasswordSession({
        email: emailInput.value.trim().toLowerCase(),
        password: passwordInput.value
      });

      const user = await app.account.get();
      const membership = await window.ShopMasterApi.execute("verifyEmployee");

      if (
        membership.userId !== user.$id ||
        !membership.shopId ||
        membership.role !== "employee"
      ) {
        throw new Error("This account does not have active employee access.");
      }

      sessionStorage.setItem("shopmasterShopId", membership.shopId);
      sessionStorage.setItem("shopmasterUserId", user.$id);
      sessionStorage.setItem("shopmasterRole", membership.role);
      window.location.assign("dashboard.html");
    } catch (error) {
      console.error("ShopMaster employee login error:", error);

      if (app?.account) {
        try {
          await app.account.deleteSession("current");
        } catch (sessionError) {
          console.warn("Could not clear the rejected session:", sessionError);
        }
      }

      sessionStorage.removeItem("shopmasterShopId");
      sessionStorage.removeItem("shopmasterUserId");
      sessionStorage.removeItem("shopmasterRole");
      message.textContent = error.message || "Employee login failed.";
      message.classList.add("is-error");
    } finally {
      button.disabled = false;
      button.textContent = "Login as Employee";
    }
  });
})();
