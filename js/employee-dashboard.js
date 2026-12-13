/* =====================================
   SHOPMASTER — EMPLOYEE DASHBOARD DATA
===================================== */

(async () => {
  const member = JSON.parse(
    sessionStorage.getItem("shopmaster-member") || "null"
  );

  if (!member) {
    location.replace("login.html");
    return;
  }

  const set = (id, value) => {
    const element = document.getElementById(id);
    if (element) element.textContent = value;
  };

  try {
    // This operation must return only the signed-in employee's data.
    const result = await window.ShopMasterApi.execute(
      "getEmployeeDashboard"
    );

    const data = result.data || result;

    set("today-sales", "UGX " +
      Number(data.todaySales || 0).toLocaleString());

    set("transactions", data.transactions || 0);
    set("items-sold", data.itemsSold || 0);
    set("shift-status", data.shiftStatus || "Not started");

    const activity = document.getElementById("employee-activity");
    const rows = data.recentActivity || [];

    activity.innerHTML = rows.length
      ? rows.map(item => `
          <tr>
            <td>${safe(item.action)}</td>
            <td>${safe(item.date)}</td>
            <td>${safe(item.amount ? "UGX " + item.amount : "—")}</td>
          </tr>
        `).join("")
      : `<tr><td colspan="3">No recent activity.</td></tr>`;

  } catch (error) {
    console.error("Employee dashboard:", error);
    set("today-sales", "—");
    set("transactions", "—");
    set("items-sold", "—");
    set("shift-status", "Unavailable");
  }

  function safe(value) {
    return String(value ?? "").replace(/[&<>"']/g, c => ({
      "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
    })[c]);
  }
})();