const axios = require("axios");
const { BOOKINGS_FILE, PAYMENTS_FILE } = require("../config/dataFiles");
const { readJson, writeJson, ensureArray } = require("../models/jsonStore");
const {
  MPESA_STAGE,
  MPESA_CONFIG,
  normalizeKenyanPhone,
  ensureToken,
  createTimestamp,
  createStkPassword,
} = require("../services/mpesaService");

function parseCallbackPayload(payload) {
  const callback = payload?.Body?.stkCallback || payload?.stkCallback;
  if (!callback) return null;

  const callbackItems = Array.isArray(callback.CallbackMetadata?.Item)
    ? callback.CallbackMetadata.Item
    : [];

  const getMetaValue = (name) => {
    const item = callbackItems.find((entry) => entry?.Name === name);
    return item ? item.Value : null;
  };

  return {
    checkoutRequestId: callback.CheckoutRequestID,
    merchantRequestId: callback.MerchantRequestID,
    resultCode: Number(callback.ResultCode || 1),
    resultDesc: callback.ResultDesc || "Unknown result",
    amount: Number(getMetaValue("Amount") || 0),
    mpesaReceipt: getMetaValue("MpesaReceiptNumber"),
    phone: String(getMetaValue("PhoneNumber") || ""),
  };
}

async function processCallbackPayload(payload) {
  const parsed = parseCallbackPayload(payload);
  if (!parsed) return;

  const {
    checkoutRequestId,
    merchantRequestId,
    resultCode,
    resultDesc,
    amount,
    mpesaReceipt,
    phone,
  } = parsed;

  const rawPayments = await readJson(PAYMENTS_FILE).catch(() => []);
  const payments = ensureArray(rawPayments);

  let payment = payments.find(
    (p) => String(p.checkoutRequestId || "") === String(checkoutRequestId),
  );

  if (!payment) {
    payment = {
      id: payments.length + 1,
      bookingId: null,
      email: null,
      phone: phone || null,
      amount,
      status: "pending",
      checkoutRequestId,
      merchantRequestId,
      provider: "mpesa",
      createdAt: new Date().toISOString(),
    };
    payments.push(payment);
  }

  payment.status = resultCode === 0 ? "completed" : "failed";
  payment.resultCode = resultCode;
  payment.resultDesc = resultDesc;
  payment.mpesaReceipt = mpesaReceipt || null;
  payment.phone = phone || payment.phone || null;
  payment.amount = amount || payment.amount || 0;
  payment.updatedAt = new Date().toISOString();

  await writeJson(PAYMENTS_FILE, payments);

  if (payment.bookingId) {
    const rawBookings = await readJson(BOOKINGS_FILE).catch(() => []);
    const bookings = ensureArray(rawBookings);
    const bookingIndex = bookings.findIndex(
      (b) => Number(b.id) === Number(payment.bookingId),
    );

    if (bookingIndex >= 0) {
      bookings[bookingIndex] = {
        ...bookings[bookingIndex],
        paymentStatus: resultCode === 0 ? "paid" : "failed",
        paymentMethod: "mpesa",
        paymentRef: mpesaReceipt || bookings[bookingIndex].paymentRef || null,
        updatedAt: new Date().toISOString(),
      };

      await writeJson(BOOKINGS_FILE, bookings);
    }
  }
}

async function apiStkPush(req, res) {
  const { phone, bookingId } = req.body;

  let amount = null;
  let normalizedPhone = null;
  let timestamp = null;
  let stage = MPESA_STAGE.INIT;

  try {
    const allowMockMpesa =
      process.env.MPESA_ALLOW_MOCK === "true" ||
      (!process.env.MPESA_ALLOW_MOCK &&
        String(process.env.NODE_ENV).toLowerCase() !== "production");

    const isMpesaConfigured =
      MPESA_CONFIG.CONSUMER_KEY &&
      MPESA_CONFIG.CONSUMER_KEY !== "YOUR_KEY" &&
      MPESA_CONFIG.CONSUMER_SECRET &&
      MPESA_CONFIG.CONSUMER_SECRET !== "YOUR_SECRET" &&
      MPESA_CONFIG.BUSINESS_SHORT_CODE &&
      MPESA_CONFIG.PASS_KEY &&
      MPESA_CONFIG.CALLBACK_URL;

    stage = MPESA_STAGE.VALIDATION;
    if (!bookingId) {
      return res.status(400).json({
        error: "bookingId is required",
        stage: MPESA_STAGE.VALIDATION,
      });
    }

    stage = MPESA_STAGE.BOOKING_LOOKUP;
    const rawBookings = await readJson(BOOKINGS_FILE).catch(() => []);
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
          "Missing M-Pesa config: MPESA_CONSUMER_KEY, MPESA_CONSUMER_SECRET. Add real credentials to .env or enable local mock mode with MPESA_ALLOW_MOCK=true.",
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
        phoneNumber: normalizedPhone,
        customerMessage:
          "M-Pesa mock mode is enabled (MPESA_ALLOW_MOCK=true). No real STK push was sent.",
        pinPromptMessage: `Enter M-Pesa PIN on ${normalizedPhone} to complete payment.`,
        mock: true,
        stage: MPESA_STAGE.DONE,
      });
    }

    stage = MPESA_STAGE.TOKEN_REQUEST;
    const token = await ensureToken();
    stage = MPESA_STAGE.TOKEN_RECEIVED;

    timestamp = createTimestamp();

    stage = MPESA_STAGE.STK_REQUEST_BUILD;
    const password = createStkPassword(timestamp);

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

    // Log full Daraja response for debugging
    console.log("[MPESA STK Response]", JSON.stringify(response.data, null, 2));

    const resultCode = response?.data?.ResponseCode;
    if (resultCode !== "0") {
      const rejectionReason =
        response?.data?.ResponseDescription ||
        response?.data?.CustomerMessage ||
        response?.data?.errorMessage ||
        "Daraja rejected the request";

      console.error("[MPESA STK Rejected]", {
        ResponseCode: response?.data?.ResponseCode,
        ResponseDescription: response?.data?.ResponseDescription,
        CustomerMessage: response?.data?.CustomerMessage,
      });

      return res.status(400).json({
        error: rejectionReason,
        stage,
        mpesa: {
          responseCode: response?.data?.ResponseCode,
          responseDescription: response?.data?.ResponseDescription,
          customerMessage: response?.data?.CustomerMessage,
          errorCode: response?.data?.errorCode,
          errorMessage: response?.data?.errorMessage,
          fullResponse: response?.data,
        },
      });
    }

    const checkoutRequestId = response.data.CheckoutRequestID;
    const merchantRequestId = response.data.MerchantRequestID;

    const rawPayments = await readJson(PAYMENTS_FILE).catch(() => []);
    const payments = ensureArray(rawPayments);

    const existingPaymentIndex = payments.findIndex(
      (p) => String(p.checkoutRequestId || "") === String(checkoutRequestId),
    );

    const paymentRecord = {
      id:
        existingPaymentIndex >= 0
          ? payments[existingPaymentIndex].id
          : payments.length + 1,
      bookingId: booking.id,
      email: booking.email || null,
      phone: normalizedPhone,
      amount,
      status: "pending",
      checkoutRequestId,
      merchantRequestId,
      provider: "mpesa",
      createdAt:
        existingPaymentIndex >= 0
          ? payments[existingPaymentIndex].createdAt
          : new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    if (existingPaymentIndex >= 0) {
      payments[existingPaymentIndex] = {
        ...payments[existingPaymentIndex],
        ...paymentRecord,
      };
    } else {
      payments.push(paymentRecord);
    }

    await writeJson(PAYMENTS_FILE, payments);

    stage = MPESA_STAGE.DONE;
    return res.json({
      success: true,
      checkoutRequestId,
      merchantRequestId,
      customerMessage: response.data.CustomerMessage,
      phoneNumber: normalizedPhone,
      pinPromptMessage: `Enter M-Pesa PIN on ${normalizedPhone} to complete payment.`,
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

    return res.status(status).json({
      error: darajaSpecificMessage || err.message || "Payment failed",
      stage: failedStage,
      mpesa: mpesaData || null,
      darajaRequest: debugPayload,
    });
  }
}

async function apiCallback(req, res) {
  try {
    await processCallbackPayload(req.body);
    return res.json({ ResultCode: 0, ResultDesc: "Accepted" });
  } catch (err) {
    return res.json({ ResultCode: 0, ResultDesc: "Accepted" });
  }
}

async function demoStkPush(req, res) {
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
    const timestamp = createTimestamp();
    const password = createStkPassword(timestamp);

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

    return res.json({
      ...response.data,
      phoneNumber: normalizedPhone,
      pinPromptMessage: `Enter M-Pesa PIN on ${normalizedPhone} to complete payment.`,
    });
  } catch (error) {
    return res.status(error.response?.status || 500).json({
      error: error.response?.data || error.message,
    });
  }
}

function demoCallback(req, res) {
  console.log("M-Pesa Callback:", JSON.stringify(req.body, null, 2));
  return res.json({ ResultCode: 0, ResultDesc: "Accepted" });
}

async function healthCheck(req, res) {
  const { MPESA_CONFIG } = require("../services/mpesaService");

  const credentialsLoaded =
    MPESA_CONFIG.CONSUMER_KEY &&
    MPESA_CONFIG.CONSUMER_KEY !== "YOUR_KEY" &&
    MPESA_CONFIG.CONSUMER_SECRET &&
    MPESA_CONFIG.CONSUMER_SECRET !== "YOUR_SECRET";

  let tokenStatus = "not tested";
  if (credentialsLoaded) {
    try {
      const { ensureToken } = require("../services/mpesaService");
      await ensureToken();
      tokenStatus = "ok";
    } catch (err) {
      tokenStatus = `failed: ${err.message}`;
    }
  } else {
    tokenStatus = "skipped (no credentials)";
  }

  return res.json({
    mpesaMode:
      process.env.MPESA_ALLOW_MOCK === "true"
        ? "mock"
        : credentialsLoaded
          ? "live"
          : "unconfigured",
    shortCode: MPESA_CONFIG.BUSINESS_SHORT_CODE || "not set",
    baseUrl: MPESA_CONFIG.BASE_URL || "not set",
    callbackUrl: MPESA_CONFIG.CALLBACK_URL || "not set",
    consumerKeySet: Boolean(
      MPESA_CONFIG.CONSUMER_KEY && MPESA_CONFIG.CONSUMER_KEY !== "YOUR_KEY",
    ),
    consumerSecretSet: Boolean(
      MPESA_CONFIG.CONSUMER_SECRET &&
      MPESA_CONFIG.CONSUMER_SECRET !== "YOUR_SECRET",
    ),
    passKeySet: Boolean(MPESA_CONFIG.PASS_KEY),
    tokenStatus,
  });
}

async function paymentStatus(req, res) {
  const { checkoutRequestId } = req.params;

  if (!checkoutRequestId) {
    return res.status(400).json({ error: "checkoutRequestId is required" });
  }

  const rawPayments = await readJson(PAYMENTS_FILE).catch(() => []);
  const payments = ensureArray(rawPayments);

  const payment = payments.find(
    (p) => String(p.checkoutRequestId || "") === String(checkoutRequestId),
  );

  if (!payment) {
    return res.status(404).json({ error: "Payment record not found" });
  }

  return res.json({ success: true, payment });
}

async function getPaymentStatus(req, res) {
  const { checkoutRequestId, bookingId } = req.query;

  if (!checkoutRequestId && !bookingId) {
    return res.status(400).json({
      error: "checkoutRequestId or bookingId is required as query parameter",
    });
  }

  try {
    const rawPayments = await readJson(PAYMENTS_FILE).catch(() => []);
    const payments = ensureArray(rawPayments);

    let payment = null;

    if (checkoutRequestId) {
      payment = payments.find(
        (p) => String(p.checkoutRequestId || "") === String(checkoutRequestId),
      );
    } else if (bookingId) {
      payment = payments.find((p) => Number(p.bookingId) === Number(bookingId));
    }

    if (!payment) {
      return res.status(404).json({
        error: "Payment not found",
        status: "not-found",
      });
    }

    return res.json({
      success: true,
      payment: {
        id: payment.id,
        bookingId: payment.bookingId,
        phone: payment.phone,
        amount: payment.amount,
        status: payment.status,
        checkoutRequestId: payment.checkoutRequestId,
        merchantRequestId: payment.merchantRequestId,
        mpesaReceipt: payment.mpesaReceipt || null,
        resultCode: payment.resultCode || null,
        resultDesc: payment.resultDesc || null,
        provider: payment.provider,
        createdAt: payment.createdAt,
        updatedAt: payment.updatedAt,
      },
    });
  } catch (err) {
    return res.status(500).json({
      error: "Failed to get payment status",
    });
  }
}

module.exports = {
  apiStkPush,
  apiCallback,
  getPaymentStatus,
  healthCheck,
  paymentStatus,
  demoStkPush,
  demoCallback,
};
