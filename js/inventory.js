
/* =====================================
   SHOPMASTER — INVENTORY CONTROLLER
===================================== */

(() => {
  const api = window.ShopMasterApi;
  let products = [];
  let latestBarcodes = [];
  let latestProductName = "";

  const $ = id => document.getElementById(id);

  const escapeHTML = value =>
    String(value ?? "").replace(/[&<>"']/g, c => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    })[c]);

  function render(items) {
    const tbody = $("inventory-list");
    if (!tbody) return;

    if (!items.length) {
      tbody.innerHTML =
        '<tr><td colspan="4">No products found.</td></tr>';
      return;
    }

    tbody.innerHTML = items.map(product => `
      <tr>
        <td>${escapeHTML(product.productName)}</td>
        <td>UGX ${Number(product.sellingPrice || 0).toLocaleString()}</td>
        <td>${Number(product.quantity || 0)}</td>
        <td>${escapeHTML(product.unit || "—")}</td>
      </tr>
    `).join("");
  }

  function updateSummary() {
    if ($("total-products")) {
      $("total-products").textContent = products.length;
    }

    if ($("available-stock")) {
      $("available-stock").textContent =
        products.reduce((sum, p) => sum + Number(p.quantity || 0), 0);
    }
  }

  async function loadProducts() {
    try {
      const result = await api.getProducts();
      products = result.products || [];
      render(products);
      updateSummary();
    } catch (error) {
      console.error(error);
      if ($("inventory-list")) {
        $("inventory-list").innerHTML =
          '<tr><td colspan="4">Unable to load inventory.</td></tr>';
      }
    }
  }

  $("product-form")?.addEventListener("submit", async event => {
    event.preventDefault();

    const button = $("save-product-button");
    const unitSelect = $("product-unit");
    const unit = unitSelect?.value === "custom"
      ? $("custom-unit")?.value.trim()
      : unitSelect?.value;

    const data = {
      productName: $("product-name")?.value.trim(),
      unit,
      description: $("product-description")?.value.trim() || "",
      buyingPrice: Number($("purchase-price")?.value),
      sellingPrice: Number($("selling-price")?.value),
      quantity: Number($("product-quantity")?.value)
    };

    if (!data.productName || !data.unit ||
        !Number.isInteger(data.quantity) || data.quantity < 0 ||
        data.buyingPrice < 0 || data.sellingPrice < 0) {
      alert("Please enter valid product details.");
      return;
    }

    try {
      button.disabled = true;
      button.textContent = "Saving...";

      const result = await api.createProduct(data);

      latestBarcodes = result.barcodes || [];
      latestProductName = data.productName;

      const printButton = $("print-barcodes-button");
      if (printButton) {
        printButton.disabled = latestBarcodes.length === 0;
      }

      if ($("barcode-status")) {
        $("barcode-status").textContent =
          latestBarcodes.length
            ? `${latestBarcodes.length} unique barcodes ready to print.`
            : "Product saved. No stock was added.";
      }

      $("product-form").reset();

      if ($("custom-unit-group")) {
        $("custom-unit-group").hidden = true;
      }

      await loadProducts();
      alert("Product saved successfully.");

    } catch (error) {
      alert(error.message || "Unable to save product.");
    } finally {
      button.disabled = false;
      button.textContent = "Save Product";
    }
  });

  $("product-unit")?.addEventListener("change", event => {
    if ($("custom-unit-group")) {
      $("custom-unit-group").hidden = event.target.value !== "custom";
    }
  });

  $("inventory-search")?.addEventListener("input", event => {
    const query = event.target.value.toLowerCase();

    render(products.filter(product =>
      String(product.productName || "")
        .toLowerCase().includes(query)
    ));
  });

  $("print-barcodes-button")?.addEventListener("click", () => {
    if (!latestBarcodes.length) return;

    if (typeof JsBarcode === "undefined") {
      alert("Barcode library is missing. Please add JsBarcode to inventory.html.");
      return;
    }

    const labels = latestBarcodes.map(code => {
      const svg = document.createElementNS(
        "http://www.w3.org/2000/svg", "svg"
      );

      JsBarcode(svg, code, {
        format: "CODE128",
        displayValue: true,
        width: 1.5,
        height: 45,
        margin: 5,
        fontSize: 10
      });

      return `
        <div class="barcode-label">
          <strong>${escapeHTML(latestProductName)}</strong>
          ${svg.outerHTML}
        </div>
      `;
    }).join("");

    const printWindow = window.open("", "_blank");

    if (!printWindow) {
      alert("Allow pop-ups to print barcodes.");
      return;
    }

    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>ShopMaster Barcodes</title>
        <style>
          body {
            font-family: Arial, sans-serif;
            display: grid;
            grid-template-columns: repeat(2, 1fr);
            gap: 12px;
            padding: 12px;
          }
          .barcode-label {
            border: 1px dashed #999;
            padding: 8px;
            text-align: center;
            break-inside: avoid;
          }
          .barcode-label svg {
            max-width: 100%;
          }
          @media print {
            body { padding: 0; }
          }
        </style>
      </head>
      <body>${labels}</body>
      </html>
    `);

    printWindow.document.close();

    printWindow.onload = () => {
      printWindow.focus();
      printWindow.print();
      printWindow.onafterprint = () => printWindow.close();
    };

    latestBarcodes = [];

    $("print-barcodes-button").disabled = true;

    if ($("barcode-status")) {
      $("barcode-status").textContent = "Barcodes printed.";
    }
  });

  loadProducts();
})();
