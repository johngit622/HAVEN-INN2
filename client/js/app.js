// ===== GLOBAL STATE =====
let selectedRoom = null;
let currentBookingId = null;

// ===== AUTH HELPERS =====
function togglePassword(inputId) {
  const input = document.getElementById(inputId);
  if (!input) return;

  const isPassword = input.type === "password";
  input.type = isPassword ? "text" : "password";

  const trigger =
    document.querySelector(
      `.show-btn[onclick="togglePassword('${inputId}')"]`,
    ) ||
    (input.parentElement && input.parentElement.querySelector(".show-btn"));

  if (trigger) {
    trigger.textContent = isPassword ? "Hide" : "Show";
  }
}

async function forgotPassword() {
  const emailInput = document.getElementById("email");
  const defaultEmail =
    (emailInput && emailInput.value && emailInput.value.trim()) || "";
  const email = prompt("Enter your account email:", defaultEmail);

  if (!email || !email.trim()) {
    alert("Email is required.");
    return;
  }

  const newPassword = prompt("Enter your new password (min 6 characters):", "");
  if (!newPassword) {
    alert("Password reset cancelled.");
    return;
  }

  if (newPassword.length < 6) {
    alert("Password must be at least 6 characters.");
    return;
  }

  const confirmPassword = prompt("Confirm your new password:", "");
  if (!confirmPassword) {
    alert("Password reset cancelled.");
    return;
  }

  if (newPassword !== confirmPassword) {
    alert("Passwords do not match.");
    return;
  }

  try {
    const res = await fetch("/api/forgot-password", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        email: email.trim(),
        newPassword,
        confirmPassword,
      }),
    });

    const data = await res.json();

    if (!res.ok || !data.success) {
      alert(data.error || "Password reset failed.");
      return;
    }

    if (emailInput) emailInput.value = email.trim().toLowerCase();
    const passwordInput = document.getElementById("password");
    if (passwordInput) passwordInput.value = "";

    alert("Password reset successful. Please login with your new password.");
  } catch (err) {
    console.error(err);
    alert("Unable to reset password right now. Please try again.");
  }
}

async function loginUser() {
  const email = document.getElementById("email")?.value?.trim();
  const password = document.getElementById("password")?.value || "";

  if (!email || !password) {
    alert("Please enter email and password.");
    return;
  }

  try {
    const res = await fetch("/api/login", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ email, password }),
    });

    const data = await res.json();

    if (!res.ok || !data.success) {
      alert(data.error || "Invalid email or password");
      return;
    }

    localStorage.setItem("user", data.user.email);
    alert("Login successful!");
    window.location.href = "dashboard.html";
  } catch (err) {
    console.error(err);
    alert("Unable to login right now. Please try again.");
  }
}

async function registerUser() {
  const email = document.getElementById("email")?.value?.trim();
  const password = document.getElementById("password")?.value || "";
  const confirmPassword =
    document.getElementById("confirmPassword")?.value || "";

  if (!email || !password || !confirmPassword) {
    alert("Please fill all fields.");
    return;
  }

  if (password !== confirmPassword) {
    alert("Passwords do not match.");
    return;
  }

  if (password.length < 6) {
    alert("Password must be at least 6 characters.");
    return;
  }

  try {
    const res = await fetch("/api/register", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ email, password, confirmPassword }),
    });

    const data = await res.json();

    if (!res.ok || !data.success) {
      alert(data.error || "Registration failed");
      return;
    }

    alert("Registration successful! Please login.");
    window.location.href = "login.html";
  } catch (err) {
    console.error(err);
    alert("Unable to register right now. Please try again.");
  }
}

// ===== INIT =====
document.addEventListener("DOMContentLoaded", () => {
  const path = window.location.pathname.toLowerCase();

  // Guest booking page
  if (path.includes("/guest/booking.html")) {
    populateBookingPage();

    const checkinEl = document.getElementById("checkin");
    const checkoutEl = document.getElementById("checkout");

    if (checkinEl) checkinEl.addEventListener("change", updatePrice);
    if (checkoutEl) checkoutEl.addEventListener("change", updatePrice);
  }

  // Admin events page
  if (path.includes("/admin/events.html")) {
    loadEvents();
  }

  // Admin dashboard
  if (path.includes("/admin/dashboard.html")) {
    loadBookings();
  }
});

// ===== LOAD ROOM =====
function populateBookingPage() {
  try {
    selectedRoom = JSON.parse(localStorage.getItem("selectedRoom"));
  } catch {
    selectedRoom = null;
  }

  // Legacy fallback: older pages store room fields separately
  if (!selectedRoom) {
    const legacyName = localStorage.getItem("roomName");
    const legacyPrice = localStorage.getItem("roomPrice");
    const legacyImage = localStorage.getItem("roomImage");
    const legacyDesc = localStorage.getItem("roomDesc");

    if (legacyName) {
      let normalizedPrice = 0;
      if (legacyPrice) {
        normalizedPrice =
          Number(String(legacyPrice).replace(/[^\d.]/g, "")) || 0;
      }

      selectedRoom = {
        name: legacyName,
        price: normalizedPrice,
        image: legacyImage || "",
        description: legacyDesc || "",
      };

      localStorage.setItem("selectedRoom", JSON.stringify(selectedRoom));
    }
  }

  if (!selectedRoom) {
    alert("No room selected. Redirecting...");
    window.location.href = "dashboard.html";
    return;
  }

  const roomEl = document.getElementById("room");
  if (roomEl) roomEl.textContent = selectedRoom.name;
}

// ===== GET DATES =====
function getDates() {
  return {
    checkin: document.getElementById("checkin")?.value || "",
    checkout: document.getElementById("checkout")?.value || "",
  };
}

function diffDays(checkin, checkout) {
  const inDate = new Date(checkin);
  const outDate = new Date(checkout);
  const ms = outDate - inDate;
  return Math.ceil(ms / (1000 * 60 * 60 * 24));
}

function safeDateString(value) {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value || "-";
  return d.toISOString().split("T")[0];
}

// ===== CHECK PRICE =====
async function updatePrice() {
  if (!selectedRoom) {
    alert("Room not loaded");
    return;
  }

  const { checkin, checkout } = getDates();

  if (!checkin || !checkout) {
    return;
  }

  const nights = diffDays(checkin, checkout);
  if (nights <= 0) {
    alert("Checkout date must be after check-in date");
    return;
  }

  try {
    const res = await fetch("/api/price-preview", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        roomName: selectedRoom.name,
        checkin,
        checkout,
      }),
    });

    const data = await res.json();

    if (!res.ok) {
      alert(data.error || "Failed to get price");
      return;
    }

    if (data.price !== undefined) {
      const total = Number(data.price) || 0;
      const avgPerNight = Math.round(total / nights);

      const priceEl = document.getElementById("price");
      if (priceEl) {
        priceEl.textContent = "Ksh " + total.toLocaleString();
      }

      renderPriceBreakdown({
        roomName: selectedRoom.name,
        checkin,
        checkout,
        nights,
        total,
        avgPerNight,
      });
    } else {
      alert("Failed to get price");
    }
  } catch (err) {
    console.error(err);
    alert("Error fetching price");
  }
}

function renderPriceBreakdown(details) {
  const { roomName, checkin, checkout, nights, total, avgPerNight } =
    details || {};

  let box = document.getElementById("price-breakdown");
  if (!box) {
    const parent = document.querySelector(".booking-summary") || document.body;
    box = document.createElement("div");
    box.id = "price-breakdown";
    box.style.marginTop = "12px";
    box.style.padding = "12px";
    box.style.background = "#f8f9fb";
    box.style.border = "1px solid #dfe6ee";
    box.style.borderRadius = "10px";
    parent.appendChild(box);
  }

  box.innerHTML = `
    <div style="text-align:center;">
      <h4 style="margin:0 0 12px 0; font-size:18px; color:#1f2d3d;">Price Breakdown</h4>

      <p style="margin:6px 0; font-size:15px; color:#34495e;">
        <strong style="color:#2c3e50;">Room:</strong> ${roomName || "-"}
      </p>

      <p style="margin:6px 0; font-size:15px; color:#34495e;">
        <strong style="color:#2c3e50;">Stay:</strong> ${safeDateString(checkin)} → ${safeDateString(checkout)} (${nights} night${nights > 1 ? "s" : ""})
      </p>

      <p style="margin:8px 0; font-size:16px; color:#2c3e50;">
        <strong>Estimated avg/night:</strong> Ksh ${(avgPerNight || 0).toLocaleString()}
      </p>

      <p style="margin:10px 0 6px; font-size:20px; font-weight:700; color:#e74c3c;">
        Estimated total: Ksh ${(total || 0).toLocaleString()}
      </p>


    </div>
  `;
}

// ===== CONFIRM BOOKING =====
async function confirmBooking() {
  const email = localStorage.getItem("user") || "guest";
  const { checkin, checkout } = getDates();

  if (!selectedRoom || !checkin || !checkout) {
    alert("Missing booking details");
    return;
  }

  const nights = diffDays(checkin, checkout);
  if (nights <= 0) {
    alert("Checkout date must be after check-in date");
    return;
  }

  try {
    const res = await fetch("/api/bookings", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        email,
        roomName: selectedRoom.name,
        checkin,
        checkout,
      }),
    });

    const data = await res.json();

    if (data.success) {
      currentBookingId = data.booking.id;

      const finalPrice = Number(data.booking.finalPrice) || 0;
      const priceEl = document.getElementById("price");
      if (priceEl) priceEl.textContent = "Ksh " + finalPrice.toLocaleString();

      renderPriceBreakdown({
        roomName: data.booking.roomName,
        checkin: data.booking.checkin,
        checkout: data.booking.checkout,
        nights,
        total: finalPrice,
        avgPerNight: Math.round(finalPrice / nights),
      });

      alert("Booking confirmed!");
    } else {
      alert(data.error || "Booking failed");
    }
  } catch (err) {
    console.error(err);
    alert("Server error");
  }
}

// ===== M-PESA =====
async function initiatePayment() {
  const checkin = document.getElementById("checkin")?.value;
  const checkout = document.getElementById("checkout")?.value;

  if (!selectedRoom || !checkin || !checkout) {
    alert("Please complete room and date selection first.");
    return;
  }

  if (!currentBookingId) {
    alert("Please click 'Confirm Booking' before paying with M-Pesa.");
    return;
  }

  const phoneInput = document.getElementById("phone");
  const phone =
    (phoneInput && phoneInput.value && phoneInput.value.trim()) ||
    prompt("Enter phone number (2547XXXXXXXX)");

  if (!phone) {
    alert("Phone number required");
    return;
  }

  try {
    const res = await fetch("/api/mpesa/stkpush", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        phone,
        bookingId: currentBookingId,
        email: localStorage.getItem("user"),
      }),
    });

    const data = await res.json();

    if (res.ok && data.success) {
      alert(data.customerMessage || "STK push sent. Check your phone.");
      return;
    }

    const mpesaCode =
      (data.mpesa &&
        (data.mpesa.errorCode ||
          data.mpesa.ResponseCode ||
          data.mpesa.responseCode)) ||
      "";

    const mpesaMessage =
      (data.mpesa &&
        (data.mpesa.errorMessage ||
          data.mpesa.error_description ||
          data.mpesa.ResponseDescription ||
          data.mpesa.CustomerMessage ||
          data.mpesa.responseDescription)) ||
      "";

    const darajaRequest = data.darajaRequest || null;

    let detailedError = "";
    if (mpesaCode || mpesaMessage) {
      detailedError += "M-Pesa error details:\n";
      if (mpesaCode) detailedError += `Code: ${mpesaCode}\n`;
      if (mpesaMessage) detailedError += `Message: ${mpesaMessage}\n`;
    }

    if (darajaRequest) {
      detailedError += "\nRequest sent:\n";
      detailedError += `ShortCode: ${darajaRequest.BusinessShortCode}\n`;
      detailedError += `Phone: ${darajaRequest.PhoneNumber}\n`;
      detailedError += `Amount: ${darajaRequest.Amount}\n`;
      detailedError += `Timestamp: ${darajaRequest.Timestamp}\n`;
    }

    const fallbackMessage =
      data.error ||
      "Payment request failed. Please verify phone format (2547XXXXXXXX), then try again.";

    alert(
      detailedError ? `${detailedError}\n${fallbackMessage}` : fallbackMessage,
    );
  } catch (err) {
    console.error(err);
    alert(
      "Unable to reach payment service. Check your internet/server and try again.",
    );
  }
}

// ===== ADMIN: EVENTS =====
async function loadEvents() {
  const list = document.getElementById("event-list");
  if (!list) return;

  list.innerHTML = "<li>Loading events...</li>";

  try {
    const res = await fetch("/api/events");
    const data = await res.json();

    const events = Array.isArray(data.events) ? data.events : [];

    if (!events.length) {
      list.innerHTML = "<li>No events configured yet.</li>";
      return;
    }

    list.innerHTML = events
      .map((event) => {
        const name = event.name || "Unnamed event";
        const start = safeDateString(event.start);
        const end = safeDateString(event.end);
        const factor = Number(event.factor || 0);
        const pct = Math.round(factor * 100);

        return `<li><strong>${name}</strong> — ${start} to ${end} (Price impact: +${pct}%)</li>`;
      })
      .join("");
  } catch (err) {
    console.error(err);
    list.innerHTML = "<li>Failed to load events.</li>";
  }
}

async function addEvent() {
  const name = document.getElementById("event-name")?.value?.trim();
  const start = document.getElementById("event-start")?.value;
  const end = document.getElementById("event-end")?.value;
  const factorRaw = document.getElementById("event-factor")?.value;

  const factor = Number(factorRaw);

  if (!name || !start || !end || Number.isNaN(factor)) {
    alert("Please fill all event fields correctly.");
    return;
  }

  if (new Date(end) < new Date(start)) {
    alert("Event end date cannot be before start date.");
    return;
  }

  if (factor < 0 || factor > 1) {
    alert("Impact factor must be between 0 and 1.");
    return;
  }

  try {
    const res = await fetch("/api/events", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ name, start, end, factor }),
    });

    const data = await res.json();

    if (!res.ok || !data.success) {
      alert(data.error || "Failed to add event");
      return;
    }

    alert("Event added successfully.");

    document.getElementById("event-name").value = "";
    document.getElementById("event-start").value = "";
    document.getElementById("event-end").value = "";
    document.getElementById("event-factor").value = "";

    loadEvents();
  } catch (err) {
    console.error(err);
    alert("Server error while adding event.");
  }
}

// ===== ADMIN: BOOKINGS DASHBOARD =====
async function loadBookings() {
  const table = document.getElementById("booking-table");
  if (!table) return;

  table.innerHTML = "<tr><td>Loading bookings...</td></tr>";

  try {
    const res = await fetch("/api/bookings");
    const data = await res.json();

    if (!res.ok) {
      table.innerHTML = `<tr><td>${data.error || "Failed to load bookings."}</td></tr>`;
      return;
    }

    const bookings = Array.isArray(data.bookings) ? data.bookings : [];

    if (!bookings.length) {
      table.innerHTML = "<tr><td>No bookings yet.</td></tr>";
      return;
    }

    table.innerHTML = `
      <tr>
        <th style="padding:8px; border-bottom:1px solid #ddd;">ID</th>
        <th style="padding:8px; border-bottom:1px solid #ddd;">Guest</th>
        <th style="padding:8px; border-bottom:1px solid #ddd;">Room</th>
        <th style="padding:8px; border-bottom:1px solid #ddd;">Dates</th>
        <th style="padding:8px; border-bottom:1px solid #ddd;">Amount</th>
        <th style="padding:8px; border-bottom:1px solid #ddd;">Payment</th>
      </tr>
      ${bookings
        .map((b) => {
          const amount = Number(b.finalPrice || 0).toLocaleString();
          return `
            <tr>
              <td style="padding:8px; border-bottom:1px solid #eee;">${b.id}</td>
              <td style="padding:8px; border-bottom:1px solid #eee;">${b.email || "-"}</td>
              <td style="padding:8px; border-bottom:1px solid #eee;">${b.roomName || "-"}</td>
              <td style="padding:8px; border-bottom:1px solid #eee;">${safeDateString(b.checkin)} → ${safeDateString(b.checkout)}</td>
              <td style="padding:8px; border-bottom:1px solid #eee;">Ksh ${amount}</td>
              <td style="padding:8px; border-bottom:1px solid #eee;">${b.paymentStatus || "pending"}</td>
            </tr>
          `;
        })
        .join("")}
    `;
  } catch (err) {
    console.error(err);
    table.innerHTML = "<tr><td>Server error loading bookings.</td></tr>";
  }
}
