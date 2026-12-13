/* =====================================
   SHOPMASTER — REGISTRATION
===================================== */

(() => {
  const api = window.ShopMasterApi;

  async function register(form, operation) {
    const button = form.querySelector("[type=submit]");
    const message = document.getElementById("form-message");

    const data = Object.fromEntries(new FormData(form).entries());

    if (data.password !== data.confirmPassword) {
      message.textContent = "Passwords do not match.";
      return;
    }

    button.disabled = true;
    button.textContent = "Creating account...";

    try {
      delete data.confirmPassword;

      const result = await api.execute(operation, data);

      message.textContent =
        result.message || "Registration submitted successfully.";

      form.reset();
    } catch (error) {
      message.textContent = error.message || "Registration failed.";
    } finally {
      button.disabled = false;
      button.textContent = "Create Account";
    }
  }

  document.addEventListener("submit", event => {
    if (event.target.id === "admin-register-form") {
      event.preventDefault();
      register(event.target, "registerAdmin");
    }

    if (event.target.id === "employee-register-form") {
      event.preventDefault();
      register(event.target, "registerEmployee");
    }
  });
})();

document.querySelectorAll("[data-toggle-password]").forEach(button => {
    button.addEventListener("click", () => {
        const input = document.getElementById(
            button.dataset.togglePassword
        );

        if (!input) return;

        const visible = input.type === "password";
        input.type = visible ? "text" : "password";
        button.textContent = visible ? "Hide" : "Show";
    });
});
