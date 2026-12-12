
(() => {
  "use strict";

  window.ShopMasterAppwrite = null;

  if (!window.Appwrite) {
    console.error("ShopMaster: Appwrite SDK did not load.");
    return;
  }

  try {
    const client = new window.Appwrite.Client();

    client
      .setEndpoint("https://fra.cloud.appwrite.io/v1")
      .setProject("6b1af8c1001d3a774a33");

    const account = new window.Appwrite.Account(client);
    const databases = new window.Appwrite.Databases(client);
    const functions = new window.Appwrite.Functions(client);

    if (
      !window.Appwrite.Query ||
      !window.Appwrite.ID
    ) {
      throw new Error("Required Appwrite SDK features are missing.");
    }

    window.ShopMasterAppwrite = {
      client,
      account,
      databases,
      functions,

      ID: window.Appwrite.ID,
      Query: window.Appwrite.Query,
      Permission: window.Appwrite.Permission,
      Role: window.Appwrite.Role,

      databaseId: "6b1afb670019b078e161",

      functionIds: {
        registration: "6b1bb960002e0c6c1cf7"
      },

      collections: {
        shops: "6b1afcf100098fa60cd0",
        members: "6b1b0276001d966453e3",
        employeeActivity: "6b1b056f002c3dc25316",
        products: "6b1b0a110011adcd213d",
        stockUnits: "6b1b0c6f001305fcc245",
        sales: "6b1b0d820009cdf4dc5c",
        saleItems: "6b1b102600250c951794",
        payments: "6b1b12f40011c5ed0a5a",
        notifications: "6b1b14bf00085dd54e63",
        stockMovements: "6b1b16fd0008dc2e0030",
        invitations: "6b1b19cd001c5d350699",
        expenses: "6b1b1b430000b47e6a96"
      }
    };

    console.log("ShopMaster Appwrite initialized successfully.");

  } catch (error) {
    console.error("ShopMaster Appwrite initialization failed:", error);
    window.ShopMasterAppwrite = null;
  }
})();
