const express = require("express");
const mpesaController = require("../controllers/mpesaController");

const router = express.Router();

// STK Push - triggers phone prompt (supermarket cashier flow)
router.post("/mpesa/stkpush", mpesaController.apiStkPush);

// Safaricom callback - called after customer enters PIN
router.post("/mpesa/callback", mpesaController.apiCallback);

// Poll payment status by checkoutRequestId or bookingId
router.get("/mpesa/payment-status", mpesaController.getPaymentStatus);

// Health check - verify credentials and token generation
router.get("/mpesa/health", mpesaController.healthCheck);

module.exports = router;
