/* =====================================
   SHOPMASTER — ADMIN DASHBOARD
===================================== */

(async () => {
  const api = window.ShopMasterApi;
  const set = (id, value) => {
    const element = document.getElementById(id);
    if (element) element.textContent = value;
  };

  try {
    const [products, employees, sales, activity] = await Promise.all([
      api.getCollection("products"),
      api.getCollection("members"),
      api.getCollection("sales"),
      api.getCollection("employeeActivity")
    ]);

    const productDocs = products.documents || [];
    const employeeDocs = (employees.documents || []).filter(
      member => member.role === "employee"
    );
    const saleDocs = sales.documents || [];

    const today = new Date().toISOString().slice(0, 10);
    const todaysSales = saleDocs.filter(sale =>
      String(sale.$createdAt || "").startsWith(today)
    );

    const revenue = todaysSales.reduce(
      (sum, sale) => sum + Number(sale.total || 0), 0
    );

    set("admin-products", productDocs.length);
    set("admin-employees", employeeDocs.length);
    set("admin-sales", todaysSales.length);
    set("admin-revenue", "UGX " + revenue.toLocaleString());

    const tbody = document.getElementById("admin-activity");
    const rows = (activity.documents || []).slice(0, 8);

    tbody.innerHTML = rows.length ? rows.map(item => `
      <tr>
        <td>${safe(item.action || "Activity")}</td>
        <td>${safe(item.employeeName || item.userId || "—")}</td>
        <td>${safe(item.$createdAt || "—")}</td>
      </tr>
    `).join("") : `<tr><td colspan="3">No recent activity.</td></tr>`;

  } catch (error) {
    console.error("Dashboard loading:", error);
    set("admin-products", "—");
    set("admin-employees", "—");
    set("admin-sales", "—");
    set("admin-revenue", "—");
  }

  function safe(value) {
    return String(value ?? "").replace(/[&<>"']/g, c => ({
      "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
    })[c]);
  }
})();