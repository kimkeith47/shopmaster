
export default async ({ req, res, log }) => {
  const corsHeaders = {
    "Access-Control-Allow-Origin": "https://kimkeith47.github.io",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type"
  };

  if (req.method === "OPTIONS") {
    return res.empty(204, corsHeaders);
  }

  if (req.method === "GET") {
    return res.json({
      success: true,
      service: "ShopMaster Registration",
      status: "ready"
    }, 200, corsHeaders);
  }

  if (req.method !== "POST") {
    return res.json({
      success: false,
      message: "Method not allowed"
    }, 405, corsHeaders);
  }

  log("ShopMaster registration endpoint reached.");

  return res.json({
    success: false,
    message: "Registration is not configured yet."
  }, 501, corsHeaders);
};
