(() => {
  "use strict";

  const elements = {
    message: document.getElementById("salesMessage"),
    video: document.getElementById("scannerVideo"),
    scannerStatus: document.getElementById("scannerStatus"),
    startScanner: document.getElementById("startScanner"),
    stopScanner: document.getElementById("stopScanner"),
    barcodeForm: document.getElementById("barcodeForm"),
    barcodeInput: document.getElementById("barcodeInput"),
    cartRows: document.getElementById("cartRows"),
    emptyCart: document.getElementById("emptyCart"),
    amountPaid: document.getElementById("amountPaid"),
    saleTotal: document.getElementById("saleTotal"),
    changeDue: document.getElementById("changeDue"),
    completeSale: document.getElementById("completeSale"),
    salesRows: document.getElementById("salesRows")
  };

  let currency = "UGX";
  let shopId = "";
  let role = "";
  let products = [];
  let stockUnits = [];
  let cart = new Map();
  let cameraStream = null;
  let zxingControls = null;
  let scannerActive = false;
  let barcodeDetector = null;
  let scanTimer = null;

  const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);

  const roundMoney = value => Math.round((Number(value) + Number.EPSILON) * 100) / 100;

  function formatMoney(value) {
    return `${currency} ${new Intl.NumberFormat(undefined, {
      maximumFractionDigits: 2
    }).format(Number(value) || 0)}`;
  }

  function showMessage(text, isError = false) {
    elements.message.textContent = text;
    elements.message.classList.toggle("is-error", isError);
    elements.message.classList.toggle("is-success", !isError);
  }

  function cartTotal() {
    return roundMoney([...cart.values()].reduce(
      (total, item) => total + Number(item.product.price) * item.stockUnits.length,
      0
    ));
  }

  function renderCart() {
    const total = cartTotal();
    const paymentMethod = document.getElementById("paymentMethod").value;
    const isCash = paymentMethod === "cash";
    if (!isCash) {
      elements.amountPaid.value = total.toFixed(2);
      elements.amountPaid.disabled = true;
    } else {
      elements.amountPaid.disabled = false;
    }
    const amountPaid = Number(elements.amountPaid.value);
    const change = isCash && Number.isFinite(amountPaid)
      ? Math.max(0, roundMoney(amountPaid - total))
      : 0;
    elements.cartRows.innerHTML = [...cart.values()].map(({ product, stockUnits: units }) => `
      <tr>
        <td><div class="product-cell">
          <span class="product-avatar">${escapeHtml((product.name || "?").slice(0, 1).toUpperCase())}</span>
          <span><strong>${escapeHtml(product.name)}</strong><small>${escapeHtml(product.sku)}</small></span>
        </div></td>
        <td class="price-cell">${formatMoney(product.price)}</td>
        <td><strong>${new Intl.NumberFormat().format(units.length)}</strong></td>
        <td class="price-cell">${formatMoney(Number(product.price) * units.length)}</td>
        <td><button type="button" class="table-action table-action-danger" data-action="remove"
          data-id="${escapeHtml(product.$id)}" aria-label="Remove ${escapeHtml(product.name)}">Remove</button></td>
      </tr>
    `).join("");

    elements.emptyCart.hidden = cart.size > 0;
    document.querySelector(".sales-cart").hidden = cart.size === 0;
    elements.saleTotal.textContent = formatMoney(total);
    elements.changeDue.textContent = formatMoney(change);
    elements.completeSale.disabled =
      cart.size === 0 || !Number.isFinite(amountPaid) || amountPaid < total;
  }

  function addStockUnit(product, stockUnit) {
    if (stockUnit.status !== "available") {
      showMessage("That barcode has already been sold or is no longer available.", true);
      return false;
    }
    const existing = cart.get(product.$id);
    if (existing?.stockUnits.some(unit => unit.$id === stockUnit.$id)) {
      showMessage("That barcode is already in this sale.", true);
      return false;
    }
    cart.set(product.$id, {
      product,
      stockUnits: [...(existing?.stockUnits || []), stockUnit]
    });
    renderCart();
    showMessage(`${product.name} barcode scanned and added to the sale.`);
    elements.barcodeInput.value = "";
    elements.barcodeInput.focus();
    return true;
  }

  function findStockUnit(code) {
    const normalized = code.trim().toLowerCase();
    return stockUnits.find(unit => String(unit.barcode || "").toLowerCase() === normalized);
  }

  function addByCode(code) {
    const normalized = code.trim().toLowerCase();
    if (!normalized) return false;

    const stockUnit = findStockUnit(normalized);
    if (stockUnit) {
      if (stockUnit.status !== "available") {
        showMessage("This barcode has already been sold or voided; it cannot be reused.", true);
        return false;
      }
      const product = products.find(item => item.$id === stockUnit.productId);
      if (!product) {
        showMessage("The product for this barcode is no longer in the catalogue.", true);
        return false;
      }
      return addStockUnit(product, stockUnit);
    }

    showMessage("No unit matches that barcode. Use an individual barcode for each item.", true);
    return false;
  }

  async function loadProducts() {
    const result = await window.ShopMasterApi.execute("listProducts", { shopId });
    products = Array.isArray(result.products) ? result.products : [];
    const unitsResult = await window.ShopMasterApi.execute("listStockUnits", { shopId });
    stockUnits = Array.isArray(unitsResult.stockUnits) ? unitsResult.stockUnits : [];
  }

  function parseItems(sale) {
    try {
      const items = JSON.parse(sale.items || "[]");
      return Array.isArray(items) ? items : [];
    } catch (error) {
      console.error("ShopMaster sale report contains invalid item data:", error);
      return [];
    }
  }

  async function loadSales() {
    const result = await window.ShopMasterApi.execute("listSales", { shopId });
    const sales = (Array.isArray(result.sales) ? result.sales : [])
      .sort((a, b) => new Date(b.$createdAt) - new Date(a.$createdAt));
    const revenue = roundMoney(sales.reduce((sum, sale) => sum + Number(sale.total || 0), 0));

    document.getElementById("salesCount").textContent =
      new Intl.NumberFormat().format(sales.length);
    document.getElementById("salesRevenue").textContent = formatMoney(revenue);
    elements.salesRows.innerHTML = sales.map(sale => {
      const items = parseItems(sale);
      const itemCount = items.reduce((sum, item) => sum + Number(item.quantity || 0), 0);
      const date = sale.$createdAt
        ? new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" })
          .format(new Date(sale.$createdAt))
        : "—";
      const paymentLabels = {
        cash: "Cash",
        visa: "Visa",
        mastercard: "Mastercard",
        credit_card: "Credit card",
        mobile_money: "Mobile money",
        airtel_money: "Airtel Money"
      };
      return `<tr>
        <td>${escapeHtml(date)}</td>
        <td>${escapeHtml(sale.soldByName || "Shop team")}</td>
        <td>${new Intl.NumberFormat().format(itemCount)}</td>
        <td>${escapeHtml(paymentLabels[sale.paymentMethod] || sale.paymentMethod || "—")}</td>
        <td class="price-cell">${formatMoney(sale.total)}</td>
        <td>${formatMoney(sale.amountPaid)}</td>
        <td>${formatMoney(sale.changeDue)}</td>
      </tr>`;
    }).join("");
    document.querySelector(".sales-report .inventory-table").hidden = sales.length === 0;
    document.getElementById("emptySales").hidden = sales.length > 0;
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
    sessionStorage.setItem("shopmasterShopId", shopId);
    sessionStorage.setItem("shopmasterUserId", user.$id);
    sessionStorage.setItem("shopmasterRole", role);
    document.getElementById("shopIdText").textContent = shopId;
    const name = membership.fullName || user.name || user.email;
    document.getElementById("userName").textContent = name;
    document.getElementById("userRole").textContent =
      role === "owner" ? "Shop owner" : role === "admin" ? "Administrator" : "Employee";
    document.getElementById("userAvatar").textContent = name.slice(0, 1).toUpperCase();
    if (role === "employee") {
      document.querySelector('.workspace-nav a[href="employees.html"]').hidden = true;
    }
  }

  function stopScanner() {
    scannerActive = false;
    window.clearTimeout(scanTimer);
    if (zxingControls) {
      zxingControls.stop();
      zxingControls = null;
    }
    if (cameraStream) {
      cameraStream.getTracks().forEach(track => track.stop());
      cameraStream = null;
    }
    elements.video.srcObject = null;
    elements.video.hidden = true;
    elements.startScanner.hidden = false;
    elements.stopScanner.hidden = true;
  }

  async function scanFrame() {
    if (!scannerActive || !barcodeDetector) return;
    try {
      const barcodes = await barcodeDetector.detect(elements.video);
      if (barcodes.length > 0) {
        const code = barcodes[0].rawValue;
        stopScanner();
        if (addByCode(code)) {
          elements.scannerStatus.textContent = `Scanned ${code}.`;
        } else {
          elements.scannerStatus.textContent = "Barcode not found or unavailable. Scan another unit or enter its barcode.";
        }
        return;
      }
    } catch (error) {
      console.error("ShopMaster barcode scan error:", error);
      stopScanner();
      elements.scannerStatus.textContent = "Could not read the barcode. Check camera access and try again.";
      return;
    }
    scanTimer = window.setTimeout(scanFrame, 250);
  }

  async function startScanner() {
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      elements.scannerStatus.textContent = "Camera scanning requires HTTPS and a browser with camera support.";
      return;
    }

    try {
      let formats = [];
      if ("BarcodeDetector" in window &&
          typeof window.BarcodeDetector.getSupportedFormats === "function") {
        try {
          const supported = await window.BarcodeDetector.getSupportedFormats();
          formats = ["code_128", "ean_13", "ean_8", "upc_a", "upc_e"]
            .filter(format => supported.includes(format));
        } catch (error) {
          console.info("Native barcode detection unavailable; using scanner fallback.", error);
        }
      }
      if (formats.length > 0) {
        barcodeDetector = new window.BarcodeDetector({ formats });
        cameraStream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: { ideal: "environment" } }
        });
        elements.video.srcObject = cameraStream;
        elements.video.hidden = false;
        await elements.video.play();
        scannerActive = true;
        elements.startScanner.hidden = true;
        elements.stopScanner.hidden = false;
        elements.scannerStatus.textContent = "Point the camera at an individual item barcode.";
        scanFrame();
        return;
      }

      const Reader = window.ZXingBrowser?.BrowserMultiFormatReader;
      if (!Reader) {
        elements.scannerStatus.textContent =
          "Camera scanning is unavailable in this browser. Enter an individual barcode below.";
        return;
      }

      elements.video.srcObject = cameraStream;
      elements.video.hidden = false;
      elements.startScanner.hidden = true;
      elements.stopScanner.hidden = false;
      elements.scannerStatus.textContent = "Point the camera at an individual item barcode.";
      const reader = new Reader();
      scannerActive = true;
      const controls = await reader.decodeFromVideoDevice(
        undefined,
        elements.video,
        result => {
          if (!result || !scannerActive) return;
          const code = result.getText();
          stopScanner();
          if (addByCode(code)) {
            elements.scannerStatus.textContent = `Scanned ${code}.`;
          } else {
            elements.scannerStatus.textContent =
              "Barcode not found or unavailable. Scan another unit or enter its barcode.";
          }
        }
      );
      if (scannerActive) zxingControls = controls;
      else controls.stop();
    } catch (error) {
      console.error("ShopMaster camera startup error:", error);
      stopScanner();
      elements.scannerStatus.textContent = error.name === "NotAllowedError"
        ? "Camera permission was denied. Allow camera access in your phone settings, then try again."
        : error.name === "NotFoundError"
          ? "No camera was found. Connect a camera or enter the barcode manually."
          : "Could not start the camera. Check camera access or enter the barcode manually.";
    }
  }

  elements.barcodeForm.addEventListener("submit", event => {
    event.preventDefault();
    addByCode(elements.barcodeInput.value);
  });
  elements.startScanner.addEventListener("click", startScanner);
  elements.stopScanner.addEventListener("click", stopScanner);
  elements.amountPaid.addEventListener("input", renderCart);
  document.getElementById("paymentMethod").addEventListener("change", renderCart);

  elements.cartRows.addEventListener("click", event => {
    const button = event.target.closest('button[data-action="remove"]');
    if (!button) return;
    cart.delete(button.dataset.id);
    renderCart();
  });

  elements.completeSale.addEventListener("click", async () => {
    elements.completeSale.disabled = true;
    elements.completeSale.textContent = "Completing sale…";
    try {
      const result = await window.ShopMasterApi.execute("createSale", {
        shopId,
        currency,
        paymentMethod: document.getElementById("paymentMethod").value,
        amountPaid: Number(elements.amountPaid.value),
        items: [...cart.values()].map(item => ({
          productId: item.product.$id,
          stockUnitIds: item.stockUnits.map(unit => unit.$id)
        }))
      });
      const change = Number(result.changeDue) || 0;
      cart.clear();
      elements.amountPaid.value = "";
      document.getElementById("paymentMethod").value = "cash";
      renderCart();
      showMessage(`Sale completed. Change due: ${formatMoney(change)}.`);
      try {
        await Promise.all([loadProducts(), loadSales()]);
      } catch (refreshError) {
        console.error("ShopMaster post-sale refresh error:", refreshError);
        showMessage("Sale completed, but the latest stock or report could not be refreshed.", true);
      }
    } catch (error) {
      console.error("ShopMaster sale error:", error);
      showMessage(error.message || "Unable to complete this sale.", true);
      try {
        await loadProducts();
      } catch (refreshError) {
        console.error("ShopMaster stock refresh error:", refreshError);
      }
    } finally {
      elements.completeSale.textContent = "Complete sale";
      renderCart();
    }
  });

  document.getElementById("refreshSales").addEventListener("click", async event => {
    const button = event.currentTarget;
    button.disabled = true;
    try {
      await loadSales();
      showMessage("Sales report refreshed.");
    } catch (error) {
      console.error("ShopMaster report refresh error:", error);
      showMessage(error.message || "Unable to refresh the sales report.", true);
    } finally {
      button.disabled = false;
    }
  });

  document.getElementById("copyShopId").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(shopId);
      showMessage("Shop ID copied.");
    } catch (error) {
      console.error("ShopMaster clipboard error:", error);
      showMessage("Unable to copy the Shop ID. Select and copy it manually.", true);
    }
  });

  document.getElementById("signOut").addEventListener("click", async event => {
    const button = event.currentTarget;
    button.disabled = true;
    try {
      stopScanner();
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

  window.addEventListener("pagehide", stopScanner);

  async function initialize() {
    try {
      await authenticate();
    } catch (error) {
      console.error("ShopMaster sales access error:", error);
      showMessage(error.message || "Unable to load sales.", true);
      window.setTimeout(() => {
        window.location.replace(role === "employee" ? "login.html" : "admin-login.html");
      }, 1200);
      return;
    }

    const results = await Promise.allSettled([loadProducts(), loadSales()]);
    renderCart();
    const failedResult = results.find(result => result.status === "rejected");
    if (failedResult) {
      console.error("ShopMaster sales initialization error:", failedResult.reason);
      showMessage(failedResult.reason?.message || "Unable to load the latest sales data.", true);
    }
  }

  initialize();
})();
