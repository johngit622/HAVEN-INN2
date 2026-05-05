const MPESA_CONFIG = {
  CONSUMER_KEY:
    process.env.MPESA_CONSUMER_KEY || process.env.CONSUMER_KEY || "YOUR_KEY",
  CONSUMER_SECRET:
    process.env.MPESA_CONSUMER_SECRET ||
    process.env.CONSUMER_SECRET ||
    "YOUR_SECRET",
  BUSINESS_SHORT_CODE:
    process.env.MPESA_SHORT_CODE || process.env.SHORTCODE || "174379",
  PASS_KEY:
    process.env.MPESA_PASSKEY ||
    process.env.PASSKEY ||
    "bfb279f9aa9bdbcf158e97dd1a503b6015d86422693d626324e5e0a9cf220618",
  BASE_URL:
    process.env.MPESA_BASE_URL ||
    process.env.BASE_URL ||
    "https://sandbox.safaricom.co.ke",
  CALLBACK_URL:
    process.env.MPESA_CALLBACK_URL ||
    process.env.CALLBACK_URL ||
    "http://localhost:5000/api/mpesa/callback",
};

const ADMIN_EMAILS = String(process.env.ADMIN_EMAILS || "jngituki@gmail.com")
  .split(",")
  .map((email) => email.trim().toLowerCase())
  .filter(Boolean);

module.exports = {
  MPESA_CONFIG,
  ADMIN_EMAILS,
};
