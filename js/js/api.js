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
    try {
      const response = await config.functions.createExecution(
        config.FUNCTION_ID,
        JSON.stringify({
          operation,
          ...data
        }),
        false
      );

      let result;

      try {
        result = JSON.parse(response.responseBody || "{}");
      } catch {
        throw new Error("Invalid response from ShopMaster server.");
      }

      if (!result.success) {
        throw new Error(
          result.message || "The operation could not be completed."
        );
      }

      return result;
    } catch (error) {
      console.error("ShopMaster API:", error);
      throw error;
    }
  }

  window.ShopMasterApi = {
    execute,

    async getCurrentUser() {
      return config.account.get();
    },

    async logout() {
      return config.account.deleteSession("current");
    },

    async getCollection(collection, queries = []) {
      return config.databases.listDocuments(
        config.DATABASE_ID,
        config.COLLECTIONS[collection],
        queries
      );
    }
  };
})();