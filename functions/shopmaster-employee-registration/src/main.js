
import { randomUUID } from "node:crypto";

const ENDPOINT = "https://fra.cloud.appwrite.io/v1";
const PROJECT_ID = "6b1af8c1001d3a774a33";
const DATABASE_ID = "6b1afb670019b078e161";

const SHOPS = "6b1afcf100098fa60cd0";
const MEMBERS = "6b1b0276001d966453e3";

const ALLOWED_ORIGIN = "https://kimkeith47.github.io";

async function appwriteRequest(path, method, apiKey, body = null) {
  const options = {
    method,
    headers: {
      "X-Appwrite-Project": PROJECT_ID,
      "X-Appwrite-Key": apiKey,
      "Content-Type": "application/json"
    }
  };

  if (body !== null) options.body = JSON.stringify(body);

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
    const err = new Error(result.message || "Appwrite request failed.");
    err.status = response.status;
    err.type = result.type || "appwrite_error";
    throw err;
  }

  return result;
}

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
      service: "ShopMaster Employee Registration",
      status: "ready"
    }, 200, headers);
  }

  if (req.method !== "POST") {
    return res.json({
      success: false,
      message: "Method not allowed."
    }, 405, headers);
  }

  const apiKey = process.env.SHOPMASTER_API_KEY;

  if (!apiKey) {
    error("SHOPMASTER_API_KEY is missing.");
    return res.json({
      success: false,
      message: "Registration service is not configured."
    }, 500, headers);
  }

  let userId = null;
  let userCreated = false;
  let memberCreated = false;
  let stage = "Starting employee registration";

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
      shopPhone
    } = data;

    const required = [
      fullName, username, email, password,
      phone, shopName, shopPhone
    ];

    if (!required.every(value =>
      typeof value === "string" && value.trim()
    )) {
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

    const cleanName = fullName.trim();
    const cleanUsername = username.trim().toLowerCase();
    const cleanEmail = email.trim().toLowerCase();
    const cleanShopName = shopName.trim();
    const cleanShopPhone = shopPhone.trim();
    const cleanPhone = phone.trim();

    if (
      cleanName.length > 225 ||
      cleanUsername.length > 100 ||
      cleanEmail.length > 225 ||
      cleanPhone.length > 30 ||
      cleanShopName.length > 225 ||
      cleanShopPhone.length > 30
    ) {
      return res.json({
        success: false,
        message: "One or more fields are too long."
      }, 400, headers);
    }

    if (!/^[a-z0-9_.-]{3,100}$/.test(cleanUsername)) {
      return res.json({
        success: false,
        message: "Username must be at least 3 characters and use only letters, numbers, dots, underscores or hyphens."
      }, 400, headers);
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return res.json({
        success: false,
        message: "Enter a valid email address."
      }, 400, headers);
    }

    stage = "STEP 1: Finding registered shop";
    log(stage);

    const shopQuery = new URLSearchParams({
      queries: JSON.stringify([
        `equal("shopName", ${JSON.stringify(cleanShopName)})`,
        `equal("phone", ${JSON.stringify(cleanShopPhone)})`,
        "limit(2)"
      ])
    });

    const shopResult = await appwriteRequest(
      `/databases/${DATABASE_ID}/collections/${SHOPS}/documents?${shopQuery}`,
      "GET",
      apiKey
    );

    if (!shopResult.documents || shopResult.documents.length === 0) {
      return res.json({
        success: false,
        message: "No registered shop matches that shop name and phone number."
      }, 404, headers);
    }

    if (shopResult.documents.length > 1) {
      return res.json({
        success: false,
        message: "More than one shop matched. Please contact the shop administrator."
      }, 409, headers);
    }

    const shop = shopResult.documents[0];
    const shopId = shop.$id;

    stage = "STEP 2: Checking existing membership";
    log(stage);

    const memberQuery = new URLSearchParams({
      queries: JSON.stringify([
        `equal("shopId", ${JSON.stringify(shopId)})`,
        `equal("email", ${JSON.stringify(cleanEmail)})`,
        "limit(1)"
      ])
    });

    const existing = await appwriteRequest(
      `/databases/${DATABASE_ID}/collections/${MEMBERS}/documents?${memberQuery}`,
      "GET",
      apiKey
    );

    if (existing.documents && existing.documents.length > 0) {
      return res.json({
        success: false,
        message: "This email already has a membership record for this shop."
      }, 409, headers);
    }

    stage = "STEP 3: Creating employee account";
    log(stage);

    userId = randomUUID();

    await appwriteRequest("/users", "POST", apiKey, {
      userId,
      email: cleanEmail,
      password,
      name: cleanName
    });

    userCreated = true;
    log("Employee account created.");

    stage = "STEP 4: Creating pending membership";
    log(stage);

    const member = await appwriteRequest(
      `/databases/${DATABASE_ID}/collections/${MEMBERS}/documents`,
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
          phone: cleanPhone,
          gender: typeof gender === "string" ? gender : "",
          role: "employee",
          status: "pending",
          permissions: "pending"
        },
        permissions: [
          `read("user:${userId}")`
        ]
      }
    );

    memberCreated = true;

    log("Pending membership created.");
    log("EMPLOYEE REGISTRATION COMPLETED.");

    return res.json({
      success: true,
      message: "Your employee account has been created. Wait for the shop administrator to approve your request.",
      status: "pending",
      shopName: shop.shopName,
      memberId: member.$id
    }, 201, headers);

  } catch (err) {
    error("FAILED AT: " + stage);
    error("ERROR MESSAGE: " + (err.message || "Unknown"));
    error("ERROR TYPE: " + (err.type || "Unknown"));
    error("ERROR STATUS: " + (err.status || "Unknown"));

    if (memberCreated) {
      error("Membership was created; check it before retrying.");
    }

    if (userCreated && userId) {
      try {
        await appwriteRequest(
          `/users/${userId}`,
          "DELETE",
          apiKey
        );
        log("Incomplete employee account rolled back.");
      } catch (rollbackError) {
        error("Account rollback failed: " + rollbackError.message);
      }
    }

    return res.json({
      success: false,
      message: "Employee registration failed.",
      failedAt: stage,
      error: err.message || "Unknown",
      errorType: err.type || "Unknown",
      errorStatus: err.status || null
    }, 500, headers);
  }
};
