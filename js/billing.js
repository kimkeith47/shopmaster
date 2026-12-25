/* =====================================
   SHOPMASTER — SUBSCRIPTION BILLING
===================================== */

(() => {
  const member = window.ShopMasterApp?.member;
  const api = window.ShopMasterApi;
  const statusElement = document.getElementById("billing-status");
  const expiryElement = document.getElementById("billing-expiry");
  const selector = document.getElementById("billing-plan");
  const features = document.getElementById("billing-features");
  const button = document.getElementById("billing-pay");
  const form = document.getElementById("billing-form");

  if (!member) {
    location.href = "admin-login.html";
    return;
  }

  if (member.role !== "admin") {
    location.href = "employee-dashboard.html";
    return;
  }

  let plans = [];
  let subscription = null;

  function formatDate(value) {
    if (!value) return "—";
    const date = new Date(value);
    return Number.isNaN(date.getTime())
      ? "—"
      : date.toLocaleString([], {
          year: "numeric",
          month: "long",
          day: "numeric",
          hour: "numeric",
          minute: "2-digit"
        });
  }

  function showSelectedPlan() {
    const plan = plans.find(item => item.id === selector.value);
    if (!plan) return;

    features.replaceChildren();
    for (const feature of plan.features) {
      const item = document.createElement("li");
      item.textContent = feature;
      features.append(item);
    }

    button.textContent =
      `Pay UGX ${Number(plan.amount).toLocaleString()} for ${plan.name}`;
  }

  async function loadBilling() {
    try {
      const result = await api.execute("getBilling");
      subscription = result.subscription;
      plans = result.plans || [];

      const currentPlan = plans.find(plan => plan.id === subscription.planId);
      statusElement.textContent =
        `${subscription.status === "trialing" ? "Free trial" :
          subscription.status === "active" ? "Active" : "Expired"} — ` +
        `${currentPlan?.name || subscription.planName} plan`;
      expiryElement.textContent = subscription.status === "trialing"
        ? `Trial ends: ${formatDate(subscription.trialEndsAt)}`
        : subscription.status === "active"
          ? `Paid through: ${formatDate(subscription.currentPeriodEndsAt)}`
          : "Your shop is paused until a monthly plan is paid.";

      selector.replaceChildren();
      const activePeriod = subscription.status === "active" &&
        Date.parse(subscription.currentPeriodEndsAt || "") > Date.now();
      for (const plan of plans) {
        const option = document.createElement("option");
        option.value = plan.id;
        option.textContent =
          `${plan.name} — UGX ${Number(plan.amount).toLocaleString()}/month`;
        option.disabled = activePeriod && plan.id !== subscription.planId;
        selector.append(option);
      }

      selector.value = subscription.planId;
      selector.addEventListener("change", showSelectedPlan);
      button.disabled = false;
      if (activePeriod) {
        statusElement.textContent +=
          " You can renew this plan now; switch plans after it expires.";
      }
      showSelectedPlan();
    } catch (error) {
      statusElement.textContent =
        error.message || "Could not load billing information.";
    }
  }

  form.addEventListener("submit", async event => {
    event.preventDefault();
    if (button.disabled || !selector.value) return;

    button.disabled = true;
    statusElement.textContent = "Opening secure checkout…";
    try {
      const result = await api.execute("startPlanPayment", {
        planId: selector.value
      });
      location.href = result.checkoutUrl;
    } catch (error) {
      statusElement.textContent =
        error.message || "Could not start payment.";
      button.disabled = false;
    }
  });

  loadBilling();
})();
