/* =====================================
   SHOPMASTER — APPLICATION CONTROLLER
===================================== */

(() => {
  const member = JSON.parse(
    sessionStorage.getItem("shopmaster-member") || "null"
  );

  document.addEventListener("DOMContentLoaded", () => {
    document.querySelectorAll("[data-member-name]").forEach(element => {
      element.textContent = member?.fullName || "Employee";
    });

    document.querySelectorAll("[data-member-id]").forEach(element => {
      element.textContent = member?.employeeCode || member?.$id || "—";
    });

    document.querySelectorAll(".bottom-nav a").forEach(link => {
      if (link.href === location.href) {
        link.classList.add("active");
      }
    });

    document.querySelectorAll("[data-password-toggle]").forEach(button => {
      button.addEventListener("click", () => {
        const input = document.querySelector(button.dataset.passwordToggle);
        if (!input) return;

        input.type = input.type === "password" ? "text" : "password";
      });
    });
  });

  window.ShopMasterApp = {
    member,

    requireLogin() {
      if (!member) {
        location.href = "login.html";
        return false;
      }
      return true;
    }
  };
})();