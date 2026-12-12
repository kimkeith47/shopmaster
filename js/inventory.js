(() => {
  "use strict";

  const elements = {
    rows: document.getElementById("productRows"),
    search: document.getElementById("productSearch"),
    categoryFilter: document.getElementById("categoryFilter"),
    emptyState: document.getElementById("emptyState"),
    noResults: document.getElementById("noResults"),
    dialog: document.getElementById("productDialog"),
    form: document.getElementById("productForm"),
    message: document.getElementById("inventoryMessage"),
    formMessage: document.getElementById("productFormMessage"),
    saveButton: document.getElementById("saveProduct")
  };

  let products = [];
  let stockUnits = [];
  let shopId = "";
  let role = "";
  let currency = "UGX";

  const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);

  function showMessage(text, isError = false) {
    elements.message.textContent = text;
    elements.message.classList.toggle("is-error", isError);
    elements.message.classList.toggle("is-success", !isError);
  }

  function productStatus(product) {
    const quantity = Number(product.quantity) || 0;
    if (quantity === 0) return { label: "Out of stock", className: "status-out" };
    if (quantity <= Number(product.reorderLevel || 0)) {
      return { label: "Low stock", className: "status-low" };
    }
    return { label: "In stock", className: "status-good" };
  }

  function formatMoney(value) {
    return `${currency} ${new Intl.NumberFormat(undefined, {
      maximumFractionDigits: 2
    }).format(Number(value) || 0)}`;
  }

  function availableUnitsForProduct(product) {
    return stockUnits.filter(unit =>
      unit.productId === product.$id && unit.status === "available"
    );
  }

  function renderStats() {
    const unitCount = products.reduce(
      (total, product) => total + (Number(product.quantity) || 0), 0
    );
    const lowCount = products.filter(product =>
      Number(product.quantity) <= Number(product.reorderLevel || 0)
    ).length;
    const stockValue = products.reduce(
      (total, product) =>
        total + (Number(product.price) || 0) * (Number(product.quantity) || 0),
      0
    );

    document.getElementById("totalProducts").textContent =
      new Intl.NumberFormat().format(products.length);
    document.getElementById("stockUnits").textContent =
      new Intl.NumberFormat().format(unitCount);
    document.getElementById("lowStock").textContent =
      new Intl.NumberFormat().format(lowCount);
    document.getElementById("stockValue").textContent = formatMoney(stockValue);
    document.getElementById("productCount").textContent =
      `${products.length} ${products.length === 1 ? "product" : "products"}`;
  }

  function renderCategories() {
    const selected = elements.categoryFilter.value;
    const categories = [...new Set(products.map(product => product.category).filter(Boolean))]
      .sort((a, b) => a.localeCompare(b));

    elements.categoryFilter.innerHTML =
      '<option value="">All categories</option>' +
      categories.map(category =>
        `<option value="${escapeHtml(category)}">${escapeHtml(category)}</option>`
      ).join("");

    if (categories.includes(selected)) {
      elements.categoryFilter.value = selected;
    }
  }

  function renderProducts() {
    const search = elements.search.value.trim().toLowerCase();
    const category = elements.categoryFilter.value;
    const filtered = products.filter(product => {
      const searchable = `${product.name || ""} ${product.sku || ""}`.toLowerCase();
      return searchable.includes(search) && (!category || product.category === category);
    });

    elements.rows.innerHTML = filtered.map(product => {
      const status = productStatus(product);
      const availableUnits = availableUnitsForProduct(product);
      const unprintedCount = availableUnits.filter(unit => !unit.printed).length;
      const actions = role === "employee"
        ? ""
        : `<div class="row-actions">
            <button type="button" class="table-action" data-action="print" data-id="${escapeHtml(product.$id)}"
              ${unprintedCount ? "" : "disabled"} title="${unprintedCount ? "Print unprinted unit labels" : "No unprinted labels"}">Print labels (${unprintedCount})</button>
            <button type="button" class="table-action" data-action="edit" data-id="${escapeHtml(product.$id)}">Edit</button>
            <button type="button" class="table-action table-action-danger" data-action="delete" data-id="${escapeHtml(product.$id)}">Delete</button>
          </div>`;
      return `<tr>
        <td><div class="product-cell">
          <span class="product-avatar">${escapeHtml((product.name || "?").slice(0, 1).toUpperCase())}</span>
          <span><strong>${escapeHtml(product.name)}</strong><small>${escapeHtml(product.sku)}</small></span>
        </div></td>
        <td>${escapeHtml(product.category)}</td>
        <td class="price-cell">${formatMoney(product.price)}</td>
        <td><strong>${new Intl.NumberFormat().format(Number(product.quantity) || 0)}</strong> <span class="unit-text">${escapeHtml(product.unit)}</span></td>
        <td><span class="stock-status ${status.className}"><i></i>${status.label}</span></td>
        <td><div class="barcode-cell">
          <strong>${new Intl.NumberFormat().format(availableUnits.length)} available</strong>
          <small>${new Intl.NumberFormat().format(unprintedCount)} labels to print</small>
        </div></td>
        <td>${actions}</td>
      </tr>`;
    }).join("");

    const noProducts = products.length === 0;
    elements.emptyState.hidden = !noProducts;
    elements.noResults.hidden = noProducts || filtered.length > 0;
    document.querySelector(".inventory-table").hidden = noProducts;
  }

  function refreshView() {
    renderStats();
    renderCategories();
    renderProducts();
  }

  function resetProductForm() {
    elements.form.reset();
    document.getElementById("productId").value = "";
    document.getElementById("reorderLevel").value = "5";
    document.getElementById("dialogTitle").textContent = "Add product";
    elements.saveButton.textContent = "Save product";
    elements.formMessage.textContent = "";
    elements.formMessage.classList.remove("is-error", "is-success");
  }

  function openProductDialog(product = null) {
    if (role === "employee") return;
    resetProductForm();
    if (product) {
      document.getElementById("productId").value = product.$id;
      document.getElementById("productName").value = product.name || "";
      document.getElementById("productSku").value = product.sku || "";
      document.getElementById("productCategory").value = product.category || "";
      document.getElementById("productPrice").value = product.price ?? "";
      document.getElementById("productQuantity").value = product.quantity ?? "";
      document.getElementById("productUnit").value = product.unit || "";
      document.getElementById("reorderLevel").value = product.reorderLevel ?? 5;
      document.getElementById("dialogTitle").textContent = "Edit product";
      elements.saveButton.textContent = "Save changes";
    }
    elements.dialog.showModal();
  }

  async function loadProducts() {
    const result = await window.ShopMasterApi.execute("listProducts", { shopId });
    products = Array.isArray(result.products) ? result.products : [];
    const unitsResult = await window.ShopMasterApi.execute("listStockUnits", { shopId });
    stockUnits = Array.isArray(unitsResult.stockUnits) ? unitsResult.stockUnits : [];
    refreshView();
  }

  function openBarcodePrint(product) {
    if (!window.JsBarcode) {
      showMessage("Barcode printing is unavailable because the barcode renderer did not load.", true);
      return false;
    }

    const printUnits = availableUnitsForProduct(product)
      .filter(unit => !unit.printed)
      .slice(0, 500);
    if (printUnits.length === 0) {
      showMessage("There are no unprinted barcode labels for this product.", true);
      return false;
    }

    const printWindow = window.open("", "_blank", "width=560,height=420");
    if (!printWindow) {
      showMessage("Allow pop-ups to print product barcodes.", true);
      return false;
    }

    const labels = printUnits.map(unit => {
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      window.JsBarcode(svg, unit.barcode, {
        format: "CODE128",
        height: 56,
        width: 1.8,
        margin: 6,
        displayValue: true,
        fontSize: 11
      });
      return `<article class="barcode-label">
        <strong>${escapeHtml(product.name)}</strong>
        <small>${escapeHtml(product.sku)}</small>
        ${svg.outerHTML}
      </article>`;
    }).join("");
    const unitIds = JSON.stringify(printUnits.map(unit => unit.$id));
    const targetOrigin = JSON.stringify(window.location.origin);
    printWindow.document.open();
    printWindow.document.write(`<!doctype html>
      <html lang="en"><head><meta charset="utf-8"><title>Product barcode</title>
      <style>
        @page { margin: 12mm; }
        body { margin: 0; padding: 12px; color: #111; font: 13px Arial, sans-serif; }
        .barcode-label { display: inline-flex; width: 48%; min-height: 120px; flex-direction: column; align-items: center; justify-content: center; border: 1px dashed #aaa; text-align: center; page-break-inside: avoid; }
        .barcode-label strong { margin-bottom: 3px; }
        .barcode-label small { margin-bottom: 5px; }
        svg { width: 90%; max-height: 76px; }
        @media print { body { padding: 0; } .barcode-label { border: 0; } }
      </style></head><body>
      ${labels}
      <script>
        window.addEventListener("afterprint", function () {
          if (window.opener) {
            window.opener.postMessage(
              { type: "shopmaster-barcodes-printed", unitIds: ${unitIds} },
              ${targetOrigin}
            );
          }
          window.close();
        }, { once: true });
        window.addEventListener("load", function () {
          window.focus();
          window.print();
        }, { once: true });
      <\/script></body></html>`);
    printWindow.document.close();
    return true;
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
    role = membership.role;
    currency = membership.currency || "UGX";
    document.getElementById("productPriceLabel").textContent = `Unit price (${currency})`;
    sessionStorage.setItem("shopmasterShopId", shopId);
    sessionStorage.setItem("shopmasterUserId", user.$id);
    sessionStorage.setItem("shopmasterRole", role);
    document.getElementById("shopIdText").textContent = shopId;
    document.getElementById("userName").textContent =
      membership.fullName || user.name || user.email;
    document.getElementById("userRole").textContent =
      role === "owner" ? "Shop owner" : role === "admin" ? "Administrator" : "Employee";
    document.getElementById("userAvatar").textContent =
      (membership.fullName || user.name || user.email || "S").slice(0, 1).toUpperCase();

    if (role === "employee") {
      document.getElementById("addProduct").hidden = true;
      document.getElementById("emptyAddProduct").hidden = true;
      document.querySelector('.workspace-nav a[href="employees.html"]').hidden = true;
    }

    await loadProducts();
  }

  elements.search.addEventListener("input", renderProducts);
  elements.categoryFilter.addEventListener("change", renderProducts);
  document.getElementById("addProduct").addEventListener("click", () => openProductDialog());
  document.getElementById("emptyAddProduct").addEventListener("click", () => openProductDialog());
  document.getElementById("closeDialog").addEventListener("click", () => elements.dialog.close());
  document.getElementById("cancelDialog").addEventListener("click", () => elements.dialog.close());

  elements.dialog.addEventListener("click", event => {
    if (event.target === elements.dialog) elements.dialog.close();
  });

  elements.rows.addEventListener("click", async event => {
    const button = event.target.closest("button[data-action]");
    if (!button) return;
    const product = products.find(item => item.$id === button.dataset.id);
    if (!product) return;

    if (button.dataset.action === "edit") {
      openProductDialog(product);
      return;
    }

    if (button.dataset.action === "print") {
      button.disabled = true;
      if (!openBarcodePrint(product)) button.disabled = false;
      return;
    }

    if (button.dataset.action === "delete" &&
        window.confirm(`Delete “${product.name}” from this shop?`)) {
      button.disabled = true;
      try {
        await window.ShopMasterApi.execute("deleteProduct", {
          shopId,
          productId: product.$id
        });
        showMessage("Product deleted.");
        await loadProducts();
      } catch (error) {
        console.error("ShopMaster product deletion error:", error);
        showMessage(error.message || "Could not delete the product.", true);
        button.disabled = false;
      }
    }
  });

  window.addEventListener("message", async event => {
    if (event.origin !== window.location.origin ||
        event.data?.type !== "shopmaster-barcodes-printed" ||
        !Array.isArray(event.data.unitIds) ||
        role === "employee") return;
    const unitIds = event.data.unitIds.filter(unitId =>
      stockUnits.some(unit =>
        unit.$id === unitId && unit.status === "available" && !unit.printed
      )
    );
    if (!unitIds.length) return;

    try {
      await window.ShopMasterApi.execute("markStockUnitsPrinted", {
        shopId,
        stockUnitIds: unitIds
      });
      stockUnits.forEach(unit => {
        if (unitIds.includes(unit.$id)) unit.printed = true;
      });
      showMessage(`Printed ${unitIds.length} barcode labels. These unit labels cannot be printed again.`);
      refreshView();
    } catch (error) {
      console.error("ShopMaster barcode status error:", error);
      showMessage(error.message || "Labels printed, but their print status could not be saved.", true);
      try {
        await loadProducts();
      } catch (refreshError) {
        console.error("ShopMaster barcode list refresh error:", refreshError);
      }
    }
  });

  elements.form.addEventListener("submit", async event => {
    event.preventDefault();
    elements.saveButton.disabled = true;
    elements.saveButton.textContent = "Saving…";

    const productId = document.getElementById("productId").value;
    const values = {
      shopId,
      name: document.getElementById("productName").value.trim(),
      sku: document.getElementById("productSku").value.trim(),
      category: document.getElementById("productCategory").value,
      price: Number(document.getElementById("productPrice").value),
      quantity: Number(document.getElementById("productQuantity").value),
      unit: document.getElementById("productUnit").value,
      reorderLevel: Number(document.getElementById("reorderLevel").value)
    };

    try {
      const result = await window.ShopMasterApi.execute(
        productId ? "updateProduct" : "createProduct",
        productId ? { ...values, productId } : values
      );
      elements.dialog.close();
      const message = productId
        ? "Product updated."
        : `Product added with ${result.stockUnits?.length || 0} unique barcode labels.`;
      showMessage(message);
      await loadProducts();
    } catch (error) {
      console.error("ShopMaster product save error:", error);
      elements.formMessage.textContent = error.message || "Could not save product.";
      elements.formMessage.classList.add("is-error");
    } finally {
      elements.saveButton.disabled = false;
      elements.saveButton.textContent = productId ? "Save changes" : "Save product";
    }
  });

  document.getElementById("copyShopId").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(shopId);
      showMessage("Shop ID copied. Share it with employees requesting access.");
    } catch (error) {
      console.error("ShopMaster clipboard error:", error);
      showMessage("Unable to copy the Shop ID. Select and copy it manually.", true);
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
      showMessage("Unable to sign out. Please try again.", true);
      button.disabled = false;
    }
  });

  authenticate().catch(error => {
    console.error("ShopMaster inventory access error:", error);
    if (window.ShopMasterAppwrite?.account) {
      window.ShopMasterAppwrite.account.deleteSession("current").catch(() => {});
    }
    sessionStorage.removeItem("shopmasterShopId");
    sessionStorage.removeItem("shopmasterUserId");
    sessionStorage.removeItem("shopmasterRole");
    window.location.replace("admin-login.html");
  });
})();
