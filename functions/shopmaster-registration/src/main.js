
import { randomUUID } from "node:crypto";

const ENDPOINT = "https://fra.cloud.appwrite.io/v1";
const PROJECT_ID = "6b1af8c1001d3a774a33";
const DATABASE_ID = "6b1afb670019b078e161";

const COLLECTIONS = {
  shops: "6b1afcf100098fa60cd0",
  members: "6b1b0276001d966453e3",
  products: "6b1b0a110011adcd213d",
  stockUnits: "6b1b0c6f001305fcc245",
  sales: "6b1b0d820009cdf4dc5c"
};

const ALLOWED_ORIGIN = "https://kimkeith47.github.io";

// --------------------------------------------------
// APPWRITE REST HELPER
// --------------------------------------------------

async function appwriteRequest(
  path,
  method,
  apiKey = null,
  body = null,
  extraHeaders = {}
) {
  const requestHeaders = {
    "X-Appwrite-Project": PROJECT_ID,
    "Content-Type": "application/json",
    ...extraHeaders
  };

  // Only send the API key when one is provided.
  if (apiKey) {
    requestHeaders["X-Appwrite-Key"] = apiKey;
  }

  const options = {
    method,
    headers: requestHeaders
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

// --------------------------------------------------
// HELPERS
// --------------------------------------------------

function cleanString(value) {
  return typeof value === "string" ? value.trim() : "";
}

function validEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function validUsername(username) {
  return /^[a-z0-9_.-]{3,100}$/.test(username);
}

function queryParam(attribute, value) {
  const query = {
    method: "equal",
    attribute,
    values: [value]
  };

  return "queries[]=" + encodeURIComponent(
    JSON.stringify(query)
  );
}

async function listDocuments(
  apiKey,
  collectionId,
  filters = []
) {
  const queryString = filters.length
    ? "?" + filters.join("&") + "&limit=100"
    : "?limit=100";

  return appwriteRequest(
    `/databases/${DATABASE_ID}/collections/${collectionId}/documents${queryString}`,
    "GET",
    apiKey
  );
}

async function listStockUnitDocuments(apiKey, shopId, productId = "", status = "available") {
  const filters = [queryParam("shopId", shopId), queryParam("status", status)];
  if (productId) filters.push(queryParam("productId", productId));
  const documents = [];
  let cursor = "";
  while (true) {
    const cursorQuery = cursor ? `&cursorAfter=${encodeURIComponent(cursor)}` : "";
    const result = await appwriteRequest(
      `/databases/${DATABASE_ID}/collections/${COLLECTIONS.stockUnits}/documents?${filters.join("&")}&limit=100${cursorQuery}`,
      "GET",
      apiKey
    );
    const page = result.documents || [];
    documents.push(...page);
    if (page.length < 100) return documents;
    const nextCursor = page[page.length - 1].$id;
    if (!nextCursor || nextCursor === cursor) {
      throw new Error("Unable to continue reading stock-unit records.");
    }
    cursor = nextCursor;
  }
}

async function createStockUnitDocuments(apiKey, product, count, createdBy, log) {
  const created = [];
  try {
    for (let index = 0; index < count; index += 1) {
      const unitId = randomUUID();
      const unit = await appwriteRequest(
        `/databases/${DATABASE_ID}/collections/${COLLECTIONS.stockUnits}/documents`,
        "POST",
        apiKey,
        {
          documentId: unitId,
          data: {
            shopId: product.shopId,
            productId: product.$id,
            barcode: `SM${unitId.replaceAll("-", "").toUpperCase()}`,
            status: "available",
            printed: false,
            createdBy
          },
          permissions: [`read("user:${createdBy}")`]
        }
      );
      created.push(unit);
    }
    return created;
  } catch (error) {
    let rollbackFailed = false;
    for (const unit of created) {
      try {
        await appwriteRequest(
          `/databases/${DATABASE_ID}/collections/${COLLECTIONS.stockUnits}/documents/${encodeURIComponent(unit.$id)}`,
          "DELETE",
          apiKey
        );
      } catch (rollbackError) {
        rollbackFailed = true;
        log(`Stock-unit creation rollback failed for ${unit.$id}: ${rollbackError.message}`);
      }
    }
    if (rollbackFailed) {
      const rollbackError = new Error(
        "Barcode generation failed and some unused barcodes could not be removed."
      );
      rollbackError.status = 500;
      throw rollbackError;
    }
    throw error;
  }
}

async function syncAvailableStockUnits(apiKey, shopId, productId, targetCount, createdBy, log) {
  const units = await listStockUnitDocuments(apiKey, shopId, productId);
  const available = units
    .filter(unit => unit.status === "available")
    .sort((a, b) => String(a.$createdAt).localeCompare(String(b.$createdAt)));

  if (available.length < targetCount) {
    const created = await createStockUnitDocuments(
      apiKey,
      { $id: productId, shopId },
      targetCount - available.length,
      createdBy,
      log
    );
    return [...available, ...created];
  }

  if (available.length > targetCount) {
    const surplus = available.slice(targetCount);
    const voided = [];
    try {
      for (const unit of surplus) {
        await appwriteRequest(
          `/databases/${DATABASE_ID}/collections/${COLLECTIONS.stockUnits}/documents/${encodeURIComponent(unit.$id)}`,
          "PATCH",
          apiKey,
          { data: { status: "void" } }
        );
        voided.push(unit);
      }
    } catch (error) {
      let rollbackFailed = false;
      for (const unit of voided) {
        try {
          await appwriteRequest(
            `/databases/${DATABASE_ID}/collections/${COLLECTIONS.stockUnits}/documents/${encodeURIComponent(unit.$id)}`,
            "PATCH",
            apiKey,
            { data: { status: "available" } }
          );
        } catch (rollbackError) {
          rollbackFailed = true;
          log(`Stock-unit quantity rollback failed for ${unit.$id}: ${rollbackError.message}`);
        }
      }
      if (rollbackFailed) {
        const rollbackError = new Error(
          "Stock adjustment failed and some barcodes could not be restored."
        );
        rollbackError.status = 500;
        throw rollbackError;
      }
      throw error;
    }
    return available.slice(0, targetCount);
  }

  return available;
}

function authorizationError(message) {
  const err = new Error(message);
  err.status = 403;
  return err;
}

// --------------------------------------------------
// VERIFY AUTHENTICATED USER
// --------------------------------------------------

async function verifyUser(jwt) {
  if (!jwt || typeof jwt !== "string") {
    const err = new Error(
      "Please sign in before continuing."
    );

    err.status = 401;
    throw err;
  }

  // JWT authentication only. Do not send the API key here.
  return appwriteRequest(
    "/account",
    "GET",
    null,
    null,
    {
      "X-Appwrite-JWT": jwt
    }
  );
}

// --------------------------------------------------
// VERIFY SHOP ADMIN
// --------------------------------------------------

async function verifyAdmin(apiKey, jwt, shopId = "") {
  const account = await verifyUser(jwt);

  const filters = [
    queryParam("userId", account.$id)
  ];

  if (shopId) {
    filters.push(queryParam("shopId", shopId));
  }

  const result = await listDocuments(
    apiKey,
    COLLECTIONS.members,
    filters
  );

  const memberships = result.documents || [];

  const membership = memberships.find(member =>
    ["owner", "admin"].includes(member.role) &&
    member.status === "active" &&
    (!shopId || member.shopId === shopId)
  );

  if (!membership) {
    throw authorizationError(
      "You do not have permission to access this shop."
    );
  }

  return {
    account,
    membership
  };
}

async function verifyShopMember(apiKey, jwt, shopId = "") {
  const account = await verifyUser(jwt);
  const filters = [queryParam("userId", account.$id)];

  if (shopId) {
    filters.push(queryParam("shopId", shopId));
  }

  const result = await listDocuments(
    apiKey,
    COLLECTIONS.members,
    filters
  );
  const membership = (result.documents || []).find(member =>
    member.status === "active" &&
    ["owner", "admin", "employee"].includes(member.role) &&
    (!shopId || member.shopId === shopId)
  );

  if (!membership) {
    throw authorizationError(
      "You do not have active access to this shop."
    );
  }

  return { account, membership };
}

// --------------------------------------------------
// VERIFY ADMIN LOGIN
// --------------------------------------------------

async function getShopCurrency(apiKey, shopId) {
  const shop = await appwriteRequest(
    `/databases/${DATABASE_ID}/collections/${COLLECTIONS.shops}/documents/${encodeURIComponent(shopId)}`,
    "GET",
    apiKey
  );
  return cleanString(shop.currency).toUpperCase() || "UGX";
}

async function verifyAdminLogin(apiKey, jwt) {
  const result = await verifyAdmin(apiKey, jwt);
  const currency = await getShopCurrency(apiKey, result.membership.shopId);

  return {
    status: 200,
    body: {
      success: true,
      message: "Administrator authentication successful.",
      userId: result.account.$id,
      email: result.account.email,
      name: result.account.name,
      shopId: result.membership.shopId,
      role: result.membership.role,
      fullName: result.membership.fullName,
      currency
    }
  };
}

async function verifyEmployeeLogin(apiKey, jwt) {
  const result = await verifyShopMember(apiKey, jwt);

  if (result.membership.role !== "employee") {
    throw authorizationError(
      "This account does not have employee access."
    );
  }
  const currency = await getShopCurrency(apiKey, result.membership.shopId);

  return {
    status: 200,
    body: {
      success: true,
      message: "Employee authentication successful.",
      userId: result.account.$id,
      email: result.account.email,
      name: result.account.name,
      shopId: result.membership.shopId,
      role: result.membership.role,
      fullName: result.membership.fullName,
      currency
    }
  };
}

function productData(data) {
  const name = cleanString(data.name);
  const sku = cleanString(data.sku);
  const category = cleanString(data.category);
  const unit = cleanString(data.unit);
  const price = Number(data.price);
  const quantity = Number(data.quantity);
  const reorderLevel = Number(data.reorderLevel);

  if (
    !name || !sku || !category || !unit ||
    !Number.isFinite(price) || price < 0 ||
    !Number.isInteger(quantity) || quantity < 0 ||
    !Number.isInteger(reorderLevel) || reorderLevel < 0
  ) {
    const err = new Error(
      "Enter a name, SKU, category, unit, valid price, and whole-number stock values."
    );
    err.status = 400;
    throw err;
  }

  if (
    name.length > 225 ||
    sku.length > 100 ||
    category.length > 100 ||
    unit.length > 30
  ) {
    const err = new Error("One or more product fields are too long.");
    err.status = 400;
    throw err;
  }

  return { name, sku, category, unit, price, quantity, reorderLevel };
}

async function manageInventory(data, apiKey, jwt, operation, log) {
  const shopId = cleanString(data.shopId);

  if (!shopId) {
    const err = new Error("Shop ID is required.");
    err.status = 400;
    throw err;
  }

  const { account, membership } = await verifyShopMember(
    apiKey,
    jwt,
    shopId
  );

  if (
    !["listProducts", "listStockUnits"].includes(operation) &&
    !["owner", "admin"].includes(membership.role)
  ) {
    throw authorizationError(
      "Only shop administrators can change inventory."
    );
  }

  if (operation === "listProducts") {
    const result = await listDocuments(
      apiKey,
      COLLECTIONS.products,
      [queryParam("shopId", shopId)]
    );
    const products = result.documents || [];
    if (["owner", "admin"].includes(membership.role)) {
      for (const product of products) {
        await syncAvailableStockUnits(
          apiKey,
          shopId,
          product.$id,
          Number(product.quantity) || 0,
          account.$id,
          log
        );
      }
    }

    return {
      status: 200,
      body: { success: true, products }
    };
  }

  if (operation === "listStockUnits") {
    const units = await listStockUnitDocuments(
      apiKey,
      shopId,
      cleanString(data.productId)
    );
    return {
      status: 200,
      body: { success: true, stockUnits: units }
    };
  }

  const collectionId = COLLECTIONS.products;

  if (operation === "createProduct") {
    const values = productData(data);
    const productId = randomUUID();
    await appwriteRequest(
      `/databases/${DATABASE_ID}/collections/${collectionId}/documents`,
      "POST",
      apiKey,
      {
        documentId: productId,
        data: { ...values, quantity: 0, shopId, createdBy: account.$id },
        permissions: [
          `read("user:${account.$id}")`,
          `update("user:${account.$id}")`,
          `delete("user:${account.$id}")`
        ]
      }
    );

    let units = [];
    try {
      units = await syncAvailableStockUnits(
        apiKey,
        shopId,
        productId,
        values.quantity,
        account.$id,
        log
      );
      const product = await appwriteRequest(
        `/databases/${DATABASE_ID}/collections/${collectionId}/documents/${encodeURIComponent(productId)}`,
        "PATCH",
        apiKey,
        { data: { quantity: values.quantity } }
      );
      return {
        status: 201,
        body: { success: true, product, stockUnits: units }
      };
    } catch (caughtError) {
      for (const unit of units) {
        try {
          await appwriteRequest(
            `/databases/${DATABASE_ID}/collections/${COLLECTIONS.stockUnits}/documents/${encodeURIComponent(unit.$id)}`,
            "DELETE",
            apiKey
          );
        } catch (rollbackError) {
          log(`Barcode rollback failed for ${unit.$id}: ${rollbackError.message}`);
        }
      }
      try {
        await appwriteRequest(
          `/databases/${DATABASE_ID}/collections/${collectionId}/documents/${encodeURIComponent(productId)}`,
          "DELETE",
          apiKey
        );
      } catch (rollbackError) {
        log(`Product rollback failed for ${productId}: ${rollbackError.message}`);
      }
      throw caughtError;
    }

  }

  if (operation === "markStockUnitsPrinted") {
    if (!Array.isArray(data.stockUnitIds) ||
        data.stockUnitIds.length < 1 ||
        data.stockUnitIds.length > 500) {
      const err = new Error("Select the barcode labels to mark as printed.");
      err.status = 400;
      throw err;
    }

    const unitIds = [...new Set(data.stockUnitIds.map(cleanString).filter(Boolean))];
    const updatedUnits = [];
    for (const unitId of unitIds) {
      const unitPath =
        `/databases/${DATABASE_ID}/collections/${COLLECTIONS.stockUnits}/documents/` +
        encodeURIComponent(unitId);
      const unit = await appwriteRequest(unitPath, "GET", apiKey);
      if (unit.shopId !== shopId || unit.status !== "available") {
        const err = new Error("Only available barcodes in this shop can be printed.");
        err.status = 409;
        throw err;
      }
      if (unit.printed) {
        updatedUnits.push(unit);
        continue;
      }
      updatedUnits.push(await appwriteRequest(
        unitPath,
        "PATCH",
        apiKey,
        { data: { printed: true } }
      ));
    }
    return {
      status: 200,
      body: { success: true, stockUnits: updatedUnits, message: "Barcode labels marked as printed." }
    };
  }

  const productId = cleanString(data.productId);
  if (!productId) {
    const err = new Error("Product ID is required.");
    err.status = 400;
    throw err;
  }

  const productPath =
    `/databases/${DATABASE_ID}/collections/${collectionId}/documents/` +
    encodeURIComponent(productId);
  const existing = await appwriteRequest(productPath, "GET", apiKey);

  if (existing.shopId !== shopId) {
    const err = new Error("Product not found in this shop.");
    err.status = 404;
    throw err;
  }

  if (operation === "updateProduct") {
    const values = productData(data);
    const previousQuantity = Number(existing.quantity) || 0;
    await syncAvailableStockUnits(
      apiKey,
      shopId,
      productId,
      values.quantity,
      account.$id,
      log
    );
    let product;
    try {
      product = await appwriteRequest(
        productPath,
        "PATCH",
        apiKey,
        { data: values }
      );
    } catch (error) {
      try {
        await syncAvailableStockUnits(
          apiKey,
          shopId,
          productId,
          previousQuantity,
          account.$id,
          log
        );
      } catch (rollbackError) {
        error.message = `${error.message} Stock barcode rollback also failed: ${rollbackError.message}`;
      }
      throw error;
    }

    return {
      status: 200,
      body: { success: true, product }
    };
  }

  if (operation === "deleteProduct") {
    const units = await listStockUnitDocuments(apiKey, shopId, productId);
    const availableUnits = units.filter(unit => unit.status === "available");
    const voidedUnits = [];
    try {
      for (const unit of availableUnits) {
        await appwriteRequest(
          `/databases/${DATABASE_ID}/collections/${COLLECTIONS.stockUnits}/documents/${encodeURIComponent(unit.$id)}`,
          "PATCH",
          apiKey,
          { data: { status: "void" } }
        );
        voidedUnits.push(unit);
      }
      await appwriteRequest(productPath, "DELETE", apiKey);
    } catch (error) {
      for (const unit of voidedUnits) {
        try {
          await appwriteRequest(
            `/databases/${DATABASE_ID}/collections/${COLLECTIONS.stockUnits}/documents/${encodeURIComponent(unit.$id)}`,
            "PATCH",
            apiKey,
            { data: { status: "available" } }
          );
        } catch (rollbackError) {
          log(`Product deletion stock rollback failed for ${unit.$id}: ${rollbackError.message}`);
        }
      }
      throw error;
    }

    return {
      status: 200,
      body: { success: true, message: "Product deleted." }
    };
  }

  const err = new Error("Unknown inventory operation.");
  err.status = 400;
  throw err;
}

async function manageSales(data, apiKey, jwt, operation, log) {
  const shopId = cleanString(data.shopId);
  if (!shopId) {
    const err = new Error("Shop ID is required.");
    err.status = 400;
    throw err;
  }

  const { account, membership } = await verifyShopMember(apiKey, jwt, shopId);
  const currency = await getShopCurrency(apiKey, shopId);

  if (operation === "listSales") {
    const result = await listDocuments(
      apiKey,
      COLLECTIONS.sales,
      [queryParam("shopId", shopId)]
    );
    return {
      status: 200,
      body: { success: true, sales: result.documents || [] }
    };
  }

  if (operation !== "createSale") {
    const err = new Error("Unknown sales operation.");
    err.status = 400;
    throw err;
  }

  const allowedPaymentMethods = [
    "cash",
    "visa",
    "mastercard",
    "credit_card",
    "mobile_money",
    "airtel_money"
  ];
  const paymentMethod = cleanString(data.paymentMethod);
  if (!allowedPaymentMethods.includes(paymentMethod)) {
    const err = new Error("Choose a supported payment method.");
    err.status = 400;
    throw err;
  }

  if (!Array.isArray(data.items) || data.items.length < 1 || data.items.length > 50) {
    const err = new Error("Add at least one product to the sale.");
    err.status = 400;
    throw err;
  }

  const itemsByProduct = new Map();
  const allUnitIds = new Set();
  for (const item of data.items) {
    const productId = cleanString(item?.productId);
    const unitIds = Array.isArray(item?.stockUnitIds)
      ? item.stockUnitIds.map(cleanString).filter(Boolean)
      : [];
    if (!productId || unitIds.length < 1 || unitIds.length > 500) {
      const err = new Error("Each sale item must include its scanned stock-unit barcodes.");
      err.status = 400;
      throw err;
    }
    for (const unitId of unitIds) {
      if (allUnitIds.has(unitId)) {
        const err = new Error("A barcode can only be used once in a sale.");
        err.status = 400;
        throw err;
      }
      allUnitIds.add(unitId);
      if (allUnitIds.size > 500) {
        const err = new Error("A single sale can include at most 500 individually scanned units.");
        err.status = 400;
        throw err;
      }
    }
    const existing = itemsByProduct.get(productId) || [];
    itemsByProduct.set(productId, [...existing, ...unitIds]);
  }

  const saleItems = [];
  for (const [productId, unitIds] of itemsByProduct) {
    const product = await appwriteRequest(
      `/databases/${DATABASE_ID}/collections/${COLLECTIONS.products}/documents/${encodeURIComponent(productId)}`,
      "GET",
      apiKey
    );
    if (product.shopId !== shopId) {
      const err = new Error("A product in this sale does not belong to this shop.");
      err.status = 404;
      throw err;
    }
    const quantity = unitIds.length;
    if (Number(product.quantity) < quantity) {
      const err = new Error(`Not enough stock for ${product.name}.`);
      err.status = 409;
      throw err;
    }

    const units = [];
    for (const unitId of unitIds) {
      const stockUnit = await appwriteRequest(
        `/databases/${DATABASE_ID}/collections/${COLLECTIONS.stockUnits}/documents/${encodeURIComponent(unitId)}`,
        "GET",
        apiKey
      );
      if (stockUnit.shopId !== shopId ||
          stockUnit.productId !== productId ||
          stockUnit.status !== "available") {
        const err = new Error("A scanned barcode is already sold or unavailable.");
        err.status = 409;
        throw err;
      }
      units.push(stockUnit);
    }

    saleItems.push({
      productId,
      name: product.name,
      sku: product.sku,
      unit: product.unit,
      quantity,
      unitPrice: Number(product.price),
      lineTotal: Math.round(Number(product.price) * quantity * 100) / 100,
      stockBefore: Number(product.quantity),
      stockUnitIds: unitIds,
      barcodes: units.map(stockUnit => stockUnit.barcode)
    });
  }

  const total = Math.round(
    saleItems.reduce((sum, item) => sum + item.lineTotal, 0) * 100
  ) / 100;
  const amountPaid = Math.round(Number(data.amountPaid) * 100) / 100;
  if (!Number.isFinite(amountPaid) || amountPaid < total) {
    const err = new Error("The amount received must cover the sale total.");
    err.status = 400;
    throw err;
  }
  if (paymentMethod !== "cash" && amountPaid !== total) {
    const err = new Error("For card and mobile payments, enter the exact sale total.");
    err.status = 400;
    throw err;
  }

  const updatedProducts = [];
  const updatedUnits = [];
  const saleId = randomUUID();
  const soldAt = new Date().toISOString();
  try {
    for (const item of saleItems) {
      const productPath =
        `/databases/${DATABASE_ID}/collections/${COLLECTIONS.products}/documents/` +
        encodeURIComponent(item.productId);
      await appwriteRequest(productPath, "PATCH", apiKey, {
        data: { quantity: item.stockBefore - item.quantity }
      });
      updatedProducts.push(item);

      for (const stockUnitId of item.stockUnitIds) {
        const stockUnitPath =
          `/databases/${DATABASE_ID}/collections/${COLLECTIONS.stockUnits}/documents/` +
          encodeURIComponent(stockUnitId);
        const stockUnit = await appwriteRequest(
          stockUnitPath,
          "PATCH",
          apiKey,
          {
            data: {
              status: "sold",
              saleId,
              soldBy: account.$id,
              soldAt
            }
          }
        );
        updatedUnits.push(stockUnit);
      }
    }

    const sale = await appwriteRequest(
      `/databases/${DATABASE_ID}/collections/${COLLECTIONS.sales}/documents`,
      "POST",
      apiKey,
      {
        documentId: saleId,
        data: {
          shopId,
          soldBy: account.$id,
          soldByName: membership.fullName || account.name || account.email,
          items: JSON.stringify(saleItems.map(({
            stockBefore,
            stockUnitIds,
            ...item
          }) => item)),
          total,
          amountPaid: paymentMethod === "cash" ? amountPaid : total,
          changeDue: paymentMethod === "cash"
            ? Math.round((amountPaid - total) * 100) / 100
            : 0,
          currency,
          paymentMethod
        },
        permissions: [`read("user:${account.$id}")`]
      }
    );

    return {
      status: 201,
      body: {
        success: true,
        sale,
        message: "Sale completed.",
        changeDue: sale.changeDue
      }
    };
  } catch (error) {
    let rollbackFailed = false;
    for (const unit of updatedUnits.reverse()) {
      try {
        await appwriteRequest(
          `/databases/${DATABASE_ID}/collections/${COLLECTIONS.stockUnits}/documents/${encodeURIComponent(unit.$id)}`,
          "PATCH",
          apiKey,
          {
            data: {
              status: "available",
              saleId: "",
              soldBy: "",
              soldAt: ""
            }
          }
        );
      } catch (rollbackError) {
        rollbackFailed = true;
        log(`Sale barcode rollback failed for ${unit.$id}: ${rollbackError.message}`);
      }
    }
    for (const item of updatedProducts.reverse()) {
      try {
        await appwriteRequest(
          `/databases/${DATABASE_ID}/collections/${COLLECTIONS.products}/documents/${encodeURIComponent(item.productId)}`,
          "PATCH",
          apiKey,
          { data: { quantity: item.stockBefore } }
        );
      } catch (rollbackError) {
        rollbackFailed = true;
        log(`Sale inventory rollback failed for ${item.productId}: ${rollbackError.message}`);
      }
    }
    if (rollbackFailed) {
      const err = new Error(
        "Sale failed and inventory could not be fully restored. Contact your shop administrator."
      );
      err.status = 500;
      throw err;
    }
    throw error;
  }
}

// --------------------------------------------------
// REGISTER OWNER AND SHOP
// --------------------------------------------------

async function registerOwner(data, apiKey, log) {
  const fullName = cleanString(data.fullName);
  const username = cleanString(data.username).toLowerCase();
  const email = cleanString(data.email).toLowerCase();
  const password = data.password;
  const phone = cleanString(data.phone);
  const gender = cleanString(data.gender);
  const shopName = cleanString(data.shopName);
  const category = cleanString(data.category);
  const address = cleanString(data.address);
  const currency = cleanString(data.currency).toUpperCase();

  const required = [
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
    !required.every(value =>
      typeof value === "string" &&
      value.trim().length > 0
    )
  ) {
    return {
      status: 400,
      body: {
        success: false,
        message: "Please complete all required fields."
      }
    };
  }

  if (password.length < 8 || password.length > 256) {
    return {
      status: 400,
      body: {
        success: false,
        message: "Password must be between 8 and 256 characters."
      }
    };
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
    return {
      status: 400,
      body: {
        success: false,
        message: "One or more fields exceed the allowed length."
      }
    };
  }

  if (!validEmail(email) || !validUsername(username)) {
    return {
      status: 400,
      body: {
        success: false,
        message: "Check your email address and username."
      }
    };
  }

  let userId = null;
  let shopId = null;

  try {
    log("Creating owner account.");

    userId = randomUUID();

    await appwriteRequest(
      "/users",
      "POST",
      apiKey,
      {
        userId,
        email,
        password,
        name: fullName
      }
    );

    log("Owner account created.");

    const shop = await appwriteRequest(
      `/databases/${DATABASE_ID}/collections/${COLLECTIONS.shops}/documents`,
      "POST",
      apiKey,
      {
        documentId: randomUUID(),
        data: {
          ownerId: userId,
          shopName,
          phone,
          email,
          category,
          address,
          currency,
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

    log("Shop created.");

    await appwriteRequest(
      `/databases/${DATABASE_ID}/collections/${COLLECTIONS.members}/documents`,
      "POST",
      apiKey,
      {
        documentId: randomUUID(),
        data: {
          userId,
          shopId,
          fullName,
          username,
          email,
          phone,
          gender,
          role: "owner",
          status: "active",
          permissions: "owner"
        },
        permissions: [
          `read("user:${userId}")`
        ]
      }
    );

    log("Owner membership created.");

    return {
      status: 201,
      body: {
        success: true,
        message: "ShopMaster registration completed successfully.",
        userId,
        shopId
      }
    };

  } catch (err) {
    log("Owner registration failed: " + err.message);

    if (shopId) {
      try {
        await appwriteRequest(
          `/databases/${DATABASE_ID}/collections/${COLLECTIONS.shops}/documents/${shopId}`,
          "DELETE",
          apiKey
        );
      } catch (rollbackError) {
        log("Shop rollback failed: " + rollbackError.message);
      }
    }

    if (userId) {
      try {
        await appwriteRequest(
          `/users/${userId}`,
          "DELETE",
          apiKey
        );
      } catch (rollbackError) {
        log("User rollback failed: " + rollbackError.message);
      }
    }

    throw err;
  }
}

// --------------------------------------------------
// REGISTER EMPLOYEE
// --------------------------------------------------

async function registerEmployee(data, apiKey, log) {
  const fullName = cleanString(data.fullName);
  const username = cleanString(data.username).toLowerCase();
  const email = cleanString(data.email).toLowerCase();
  const phone = cleanString(data.phone);
  const gender = cleanString(data.gender);
  const shopId = cleanString(data.shopId);
  const password = data.password;

  if (
    !fullName ||
    !username ||
    !email ||
    !phone ||
    !shopId ||
    typeof password !== "string" ||
    password.length < 8 ||
    password.length > 256
  ) {
    return {
      status: 400,
      body: {
        success: false,
        message: "Complete all required employee registration fields."
      }
    };
  }

  if (
    fullName.length > 225 ||
    username.length > 100 ||
    email.length > 225 ||
    phone.length > 30 ||
    gender.length > 50
  ) {
    return {
      status: 400,
      body: {
        success: false,
        message: "One or more fields exceed the allowed length."
      }
    };
  }

  if (!validEmail(email) || !validUsername(username)) {
    return {
      status: 400,
      body: {
        success: false,
        message: "Check your email address and username."
      }
    };
  }

  const shop = await appwriteRequest(
    `/databases/${DATABASE_ID}/collections/${COLLECTIONS.shops}/documents/${encodeURIComponent(shopId)}`,
    "GET",
    apiKey
  );

  if (shop.status !== "active") {
    return {
      status: 400,
      body: {
        success: false,
        message: "This shop is not accepting employee registrations."
      }
    };
  }

  let userId = null;

  try {
    log("Creating employee account.");

    userId = randomUUID();

    await appwriteRequest(
      "/users",
      "POST",
      apiKey,
      {
        userId,
        email,
        password,
        name: fullName
      }
    );

    log("Employee account created.");

    await appwriteRequest(
      `/databases/${DATABASE_ID}/collections/${COLLECTIONS.members}/documents`,
      "POST",
      apiKey,
      {
        documentId: randomUUID(),
        data: {
          userId,
          shopId,
          fullName,
          username,
          email,
          phone,
          gender,
          role: "employee",
          status: "pending",
          permissions: "employee"
        },
        permissions: [
          `read("user:${userId}")`
        ]
      }
    );

    log("Employee application created.");

    return {
      status: 201,
      body: {
        success: true,
        message: "Registration submitted. Wait for shop admin approval.",
        userId,
        shopId,
        status: "pending"
      }
    };

  } catch (err) {
    if (userId) {
      try {
        await appwriteRequest(
          `/users/${userId}`,
          "DELETE",
          apiKey
        );
      } catch (rollbackError) {
        log("Employee account rollback failed: " + rollbackError.message);
      }
    }

    throw err;
  }
}

// --------------------------------------------------
// EMPLOYEE MANAGEMENT
// --------------------------------------------------

async function manageEmployees(data, apiKey, log, jwt) {
  const operation = data.operation;
  const shopId = cleanString(data.shopId);
  const memberId = cleanString(data.memberId);

  if (!shopId) {
    return {
      status: 400,
      body: {
        success: false,
        message: "Shop ID is required."
      }
    };
  }

  // Verify the signed-in administrator for this shop.
  await verifyAdmin(apiKey, jwt, shopId);

  // LIST EMPLOYEES

  if (operation === "listEmployees") {
    const result = await listDocuments(
      apiKey,
      COLLECTIONS.members,
      [
        queryParam("shopId", shopId),
        queryParam("role", "employee")
      ]
    );

    return {
      status: 200,
      body: {
        success: true,
        employees: result.documents
      }
    };
  }

  if (!memberId) {
    return {
      status: 400,
      body: {
        success: false,
        message: "Employee membership ID is required."
      }
    };
  }

  const member = await appwriteRequest(
    `/databases/${DATABASE_ID}/collections/${COLLECTIONS.members}/documents/${encodeURIComponent(memberId)}`,
    "GET",
    apiKey
  );

  if (
    member.shopId !== shopId ||
    member.role !== "employee"
  ) {
    return {
      status: 404,
      body: {
        success: false,
        message: "Employee not found in this shop."
      }
    };
  }

  // APPROVE

  if (operation === "approveEmployee") {
    if (member.status !== "pending") {
      return {
        status: 400,
        body: {
          success: false,
          message: "Only pending employees can be approved."
        }
      };
    }

    const updated = await appwriteRequest(
      `/databases/${DATABASE_ID}/collections/${COLLECTIONS.members}/documents/${encodeURIComponent(memberId)}`,
      "PATCH",
      apiKey,
      {
        data: {
          status: "active"
        }
      }
    );

    return {
      status: 200,
      body: {
        success: true,
        message: "Employee approved.",
        employee: updated
      }
    };
  }

  // REJECT

  if (operation === "rejectEmployee") {
    if (member.status !== "pending") {
      return {
        status: 400,
        body: {
          success: false,
          message: "Only pending applications can be rejected."
        }
      };
    }

    const updated = await appwriteRequest(
      `/databases/${DATABASE_ID}/collections/${COLLECTIONS.members}/documents/${encodeURIComponent(memberId)}`,
      "PATCH",
      apiKey,
      {
        data: {
          status: "rejected"
        }
      }
    );

    return {
      status: 200,
      body: {
        success: true,
        message: "Employee application rejected.",
        employee: updated
      }
    };
  }

  // SUSPEND

  if (operation === "suspendEmployee") {
    if (member.status !== "active") {
      return {
        status: 400,
        body: {
          success: false,
          message: "Only active employees can be suspended."
        }
      };
    }

    const updated = await appwriteRequest(
      `/databases/${DATABASE_ID}/collections/${COLLECTIONS.members}/documents/${encodeURIComponent(memberId)}`,
      "PATCH",
      apiKey,
      {
        data: {
          status: "suspended"
        }
      }
    );

    return {
      status: 200,
      body: {
        success: true,
        message: "Employee suspended.",
        employee: updated
      }
    };
  }

  // RESTORE

  if (operation === "restoreEmployee") {
    if (member.status !== "suspended") {
      return {
        status: 400,
        body: {
          success: false,
          message: "Only suspended employees can be restored."
        }
      };
    }

    const updated = await appwriteRequest(
      `/databases/${DATABASE_ID}/collections/${COLLECTIONS.members}/documents/${encodeURIComponent(memberId)}`,
      "PATCH",
      apiKey,
      {
        data: {
          status: "active"
        }
      }
    );

    return {
      status: 200,
      body: {
        success: true,
        message: "Employee access restored.",
        employee: updated
      }
    };
  }

  // REMOVE MEMBERSHIP

  if (operation === "removeEmployee") {
    await appwriteRequest(
      `/databases/${DATABASE_ID}/collections/${COLLECTIONS.members}/documents/${encodeURIComponent(memberId)}`,
      "DELETE",
      apiKey
    );

    log("Employee membership removed: " + memberId);

    return {
      status: 200,
      body: {
        success: true,
        message: "Employee removed from this shop."
      }
    };
  }

  return {
    status: 400,
    body: {
      success: false,
      message: "Unknown employee management operation."
    }
  };
}

// --------------------------------------------------
// MAIN FUNCTION
// --------------------------------------------------

export default async ({ req, res, log, error }) => {
  const headers = {
    "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, X-Appwrite-Project, X-Appwrite-JWT",
    "Content-Type": "application/json"
  };

  if (req.method === "OPTIONS") {
    return res.empty(204, headers);
  }

  if (req.method === "GET") {
    return res.json({
      success: true,
      service: "ShopMaster Inventory, Sales and Team Management",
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
      message: "ShopMaster service is not configured."
    }, 500, headers);
  }

  try {
    const data = req.bodyJson || {};
    const operation = data.operation || "registerOwner";

    // This JWT is supplied by Appwrite when an authenticated
    // user invokes the function through the Appwrite SDK.
    const jwt =
      req.headers?.["x-appwrite-user-jwt"] ||
      req.headers?.["X-Appwrite-User-JWT"] ||
      null;

    log("Operation requested: " + operation);

    let result;

    if (operation === "registerOwner") {
      result = await registerOwner(data, apiKey, log);

    } else if (operation === "registerEmployee") {
      result = await registerEmployee(data, apiKey, log);

    } else if (operation === "verifyAdmin") {
      result = await verifyAdminLogin(apiKey, jwt);

    } else if (operation === "verifyEmployee") {
      result = await verifyEmployeeLogin(apiKey, jwt);

    } else if (
      [
        "listProducts",
        "listStockUnits",
        "createProduct",
        "updateProduct",
        "deleteProduct",
        "markStockUnitsPrinted"
      ].includes(operation)
    ) {
      result = await manageInventory(
        data,
        apiKey,
        jwt,
        operation,
        log
      );

    } else if (["listSales", "createSale"].includes(operation)) {
      result = await manageSales(
        data,
        apiKey,
        jwt,
        operation,
        log
      );

    } else if (
      [
        "approveEmployee",
        "rejectEmployee",
        "suspendEmployee",
        "restoreEmployee",
        "removeEmployee",
        "listEmployees"
      ].includes(operation)
    ) {
      result = await manageEmployees(
        data,
        apiKey,
        log,
        jwt
      );

    } else {
      return res.json({
        success: false,
        message: "Unknown operation."
      }, 400, headers);
    }

    return res.json(
      result.body,
      result.status,
      headers
    );

  } catch (err) {
    error(
      "SHOPMASTER FUNCTION ERROR: " +
      (err.message || "Unknown error")
    );

    error("ERROR TYPE: " + (err.type || "Unknown"));
    error("ERROR STATUS: " + (err.status || "Unknown"));

    const status =
      Number.isInteger(err.status) && err.status >= 400 && err.status <= 599
        ? err.status
        : 400;

    return res.json({
      success: false,
      message: err.message || "ShopMaster operation failed."
    }, status, headers);
  }
};
