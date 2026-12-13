
import {
  Client,
  Users,
  Databases,
  ID,
  Query
} from "node-appwrite";

const DATABASE_ID = "6b1afb670019b078e161";

const COLLECTIONS = {
  shops: "6b1afcf100098fa60cd0",
  members: "6b1b0276001d966453e3"
};

export default async ({ req, res, log, error }) => {
  try {
    const client = new Client()
      .setEndpoint(process.env.APPWRITE_FUNCTION_API_ENDPOINT)
      .setProject(process.env.APPWRITE_FUNCTION_PROJECT_ID)
      .setKey(process.env.SHOPMASTER_API_KEY);

    const users = new Users(client);
    const databases = new Databases(client);

    const body = req.bodyJson || {};
    const { operation } = body;

    const reply = (data, code = 200) =>
      res.json(data, code);

    if (!operation) {
      return reply({
        success: false,
        message: "Missing operation."
      }, 400);
    }

    // =================================
    // REGISTER ADMIN AND SHOP
    // =================================

    if (operation === "registerAdmin") {
      const {
        shopName,
        fullName,
        username,
        email,
        phone,
        gender,
        password
      } = body;

      if (
        !shopName || !fullName || !username ||
        !email || !phone || !gender ||
        !password || password.length < 8
      ) {
        return reply({
          success: false,
          message: "Please complete all required fields. Password must be at least 8 characters."
        }, 400);
      }

      const cleanEmail = email.trim().toLowerCase();

      const existing = await databases.listDocuments(
        DATABASE_ID,
        COLLECTIONS.members,
        [
          Query.equal("username", username.trim()),
          Query.limit(1)
        ]
      );

      if (existing.documents.length) {
        return reply({
          success: false,
          message: "That username is already taken."
        }, 409);
      }

      const user = await users.create(
        ID.unique(),
        cleanEmail,
        phone.trim(),
        password,
        fullName.trim()
      );

      try {
        const shop = await databases.createDocument(
          DATABASE_ID,
          COLLECTIONS.shops,
          ID.unique(),
          {
            ownerId: user.$id,
            shopName: shopName.trim(),
            phone: phone.trim(),
            email: cleanEmail,
            category: "General",
            address: "",
            currency: "UGX",
            logoUrl: "",
            status: "active"
          }
        );

        await databases.createDocument(
          DATABASE_ID,
          COLLECTIONS.members,
          ID.unique(),
          {
            userId: user.$id,
            shopId: shop.$id,
            fullName: fullName.trim(),
            username: username.trim(),
            email: cleanEmail,
            phone: phone.trim(),
            gender,
            role: "admin",
            status: "active",
            permissions: JSON.stringify({
              all: true
            })
          }
        );

        return reply({
          success: true,
          message: "Shop and administrator account created successfully.",
          shopId: shop.$id
        });

      } catch (creationError) {
        // Avoid leaving an orphaned account if shop setup fails.
        try {
          await users.delete(user.$id);
        } catch (cleanupError) {
          error("Account cleanup failed: " + cleanupError.message);
        }

        throw creationError;
      }
    }

    // =================================
    // REGISTER EMPLOYEE
    // =================================

    if (operation === "registerEmployee") {
      const {
        shopId,
        fullName,
        username,
        email,
        phone,
        gender,
        password
      } = body;

      if (
        !shopId || !fullName || !username ||
        !email || !phone || !gender ||
        !password || password.length < 8
      ) {
        return reply({
          success: false,
          message: "Please complete all required fields."
        }, 400);
      }

      const shop = await databases.getDocument(
        DATABASE_ID,
        COLLECTIONS.shops,
        shopId.trim()
      );

      if (shop.status !== "active") {
        return reply({
          success: false,
          message: "This shop is not accepting registrations."
        }, 403);
      }

      const cleanEmail = email.trim().toLowerCase();

      const existing = await databases.listDocuments(
        DATABASE_ID,
        COLLECTIONS.members,
        [
          Query.equal("username", username.trim()),
          Query.limit(1)
        ]
      );

      if (existing.documents.length) {
        return reply({
          success: false,
          message: "That username is already taken."
        }, 409);
      }

      const user = await users.create(
        ID.unique(),
        cleanEmail,
        phone.trim(),
        password,
        fullName.trim()
      );

      try {
        await databases.createDocument(
          DATABASE_ID,
          COLLECTIONS.members,
          ID.unique(),
          {
            userId: user.$id,
            shopId: shop.$id,
            fullName: fullName.trim(),
            username: username.trim(),
            email: cleanEmail,
            phone: phone.trim(),
            gender,
            role: "employee",
            status: "pending",
            permissions: JSON.stringify({})
          }
        );

        return reply({
          success: true,
          message: "Registration submitted. Wait for administrator approval."
        });

      } catch (creationError) {
        try {
          await users.delete(user.$id);
        } catch (cleanupError) {
          error("Account cleanup failed: " + cleanupError.message);
        }

        throw creationError;
      }
    }

    // =================================
    // VERIFY SIGNED-IN MEMBER
    // =================================

    if (operation === "verifyMember") {
      const callerId = req.headers["x-appwrite-user-id"];

      if (!callerId) {
        return reply({
          success: false,
          message: "Please sign in first."
        }, 401);
      }

      const result = await databases.listDocuments(
        DATABASE_ID,
        COLLECTIONS.members,
        [
          Query.equal("userId", callerId),
          Query.limit(1)
        ]
      );

      if (!result.documents.length) {
        return reply({
          success: true,
          member: null
        });
      }

      const member = result.documents[0];

      if (body.role && member.role !== body.role) {
        return reply({
          success: false,
          message: "You are not authorized to access this account."
        }, 403);
      }

      return reply({
        success: true,
        status: member.status,
        member
      });
    }

    // =================================
    // UNKNOWN OPERATION
    // =================================

    return reply({
      success: false,
      message: "Unknown operation: " + operation
    }, 400);

  } catch (err) {
    error("ShopMaster backend error: " + err.message);
    log("ShopMaster operation failed.");

    return res.json({
      success: false,
      message: "The server could not complete this request. Please check the function logs."
    }, 500);
  }
};
