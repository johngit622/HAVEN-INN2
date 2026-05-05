const { ROOMS_FILE, EVENTS_FILE } = require("../config/dataFiles");
const { readJson, ensureArray } = require("../models/jsonStore");

function isWeekend(date) {
  const d = new Date(date).getDay();
  return d === 0 || d === 6;
}

function parseDateOnly(value) {
  const d = new Date(`${value}T00:00:00`);
  if (Number.isNaN(d.getTime())) return null;
  d.setHours(0, 0, 0, 0);
  return d;
}

function validateStayDates(checkin, checkout) {
  const start = parseDateOnly(checkin);
  const end = parseDateOnly(checkout);

  if (!start || !end) {
    throw new Error("Invalid check-in or check-out date");
  }

  if (end <= start) {
    throw new Error("Checkout date must be after check-in date");
  }

  return { start, end };
}

function addDays(date, days) {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

function getEasterSunday(year) {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return parseDateOnly(
    `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`,
  );
}

function buildHolidayDefinitions(year) {
  const easterSunday = getEasterSunday(year);
  const goodFriday = addDays(easterSunday, -2);
  const easterMonday = addDays(easterSunday, 1);

  return [
    { name: "New Year's Day", date: `${year}-01-01` },
    { name: "Valentine's Day", date: `${year}-02-14` },
    { name: "International Women's Day", date: `${year}-03-08` },
    { name: "Good Friday", date: goodFriday },
    { name: "Easter Monday", date: easterMonday },
    { name: "Labour Day", date: `${year}-05-01` },
    { name: "Madaraka Day", date: `${year}-06-01` },
    { name: "Mazingira Day", date: `${year}-10-10` },
    { name: "Halloween", date: `${year}-10-31` },
    { name: "Mashujaa Day", date: `${year}-10-20` },
    { name: "Diwali", date: `${year}-11-04` },
    { name: "International Men's Day", date: `${year}-11-19` },
    { name: "Jamhuri Day", date: `${year}-12-12` },
    { name: "Christmas Day", date: `${year}-12-25` },
    { name: "Boxing Day", date: `${year}-12-26` },
  ];
}

function getHolidayRanges(start, end, events) {
  const years = [];
  for (let year = start.getFullYear(); year <= end.getFullYear(); year += 1) {
    years.push(year);
  }

  const builtInHolidayRanges = years.flatMap((year) =>
    buildHolidayDefinitions(year)
      .map((holiday) => {
        const eventStart = parseDateOnly(
          typeof holiday.date === "string"
            ? holiday.date
            : holiday.date.toISOString().split("T")[0],
        );
        const eventEnd = parseDateOnly(
          typeof holiday.date === "string"
            ? holiday.date
            : holiday.date.toISOString().split("T")[0],
        );
        return { eventStart, eventEnd, name: holiday.name };
      })
      .filter(({ eventStart, eventEnd }) => eventStart && eventEnd),
  );

  const configHolidayRanges = ensureArray(events)
    .map((event) => {
      const eventStart = parseDateOnly(event.start);
      const eventEnd = parseDateOnly(event.end);

      if (!eventStart || !eventEnd) return null;
      if (eventEnd < eventStart) return null;

      return {
        eventStart,
        eventEnd,
        name: event.name || "Custom Holiday",
      };
    })
    .filter(Boolean);

  return [...configHolidayRanges, ...builtInHolidayRanges];
}

async function calculateDynamicPrice(roomName, checkin, checkout) {
  const rooms = await readJson(ROOMS_FILE).catch(() => []);
  const events = await readJson(EVENTS_FILE).catch(() => []);

  const room = ensureArray(rooms).find((r) => r.name === roomName);
  if (!room) throw new Error("Room not found");

  const { start, end } = validateStayDates(checkin, checkout);

  const holidayRanges = getHolidayRanges(start, end, events);

  let total = 0;
  let current = new Date(start);

  while (current < end) {
    const basePrice = Number(room.price) || 0;
    const isHoliday = holidayRanges.some(
      ({ eventStart, eventEnd }) =>
        current >= eventStart && current <= eventEnd,
    );

    const multiplier = isWeekend(current) || isHoliday ? 4 : 2;

    total += basePrice * multiplier;
    current.setDate(current.getDate() + 1);
  }

  return Math.round(total);
}

// Get detailed pricing breakdown
async function getPricingBreakdown(roomName, checkin, checkout) {
  const rooms = await readJson(ROOMS_FILE).catch(() => []);
  const events = await readJson(EVENTS_FILE).catch(() => []);

  const room = ensureArray(rooms).find((r) => r.name === roomName);
  if (!room) throw new Error("Room not found");

  const { start, end } = validateStayDates(checkin, checkout);

  const holidayRanges = getHolidayRanges(start, end, events);

  const breakdown = [];
  let totalPrice = 0;
  let current = new Date(start);
  const basePrice = Number(room.price) || 0;

  while (current < end) {
    const dateStr = current.toISOString().split("T")[0];
    const dayOfWeek = current.getDay();
    const dayName = [
      "Sunday",
      "Monday",
      "Tuesday",
      "Wednesday",
      "Thursday",
      "Friday",
      "Saturday",
    ][dayOfWeek];

    const isHoliday = holidayRanges.some(
      ({ eventStart, eventEnd }) =>
        current >= eventStart && current <= eventEnd,
    );

    const isWeekendDay = isWeekend(current);
    const multiplier = isWeekendDay || isHoliday ? 4 : 2;
    const dayPrice = basePrice * multiplier;

    let dayType = "Normal";
    let reason = "";
    if (isHoliday) {
      const holiday = holidayRanges.find(
        ({ eventStart, eventEnd }) =>
          current >= eventStart && current <= eventEnd,
      );
      dayType = "Holiday";
      reason = holiday ? `(${holiday.name})` : "";
    } else if (isWeekendDay) {
      dayType = "Weekend";
    }

    breakdown.push({
      date: dateStr,
      day: dayName,
      dayType,
      reason,
      basePrice,
      multiplier,
      dayPrice,
    });

    totalPrice += dayPrice;
    current.setDate(current.getDate() + 1);
  }

  return {
    roomName,
    basePrice,
    checkin,
    checkout,
    nights: breakdown.length,
    breakdown,
    totalPrice: Math.round(totalPrice),
  };
}

module.exports = {
  isWeekend,
  parseDateOnly,
  validateStayDates,
  calculateDynamicPrice,
  getPricingBreakdown,
};
