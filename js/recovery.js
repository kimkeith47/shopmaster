(() => {
  "use strict";

  const app = window.ShopMasterAppwrite;

  function showMessage(element, text, isError = false) {
    element.textContent = text;
    element.classList.toggle("is-error", isError);
    element.classList.toggle("is-success", !isError);
  }

  const requestForm = document.getElementById("recoveryRequestForm");
  if (requestForm) {
    const message = document.getElementById("recoveryMessage");
    const button = document.getElementById("recoveryButton");

    requestForm.addEventListener("submit", async event => {
      event.preventDefault();
      message.textContent = "";
      button.disabled = true;

      try {
        if (!app?.account) {
          throw new Error("The authentication service is unavailable.");
        }

        const email = document.getElementById("recoveryEmail").value.trim();
        const recoveryUrl = new URL("reset-password.html", window.location.href);
        await app.account.createRecovery({ email, url: recoveryUrl.toString() });
        showMessage(
          message,
          "If the address belongs to an account, password reset instructions will arrive by email."
        );
        requestForm.reset();
      } catch (error) {
        console.error("ShopMaster password recovery error:", error);
        showMessage(
          message,
          error.message || "Unable to start password recovery.",
          true
        );
      } finally {
        button.disabled = false;
      }
    });
  }

  const resetForm = document.getElementById("recoveryResetForm");
  if (resetForm) {
    const message = document.getElementById("recoveryMessage");
    const button = document.getElementById("recoveryButton");
    const params = new URLSearchParams(window.location.search);
    const userId = params.get("userId");
    const secret = params.get("secret");

    if (!userId || !secret) {
      button.disabled = true;
      showMessage(message, "This reset link is incomplete or invalid.", true);
    }

    resetForm.addEventListener("submit", async event => {
      event.preventDefault();
      const password = document.getElementById("newPassword").value;
      const passwordAgain = document.getElementById("confirmNewPassword").value;
      if (password !== passwordAgain) {
        showMessage(message, "Your passwords do not match.", true);
        return;
      }

      button.disabled = true;
      try {
        if (!app?.account) {
          throw new Error("The authentication service is unavailable.");
        }
        await app.account.updateRecovery({
          userId,
          secret,
          password,
          passwordAgain
        });
        showMessage(message, "Password updated. You can now sign in.");
        resetForm.reset();
      } catch (error) {
        console.error("ShopMaster password reset error:", error);
        showMessage(
          message,
          error.message || "Unable to reset your password.",
          true
        );
      } finally {
        button.disabled = false;
      }
    });
  }
})();
