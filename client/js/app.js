// ===== GLOBAL STATE =====
let selectedRoom = null;
let currentBookingId = null;

function getCurrentUserEmail() {
  return String(localStorage.getItem("user") || "")
    .trim()
    .toLowerCase();
}

async function requireAdminPageAccess() {
  const email = getCurrentUserEmail();

  if (!email) {
    alert("Please login first.");
    window.location.href = "../guest/login.html";
    return false;
  }

  try {
    const res = await fetch(
      `/api/auth/admin-status?email=${encodeURIComponent(email)}`,
      {
        headers: {
          "x-user-email": email,
        },
      },
    );

    const data = await res.json();

    if (!res.ok || !data.isAdmin) {
      alert("Access denied. Admins only.");
      window.location.href = "../guest/dashboard.html";
      return false;
    }

    return true;
  } catch (err) {
    console.error(err);
    alert("Unable to verify admin access right now.");
    window.location.href = "../guest/dashboard.html";
    return false;
  }
}

// ===== AUTH HELPERS =====
function logout() {
  localStorage.removeItem("user");
  window.location.href = "../guest/login.html";
}

async function showAdminLinkIfAllowed() {
  const adminLink = document.getElementById("admin-panel-link");
  const email = getCurrentUserEmail();

  if (!adminLink || !email) return;

  try {
    const res = await fetch(
      `/api/auth/admin-status?email=${encodeURIComponent(email)}`,
      {
        headers: {
          "x-user-email": email,
        },
      },
    );

    const data = await res.json();
    if (res.ok && data.isAdmin) {
      adminLink.style.display = "inline-block";
    } else {
      adminLink.style.display = "none";
    }
  } catch (err) {
    console.error(err);
    adminLink.style.display = "none";
  }
}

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
    if (data.user.isAdmin) {
      window.location.href = "/admin-app/";
    } else {
      window.location.href = "dashboard.html";
    }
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
document.addEventListener("DOMContentLoaded", async () => {
  const path = window.location.pathname.toLowerCase();

  // Guest booking page
  if (path.includes("/guest/booking.html")) {
    populateBookingPage();

    const checkinEl = document.getElementById("checkin");
    const checkoutEl = document.getElementById("checkout");

    if (checkinEl) checkinEl.addEventListener("change", updatePrice);
    if (checkoutEl) checkoutEl.addEventListener("change", updatePrice);
  }

  // Guest dashboard should reveal admin link for admins
  if (path.includes("/guest/dashboard.html")) {
    showAdminLinkIfAllowed();
  }

  if (path.includes("/guest/dashboard.html")) {
    showAdminLinkIfAllowed();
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
    await confirmBooking();
    if (!currentBookingId) {
      return;
    }
  }

  const phoneInput = document.getElementById("phone");
  const defaultPhone =
    (phoneInput && phoneInput.value && phoneInput.value.trim()) || "";
  const phone = prompt("Enter phone number (+254xxxxxxxxx)", defaultPhone);

  if (!phone) {
    alert("Phone number required");
    return;
  }

  if (phoneInput) {
    phoneInput.value = phone.trim();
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
      const phoneForPrompt = data.phoneNumber || phone;
      const checkoutRequestId = data.checkoutRequestId;
      const pinPrompt =
        data.pinPromptMessage ||
        `Enter M-Pesa PIN on ${phoneForPrompt} to complete payment.`;
      const customerMsg =
        data.customerMessage || "STK push sent. Check your phone.";

      // Show initial prompt
      alert(
        `${customerMsg}\n\n${pinPrompt}\n\nWaiting for payment confirmation...`,
      );

      // Start polling for payment status
      pollPaymentStatus(checkoutRequestId, currentBookingId, phoneForPrompt);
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

// ===== PAYMENT STATUS POLLING =====
async function pollPaymentStatus(
  checkoutRequestId,
  bookingId,
  phoneNumber,
  maxAttempts = 60,
) {
  let attempts = 0;
  const pollInterval = 2000; // Poll every 2 seconds
  const maxWaitTime = 5 * 60 * 1000; // 5 minutes max

  const statusCheckUI = createPaymentStatusUI();

  const pollTimer = setInterval(async () => {
    attempts++;
    const elapsedSeconds = Math.round((attempts * pollInterval) / 1000);

    try {
      const res = await fetch(
        apiUrl(
          `/api/mpesa/payment-status?checkoutRequestId=${encodeURIComponent(checkoutRequestId)}`,
        ),
      );
      const data = await res.json();

      if (res.ok && data.payment) {
        const payment = data.payment;

        // Update UI
        statusCheckUI.update(
          payment.status,
          elapsedSeconds,
          payment.resultDesc || "Waiting...",
        );

        if (payment.status === "completed") {
          clearInterval(pollTimer);
          statusCheckUI.showSuccess(
            `Payment successful!\nAmount: Ksh ${payment.amount}\nReceipt: ${payment.mpesaReceipt || "N/A"}`,
          );
          await refreshBookingStatus(bookingId);
          return;
        } else if (payment.status === "failed") {
          clearInterval(pollTimer);
          statusCheckUI.showError(
            `Payment failed: ${payment.resultDesc || "Unknown error"}`,
          );
          return;
        }
      }

      // Check if max wait time exceeded
      if (elapsedSeconds >= 300) {
        clearInterval(pollTimer);
        statusCheckUI.showTimeout();
        return;
      }
    } catch (err) {
      console.error("Payment status check error:", err);
      statusCheckUI.update(
        "checking",
        elapsedSeconds,
        "Checking payment status...",
      );
    }
  }, pollInterval);
}

function createPaymentStatusUI() {
  let statusBox = document.getElementById("payment-status-box");

  if (!statusBox) {
    const container =
      document.querySelector(".booking-summary") || document.body;
    statusBox = document.createElement("div");
    statusBox.id = "payment-status-box";
    statusBox.style.cssText = `
      margin-top: 20px;
      padding: 16px;
      background: #e8f4fd;
      border: 2px solid #3498db;
      border-radius: 12px;
      text-align: center;
      font-size: 16px;
      color: #1f2d3d;
    `;
    container.appendChild(statusBox);
  }

  return {
    update(status, elapsedSeconds, message) {
      let icon = "⏳";
      let bgColor = "#e8f4fd";
      let borderColor = "#3498db";
      let textColor = "#2980b9";

      if (status === "completed") {
        icon = "✅";
        bgColor = "#d5f4e6";
        borderColor = "#27ae60";
        textColor = "#16a085";
      } else if (status === "failed") {
        icon = "❌";
        bgColor = "#fadbd8";
        borderColor = "#e74c3c";
        textColor = "#c0392b";
      }

      statusBox.style.background = bgColor;
      statusBox.style.borderColor = borderColor;
      statusBox.innerHTML = `
        <div style="font-weight: bold; margin-bottom: 8px;">
          ${icon} Payment Status: ${status.charAt(0).toUpperCase() + status.slice(1)}
        </div>
        <div style="font-size: 14px; color: #7f8c8d; margin-bottom: 6px;">
          Elapsed: ${elapsedSeconds}s (max 300s)
        </div>
        <div style="font-size: 14px; color: ${textColor};">
          ${message}
        </div>
      `;
    },

    showSuccess(message) {
      statusBox.style.background = "#d5f4e6";
      statusBox.style.borderColor = "#27ae60";
      statusBox.innerHTML = `
        <div style="font-weight: bold; margin-bottom: 8px; font-size: 18px;">
          ✅ Payment Confirmed!
        </div>
        <div style="font-size: 14px; white-space: pre-line; color: #16a085;">
          ${message}
        </div>
        <div style="margin-top: 10px; font-size: 13px; color: #7f8c8d;">
          Your booking has been confirmed.
        </div>
      `;
    },

    showError(message) {
      statusBox.style.background = "#fadbd8";
      statusBox.style.borderColor = "#e74c3c";
      statusBox.innerHTML = `
        <div style="font-weight: bold; margin-bottom: 8px; font-size: 18px;">
          ❌ Payment Failed
        </div>
        <div style="font-size: 14px; color: #c0392b; margin-bottom: 10px;">
          ${message}
        </div>
        <button onclick="document.getElementById('payment-status-box').remove()" style="
          padding: 8px 16px;
          background: #e74c3c;
          color: white;
          border: none;
          border-radius: 8px;
          cursor: pointer;
          font-weight: bold;
        ">
          Dismiss
        </button>
      `;
    },

    showTimeout() {
      statusBox.style.background = "#ffeaa7";
      statusBox.style.borderColor = "#f39c12";
      statusBox.innerHTML = `
        <div style="font-weight: bold; margin-bottom: 8px; font-size: 18px;">
          ⏱️ Payment Status Unknown
        </div>
        <div style="font-size: 14px; color: #d68910; margin-bottom: 10px;">
          Payment check timed out. Your payment may still be processing.
        </div>
        <button onclick="location.reload()" style="
          padding: 8px 16px;
          background: #f39c12;
          color: white;
          border: none;
          border-radius: 8px;
          cursor: pointer;
          font-weight: bold;
          margin-right: 8px;
        ">
          Refresh Status
        </button>
        <button onclick="document.getElementById('payment-status-box').remove()" style="
          padding: 8px 16px;
          background: #95a5a6;
          color: white;
          border: none;
          border-radius: 8px;
          cursor: pointer;
          font-weight: bold;
        ">
          Dismiss
        </button>
      `;
    },
  };
}

async function refreshBookingStatus(bookingId) {
  try {
    const res = await fetch(`/api/bookings?id=${bookingId}`);
    const data = await res.json();

    if (data.success && data.booking) {
      const booking = data.booking;

      // Update the price display with actual final price
      const priceEl = document.getElementById("price");
      if (priceEl) {
        priceEl.textContent =
          "Ksh " + Number(booking.finalPrice).toLocaleString();
      }

      // Show success summary
      setTimeout(() => {
        alert(
          `✅ Booking Confirmed!\n\nBooking ID: ${booking.id}\nRoom: ${booking.roomName}\nCheck-in: ${booking.checkin}\nCheck-out: ${booking.checkout}\nTotal: Ksh ${Number(booking.finalPrice).toLocaleString()}\n\nThank you for booking with Haven Inn!`,
        );
        // Redirect to dashboard after 1 second
        setTimeout(() => {
          window.location.href = "dashboard.html";
        }, 1000);
      }, 500);
    }
  } catch (err) {
    console.error("Error refreshing booking:", err);
  }
}

// ===== ADMIN: EVENTS =====
async function loadEvents() {
  const table = document.getElementById("event-table");
  if (!table) return;

  table.innerHTML = "<tr><td>Loading events...</td></tr>";

  try {
    const res = await fetch("/api/events");
    const data = await res.json();

    const events = Array.isArray(data.events) ? data.events : [];

    if (!events.length) {
      table.innerHTML = "<tr><td>No events configured yet.</td></tr>";
      return;
    }

    table.innerHTML = `
      <tr>
        <th>ID</th>
        <th>Name</th>
        <th>Duration</th>
        <th>Impact</th>
        <th>Action</th>
      </tr>
      ${events
        .map((event) => {
          const name = event.name || "Unnamed event";
          const start = safeDateString(event.start);
          const end = safeDateString(event.end);
          const factor = Number(event.factor || 0);
          const pct = Math.round(factor * 100);

          return `
            <tr>
              <td>${event.id || "-"}</td>
              <td>${name}</td>
              <td>${start} → ${end}</td>
              <td>+${pct}%</td>
              <td>
                <div class="action-row">
                  <button class="danger" onclick="deleteEvent(${Number(event.id) || 0})">Delete</button>
                </div>
              </td>
            </tr>
          `;
        })
        .join("")}
    `;
  } catch (err) {
    console.error(err);
    table.innerHTML = "<tr><td>Failed to load events.</td></tr>";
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
    const userEmail = getCurrentUserEmail();
    const res = await fetch("/api/events", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-user-email": userEmail,
      },
      body: JSON.stringify({ name, start, end, factor, email: userEmail }),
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

async function deleteEvent(eventId) {
  if (!eventId) return;

  const confirmed = confirm("Delete this event?");
  if (!confirmed) return;

  try {
    const userEmail = getCurrentUserEmail();
    const res = await fetch(
      `/api/events/${eventId}?email=${encodeURIComponent(userEmail)}`,
      {
        method: "DELETE",
        headers: {
          "x-user-email": userEmail,
        },
      },
    );

    const data = await res.json();
    if (!res.ok || !data.success) {
      alert(data.error || "Failed to delete event");
      return;
    }

    loadEvents();
  } catch (err) {
    console.error(err);
    alert("Server error while deleting event.");
  }
}

// ===== ADMIN: ROOMS =====
async function loadRooms() {
  const table = document.getElementById("room-table");
  if (!table) return;

  table.innerHTML = "<tr><td>Loading rooms...</td></tr>";

  try {
    const res = await fetch("/api/rooms");
    const data = await res.json();

    const rooms = Array.isArray(data.rooms) ? data.rooms : [];

    if (!rooms.length) {
      table.innerHTML = "<tr><td>No rooms available.</td></tr>";
      return;
    }

    table.innerHTML = `
      <tr>
        <th>ID</th>
        <th>Name</th>
        <th>Price (Ksh)</th>
        <th>Image</th>
        <th>Description</th>
        <th>Action</th>
      </tr>
      ${rooms
        .map((room) => {
          const id = Number(room.id) || 0;
          const image = room.image || "-";
          const description = room.description || "-";

          return `
            <tr>
              <td>${id}</td>
              <td>${room.name || "-"}</td>
              <td>${Number(room.price || 0).toLocaleString()}</td>
              <td>${image}</td>
              <td>${description}</td>
              <td>
                <div class="action-row">
                  <button class="secondary" onclick='editRoom(${JSON.stringify(
                    room,
                  )})'>Edit</button>
                  <button class="danger" onclick="deleteRoom(${id})">Delete</button>
                </div>
              </td>
            </tr>
          `;
        })
        .join("")}
    `;
  } catch (err) {
    console.error(err);
    table.innerHTML = "<tr><td>Failed to load rooms.</td></tr>";
  }
}

function resetRoomForm() {
  const idEl = document.getElementById("room-id");
  const nameEl = document.getElementById("room-name");
  const priceEl = document.getElementById("room-price");
  const imageEl = document.getElementById("room-image");
  const descEl = document.getElementById("room-description");

  if (idEl) idEl.value = "";
  if (nameEl) nameEl.value = "";
  if (priceEl) priceEl.value = "";
  if (imageEl) imageEl.value = "";
  if (descEl) descEl.value = "";
}

function editRoom(room) {
  if (!room) return;
  const idEl = document.getElementById("room-id");
  const nameEl = document.getElementById("room-name");
  const priceEl = document.getElementById("room-price");
  const imageEl = document.getElementById("room-image");
  const descEl = document.getElementById("room-description");

  if (idEl) idEl.value = room.id || "";
  if (nameEl) nameEl.value = room.name || "";
  if (priceEl) priceEl.value = room.price || "";
  if (imageEl) imageEl.value = room.image || "";
  if (descEl) descEl.value = room.description || "";
}

async function saveRoom() {
  const id = document.getElementById("room-id")?.value;
  const name = document.getElementById("room-name")?.value?.trim();
  const price = Number(document.getElementById("room-price")?.value || 0);
  const image = document.getElementById("room-image")?.value?.trim();
  const description = document
    .getElementById("room-description")
    ?.value?.trim();

  if (!name || price <= 0) {
    return;
  }

  const payload = {
    name,
    price,
    image: image || "images/deluxe.jpg",
    description: description || "No description provided",
  };

  const isEdit = Boolean(id);
  const endpoint = isEdit ? `/api/rooms/${id}` : "/api/rooms";
  const method = isEdit ? "PUT" : "POST";

  try {
    const userEmail = getCurrentUserEmail();
    const res = await fetch(endpoint, {
      method,
      headers: {
        "Content-Type": "application/json",
        "x-user-email": userEmail,
      },
      body: JSON.stringify({ ...payload, email: userEmail }),
    });

    const data = await res.json();

    if (!res.ok || !data.success) {
      alert(data.error || "Failed to save room");
      return;
    }

    resetRoomForm();
    loadRooms();
  } catch (err) {
    console.error(err);
    alert("Server error while saving room.");
  }
}

async function deleteRoom(roomId) {
  if (!roomId) return;

  const confirmed = confirm("Delete this room?");
  if (!confirmed) return;

  try {
    const userEmail = getCurrentUserEmail();
    const res = await fetch(
      `/api/rooms/${roomId}?email=${encodeURIComponent(userEmail)}`,
      {
        method: "DELETE",
        headers: {
          "x-user-email": userEmail,
        },
      },
    );

    const data = await res.json();

    if (!res.ok || !data.success) {
      alert(data.error || "Failed to delete room");
      return;
    }

    loadRooms();
  } catch (err) {
    console.error(err);
    alert("Server error while deleting room.");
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

    const query = (
      document.getElementById("booking-search")?.value || ""
    ).toLowerCase();
    const paymentFilter =
      document.getElementById("payment-filter")?.value || "all";

    const filteredBookings = bookings.filter((b) => {
      const payment = String(b.paymentStatus || "pending").toLowerCase();
      const matchPayment = paymentFilter === "all" || payment === paymentFilter;

      const haystack = `${b.email || ""} ${b.roomName || ""}`.toLowerCase();
      const matchQuery = !query || haystack.includes(query);

      return matchPayment && matchQuery;
    });

    updateBookingKpis(bookings);

    if (!filteredBookings.length) {
      table.innerHTML = "<tr><td>No bookings matched your filter.</td></tr>";
      return;
    }

    table.innerHTML = `
      <tr>
        <th>ID</th>
        <th>Guest</th>
        <th>Room</th>
        <th>Dates</th>
        <th>Amount</th>
        <th>Payment</th>
      </tr>
      ${filteredBookings
        .map((b) => {
          const amount = Number(b.finalPrice || 0).toLocaleString();
          const payment = String(b.paymentStatus || "pending").toLowerCase();
          const badgeClass = payment === "paid" ? "paid" : "pending";

          return `
            <tr>
              <td>${b.id}</td>
              <td>${b.email || "-"}</td>
              <td>${b.roomName || "-"}</td>
              <td>${safeDateString(b.checkin)} → ${safeDateString(b.checkout)}</td>
              <td>Ksh ${amount}</td>
              <td><span class="badge ${badgeClass}">${payment}</span></td>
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

function updateBookingKpis(bookings) {
  const list = Array.isArray(bookings) ? bookings : [];
  const total = list.length;
  const paid = list.filter(
    (b) => String(b.paymentStatus || "pending").toLowerCase() === "paid",
  ).length;
  const pending = total - paid;
  const revenue = list.reduce(
    (sum, b) => sum + (Number(b.finalPrice || 0) || 0),
    0,
  );

  const totalEl = document.getElementById("kpi-total-bookings");
  const paidEl = document.getElementById("kpi-paid-bookings");
  const pendingEl = document.getElementById("kpi-pending-bookings");
  const revenueEl = document.getElementById("kpi-revenue");

  if (totalEl) totalEl.textContent = String(total);
  if (paidEl) paidEl.textContent = String(paid);
  if (pendingEl) pendingEl.textContent = String(pending);
  if (revenueEl) revenueEl.textContent = revenue.toLocaleString();
}
