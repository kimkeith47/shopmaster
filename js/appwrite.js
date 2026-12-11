
/* =====================================
   SHOPMASTER
   APPWRITE CONFIGURATION
===================================== */

(() => {

  if (!window.Appwrite) {
    console.error("Appwrite SDK has not loaded.");
    return;
  }

  // INITIALIZE CLIENT
  const client = new Appwrite.Client();

  client
    .setEndpoint("https://fra.cloud.appwrite.io/v1")
    .setProject("6b1af8c1001d3a774a33");

  // APPWRITE SERVICES
  const account = new Appwrite.Account(client);
  const databases = new Appwrite.Databases(client);
  const functions = new Appwrite.Functions(client);

  // SHOPMASTER CONFIGURATION
  window.ShopMasterAppwrite = {

    // SERVICES
    client,
    account,
    databases,
    functions,

    // APPWRITE HELPERS
    ID: Appwrite.ID,
    Query: Appwrite.Query,
    Permission: Appwrite.Permission,
    Role: Appwrite.Role,

    // DATABASE ID
    databaseId: "6b1afb670019b078e161",

    // APPWRITE FUNCTION IDs
    functionIds: {
      registration: "6b1bb960002e0c6c1cf7"
    },

    // COLLECTIONS
    collections: {
      shops: "6b1afcf100098fa60cd0",
      members: "6b1b0276001d966453e3,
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

  console.log("ShopMaster Appwrite configuration loaded successfully.");

})();
