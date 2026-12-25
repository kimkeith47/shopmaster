(() => {
  const selector = document.getElementById("plan-id");
  if (!selector) return;

  const requestedPlan = new URLSearchParams(location.search).get("plan");
  if (["starter", "growth", "pro"].includes(requestedPlan)) {
    selector.value = requestedPlan;
  }
})();
