const express = require("express");
const path = require("path");
const fs = require("fs").promises;
const axios = require("axios");
const cors = require("cors");
require("dotenv").config();

const app = express();
const PORT = process.env.PORT || 5000;

const CLIENT_DIR = path.join(__dirname, "client");
const DATA_DIR = path.join(__dirname, "data");

const USERS_FILE = path.join(DATA_DIR, "users.json");
const BOOKINGS_FILE = path.join(DATA_DIR, "bookings.json");
const ROOMS_FILE = path.join(DATA_DIR, "rooms.json");
const EVENTS_FILE = path.join(DATA_DIR, "events.json");
const PAYMENTS_FILE = path.join(DATA_DIR, "payments.json");

app.use(cors());
app.use(express.json());
app.use(express.static(CLIENT_DIR));

/* ==============================
   M-PESA CONFIG
============================== */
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

/* ==============================
   TOKEN HANDLING
============================== */
let token = null;
let tokenExpiry = 0;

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
    return await getToken();
  }
  return token;
}

/* ==============================
   FILE HELPERS
============================== */
const readJson = (file) => fs.readFile(file, "utf8").then(JSON.parse);
const writeJson = (file, data) =>
  fs.writeFile(file, JSON.stringify(data, null, 2));

function ensureArray(value) {
  return Array.isArray(value) ? value : [];
}

/* ==============================
   🔥 DYNAMIC PRICING ENGINE
============================== */
function isWeekend(date) {
  const d = new Date(date).getDay();
  return d === 0 || d === 6;
}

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

function parseDateOnly(value) {
  const d = new Date(`${value}T00:00:00`);
  if (Number.isNaN(d.getTime())) return null;
  d.setHours(0, 0, 0, 0);
  return d;
}

function validateStayDates(checkin, checkout) {
  const start = parseDateOnly(checkin);
  const end = parseDateOnly(checkout);

  if (!start || !end) {
    throw new Error("Invalid check-in or check-out date");
  }

  if (end <= start) {
    throw new Error("Checkout date must be after check-in date");
  }

  return { start, end };
}

async function calculateDynamicPrice(roomName, checkin, checkout) {
  const rooms = await readJson(ROOMS_FILE);
  const events = await readJson(EVENTS_FILE);

  const room = rooms.find((r) => r.name === roomName);
  if (!room) throw new Error("Room not found");

  const { start, end } = validateStayDates(checkin, checkout);

  const normalizedEvents = ensureArray(events)
    .map((event) => {
      const eventStart = parseDateOnly(event.start);
      const eventEnd = parseDateOnly(event.end);
      const factor = Number(event.factor);

      if (!eventStart || !eventEnd || Number.isNaN(factor)) return null;
      if (eventEnd < eventStart) return null;
      if (factor < 0) return null;

      return { eventStart, eventEnd, factor };
    })
    .filter(Boolean);

  let total = 0;
  let current = new Date(start);

  while (current < end) {
    let price = Number(room.price) || 0;

    // Weekend boost
    if (isWeekend(current)) price *= 1.2;

    // Event boost
    normalizedEvents.forEach(({ eventStart, eventEnd, factor }) => {
      if (current >= eventStart && current <= eventEnd) {
        price *= 1 + factor;
      }
    });

    total += price;
    current.setDate(current.getDate() + 1);
  }

  return Math.round(total);
}

/* ==============================
   🧩 ADD THIS (YOUR FIXED PRICE PREVIEW)
============================== */
app.post("/api/price-preview", async (req, res) => {
  try {
    const { roomName, checkin, checkout } = req.body;

    if (!roomName || !checkin || !checkout) {
      return res.status(400).json({ error: "Missing data" });
    }

    const price = await calculateDynamicPrice(roomName, checkin, checkout);

    res.json({ price });
  } catch (err) {
    const isValidationError =
      err.message === "Invalid check-in or check-out date" ||
      err.message === "Checkout date must be after check-in date";

    res.status(isValidationError ? 400 : 500).json({ error: err.message });
  }
});

/* ==============================
   ROOMS
============================== */
app.get("/api/rooms", async (req, res) => {
  res.json({ rooms: await readJson(ROOMS_FILE) });
});

/* ==============================
   EVENTS
============================== */
app.get("/api/events", async (req, res) => {
  res.json({ events: await readJson(EVENTS_FILE) });
});

app.post("/api/events", async (req, res) => {
  const rawEvents = await readJson(EVENTS_FILE);
  const events = ensureArray(rawEvents);

  const newEvent = {
    id: events.length + 1,
    ...req.body,
  };

  events.push(newEvent);
  await writeJson(EVENTS_FILE, events);

  res.json({ success: true, event: newEvent });
});

/* ==============================
   AUTH (REGISTER / LOGIN)
============================== */
app.post("/api/register", async (req, res) => {
  try {
    const { email, password, confirmPassword } = req.body || {};

    const normalizedEmail = String(email || "")
      .trim()
      .toLowerCase();
    const normalizedPassword = String(password || "");
    const normalizedConfirmPassword = String(confirmPassword || "");

    if (!normalizedEmail || !normalizedPassword || !normalizedConfirmPassword) {
      return res
        .status(400)
        .json({ error: "Email, password, and confirm password are required" });
    }

    if (!/^\S+@\S+\.\S+$/.test(normalizedEmail)) {
      return res.status(400).json({ error: "Invalid email format" });
    }

    if (normalizedPassword.length < 6) {
      return res
        .status(400)
        .json({ error: "Password must be at least 6 characters" });
    }

    if (normalizedPassword !== normalizedConfirmPassword) {
      return res.status(400).json({ error: "Passwords do not match" });
    }

    const rawUsers = await readJson(USERS_FILE).catch(() => []);
    const users = ensureArray(rawUsers);

    const exists = users.some(
      (u) =>
        String(u.email || "")
          .trim()
          .toLowerCase() === normalizedEmail,
    );

    if (exists) {
      return res.status(409).json({ error: "User already exists" });
    }

    const newUser = {
      email: normalizedEmail,
      password: normalizedPassword,
      createdAt: new Date().toISOString(),
    };

    users.push(newUser);
    await writeJson(USERS_FILE, users);

    return res.json({
      success: true,
      user: { email: newUser.email },
    });
  } catch (err) {
    return res.status(500).json({ error: "Failed to register user" });
  }
});

app.post("/api/login", async (req, res) => {
  try {
    const { email, password } = req.body || {};

    const normalizedEmail = String(email || "")
      .trim()
      .toLowerCase();
    const normalizedPassword = String(password || "");

    if (!normalizedEmail || !normalizedPassword) {
      return res.status(400).json({ error: "Email and password are required" });
    }

    const rawUsers = await readJson(USERS_FILE).catch(() => []);
    const users = ensureArray(rawUsers);

    const user = users.find(
      (u) =>
        String(u.email || "")
          .trim()
          .toLowerCase() === normalizedEmail,
    );

    if (!user || String(user.password || "") !== normalizedPassword) {
      return res.status(401).json({ error: "Invalid email or password" });
    }

    return res.json({
      success: true,
      user: { email: user.email },
    });
  } catch (err) {
    return res.status(500).json({ error: "Failed to login" });
  }
});

app.post("/api/forgot-password", async (req, res) => {
  try {
    const { email, newPassword, confirmPassword } = req.body || {};

    const normalizedEmail = String(email || "")
      .trim()
      .toLowerCase();
    const normalizedNewPassword = String(newPassword || "");
    const normalizedConfirmPassword = String(confirmPassword || "");

    if (
      !normalizedEmail ||
      !normalizedNewPassword ||
      !normalizedConfirmPassword
    ) {
      return res.status(400).json({
        error: "Email, new password, and confirm password are required",
      });
    }

    if (!/^\S+@\S+\.\S+$/.test(normalizedEmail)) {
      return res.status(400).json({ error: "Invalid email format" });
    }

    if (normalizedNewPassword.length < 6) {
      return res
        .status(400)
        .json({ error: "Password must be at least 6 characters" });
    }

    if (normalizedNewPassword !== normalizedConfirmPassword) {
      return res.status(400).json({ error: "Passwords do not match" });
    }

    const rawUsers = await readJson(USERS_FILE).catch(() => []);
    const users = ensureArray(rawUsers);

    const userIndex = users.findIndex(
      (u) =>
        String(u.email || "")
          .trim()
          .toLowerCase() === normalizedEmail,
    );

    if (userIndex === -1) {
      return res.status(404).json({ error: "User not found" });
    }

    users[userIndex] = {
      ...users[userIndex],
      password: normalizedNewPassword,
      updatedAt: new Date().toISOString(),
    };

    await writeJson(USERS_FILE, users);

    return res.json({
      success: true,
      message:
        "Password reset successful. Please login with your new password.",
    });
  } catch (err) {
    return res.status(500).json({ error: "Failed to reset password" });
  }
});

/* ==============================
   BOOKINGS
============================== */
app.get("/api/bookings", async (req, res) => {
  try {
    const rawBookings = await readJson(BOOKINGS_FILE);
    const bookings = ensureArray(rawBookings);
    res.json({ bookings });
  } catch (err) {
    res.status(500).json({ error: "Failed to load bookings" });
  }
});

app.post("/api/bookings", async (req, res) => {
  const { email, roomName, checkin, checkout } = req.body;

  try {
    const finalPrice = await calculateDynamicPrice(roomName, checkin, checkout);

    const rawBookings = await readJson(BOOKINGS_FILE);
    const bookings = ensureArray(rawBookings);

    const booking = {
      id: bookings.length + 1,
      email,
      roomName,
      checkin,
      checkout,
      finalPrice,
      paymentStatus: "pending",
      createdAt: new Date().toISOString(),
    };

    bookings.push(booking);
    await writeJson(BOOKINGS_FILE, bookings);

    res.json({ success: true, booking });
  } catch (err) {
    const isValidationError =
      err.message === "Invalid check-in or check-out date" ||
      err.message === "Checkout date must be after check-in date";

    res.status(isValidationError ? 400 : 500).json({ error: err.message });
  }
});

/* ==============================
   M-PESA STK PUSH
============================== */
app.post("/api/mpesa/stkpush", async (req, res) => {
  const { phone, bookingId } = req.body;

  let amount = null;
  let normalizedPhone = null;
  let timestamp = null;
  let stage = MPESA_STAGE.INIT;

  try {
    const allowMockMpesa = process.env.MPESA_ALLOW_MOCK === "true";
    const isMpesaConfigured =
      MPESA_CONFIG.CONSUMER_KEY &&
      MPESA_CONFIG.CONSUMER_KEY !== "YOUR_KEY" &&
      MPESA_CONFIG.CONSUMER_SECRET &&
      MPESA_CONFIG.CONSUMER_SECRET !== "YOUR_SECRET";

    stage = MPESA_STAGE.VALIDATION;
    if (!bookingId) {
      return res.status(400).json({
        error: "bookingId is required",
        stage: MPESA_STAGE.VALIDATION,
      });
    }

    stage = MPESA_STAGE.BOOKING_LOOKUP;
    const rawBookings = await readJson(BOOKINGS_FILE);
    const bookings = ensureArray(rawBookings);
    const booking = bookings.find((b) => b.id == bookingId);

    if (!booking) {
      return res.status(404).json({
        error: "Booking not found",
        stage: MPESA_STAGE.BOOKING_LOOKUP,
      });
    }

    amount = Math.round(Number(booking.finalPrice) || 0);
    if (amount <= 0) {
      return res.status(400).json({
        error: "Invalid booking amount for M-Pesa payment",
        stage: MPESA_STAGE.BOOKING_LOOKUP,
      });
    }

    stage = MPESA_STAGE.PHONE_NORMALIZATION;
    normalizedPhone = normalizeKenyanPhone(phone);

    if (!isMpesaConfigured && !allowMockMpesa) {
      return res.status(500).json({
        error:
          "Missing M-Pesa config: MPESA_CONSUMER_KEY, MPESA_CONSUMER_SECRET. Add real credentials to .env (or set MPESA_ALLOW_MOCK=true only for local testing).",
        stage: MPESA_STAGE.VALIDATION,
      });
    }

    if (!isMpesaConfigured && allowMockMpesa) {
      const checkoutRequestId = `MOCK-${Date.now()}`;
      const merchantRequestId = `MOCK-MERCHANT-${Date.now()}`;

      const rawPayments = await readJson(PAYMENTS_FILE).catch(() => []);
      const payments = ensureArray(rawPayments);

      payments.push({
        id: payments.length + 1,
        bookingId: booking.id,
        phone: normalizedPhone,
        amount,
        status: "mock-success",
        checkoutRequestId,
        merchantRequestId,
        provider: "mpesa-mock",
        createdAt: new Date().toISOString(),
      });
      await writeJson(PAYMENTS_FILE, payments);

      booking.paymentStatus = "paid";
      booking.paymentMethod = "mpesa-mock";
      booking.paymentRef = checkoutRequestId;

      const updatedBookings = bookings.map((b) =>
        b.id == booking.id ? booking : b,
      );
      await writeJson(BOOKINGS_FILE, updatedBookings);

      return res.json({
        success: true,
        checkoutRequestId,
        merchantRequestId,
        customerMessage:
          "M-Pesa mock mode is enabled (MPESA_ALLOW_MOCK=true). No real STK push was sent.",
        mock: true,
        stage: MPESA_STAGE.DONE,
      });
    }

    stage = MPESA_STAGE.TOKEN_REQUEST;
    const token = await ensureToken();
    stage = MPESA_STAGE.TOKEN_RECEIVED;

    const now = new Date();
    timestamp = [
      now.getUTCFullYear(),
      String(now.getUTCMonth() + 1).padStart(2, "0"),
      String(now.getUTCDate()).padStart(2, "0"),
      String(now.getUTCHours()).padStart(2, "0"),
      String(now.getUTCMinutes()).padStart(2, "0"),
      String(now.getUTCSeconds()).padStart(2, "0"),
    ].join("");

    stage = MPESA_STAGE.STK_REQUEST_BUILD;
    const password = Buffer.from(
      `${MPESA_CONFIG.BUSINESS_SHORT_CODE}${MPESA_CONFIG.PASS_KEY}${timestamp}`,
    ).toString("base64");

    const payload = {
      BusinessShortCode: MPESA_CONFIG.BUSINESS_SHORT_CODE,
      Password: password,
      Timestamp: timestamp,
      TransactionType: "CustomerPayBillOnline",
      Amount: amount,
      PartyA: normalizedPhone,
      PartyB: MPESA_CONFIG.BUSINESS_SHORT_CODE,
      PhoneNumber: normalizedPhone,
      CallBackURL: MPESA_CONFIG.CALLBACK_URL,
      AccountReference: `Booking-${bookingId}`,
      TransactionDesc: "Room Booking",
    };

    stage = MPESA_STAGE.STK_REQUEST_SEND;
    const response = await axios.post(
      `${MPESA_CONFIG.BASE_URL}/mpesa/stkpush/v1/processrequest`,
      payload,
      { headers: { Authorization: `Bearer ${token}` } },
    );

    stage = MPESA_STAGE.STK_RESPONSE_RECEIVED;
    const resultCode = response?.data?.ResponseCode;
    if (resultCode !== "0") {
      return res.status(400).json({
        error: "M-Pesa rejected STK push request",
        stage,
        mpesa: {
          responseCode: response?.data?.ResponseCode,
          responseDescription: response?.data?.ResponseDescription,
          customerMessage: response?.data?.CustomerMessage,
        },
      });
    }

    stage = MPESA_STAGE.DONE;
    res.json({
      success: true,
      checkoutRequestId: response.data.CheckoutRequestID,
      merchantRequestId: response.data.MerchantRequestID,
      customerMessage: response.data.CustomerMessage,
      stage,
    });
  } catch (err) {
    const status = err.status || err.response?.status || 500;
    const mpesaData = err.mpesa || err.response?.data || null;
    const failedStage = err.stage || stage;

    const debugPayload =
      status === 400 || status === 401 || status === 403
        ? {
            stage: failedStage,
            BusinessShortCode: MPESA_CONFIG.BUSINESS_SHORT_CODE,
            Timestamp: timestamp,
            TransactionType: "CustomerPayBillOnline",
            Amount: amount,
            PartyA: normalizedPhone,
            PartyB: MPESA_CONFIG.BUSINESS_SHORT_CODE,
            PhoneNumber: normalizedPhone,
            CallBackURL: MPESA_CONFIG.CALLBACK_URL,
            AccountReference: `Booking-${bookingId}`,
            TransactionDesc: "Room Booking",
          }
        : { stage: failedStage };

    const darajaSpecificMessage =
      mpesaData?.errorMessage ||
      mpesaData?.error_description ||
      mpesaData?.ResponseDescription ||
      mpesaData?.CustomerMessage ||
      null;

    res.status(status).json({
      error: darajaSpecificMessage || err.message || "Payment failed",
      stage: failedStage,
      mpesa: mpesaData || null,
      darajaRequest: debugPayload,
    });
  }
});

/* ==============================
   STANDALONE M-PESA DEMO ROUTES
============================== */
app.post("/stkpush", async (req, res) => {
  try {
    const { phone, amount } = req.body;

    const numericAmount = Math.round(Number(amount) || 0);
    if (!phone || numericAmount <= 0) {
      return res.status(400).json({
        error: "Phone and valid amount are required",
      });
    }

    const normalizedPhone = normalizeKenyanPhone(phone);

    const token = await ensureToken();

    const now = new Date();
    const timestamp = [
      now.getUTCFullYear(),
      String(now.getUTCMonth() + 1).padStart(2, "0"),
      String(now.getUTCDate()).padStart(2, "0"),
      String(now.getUTCHours()).padStart(2, "0"),
      String(now.getUTCMinutes()).padStart(2, "0"),
      String(now.getUTCSeconds()).padStart(2, "0"),
    ].join("");

    const password = Buffer.from(
      `${MPESA_CONFIG.BUSINESS_SHORT_CODE}${MPESA_CONFIG.PASS_KEY}${timestamp}`,
    ).toString("base64");

    const response = await axios.post(
      `${MPESA_CONFIG.BASE_URL}/mpesa/stkpush/v1/processrequest`,
      {
        BusinessShortCode: MPESA_CONFIG.BUSINESS_SHORT_CODE,
        Password: password,
        Timestamp: timestamp,
        TransactionType: "CustomerPayBillOnline",
        Amount: numericAmount,
        PartyA: normalizedPhone,
        PartyB: MPESA_CONFIG.BUSINESS_SHORT_CODE,
        PhoneNumber: normalizedPhone,
        CallBackURL: MPESA_CONFIG.CALLBACK_URL,
        AccountReference: "HTMLProject",
        TransactionDesc: "Payment for Services",
      },
      {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      },
    );

    res.json(response.data);
  } catch (error) {
    res.status(error.response?.status || 500).json({
      error: error.response?.data || error.message,
    });
  }
});

app.post("/callback", (req, res) => {
  console.log("M-Pesa Callback:", JSON.stringify(req.body, null, 2));
  res.json({ ResultCode: 0, ResultDesc: "Accepted" });
});

/* ==============================
   START SERVER
============================== */
app.listen(PORT, () =>
  console.log(`Server running on http://localhost:${PORT}`),
);
