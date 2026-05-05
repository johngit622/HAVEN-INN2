const axios = require("axios");
const { MPESA_CONFIG } = require("../config/appConfig");

const MPESA_STAGE = {
  INIT: "init",
  VALIDATION: "validation",
  BOOKING_LOOKUP: "booking_lookup",
  PHONE_NORMALIZATION: "phone_normalization",
  TOKEN_REQUEST: "token_request",
  TOKEN_RECEIVED: "token_received",
  STK_REQUEST_BUILD: "stk_request_build",
  STK_REQUEST_SEND: "stk_request_send",
  STK_RESPONSE_RECEIVED: "stk_response_received",
  DONE: "done",
};

let token = null;
let tokenExpiry = 0;

function normalizeKenyanPhone(phone) {
  const raw = String(phone || "").trim();

  if (!raw) {
    throw new Error("Phone number is required");
  }

  let normalized = raw.replace(/\s+/g, "");

  if (normalized.startsWith("+")) {
    normalized = normalized.slice(1);
  }

  if (/^07\d{8}$/.test(normalized) || /^01\d{8}$/.test(normalized)) {
    normalized = `254${normalized.slice(1)}`;
  }

  if (!/^254\d{9}$/.test(normalized)) {
    throw new Error("Invalid phone number format. Use 2547XXXXXXXX");
  }

  return normalized;
}

function validateMpesaConfig() {
  const missing = [];

  if (!MPESA_CONFIG.CONSUMER_KEY || MPESA_CONFIG.CONSUMER_KEY === "YOUR_KEY") {
    missing.push("MPESA_CONSUMER_KEY");
  }

  if (
    !MPESA_CONFIG.CONSUMER_SECRET ||
    MPESA_CONFIG.CONSUMER_SECRET === "YOUR_SECRET"
  ) {
    missing.push("MPESA_CONSUMER_SECRET");
  }

  if (!MPESA_CONFIG.BUSINESS_SHORT_CODE) {
    missing.push("MPESA_SHORT_CODE");
  }

  if (!MPESA_CONFIG.PASS_KEY) {
    missing.push("MPESA_PASSKEY");
  }

  if (!MPESA_CONFIG.CALLBACK_URL) {
    missing.push("MPESA_CALLBACK_URL");
  }

  if (missing.length) {
    throw new Error(`Missing M-Pesa config: ${missing.join(", ")}`);
  }
}

async function getToken() {
  const auth = Buffer.from(
    `${MPESA_CONFIG.CONSUMER_KEY}:${MPESA_CONFIG.CONSUMER_SECRET}`,
  ).toString("base64");

  try {
    const res = await axios.get(
      `${MPESA_CONFIG.BASE_URL}/oauth/v1/generate?grant_type=client_credentials`,
      { headers: { Authorization: `Basic ${auth}` } },
    );

    token = res.data.access_token;
    tokenExpiry = Date.now() + Number(res.data.expires_in || 0) * 1000;
    return token;
  } catch (err) {
    const status = err.response?.status || 500;
    const details = err.response?.data || null;
    const wrappedError = new Error("Failed to get M-Pesa access token");
    wrappedError.status = status;
    wrappedError.stage = MPESA_STAGE.TOKEN_REQUEST;
    wrappedError.mpesa = details;
    throw wrappedError;
  }
}

async function ensureToken() {
  if (!token || Date.now() >= tokenExpiry) {
    return getToken();
  }
  return token;
}

function createTimestamp() {
  const now = new Date();
  return [
    now.getUTCFullYear(),
    String(now.getUTCMonth() + 1).padStart(2, "0"),
    String(now.getUTCDate()).padStart(2, "0"),
    String(now.getUTCHours()).padStart(2, "0"),
    String(now.getUTCMinutes()).padStart(2, "0"),
    String(now.getUTCSeconds()).padStart(2, "0"),
  ].join("");
}

function createStkPassword(timestamp) {
  return Buffer.from(
    `${MPESA_CONFIG.BUSINESS_SHORT_CODE}${MPESA_CONFIG.PASS_KEY}${timestamp}`,
  ).toString("base64");
}

module.exports = {
  MPESA_STAGE,
  MPESA_CONFIG,
  normalizeKenyanPhone,
  validateMpesaConfig,
  ensureToken,
  createTimestamp,
  createStkPassword,
};
