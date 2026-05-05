const express = require("express");
const mpesaController = require("../controllers/mpesaController");

const router = express.Router();

router.post("/stkpush", mpesaController.demoStkPush);
router.post("/callback", mpesaController.demoCallback);

module.exports = router;
