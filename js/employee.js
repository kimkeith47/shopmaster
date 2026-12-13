/* =====================================
   SHOPMASTER — EMPLOYEE MANAGEMENT
===================================== */

(() => {
  const api = window.ShopMasterApi;
  let employees = [];

  const safe = value =>
    String(value ?? "").replace(/[&<>"']/g, c => ({
      "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
    })[c]);

  function render(items) {
    const tbody = document.getElementById("employee-list");

    if (!items.length) {
      tbody.innerHTML = `<tr><td colspan="4">No employees found.</td></tr>`;
      return;
    }

    tbody.innerHTML = items.map(employee => `
      <tr>
        <td>${safe(employee.fullName)}</td>
        <td>${safe(employee.email)}</td>
        <td>${safe(employee.status)}</td>
        <td>
          <div style="display:flex;gap:6px;flex-wrap:wrap">
            ${employee.status === "pending" ? `
              <button class="btn btn-primary"
                data-action="approve" data-id="${safe(employee.$id)}">Approve</button>
              <button class="btn btn-secondary"
                data-action="reject" data-id="${safe(employee.$id)}">Reject</button>
            ` : ""}
            ${employee.status === "active" ? `
              <button class="btn btn-secondary"
                data-action="suspend" data-id="${safe(employee.$id)}">Suspend</button>
            ` : ""}
            ${employee.status === "suspended" ? `
              <button class="btn btn-primary"
                data-action="activate" data-id="${safe(employee.$id)}">Activate</button>
            ` : ""}
            <button class="btn btn-secondary"
              data-action="remove" data-id="${safe(employee.$id)}">Remove</button>
          </div>
        </td>
      </tr>
    `).join("");
  }

  async function load() {
    try {
      const result = await api.getCollection("members");
      employees = (result.documents || []).filter(
        employee => employee.role === "employee"
      );
      render(employees);
    } catch (error) {
      document.getElementById("employee-list").innerHTML =
        `<tr><td colspan="4">Could not load employees.</td></tr>`;
      console.error(error);
    }
  }

  document.addEventListener("click", async event => {
    const button = event.target.closest("[data-action]");
    if (!button) return;

    const action = button.dataset.action;
    const memberId = button.dataset.id;

    if (!confirm(`Are you sure you want to ${action} this employee?`)) return;

    button.disabled = true;

    try {
      const result = await api.execute("manageEmployee", {
        memberId,
        action
      });

      alert(result.message || "Employee action completed.");
      await load();
    } catch (error) {
      alert(error.message || "Employee action failed.");
      button.disabled = false;
    }
  });

  document.getElementById("employee-search")?.addEventListener("input", event => {
    const query = event.target.value.toLowerCase();

    render(employees.filter(employee =>
      String(employee.fullName || "").toLowerCase().includes(query) ||
      String(employee.email || "").toLowerCase().includes(query)
    ));
  });

  load();
})();