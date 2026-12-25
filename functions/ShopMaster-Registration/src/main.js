import { Client, Users, Databases, ID, Query } from "node-appwrite";
import { GoogleGenAI } from "@google/genai";

const ENDPOINT = "https://fra.cloud.appwrite.io/v1";
const DATABASE_ID = "6b1afb670019b078e161";

const COLLECTIONS = {
  shops: "6b1afcf100098fa60cd0",
  members: "6b1b0276001d966453e3",
  employeeActivity: "6b1b056f002c3dc25316",
  notifications: "6b1b14bf00085dd54e63",
  products: "6b1b0a110011adcd213d",
  stockUnits: "6b1b0c6f001305fcc245",
  chatMessages: "chatMessages"
};

// REQUEST BODY
function parseRequestBody(req) {
  try {
    if (req.bodyJson && typeof req.bodyJson === "object") {
      return { ok: true, data: req.bodyJson };
    }

    const raw = req.bodyText || req.body || req.bodyRaw || "";

    if (typeof raw === "object" && raw !== null) {
      return { ok: true, data: raw };
    }

    if (!String(raw).trim()) {
      return { ok: true, data: {} };
    }

    return { ok: true, data: JSON.parse(String(raw)) };
  } catch {
    return { ok: false, message: "Invalid JSON request body." };
  }
}

// PHONE NUMBER: converts 07... or 256... to +256...
function formatPhone(phone) {
  return String(phone)
    .replace(/[\s\-()]/g, "")
    .replace(/^0/, "+256")
    .replace(/^256/, "+256");
}

// GEMINI AI
async function askGemini(prompt, errorLogger) {
  const apiKey = process.env.GEMINI_API_KEY;

  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is missing.");
  }

  try {
    const ai = new GoogleGenAI({ apiKey });

    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: prompt
    });

    return response.text || "Gemini returned an empty response.";
  } catch (err) {
    errorLogger("Gemini API error: " + (err.stack || String(err)));
    throw new Error("Gemini request failed. Check function logs.");
  }
}

// SHOP WELCOME MESSAGE
async function generateShopWelcomeMessage({ shopName, fullName, currency }) {
  const fallback =
    `Welcome to ShopMaster, ${shopName}! Your shop is ready to go.`;

  try {
    const apiKey = process.env.GEMINI_API_KEY;

    if (!apiKey) return fallback;

    const ai = new GoogleGenAI({ apiKey });

    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents:
        `Write a friendly 2-3 sentence welcome message for ${fullName}, ` +
        `who registered ${shopName} on ShopMaster. Currency: ${currency || "UGX"}.`
    });

    return response.text?.trim() || fallback;
  } catch {
    return fallback;
  }
}

// MAIN APPWRITE FUNCTION
export default async ({ req, res, log, error }) => {
  let operation = "unknown";
  let stage = "initializing";

  try {
    const projectId =
      process.env.APPWRITE_FUNCTION_PROJECT_ID || "6b1af8c1001d3a774a33";

    // Temporary key that Appwrite creates for each run
    const apiKey = req.headers["x-appwrite-key"];

    if (!apiKey) {
      throw new Error("Appwrite function key is missing.");
    }

    const client = new Client()
      .setEndpoint(ENDPOINT)
      .setProject(projectId)
      .setKey(apiKey);

    const users = new Users(client);
    const db = new Databases(client);

    const parsed = parseRequestBody(req);

    if (!parsed.ok) {
      return res.json({ success: false, message: parsed.message }, 400);
    }

    const body = parsed.data;
    operation = body.operation || "unknown";

    const reply = (data, code = 200) => res.json(data, code);

    log("ShopMaster operation: " + operation);

    // AUTHENTICATED MEMBER
    async function getMember() {
      const userId = req.headers["x-appwrite-user-id"];

      if (!userId) {
        throw new Error("Authentication required.");
      }

      const result = await db.listDocuments(DATABASE_ID, COLLECTIONS.members, [
        Query.equal("userId", userId),
        Query.limit(1)
      ]);

      if (!result.documents.length) {
        throw new Error("Member not found.");
      }

      const member = result.documents[0];

      if (member.status !== "active") {
        throw new Error("Your account is not active.");
      }

      return member;
    }

    // ADMIN REGISTRATION
    if (operation === "registerAdmin") {
      const { shopName, fullName, username, email, phone, gender, password } =
        body;

      if (
        !shopName || !fullName || !username ||
        !email || !phone || !gender ||
        !password || password.length < 8
      ) {
        return reply({
          success: false,
          message: "Complete all required fields. Password must be at least 8 characters."
        }, 400);
      }

      const cleanEmail = email.trim().toLowerCase();
      const cleanPhone = formatPhone(phone);

      stage = "checking username";
      const existing = await db.listDocuments(DATABASE_ID, COLLECTIONS.members, [
        Query.equal("username", username.trim()),
        Query.limit(1)
      ]);

      if (existing.documents.length) {
        return reply({ success: false, message: "Username already taken." }, 409);
      }

      stage = "creating Appwrite user";
      const user = await users.create(
        ID.unique(),
        cleanEmail,
        cleanPhone,
        password,
        fullName.trim()
      );

      try {
        stage = "creating shop document";
        const shop = await db.createDocument(
          DATABASE_ID,
          COLLECTIONS.shops,
          ID.unique(),
          {
            ownerId: user.$id,
            shopName: shopName.trim(),
            phone: cleanPhone,
            email: cleanEmail,
            category: "General",
            address: "",
            currency: "UGX",
            logoUrl: "",
            status: "active"
          }
        );

        stage = "creating member document";
        await db.createDocument(DATABASE_ID, COLLECTIONS.members, ID.unique(), {
          userId: user.$id,
          shopId: shop.$id,
          fullName: fullName.trim(),
          username: username.trim(),
          email: cleanEmail,
          phone: cleanPhone,
          gender,
          role: "admin",
          status: "active",
          permissions: JSON.stringify({ all: true })
        });

        stage = "generating welcome message";
        const welcomeMessage = await generateShopWelcomeMessage({
          shopName: shopName.trim(),
          fullName: fullName.trim(),
          currency: shop.currency
        });

        return reply({
          success: true,
          message: "Shop registered.",
          shopId: shop.$id,
          welcomeMessage
        });
      } catch (err) {
        await users.delete(user.$id).catch(() => {});
        throw err;
      }
    }

    // EMPLOYEE REGISTRATION
    if (operation === "registerEmployee") {
      const { shopId, fullName, username, email, phone, gender, password } = body;

      if (
        !shopId || !fullName || !username ||
        !email || !phone || !gender ||
        !password || password.length < 8
      ) {
        return reply({
          success: false,
          message: "Complete all required fields. Password must be at least 8 characters."
        }, 400);
      }

      stage = "checking shop";
      const shop = await db.getDocument(
        DATABASE_ID,
        COLLECTIONS.shops,
        shopId.trim()
      );

      if (shop.status !== "active") {
        return reply({ success: false, message: "Shop is inactive." }, 403);
      }

      stage = "checking username";
      const existing = await db.listDocuments(DATABASE_ID, COLLECTIONS.members, [
        Query.equal("username", username.trim()),
        Query.limit(1)
      ]);

      if (existing.documents.length) {
        return reply({ success: false, message: "Username already taken." }, 409);
      }

      const cleanEmail = email.trim().toLowerCase();
      const cleanPhone = formatPhone(phone);

      stage = "creating Appwrite user";
      const user = await users.create(
        ID.unique(),
        cleanEmail,
        cleanPhone,
        password,
        fullName.trim()
      );

      try {
        stage = "creating member document";
        await db.createDocument(DATABASE_ID, COLLECTIONS.members, ID.unique(), {
          userId: user.$id,
          shopId: shop.$id,
          fullName: fullName.trim(),
          username: username.trim(),
          email: cleanEmail,
          phone: cleanPhone,
          gender,
          role: "employee",
          status: "pending",
          permissions: JSON.stringify({})
        });

        return reply({
          success: true,
          message: "Registration submitted for approval."
        });
      } catch (err) {
        await users.delete(user.$id).catch(() => {});
        throw err;
      }
    }

    // VERIFY MEMBER
    if (operation === "verifyMember") {
      const member = await getMember();

      if (body.role && member.role !== body.role) {
        return reply({ success: false, message: "Unauthorized role." }, 403);
      }

      return reply({ success: true, member, status: member.status });
    }

    // CHAT
    if (
      operation === "getChatMessages" ||
      operation === "sendChatMessage"
    ) {
      const member = await getMember({ feature: "pro" });
      const { room } = body;

      if (!["shop", "employees"].includes(room)) {
        return reply({
          success: false,
          message: "Invalid chat room."
        }, 400);
      }

      if (room === "employees" && member.role !== "employee") {
        return reply({
          success: false,
          message: "This chat is only available to employees."
        }, 403);
      }

      if (operation === "getChatMessages") {
        const result = await db.listDocuments(
          DATABASE_ID,
          COLLECTIONS.chatMessages,
          [
            Query.equal("shopId", member.shopId),
            Query.equal("room", room),
            Query.orderDesc("$createdAt"),
            Query.limit(100)
          ]
        );

        return reply({
          success: true,
          messages: result.documents
        });
      }

      const message = typeof body.message === "string"
        ? body.message.trim()
        : "";

      if (!message || message.length > 2000) {
        return reply({
          success: false,
          message: "Messages must be between 1 and 2000 characters."
        }, 400);
      }

      const saved = await db.createDocument(
        DATABASE_ID,
        COLLECTIONS.chatMessages,
        ID.unique(),
        {
          shopId: member.shopId,
          room,
          senderUserId: member.userId,
          senderName: member.fullName,
          senderRole: member.role,
          message
        }
      );

      return reply({
        success: true,
        message: saved
      });
    }

    // GEMINI AI
    if (operation === "gemini") {
      const member = await getMember();
      const prompt = body.prompt;

      if (!prompt || typeof prompt !== "string") {
        return reply({ success: false, message: "Please provide a prompt." }, 400);
      }

      const answer = await askGemini(
        `You are ShopMaster AI, an assistant for shop ${member.shopId}.
Help with inventory, sales and shop management.
User request: ${prompt}`,
        error
      );

      return reply({ success: true, answer });
    }

    // CREATE PRODUCT
    if (operation === "createProduct") {
      const member = await getMember();

      const {
        productName,
        unit,
        description,
        buyingPrice,
        sellingPrice,
        quantity
      } = body;

      const qty = Number(quantity);
      const buying = Number(buyingPrice);
      const selling = Number(sellingPrice);

      if (
        !productName?.trim() || !unit ||
        !Number.isInteger(qty) || qty < 0 ||
        !Number.isFinite(buying) ||
        !Number.isFinite(selling) ||
        buying < 0 || selling < 0
      ) {
        return reply({ success: false, message: "Invalid product details." }, 400);
      }

      stage = "creating product";
      const product = await db.createDocument(
        DATABASE_ID,
        COLLECTIONS.products,
        ID.unique(),
        {
          shopId: member.shopId,
          productName: productName.trim(),
          unitOfMeasurement: unit,
          description: description || "",
          purchasePrice: buying,
          sellingPrice: selling,
          status: "active",
          quantity: 0,
          createdBy: member.userId
        }
      );

      const barcodes = [];

      stage = "creating stock units";
      for (let i = 0; i < qty; i++) {
        const barcode = ID.unique();

        await db.createDocument(DATABASE_ID, COLLECTIONS.stockUnits, ID.unique(), {
          shopId: member.shopId,
          productId: product.$id,
          barcode,
          status: "available",
          createdBy: member.userId
        });

        barcodes.push(barcode);
      }

      if (qty > 0) {
        await db.updateDocument(
          DATABASE_ID,
          COLLECTIONS.products,
          product.$id,
          { quantity: qty }
        );
      }

      return reply({
        success: true,
        message: "Product saved successfully.",
        productId: product.$id,
        quantity: qty,
        barcodes
      });
    }

    // GET SHOP PRODUCTS
    if (operation === "getProducts") {
      const member = await getMember();

      const result = await db.listDocuments(DATABASE_ID, COLLECTIONS.products, [
        Query.equal("shopId", member.shopId),
        Query.orderDesc("$createdAt"),
        Query.limit(100)
      ]);

      // Keep the field names the app already uses
      const products = result.documents.map((p) => ({
        ...p,
        unit: p.unitOfMeasurement,
        buyingPrice: p.purchasePrice
      }));

      return reply({ success: true, products });
    }

    // ADD MORE STOCK
    if (operation === "addStock") {
      const member = await getMember();

      const { productId, quantity } = body;
      const qty = Number(quantity);

      if (!productId || !Number.isInteger(qty) || qty < 1) {
        return reply({ success: false, message: "Invalid stock quantity." }, 400);
      }

      const product = await db.getDocument(
        DATABASE_ID,
        COLLECTIONS.products,
        productId
      );

      if (product.shopId !== member.shopId) {
        return reply({
          success: false,
          message: "Product not found in your shop."
        }, 403);
      }

      const barcodes = [];

      stage = "creating stock units";
      for (let i = 0; i < qty; i++) {
        const barcode = ID.unique();

        await db.createDocument(DATABASE_ID, COLLECTIONS.stockUnits, ID.unique(), {
          shopId: member.shopId,
          productId,
          barcode,
          status: "available",
          createdBy: member.userId
        });

        barcodes.push(barcode);
      }

      await db.updateDocument(DATABASE_ID, COLLECTIONS.products, productId, {
        quantity: Number(product.quantity || 0) + qty
      });

      return reply({
        success: true,
        message: "Stock added successfully.",
        quantity: qty,
        barcodes
      });
    }

    // EMPLOYEE ACTIVITY
    if (operation === "recordEmployeeActivity") {
      const member = await getMember();

      const { eventType, sessionId } = body;

      if (
        member.role !== "employee" ||
        !["login", "logout"].includes(eventType) ||
        !sessionId ||
        typeof sessionId !== "string" ||
        sessionId.length > 225
      ) {
        return reply({ success: false, message: "Invalid activity details." }, 400);
      }

      stage = "recording activity";
      const activity = await db.createDocument(
        DATABASE_ID,
        COLLECTIONS.employeeActivity,
        ID.unique(),
        {
          shopId: member.shopId,
          userId: member.userId,
          memberId: member.$id,
          employeeName: member.fullName,
          employeeCode: member.employeeCode || "—",
          eventType,
          sessionId
        }
      );

      const admins = await db.listDocuments(DATABASE_ID, COLLECTIONS.members, [
        Query.equal("shopId", member.shopId),
        Query.equal("role", "admin"),
        Query.equal("status", "active"),
        Query.limit(100)
      ]);

      stage = "notifying admins";
      for (const admin of admins.documents) {
        await db.createDocument(
          DATABASE_ID,
          COLLECTIONS.notifications,
          ID.unique(),
          {
            shopId: member.shopId,
            title: eventType === "login" ? "Employee Login" : "Employee Logout",
            message: `${member.fullName} has ${
              eventType === "login" ? "signed in." : "signed out."
            }`,
            notificationType: `employee_${eventType}`,
            isRead: false,
            relatedId: member.$id,
            userId: admin.userId
          }
        );
      }

      return reply({ success: true, activityId: activity.$id });
    }

    // UNKNOWN OPERATION
    return reply({
      success: false,
      message: "Unknown operation: " + operation
    }, 400);
  } catch (err) {
    const cause = err?.cause;

    error("ShopMaster backend error: " + JSON.stringify({
      operation,
      stage,
      name: err?.name,
      message: err?.message || String(err),
      stack: err?.stack,
      cause: cause && {
        name: cause.name,
        message: cause.message,
        code: cause.code,
        errno: cause.errno,
        syscall: cause.syscall,
        hostname: cause.hostname
      }
    }));

    return res.json({
      success: false,
      message: err.message || "Server error."
    }, 500);
  }
};
