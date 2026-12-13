/* =====================================
   SHOPMASTER — EMPLOYEE SALES HISTORY
===================================== */

(async () => {
  const tbody = document.getElementById("history-list");
  const member = JSON.parse(
    sessionStorage.getItem("shopmaster-member") || "null"
  );

  if (!member) {
    location.href = "login.html";
    return;
  }

  const safe = value =>
    String(value ?? "").replace(/[&<>"']/g, c => ({
      "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
    })[c]);

  try {
    // This collection query is only a provisional display.
    // Employee-specific filtering must be enforced by the backend.
    const result = await window.ShopMasterApi.getCollection("sales");
    const documents = (result.documents || []).filter(sale =>
      sale.employeeId === member.userId ||
      sale.employeeId === member.$id
    );

    if (!documents.length) {
      tbody.innerHTML =
        `<tr><td colspan="4">No sales recorded yet.</td></tr>`;
      return;
    }

    tbody.innerHTML = documents.map(sale => `
      <tr>
        <td>${safe(sale.$id)}</td>
        <td>${safe(sale.$createdAt)}</td>
        <td>${safe(sale.paymentMethod || "—")}</td>
        <td>UGX ${Number(sale.total || 0).toLocaleString()}</td>
      </tr>
    `).join("");

  } catch (error) {
    tbody.innerHTML =
      `<tr><td colspan="4">Could not load history. Check backend permissions.</td></tr>`;
    console.error(error);
  }
})();