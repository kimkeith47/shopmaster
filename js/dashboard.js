(() => {
  "use strict";

  const rows = document.getElementById("lowStockRows");
  const message = document.getElementById("dashboardMessage");
  let currency = "UGX";
  let shopId = "";
  let products = [];

  const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);

  function formatMoney(value) {
    return `${currency} ${new Intl.NumberFormat(undefined, {
      maximumFractionDigits: 2
    }).format(Number(value) || 0)}`;
  }

  function render() {
    const lowStock = products
      .filter(product => Number(product.quantity) <= Number(product.reorderLevel || 0))
      .sort((a, b) => Number(a.quantity) - Number(b.quantity));
    const units = products.reduce((sum, product) => sum + (Number(product.quantity) || 0), 0);
    const value = products.reduce(
      (sum, product) => sum + (Number(product.price) || 0) * (Number(product.quantity) || 0),
      0
    );

    document.getElementById("totalProducts").textContent =
      new Intl.NumberFormat().format(products.length);
    document.getElementById("stockUnits").textContent =
      new Intl.NumberFormat().format(units);
    document.getElementById("lowStock").textContent =
      new Intl.NumberFormat().format(lowStock.length);
    document.getElementById("stockValue").textContent = formatMoney(value);

    rows.innerHTML = lowStock.slice(0, 8).map(product => {
      const quantity = Number(product.quantity) || 0;
      const status = quantity === 0
        ? { label: "Out of stock", className: "status-out" }
        : { label: "Low stock", className: "status-low" };
      return `<tr>
        <td><div class="product-cell">
          <span class="product-avatar">${escapeHtml((product.name || "?").slice(0, 1).toUpperCase())}</span>
          <span><strong>${escapeHtml(product.name)}</strong><small>${escapeHtml(product.sku)}</small></span>
        </div></td>
        <td>${escapeHtml(product.category)}</td>
        <td><strong>${new Intl.NumberFormat().format(quantity)}</strong> <span class="unit-text">${escapeHtml(product.unit)}</span></td>
        <td>${new Intl.NumberFormat().format(Number(product.reorderLevel) || 0)}</td>
        <td><span class="stock-status ${status.className}"><i></i>${status.label}</span></td>
      </tr>`;
    }).join("");

    const noProducts = products.length === 0;
    document.querySelector(".inventory-table").hidden = noProducts || lowStock.length === 0;
    document.getElementById("emptyProducts").hidden = !noProducts;
    document.getElementById("emptyLowStock").hidden = noProducts || lowStock.length > 0;
  }

  async function authenticate() {
    const app = window.ShopMasterAppwrite;
    if (!app?.account) throw new Error("The authentication service is unavailable.");

    const user = await app.account.get();
    const savedRole = sessionStorage.getItem("shopmasterRole");
    let membership;

    if (savedRole === "employee") {
      membership = await window.ShopMasterApi.execute("verifyEmployee");
    } else if (["owner", "admin"].includes(savedRole)) {
      membership = await window.ShopMasterApi.execute("verifyAdmin");
    } else {
      try {
        membership = await window.ShopMasterApi.execute("verifyAdmin");
      } catch {
        membership = await window.ShopMasterApi.execute("verifyEmployee");
      }
    }

    if (membership.userId !== user.$id || !membership.shopId) {
      throw new Error("Your shop membership could not be verified.");
    }

    shopId = membership.shopId;
    currency = membership.currency || "UGX";
    sessionStorage.setItem("shopmasterShopId", shopId);
    sessionStorage.setItem("shopmasterUserId", user.$id);
    sessionStorage.setItem("shopmasterRole", membership.role);
    document.getElementById("shopIdText").textContent = shopId;
    const name = membership.fullName || user.name || user.email;
    document.getElementById("userName").textContent = name;
    document.getElementById("userRole").textContent =
      membership.role === "owner" ? "Shop owner" :
        membership.role === "admin" ? "Administrator" : "Employee";
    document.getElementById("userAvatar").textContent = name.slice(0, 1).toUpperCase();
    if (membership.role === "employee") {
      document.querySelector('.workspace-nav a[href="employees.html"]').hidden = true;
    }
  }

  document.getElementById("copyShopId").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(shopId);
      message.textContent = "Shop ID copied.";
      message.classList.remove("is-error");
      message.classList.add("is-success");
    } catch (error) {
      console.error("ShopMaster clipboard error:", error);
      message.textContent = "Unable to copy the Shop ID. Select and copy it manually.";
      message.classList.remove("is-success");
      message.classList.add("is-error");
    }
  });

  document.getElementById("signOut").addEventListener("click", async event => {
    const button = event.currentTarget;
    button.disabled = true;
    try {
      await window.ShopMasterAppwrite.account.deleteSession("current");
      sessionStorage.removeItem("shopmasterShopId");
      sessionStorage.removeItem("shopmasterUserId");
      sessionStorage.removeItem("shopmasterRole");
      window.location.assign("index.html");
    } catch (error) {
      console.error("ShopMaster sign out error:", error);
      message.textContent = "Unable to sign out. Please try again.";
      message.classList.add("is-error");
      button.disabled = false;
    }
  });

  async function initialize() {
    try {
      await authenticate();
      const result = await window.ShopMasterApi.execute("listProducts", { shopId });
      products = Array.isArray(result.products) ? result.products : [];
      render();
    } catch (error) {
      console.error("ShopMaster dashboard access error:", error);
      message.textContent = error.message || "Unable to load your shop overview.";
      message.classList.add("is-error");
      window.setTimeout(() => window.location.replace("admin-login.html"), 1200);
    }
  }

  initialize();
})();
