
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
  members: "6b1b0276001d966453e3",
  employeeActivity: "6b1b056f002c3dc25316",
  notifications: "6b1b14bf00085dd54e63"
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
            permissions: JSON.stringify({ all: true })
          }
        );

        return reply({
          success: true,
          message: "Shop and administrator account created successfully.",
          shopId: shop.$id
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
    // RECORD EMPLOYEE LOGIN / LOGOUT
    // =================================

    if (operation === "recordEmployeeActivity") {
      const callerId = req.headers["x-appwrite-user-id"];

      if (!callerId) {
        return reply({
          success: false,
          message: "Authentication required."
        }, 401);
      }

      const { eventType, sessionId } = body;

      if (
        !["login", "logout"].includes(eventType) ||
        !sessionId ||
        typeof sessionId !== "string" ||
        sessionId.length > 225
      ) {
        return reply({
          success: false,
          message: "Invalid activity details."
        }, 400);
      }

      // Identify the member using the authenticated account.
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
          success: false,
          message: "Member account not found."
        }, 404);
      }

      const member = result.documents[0];

      if (
        member.role !== "employee" ||
        member.status !== "active"
      ) {
        return reply({
          success: false,
          message: "Only active employees can record this activity."
        }, 403);
      }

      // Record the activity in the employeeActivity collection.
      const activity = await databases.createDocument(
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

      // Find active administrators of this employee's shop.
      const admins = await databases.listDocuments(
        DATABASE_ID,
        COLLECTIONS.members,
        [
          Query.equal("shopId", member.shopId),
          Query.equal("role", "admin"),
          Query.equal("status", "active"),
          Query.limit(100)
        ]
      );

      const title = eventType === "login"
        ? "Employee Login"
        : "Employee Logout";

      const message =
        `${member.fullName} (${member.employeeCode || "No employee ID"}) ` +
        (eventType === "login"
          ? "has signed in."
          : "has signed out.");

      // Notify every active administrator in the same shop.
      let notificationsCreated = 0;

      for (const admin of admins.documents) {
        await databases.createDocument(
          DATABASE_ID,
          COLLECTIONS.notifications,
          ID.unique(),
          {
            shopId: member.shopId,
            title,
            message,
            notificationType: `employee_${eventType}`,
            isRead: false,
            relatedId: member.$id,
            userId: admin.userId
          }
        );

        notificationsCreated++;
      }

      log(
        `Employee ${eventType} recorded for member ${member.$id}.`
      );

      return reply({
        success: true,
        message: "Employee activity recorded.",
        activityId: activity.$id,
        notificationsCreated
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
