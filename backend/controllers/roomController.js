const { ROOMS_FILE } = require("../config/dataFiles");
const { readJson, writeJson, ensureArray } = require("../models/jsonStore");
const { calculateDynamicPrice } = require("../services/pricingService");

async function pricePreview(req, res) {
  try {
    const { roomName, checkin, checkout } = req.body;

    if (!roomName || !checkin || !checkout) {
      return res.status(400).json({ error: "Missing data" });
    }

    const price = await calculateDynamicPrice(roomName, checkin, checkout);
    return res.json({ price });
  } catch (err) {
    const isValidationError =
      err.message === "Invalid check-in or check-out date" ||
      err.message === "Checkout date must be after check-in date";

    return res.status(isValidationError ? 400 : 500).json({ error: err.message });
  }
}

async function getRooms(req, res) {
  try {
    const rawRooms = await readJson(ROOMS_FILE).catch(() => []);
    return res.json({ rooms: ensureArray(rawRooms) });
  } catch (err) {
    return res.status(500).json({ error: "Failed to load rooms" });
  }
}

async function createRoom(req, res) {
  try {
    const { name, price, description, image } = req.body || {};

    const normalizedName = String(name || "").trim();
    const numericPrice = Math.round(Number(price) || 0);
    const normalizedDescription = String(description || "").trim();
    const normalizedImage = String(image || "").trim();

    if (!normalizedName || numericPrice <= 0) {
      return res
        .status(400)
        .json({ error: "Room name and valid price are required" });
    }

    const rawRooms = await readJson(ROOMS_FILE).catch(() => []);
    const rooms = ensureArray(rawRooms);

    const exists = rooms.some(
      (r) =>
        String(r.name || "")
          .trim()
          .toLowerCase() === normalizedName.toLowerCase(),
    );

    if (exists) {
      return res.status(409).json({ error: "Room already exists" });
    }

    const newRoom = {
      id: rooms.length ? Math.max(...rooms.map((r) => Number(r.id) || 0)) + 1 : 1,
      name: normalizedName,
      price: numericPrice,
      description: normalizedDescription || "No description provided",
      image: normalizedImage || "images/deluxe.jpg",
      createdAt: new Date().toISOString(),
    };

    rooms.push(newRoom);
    await writeJson(ROOMS_FILE, rooms);

    return res.json({ success: true, room: newRoom });
  } catch (err) {
    return res.status(500).json({ error: "Failed to add room" });
  }
}

async function updateRoom(req, res) {
  try {
    const roomId = Number(req.params.id);
    if (!roomId) {
      return res.status(400).json({ error: "Invalid room id" });
    }

    const { name, price, description, image } = req.body || {};

    const rawRooms = await readJson(ROOMS_FILE).catch(() => []);
    const rooms = ensureArray(rawRooms);

    const roomIndex = rooms.findIndex((r) => Number(r.id) === roomId);
    if (roomIndex === -1) {
      return res.status(404).json({ error: "Room not found" });
    }

    const current = rooms[roomIndex];
    const nextName = String(name ?? current.name ?? "").trim();
    const nextPrice = Math.round(Number(price ?? current.price) || 0);
    const nextDescription = String(description ?? current.description ?? "").trim();
    const nextImage = String(image ?? current.image ?? "").trim();

    if (!nextName || nextPrice <= 0) {
      return res
        .status(400)
        .json({ error: "Room name and valid price are required" });
    }

    const duplicate = rooms.some(
      (r) =>
        Number(r.id) !== roomId &&
        String(r.name || "")
          .trim()
          .toLowerCase() === nextName.toLowerCase(),
    );

    if (duplicate) {
      return res
        .status(409)
        .json({ error: "Another room with this name already exists" });
    }

    rooms[roomIndex] = {
      ...current,
      name: nextName,
      price: nextPrice,
      description: nextDescription || "No description provided",
      image: nextImage || "images/deluxe.jpg",
      updatedAt: new Date().toISOString(),
    };

    await writeJson(ROOMS_FILE, rooms);
    return res.json({ success: true, room: rooms[roomIndex] });
  } catch (err) {
    return res.status(500).json({ error: "Failed to update room" });
  }
}

async function deleteRoom(req, res) {
  try {
    const roomId = Number(req.params.id);
    if (!roomId) {
      return res.status(400).json({ error: "Invalid room id" });
    }

    const rawRooms = await readJson(ROOMS_FILE).catch(() => []);
    const rooms = ensureArray(rawRooms);

    const existing = rooms.find((r) => Number(r.id) === roomId);
    if (!existing) {
      return res.status(404).json({ error: "Room not found" });
    }

    const nextRooms = rooms.filter((r) => Number(r.id) !== roomId);
    await writeJson(ROOMS_FILE, nextRooms);

    return res.json({ success: true });
  } catch (err) {
    return res.status(500).json({ error: "Failed to delete room" });
  }
}

module.exports = {
  pricePreview,
  getRooms,
  createRoom,
  updateRoom,
  deleteRoom,
};
