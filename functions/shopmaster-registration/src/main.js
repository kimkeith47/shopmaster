
import {
  Client,
  Users,
  Databases,
  ID,
  Permission,
  Role
} from "node-appwrite";

const PROJECT_ID = "6b1af8c1001d3a774a33";
const DATABASE_ID = "6b1afb670019b078e161";

const COLLECTIONS = {
  shops: "6b1afcf100098fa60cd0",
  members: "6b1b0276001d966453e3"
};

const ALLOWED_ORIGIN = "https://kimkeith47.github.io";

export default async ({ req, res, log, error }) => {

  const headers = {
    "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Content-Type": "application/json"
  };

  if (req.method === "OPTIONS") {
    return res.empty(204, headers);
  }

  if (req.method === "GET") {
    return res.json({
      success: true,
      service: "ShopMaster Registration",
      status: "ready"
    }, 200, headers);
  }

  if (req.method !== "POST") {
    return res.json({
      success: false,
      message: "Method not allowed"
    }, 405, headers);
  }

  const apiKey = process.env.SHOPMASTER_API_KEY;

  if (!apiKey) {
    error("Registration API key is missing.");

    return res.json({
      success: false,
      message: "Registration service is not configured."
    }, 500, headers);
  }

  let userId = null;
  let shopId = null;
  let stage = "Starting registration";

  const client = new Client()
    .setEndpoint("https://fra.cloud.appwrite.io/v1")
    .setProject(PROJECT_ID)
    .setKey(apiKey);

  const users = new Users(client);
  const databases = new Databases(client);

  try {

    const data = req.bodyJson || {};

    const {
      fullName,
      username,
      email,
      password,
      phone,
      gender,
      shopName,
      category,
      address,
      currency
    } = data;

    // VALIDATION

    if (
      !fullName ||
      !username ||
      !email ||
      !password ||
      !phone ||
      !shopName ||
      !category ||
      !address ||
      !currency
    ) {
      return res.json({
        success: false,
        message: "Please complete all required fields."
      }, 400, headers);
    }

    if (
      typeof password !== "string" ||
      password.length < 8 ||
      password.length > 256
    ) {
      return res.json({
        success: false,
        message: "Password must be between 8 and 256 characters."
      }, 400, headers);
    }

    if (
      typeof fullName !== "string" ||
      typeof username !== "string" ||
      typeof email !== "string" ||
      typeof phone !== "string" ||
      typeof shopName !== "string" ||
      typeof category !== "string" ||
      typeof address !== "string" ||
      typeof currency !== "string"
    ) {
      return res.json({
        success: false,
        message: "Invalid registration field format."
      }, 400, headers);
    }

    if (
      fullName.length > 225 ||
      username.length > 100 ||
      email.length > 225 ||
      phone.length > 30 ||
      shopName.length > 225 ||
      category.length > 100 ||
      address.length > 500 ||
      currency.length > 10
    ) {
      return res.json({
        success: false,
        message: "One or more fields exceed the allowed length."
      }, 400, headers);
    }

    const cleanEmail = email.trim().toLowerCase();
    const cleanUsername = username.trim().toLowerCase();

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return res.json({
        success: false,
        message: "Enter a valid email address."
      }, 400, headers);
    }

    if (!/^[a-z0-9_.-]{3,100}$/.test(cleanUsername)) {
      return res.json({
        success: false,
        message: "Invalid username format."
      }, 400, headers);
    }

    // STEP 1: CREATE OWNER ACCOUNT

log("NETWORK TEST: Checking Appwrite connection.");

const networkTest = await fetch(
  "https://fra.cloud.appwrite.io/v1/health"
);

log("NETWORK TEST STATUS: " + networkTest.status);
    stage = "STEP 1: Creating Appwrite owner account";
    log(stage);

    const user = await users.create({
      userId: ID.unique(),
      email: cleanEmail,
      password,
      name: fullName.trim()
    });

    userId = user.$id;

    log("STEP 1 SUCCESS: Owner account created.");

    // STEP 2: CREATE SHOP DOCUMENT

    stage = "STEP 2: Creating shop document";
    log(stage);

    const shop = await databases.createDocument({
      databaseId: DATABASE_ID,
      collectionId: COLLECTIONS.shops,
      documentId: ID.unique(),

      data: {
        ownerId: userId,
        shopName: shopName.trim(),
        phone: phone.trim(),
        email: cleanEmail,
        category: category.trim(),
        address: address.trim(),
        currency: currency.trim().toUpperCase(),
        logoUrl: "",
        status: "active"
      },

      permissions: [
        Permission.read(Role.user(userId)),
        Permission.update(Role.user(userId))
      ]
    });

    shopId = shop.$id;

    log("STEP 2 SUCCESS: Shop document created.");

    // STEP 3: CREATE OWNER MEMBERSHIP

    stage = "STEP 3: Creating owner membership";
    log(stage);

    await databases.createDocument({
      databaseId: DATABASE_ID,
      collectionId: COLLECTIONS.members,
      documentId: ID.unique(),

      data: {
        userId: userId,
        shopId: shopId,
        fullName: fullName.trim(),
        username: cleanUsername,
        email: cleanEmail,
        phone: phone.trim(),
        gender: typeof gender === "string" ? gender : "",
        role: "owner",
        status: "active",
        permissions: "owner"
      },

      permissions: [
        Permission.read(Role.user(userId))
      ]
    });

    log("STEP 3 SUCCESS: Owner membership created.");

    // REGISTRATION COMPLETE

    return res.json({
      success: true,
      message: "ShopMaster registration completed successfully.",
      userId: userId,
      shopId: shopId
    }, 201, headers);

  } catch (err) {

    error("FAILED AT: " + stage);
    error("ERROR NAME: " + (err.name || "Unknown"));
    error("ERROR MESSAGE: " + (err.message || "Unknown error"));

    if (err.cause) {
      error("ERROR CAUSE: " + (
        err.cause.message || String(err.cause)
      ));
    }

    // ROLLBACK SHOP IF CREATED

    if (shopId) {
      try {
        await databases.deleteDocument({
          databaseId: DATABASE_ID,
          collectionId: COLLECTIONS.shops,
          documentId: shopId
        });

        log("Shop rollback completed.");

      } catch (rollbackError) {
        error("Shop rollback failed: " + rollbackError.message);
      }
    }

    // ROLLBACK USER IF CREATED

    if (userId) {
      try {
        await users.delete({
          userId: userId
        });

        log("User rollback completed.");

      } catch (rollbackError) {
        error("User rollback failed: " + rollbackError.message);
      }
    }

    return res.json({
      success: false,
      message: "Registration failed.",
      failedAt: stage,
      error: err.message || "Unknown error"
    }, 500, headers);
  }
};
