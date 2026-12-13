/* =====================================
   SHOPMASTER — INVENTORY VIEW
===================================== */

(() => {
  const api = window.ShopMasterApi;
  let products = [];

  const escapeHTML = value =>
    String(value ?? "").replace(/[&<>"']/g, c => ({
      "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
    })[c]);

  function render(items) {
    const tbody = document.getElementById("inventory-list");
    if (!tbody) return;

    if (!items.length) {
      tbody.innerHTML =
        `<tr><td colspan="4">No products found.</td></tr>`;
      return;
    }

    tbody.innerHTML = items.map(product => `
      <tr>
        <td>${escapeHTML(product.productName || product.name || "Unnamed")}</td>
        <td>UGX ${Number(product.sellingPrice ?? product.price ?? 0).toLocaleString()}</td>
        <td>${Number(product.quantity ?? product.stock ?? product.availableStock ?? 0)}</td>
        <td>${escapeHTML(product.unit || product.measurementUnit || "—")}</td>
      </tr>
    `).join("");
  }

  async function load() {
    try {
      const result = await api.getCollection("products");
      products = result.documents || [];
      render(products);
    } catch (error) {
      document.getElementById("inventory-list").innerHTML =
        `<tr><td colspan="4">Unable to load inventory. Check the backend.</td></tr>`;
      console.error(error);
    }
  }

  document.getElementById("inventory-search")?.addEventListener("input", event => {
    const query = event.target.value.toLowerCase();
    render(products.filter(product =>
      String(product.productName || product.name || "")
        .toLowerCase().includes(query)
    ));
  });

  load();
})();