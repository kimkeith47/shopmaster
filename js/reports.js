/* =====================================
   SHOPMASTER — REPORTS
===================================== */

(async () => {
  const api = window.ShopMasterApi;
  const set = (id, value) => {
    const node = document.getElementById(id);
    if (node) node.textContent = value;
  };

  const safe = value =>
    String(value ?? "").replace(/[&<>"']/g, c => ({
      "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
    })[c]);

  try {
    const result = await api.getCollection("sales");
    const sales = result.documents || [];

    const revenue = sales.reduce(
      (sum, sale) => sum + Number(sale.total || 0), 0
    );

    const cash = sales
      .filter(sale => sale.paymentMethod === "cash")
      .reduce((sum, sale) => sum + Number(sale.total || 0), 0);

    const digital = sales
      .filter(sale => sale.paymentMethod !== "cash")
      .reduce((sum, sale) => sum + Number(sale.total || 0), 0);

    set("report-count", sales.length);
    set("report-revenue", "UGX " + revenue.toLocaleString());
    set("report-cash", "UGX " + cash.toLocaleString());
    set("report-digital", "UGX " + digital.toLocaleString());

    const tbody = document.getElementById("report-list");

    tbody.innerHTML = sales.length ? sales.slice(0, 30).map(sale => `
      <tr>
        <td>${safe(sale.$createdAt)}</td>
        <td>${safe(sale.paymentMethod)}</td>
        <td>UGX ${Number(sale.total || 0).toLocaleString()}</td>
      </tr>
    `).join("") : `<tr><td colspan="3">No transactions recorded.</td></tr>`;

  } catch (error) {
    console.error(error);
    set("report-count", "—");
    set("report-revenue", "—");
    set("report-cash", "—");
    set("report-digital", "—");
  }
})();