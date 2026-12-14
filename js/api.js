
/* =====================================
   SHOPMASTER — API CONTROLLER
===================================== */

(() => {
  const config = window.ShopMasterAppwrite;

  if (!config) {
    console.error("ShopMaster Appwrite connection missing.");
    return;
  }

  async function execute(operation, data = {}) {
    const response = await config.functions.createExecution(
      config.FUNCTION_ID,
      JSON.stringify({ operation, ...data }),
      false
    );

    let result;

    try {
      result = JSON.parse(response.responseBody || "{}");
    } catch {
      throw new Error("Invalid server response.");
    }

    if (!result.success) {
      throw new Error(result.message || "Operation failed.");
    }

    return result;
  }

  window.ShopMasterApi = {
    execute,

    getCurrentUser() {
      return config.account.get();
    },

    logout() {
      return config.account.deleteSession("current");
    },

    getCollection(collection, queries = []) {
      return config.databases.listDocuments(
        config.DATABASE_ID,
        config.COLLECTIONS[collection],
        queries
      );
    },

    createProduct(data) {
      return execute("createProduct", data);
    },

    getProducts() {
      return execute("getProducts");
    },

    addStock(productId, quantity) {
      return execute("addStock", { productId, quantity });
    }
  };
})();
