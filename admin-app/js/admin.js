// ===== GLOBAL STATE =====
function getCurrentUserEmail() {
  return String(localStorage.getItem("user") || "")
    .trim()
    .toLowerCase();
}

function logout() {
  localStorage.removeItem("user");
  window.location.href = "/guest/login.html";
}

async function requireAdminPageAccess() {
  const email = getCurrentUserEmail();
  if (!email) {
    alert("Please login first.");
    window.location.href = "/guest/login.html";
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
      window.location.href = "/guest/dashboard.html";
      return false;
    }

    const adminEmailEl = document.getElementById("admin-email");
    if (adminEmailEl) {
      adminEmailEl.textContent = `Signed in as ${email}`;
    }

    return true;
  } catch (err) {
    console.error(err);
    alert("Unable to verify admin access right now.");
    window.location.href = "/guest/dashboard.html";
    return false;
  }
}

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
              <td>${b.checkin || "-"} → ${b.checkout || "-"}</td>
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

window.addEventListener("DOMContentLoaded", async () => {
  const allowed = await requireAdminPageAccess();
  if (!allowed) return;

  document
    .getElementById("booking-search")
    ?.addEventListener("input", loadBookings);
  document
    .getElementById("payment-filter")
    ?.addEventListener("change", loadBookings);
  loadBookings();
});
