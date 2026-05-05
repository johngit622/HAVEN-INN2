const { ADMIN_EMAILS } = require("../config/appConfig");

function isAdminEmail(email) {
  const normalizedEmail = String(email || "")
    .trim()
    .toLowerCase();
  return Boolean(normalizedEmail) && ADMIN_EMAILS.includes(normalizedEmail);
}

function requireAdmin(req, res, next) {
  const headerEmail = req.headers["x-user-email"];
  const bodyEmail = req.body && req.body.email;
  const queryEmail = req.query && req.query.email;

  const email = String(headerEmail || bodyEmail || queryEmail || "")
    .trim()
    .toLowerCase();

  if (!isAdminEmail(email)) {
    return res.status(403).json({ error: "Admin access required" });
  }

  next();
}

module.exports = {
  isAdminEmail,
  requireAdmin,
};
