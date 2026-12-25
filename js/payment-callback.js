/* =====================================
   SHOPMASTER — PAYMENT VERIFICATION
===================================== */

(() => {
  const status = document.getElementById("payment-status");
  const returnLink = document.getElementById("payment-return");
  const params = new URLSearchParams(location.search);
  const transactionId = params.get("transaction_id");
  const txRef = params.get("tx_ref");

  async function verifyPayment() {
    if (!window.ShopMasterApp?.member) {
      status.textContent =
        "Sign in as the shop admin to verify this payment.";
      returnLink.hidden = false;
      return;
    }

    if (!transactionId || !txRef) {
      status.textContent =
        "Payment details were not returned. Open Plans & Billing to check or retry.";
      returnLink.hidden = false;
      return;
    }

    try {
      const result = await window.ShopMasterApi.execute(
        "verifyPlanPayment",
        { transactionId, txRef }
      );
      status.textContent = result.message || "Payment confirmed.";
    } catch (error) {
      status.textContent =
        error.message || "Payment could not be verified.";
    } finally {
      returnLink.hidden = false;
    }
  }

  verifyPayment();
})();
