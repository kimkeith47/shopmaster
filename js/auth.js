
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

    if (!app || !app.account || !app.functions) {
      showMessage("Appwrite is not initialized. Reload the page.");
      return;
    }

    const emailInput = document.getElementById("adminIdentity");
    const passwordInput = document.getElementById("adminPassword");

    if (!emailInput || !passwordInput) {
      showMessage("Login form fields are missing.");
      return;
    }

    const email = emailInput.value.trim().toLowerCase();
    const password = passwordInput.value;

    if (!email || !password) {
      showMessage("Enter your email and password.");
      return;
    }

    loginInProgress = true;
    button.disabled = true;
    button.textContent = "Checking account...";

    try {
      // STEP 1: Authenticate with Appwrite.
      await app.account.createEmailPasswordSession({
        email,
        password
      });

      // STEP 2: Get the authenticated account.
      const user = await app.account.get();

      button.textContent = "Verifying administrator...";

      // STEP 3: Ask the backend to verify admin membership.
      // The Appwrite SDK sends the authenticated session
      // with this function execution.
      const execution = await app.functions.createExecution({
        functionId: app.functionIds.registration,
        body: JSON.stringify({
          operation: "verifyAdmin"
        }),
        async: false
      });

      if (execution.responseStatusCode < 200 ||
          execution.responseStatusCode >= 300) {
        throw new Error("Administrator verification request failed.");
      }

      let result;

      try {
        result = JSON.parse(execution.responseBody || "{}");
      } catch {
        throw new Error("The server returned an invalid response.");
      }

      if (!result.success) {
        throw new Error(
          result.message || "No active administrator access found."
        );
      }

      // STEP 4: Confirm the returned membership belongs
      // to the account that just signed in.
      if (
        result.userId !== user.$id ||
        !result.shopId ||
        !["owner", "admin"].includes(result.role)
      ) {
        throw new Error("Administrator verification failed.");
      }

      // STEP 5: Store verified administrator information.
      sessionStorage.setItem(
        "shopmasterAdminShopId",
        result.shopId
      );

      sessionStorage.setItem(
        "shopmasterAdminUserId",
        user.$id
      );

      sessionStorage.setItem(
        "shopmasterAdminRole",
        result.role
      );

      showMessage("Admin authentication successful.", true);

      console.log("ShopMaster: Admin authentication successful.");

      // Dashboard redirect will be added after the login test.

    } catch (error) {
      console.error("ShopMaster admin login error:", error);

      // Do not leave an employee or unauthorized account
      // signed in through the administrator login page.
      try {
        await app.account.deleteSession("current");
      } catch (sessionError) {
        console.warn("Session cleanup:", sessionError.message);
      }

      sessionStorage.removeItem("shopmasterAdminShopId");
      sessionStorage.removeItem("shopmasterAdminUserId");
      sessionStorage.removeItem("shopmasterAdminRole");

      showMessage(error.message || "Admin login failed.");

    } finally {
      loginInProgress = false;
      button.disabled = false;
      button.textContent = "Login as Admin";
    }
  });

  console.log("ShopMaster authentication script loaded.");

})();
