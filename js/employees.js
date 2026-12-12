(() => {
  "use strict";

  const rows = document.getElementById("employeeRows");
  const search = document.getElementById("employeeSearch");
  const statusFilter = document.getElementById("statusFilter");
  const message = document.getElementById("teamMessage");
  let employees = [];
  let shopId = "";

  const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);

  function showMessage(text, isError = false) {
    message.textContent = text;
    message.classList.toggle("is-error", isError);
    message.classList.toggle("is-success", !isError);
  }

  function actionButtons(employee) {
    const id = escapeHtml(employee.$id);
    if (employee.status === "pending") {
      return `<button type="button" class="table-action" data-action="approve" data-id="${id}">Approve</button>
        <button type="button" class="table-action table-action-danger" data-action="reject" data-id="${id}">Reject</button>`;
    }
    if (employee.status === "active") {
      return `<button type="button" class="table-action table-action-danger" data-action="suspend" data-id="${id}">Suspend</button>`;
    }
    if (employee.status === "suspended") {
      return `<button type="button" class="table-action" data-action="restore" data-id="${id}">Restore</button>`;
    }
    return "";
  }

  function render() {
    const query = search.value.trim().toLowerCase();
    const status = statusFilter.value;
    const filtered = employees.filter(employee => {
      const searchable = `${employee.fullName || ""} ${employee.email || ""}`.toLowerCase();
      return searchable.includes(query) && (!status || employee.status === status);
    });

    rows.innerHTML = filtered.map(employee => {
      const statusClass = employee.status === "active"
        ? "status-good"
        : employee.status === "pending" ? "status-low" : "status-out";
      const requested = employee.$createdAt
        ? new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(new Date(employee.$createdAt))
        : "—";
      return `<tr>
        <td><div class="product-cell">
          <span class="product-avatar">${escapeHtml((employee.fullName || "?").slice(0, 1).toUpperCase())}</span>
          <span><strong>${escapeHtml(employee.fullName)}</strong><small>${escapeHtml(employee.email)}</small></span>
        </div></td>
        <td>${escapeHtml(employee.phone || "—")}</td>
        <td>${requested}</td>
        <td><span class="stock-status ${statusClass}"><i></i>${escapeHtml(employee.status || "unknown")}</span></td>
        <td><div class="row-actions">${actionButtons(employee)}
          <button type="button" class="table-action table-action-danger" data-action="remove" data-id="${escapeHtml(employee.$id)}">Remove</button>
        </div></td>
      </tr>`;
    }).join("");

    document.getElementById("employeeCount").textContent =
      `${employees.length} ${employees.length === 1 ? "employee" : "employees"}`;
    const noEmployees = employees.length === 0;
    document.querySelector(".inventory-table").hidden = noEmployees || filtered.length === 0;
    document.getElementById("emptyEmployees").hidden = !noEmployees;
    document.getElementById("noEmployeeResults").hidden = noEmployees || filtered.length > 0;
  }

  async function authenticate() {
    const app = window.ShopMasterAppwrite;
    if (!app?.account) throw new Error("The authentication service is unavailable.");
    const user = await app.account.get();
    const membership = await window.ShopMasterApi.execute("verifyAdmin");
    if (membership.userId !== user.$id || !membership.shopId ||
        !["owner", "admin"].includes(membership.role)) {
      throw new Error("Only shop administrators can manage employee access.");
    }

    shopId = membership.shopId;
    sessionStorage.setItem("shopmasterShopId", shopId);
    sessionStorage.setItem("shopmasterUserId", user.$id);
    sessionStorage.setItem("shopmasterRole", membership.role);
    document.getElementById("shopIdText").textContent = shopId;
    const name = membership.fullName || user.name || user.email;
    document.getElementById("userName").textContent = name;
    document.getElementById("userRole").textContent =
      membership.role === "owner" ? "Shop owner" : "Administrator";
    document.getElementById("userAvatar").textContent = name.slice(0, 1).toUpperCase();
  }

  async function loadEmployees() {
    const result = await window.ShopMasterApi.execute("listEmployees", { shopId });
    employees = Array.isArray(result.employees) ? result.employees : [];
    render();
  }

  search.addEventListener("input", render);
  statusFilter.addEventListener("change", render);

  rows.addEventListener("click", async event => {
    const button = event.target.closest("button[data-action]");
    if (!button) return;
    const { action, id } = button.dataset;
    const labels = {
      approve: "Approve this employee?",
      reject: "Reject this employee request?",
      suspend: "Suspend this employee’s access?",
      restore: "Restore this employee’s access?",
      remove: "Remove this employee from the shop?"
    };
    if (!window.confirm(labels[action])) return;

    button.disabled = true;
    try {
      const result = await window.ShopMasterApi.execute(`${action}Employee`, {
        shopId,
        memberId: id
      });
      showMessage(result.message || "Employee access updated.");
      await loadEmployees();
    } catch (error) {
      console.error("ShopMaster employee management error:", error);
      showMessage(error.message || "Unable to update employee access.", true);
      button.disabled = false;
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

  async function initialize() {
    try {
      await authenticate();
      await loadEmployees();
    } catch (error) {
      console.error("ShopMaster team access error:", error);
      showMessage(error.message || "Unable to load employee access.", true);
      window.setTimeout(() => window.location.replace("admin-login.html"), 1200);
    }
  }

  initialize();
})();
