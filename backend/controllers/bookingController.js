const { BOOKINGS_FILE } = require("../config/dataFiles");
const { readJson, writeJson, ensureArray } = require("../models/jsonStore");
const {
  calculateDynamicPrice,
  getPricingBreakdown,
} = require("../services/pricingService");

async function getBookings(req, res) {
  try {
    const { id } = req.query;
    const rawBookings = await readJson(BOOKINGS_FILE).catch(() => []);
    const bookings = ensureArray(rawBookings);

    // If specific booking ID requested
    if (id) {
      const booking = bookings.find((b) => Number(b.id) === Number(id));
      if (!booking) {
        return res
          .status(404)
          .json({ error: "Booking not found", success: false });
      }
      return res.json({ success: true, booking });
    }

    // Return all bookings
    return res.json({ bookings });
  } catch (err) {
    return res.status(500).json({ error: "Failed to load bookings" });
  }
}

// Preview pricing before booking
async function previewPrice(req, res) {
  const { roomName, checkin, checkout } = req.body;

  try {
    const breakdown = await getPricingBreakdown(roomName, checkin, checkout);
    return res.json({ success: true, pricing: breakdown });
  } catch (err) {
    const isValidationError =
      err.message === "Invalid check-in or check-out date" ||
      err.message === "Checkout date must be after check-in date";

    return res
      .status(isValidationError ? 400 : 500)
      .json({ error: err.message });
  }
}

async function createBooking(req, res) {
  const { email, roomName, checkin, checkout } = req.body;

  try {
    const finalPrice = await calculateDynamicPrice(roomName, checkin, checkout);

    const rawBookings = await readJson(BOOKINGS_FILE).catch(() => []);
    const bookings = ensureArray(rawBookings);

    const booking = {
      id: bookings.length
        ? Math.max(...bookings.map((b) => Number(b.id) || 0)) + 1
        : 1,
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

    return res.json({ success: true, booking });
  } catch (err) {
    const isValidationError =
      err.message === "Invalid check-in or check-out date" ||
      err.message === "Checkout date must be after check-in date";

    return res
      .status(isValidationError ? 400 : 500)
      .json({ error: err.message });
  }
}

module.exports = {
  getBookings,
  createBooking,
  previewPrice,
};
