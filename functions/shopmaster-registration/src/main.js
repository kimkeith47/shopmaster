
export default async ({ req, res, log }) => {
  res.header("Access-Control-Allow-Origin", "https://kimkeith47.github.io");
  res.header("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.header("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") {
    return res.empty();
  }

  if (req.method === "GET") {
    return res.json({
      success: true,
      service: "ShopMaster Registration",
      status: "ready"
    });
  }

  if (req.method !== "POST") {
    return res.json({
      success: false,
      message: "Method not allowed"
    }, 405);
  }

  log("ShopMaster registration endpoint reached.");

  return res.json({
    success: false,
    message: "Registration is not configured yet."
  }, 501);
};
