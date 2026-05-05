const express = require("express");
const cors = require("cors");
const path = require("path");
require("dotenv").config();

const { CLIENT_DIR } = require("./backend/config/dataFiles");

const authRoutes = require("./backend/routes/authRoutes");
const roomRoutes = require("./backend/routes/roomRoutes");
const eventRoutes = require("./backend/routes/eventRoutes");
const bookingRoutes = require("./backend/routes/bookingRoutes");
const mpesaRoutes = require("./backend/routes/mpesaRoutes");
const demoRoutes = require("./backend/routes/demoRoutes");

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json());
app.use(express.static(CLIENT_DIR));
app.use("/admin-app", express.static(path.join(__dirname, "admin-app")));

// API routes
app.use("/api", authRoutes);
app.use("/api", roomRoutes);
app.use("/api", eventRoutes);
app.use("/api", bookingRoutes);
app.use("/api", mpesaRoutes);

// Standalone demo routes
app.use("/", demoRoutes);

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
