const express = require("express");
const authController = require("../controllers/authController");

const router = express.Router();

router.post("/register", authController.register);
router.post("/login", authController.login);
router.get("/auth/admin-status", authController.adminStatus);
router.post("/forgot-password", authController.forgotPassword);

module.exports = router;
