const { EVENTS_FILE } = require("../config/dataFiles");
const { readJson, writeJson, ensureArray } = require("../models/jsonStore");

async function getEvents(req, res) {
  try {
    const rawEvents = await readJson(EVENTS_FILE).catch(() => []);
    return res.json({ events: ensureArray(rawEvents) });
  } catch (err) {
    return res.status(500).json({ error: "Failed to load events" });
  }
}

async function createEvent(req, res) {
  try {
    const rawEvents = await readJson(EVENTS_FILE).catch(() => []);
    const events = ensureArray(rawEvents);

    const newEvent = {
      id: events.length ? Math.max(...events.map((e) => Number(e.id) || 0)) + 1 : 1,
      ...req.body,
    };

    events.push(newEvent);
    await writeJson(EVENTS_FILE, events);

    return res.json({ success: true, event: newEvent });
  } catch (err) {
    return res.status(500).json({ error: "Failed to add event" });
  }
}

async function deleteEvent(req, res) {
  try {
    const eventId = Number(req.params.id);
    if (!eventId) {
      return res.status(400).json({ error: "Invalid event id" });
    }

    const rawEvents = await readJson(EVENTS_FILE).catch(() => []);
    const events = ensureArray(rawEvents);

    const exists = events.some((e) => Number(e.id) === eventId);
    if (!exists) {
      return res.status(404).json({ error: "Event not found" });
    }

    const nextEvents = events.filter((e) => Number(e.id) !== eventId);
    await writeJson(EVENTS_FILE, nextEvents);

    return res.json({ success: true });
  } catch (err) {
    return res.status(500).json({ error: "Failed to delete event" });
  }
}

module.exports = {
  getEvents,
  createEvent,
  deleteEvent,
};
