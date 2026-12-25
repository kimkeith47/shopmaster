
/* SHOPMASTER API CONTROLLER */

(() => {
  const config = window.ShopMasterAppwrite;

  if (!config) {
    console.error("Appwrite connection missing.");
    return;
  }

  async function execute(operation, data = {}) {
    const response = await config.functions.createExecution(
      config.FUNCTION_ID,
      JSON.stringify({ operation, ...data }),
      false
    );

    const body = response.responseBody;

    if (!body || !body.trim()) {
      console.error("Empty Appwrite response:", response);
      throw new Error(
        "Appwrite returned an empty response. Check function execution status and logs."
      );
    }

    let result;

    try {
      result = JSON.parse(body);
    } catch (error) {
      console.error("Invalid response:", body);
      throw new Error("Appwrite returned invalid JSON.");
    }

    if (!result.success) {
      if (
        result.message?.includes("trial or subscription has ended") &&
        window.ShopMasterApp?.member?.role === "admin" &&
        !location.pathname.endsWith("/billing.html")
      ) {
        location.href = "billing.html";
      }
      throw new Error(result.message || "Operation failed.");
    }

    return result;
  }

  window.ShopMasterApi = {
    execute,

    getCurrentUser: () => config.account.get(),

    logout: () => config.account.deleteSession("current"),

    getCollection: collection =>
      execute("getCollection", { collection }),

    createProduct: data => execute("createProduct", data),

    getProducts: () => execute("getProducts"),

    addStock: (productId, quantity) =>
      execute("addStock", { productId, quantity })
  };
})();
