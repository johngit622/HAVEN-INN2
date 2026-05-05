const express = require("express");
const roomController = require("../controllers/roomController");
const { requireAdmin } = require("../middleware/adminAuth");

const router = express.Router();

router.post("/price-preview", roomController.pricePreview);
router.get("/rooms", roomController.getRooms);
router.post("/rooms", requireAdmin, roomController.createRoom);
router.put("/rooms/:id", requireAdmin, roomController.updateRoom);
router.delete("/rooms/:id", requireAdmin, roomController.deleteRoom);

module.exports = router;
