const path = require("path");

const ROOT_DIR = path.join(__dirname, "..", "..");
const CLIENT_DIR = path.join(ROOT_DIR, "client");
const DATA_DIR = path.join(ROOT_DIR, "data");

module.exports = {
  ROOT_DIR,
  CLIENT_DIR,
  DATA_DIR,
  USERS_FILE: path.join(DATA_DIR, "users.json"),
  BOOKINGS_FILE: path.join(DATA_DIR, "bookings.json"),
  ROOMS_FILE: path.join(DATA_DIR, "rooms.json"),
  EVENTS_FILE: path.join(DATA_DIR, "events.json"),
  PAYMENTS_FILE: path.join(DATA_DIR, "payments.json"),
};
