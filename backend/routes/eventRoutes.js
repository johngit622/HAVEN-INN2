const express = require("express");
const eventController = require("../controllers/eventController");
const { requireAdmin } = require("../middleware/adminAuth");

const router = express.Router();

router.get("/events", eventController.getEvents);
router.post("/events", requireAdmin, eventController.createEvent);
router.delete("/events/:id", requireAdmin, eventController.deleteEvent);

module.exports = router;
