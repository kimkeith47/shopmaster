
/* =====================================
   SHOPMASTER
   MAIN APPLICATION CONTROLLER
===================================== */

const ShopMaster = {

  currentPage: "dashboard",

  allowedPages: [
    "dashboard",
    "products",
    "sales",
    "management",
    "settings"
  ],

  navigate(page) {

    if (!this.allowedPages.includes(page)) {
      console.error("Invalid page:", page);
      return;
    }

    this.currentPage = page;

    // Hide all sections.
    document.querySelectorAll(".page").forEach(section => {
      section.classList.remove("active");
    });

    // Display selected section.
    const selectedPage = document.getElementById(page);

    if (!selectedPage) {
      console.error("Page not found:", page);
      return;
    }

    selectedPage.classList.add("active");

    // Update navigation icons.
    document.querySelectorAll(".nav-item").forEach(button => {
      button.classList.toggle(
        "active",
        button.dataset.page === page
      );
    });

    // Update page title.
    const title = document.getElementById("pageTitle");

    if (title) {
      title.textContent =
        page.charAt(0).toUpperCase() + page.slice(1);
    }

    // Return page to its starting position.
    window.scrollTo({
      top: 0,
      behavior: "instant"
    });
  },

  initialize() {

    document.querySelectorAll(".nav-item").forEach(button => {

      button.addEventListener("click", () => {

        const page = button.dataset.page;

        this.navigate(page);

      });

    });

    this.navigate("dashboard");
  }

};

document.addEventListener("DOMContentLoaded", () => {
  ShopMaster.initialize();
});
