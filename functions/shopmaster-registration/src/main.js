
import { randomUUID } from "node:crypto";

const ENDPOINT = "https://fra.cloud.appwrite.io/v1";
const PROJECT_ID = "6b1af8c1001d3a774a33";
const DATABASE_ID = "6b1afb670019b078e161";

const COLLECTIONS = {
  shops: "6b1afcf100098fa60cd0",
  members: "6b1b0276001d966453e3"
};

const ALLOWED_ORIGIN = "https://kimkeith47.github.io";

// DIRECT APPWRITE REST API REQUEST

async function appwriteRequest(path, method, apiKey, body = null) {

  const options = {
    method,
    headers: {
      "X-Appwrite-Project": PROJECT_ID,
      "X-Appwrite-Key": apiKey,
      "Content-Type": "application/json"
    }
  };

  if (body !== null) {
    options.body = JSON.stringify(body);
  }

  const response = await fetch(ENDPOINT + path, options);
  const responseText = await response.text();

  let result = {};

  if (responseText) {
    try {
      result = JSON.parse(responseText);
    } catch {
      result = { message: responseText };
    }
  }

  if (!response.ok) {
    const err = new Error(
      result.message || "Appwrite request failed."
    );

    err.status = response.status;
    err.type = result.type || "appwrite_error";

    throw err;
  }

  return result;
}

// MAIN FUNCTION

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
      message: "Method not allowed."
    }, 405, headers);
  }

  // CHECK ENVIRONMENT VARIABLE

  const apiKey = process.env.SHOPMASTER_API_KEY;

  log("API KEY PRESENT: " + Boolean(apiKey));

  if (!apiKey) {
    error("SHOPMASTER_API_KEY is missing.");

    return res.json({
      success: false,
      message: "Registration service is not configured."
    }, 500, headers);
  }

  let userId = null;
  let shopId = null;
  let stage = "Starting registration";

  try {

    // READ REGISTRATION DATA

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

    // VALIDATE REQUIRED FIELDS

    const requiredFields = [
      fullName,
      username,
      email,
      password,
      phone,
      shopName,
      category,
      address,
      currency
    ];

    if (
      !requiredFields.every(
        value => typeof value === "string" && value.trim().length > 0
      )
    ) {
      return res.json({
        success: false,
        message: "Please complete all required fields."
      }, 400, headers);
    }

    if (password.length < 8 || password.length > 256) {
      return res.json({
        success: false,
        message: "Password must be between 8 and 256 characters."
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

    const cleanName = fullName.trim();
    const cleanUsername = username.trim().toLowerCase();
    const cleanEmail = email.trim().toLowerCase();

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

    stage = "STEP 1: Creating Appwrite owner account";
    log(stage);

    userId = randomUUID();

    await appwriteRequest(
      "/users",
      "POST",
      apiKey,
      {
        userId,
        email: cleanEmail,
        password,
        name: cleanName
      }
    );

    log("STEP 1 SUCCESS: Owner account created.");

    // STEP 2: CREATE SHOP DOCUMENT

    stage = "STEP 2: Creating shop document";
    log(stage);

    const shop = await appwriteRequest(
      `/databases/${DATABASE_ID}/collections/${COLLECTIONS.shops}/documents`,
      "POST",
      apiKey,
      {
        documentId: randomUUID(),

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
          `read("user:${userId}")`,
          `update("user:${userId}")`
        ]
      }
    );

    shopId = shop.$id;

    log("STEP 2 SUCCESS: Shop document created.");

    // STEP 3: CREATE OWNER MEMBERSHIP

    stage = "STEP 3: Creating owner membership";
    log(stage);

    await appwriteRequest(
      `/databases/${DATABASE_ID}/collections/${COLLECTIONS.members}/documents`,
      "POST",
      apiKey,
      {
        documentId: randomUUID(),

        data: {
          userId,
          shopId,
          fullName: cleanName,
          username: cleanUsername,
          email: cleanEmail,
          phone: phone.trim(),
          gender: typeof gender === "string" ? gender : "",
          role: "owner",
          status: "active",
          permissions: "owner"
        },

        permissions: [
          `read("user:${userId}")`
        ]
      }
    );

    log("STEP 3 SUCCESS: Owner membership created.");

    // REGISTRATION COMPLETE

    log("SHOPMASTER REGISTRATION COMPLETED.");

    return res.json({
      success: true,
      message: "ShopMaster registration completed successfully.",
      userId,
      shopId
    }, 201, headers);

  } catch (err) {

    error("FAILED AT: " + stage);
    error("ERROR NAME: " + (err.name || "Unknown"));
    error("ERROR MESSAGE: " + (err.message || "Unknown"));
    error("ERROR TYPE: " + (err.type || "Unknown"));
    error("ERROR STATUS: " + (err.status || "Unknown"));

    if (err.cause) {
      error("ERROR CAUSE: " + (
        err.cause.message || String(err.cause)
      ));
    }

    // REMOVE SHOP IF IT WAS CREATED

    if (shopId) {
      try {

        await appwriteRequest(
          `/databases/${DATABASE_ID}/collections/${COLLECTIONS.shops}/documents/${shopId}`,
          "DELETE",
          apiKey
        );

        log("Shop rollback completed.");

      } catch (rollbackError) {
        error("Shop rollback failed: " + rollbackError.message);
      }
    }

    // REMOVE USER IF IT WAS CREATED

    if (userId) {
      try {

        await appwriteRequest(
          `/users/${userId}`,
          "DELETE",
          apiKey
        );

        log("User rollback completed.");

      } catch (rollbackError) {
        error("User rollback failed: " + rollbackError.message);
      }
    }

    return res.json({
      success: false,
      message: "Registration failed.",
      failedAt: stage,
      error: err.message || "Unknown error",
      errorType: err.type || err.name || "Unknown",
      errorStatus: err.status || null
    }, 500, headers);
  }
};
