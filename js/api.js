(() => {
  "use strict";

  window.ShopMasterApi = {
    async execute(operation, data = {}) {
      const app = window.ShopMasterAppwrite;
      if (!app || !app.functions || !app.functionIds.registration) {
        throw new Error("ShopMaster could not connect to its service.");
      }

      const execution = await app.functions.createExecution({
        functionId: app.functionIds.registration,
        body: JSON.stringify({ operation, ...data }),
        async: false,
        path: "/",
        method: "POST",
        headers: { "Content-Type": "application/json" }
      });

      let result;
      try {
        result = JSON.parse(execution.responseBody || "{}");
      } catch {
        throw new Error("The server returned an invalid response.");
      }

      if (
        execution.responseStatusCode < 200 ||
        execution.responseStatusCode >= 300 ||
        result.success !== true
      ) {
        throw new Error(result.message || "The request could not be completed.");
      }

      return result;
    }
  };
})();
