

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

  isInitialized: false,

  navigate(page) {

    // Validate requested page.
    if (!this.allowedPages.includes(page)) {
      console.error("Invalid page:", page);
      return;
    }

    const selectedPage = document.getElementById(page);

    // Confirm page exists before changing anything.
    if (!selectedPage) {
      console.error("Page not found:", page);
      return;
    }

    this.currentPage = page;

    // Hide all application pages.
    document.querySelectorAll(".page").forEach(section => {
      section.classList.remove("active");
    });

    // Show selected page.
    selectedPage.classList.add("active");

    // Update navigation buttons.
    document.querySelectorAll(".nav-item").forEach(button => {

      const isActive = button.dataset.page === page;

      button.classList.toggle("active", isActive);

      button.setAttribute(
        "aria-current",
        isActive ? "page" : "false"
      );

    });

    // Update page title.
    const title = document.getElementById("pageTitle");

    if (title) {
      title.textContent =
        page.charAt(0).toUpperCase() + page.slice(1);
    }

    // Reset page scroll position.
    window.scrollTo({
      top: 0,
      behavior: "auto"
    });

    // Reset main content scroll if present.
    const mainContent = document.querySelector(".main-content");

    if (mainContent) {
      mainContent.scrollTop = 0;
    }

  },

  initialize() {

    // Prevent duplicate event listeners.
    if (this.isInitialized) return;

    this.isInitialized = true;

    // Connect navigation buttons.
    document.querySelectorAll(".nav-item").forEach(button => {

      button.addEventListener("click", () => {

        const page = button.dataset.page;

        this.navigate(page);

      });

    });

    // Open dashboard by default.
    this.navigate("dashboard");

  }

};


/* =====================================
   APPLICATION STARTUP
===================================== */

document.addEventListener("DOMContentLoaded", () => {

  ShopMaster.initialize();

});
