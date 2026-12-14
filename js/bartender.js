const authRole = sessionStorage.getItem("lounge_auth_role");
if (authRole !== "bartender" && authRole !== "admin") {
  window.location.href = "login.html";
}

function performLogout() {
  try {
    sessionStorage.removeItem("lounge_auth_role");
    sessionStorage.removeItem("lounge_auth_time");
    sessionStorage.clear();
  } catch (e) {}
  window.location.assign(new URL("login.html", window.location.href).href);
}

document.addEventListener("click", (event) => {
  const logoutTrigger = event.target.closest(
    "#logout-btn, .logout-btn, [data-action='logout'], [data-logout]"
  );
  if (logoutTrigger) {
    event.preventDefault();
    performLogout();
  }
});

function initBartenderPage() {
  const ordersNewEl = document.getElementById("orders-new");
  const ordersPrepEl = document.getElementById("orders-preparing");
  const ordersServedEl = document.getElementById("orders-served");

  const countNewEl = document.getElementById("count-new");
  const countPrepEl = document.getElementById("count-preparing");
  const countServedEl = document.getElementById("count-served");

  const waiterSectionEl = document.getElementById("waiter-calls-section");
  const waiterListEl = document.getElementById("waiter-calls-list");
  const billsGridEl = document.getElementById("table-bills-grid");

  const soundToggleBtn = document.getElementById("sound-toggle-btn");
  const refreshBtn = document.getElementById("refresh-btn");

  let soundEnabled = true;
  let knownOrderIds = new Set();
  let knownCallIds = new Set();
  let isFirstLoad = true;
  let currentOrders = [];
  let currentCalls = [];
  const orderFirstSeenMap = new Map();

  function playAlertTone() {
    if (!soundEnabled) return;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = "sine";
      osc.frequency.setValueAtTime(880, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(587.33, ctx.currentTime + 0.35);

      gain.gain.setValueAtTime(0.25, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.4);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start();
      osc.stop(ctx.currentTime + 0.42);
    } catch (err) {}
  }

  if (soundToggleBtn) {
    soundToggleBtn.addEventListener("click", () => {
      soundEnabled = !soundEnabled;
      soundToggleBtn.textContent = soundEnabled ? "🔊 ድምፅ በርቷል" : "🔇 ድምፅ ጠፍቷል";
      if (soundEnabled) playAlertTone();
    });
  }

  function renderOrderCard(order) {
    const items = Array.isArray(order.items) ? order.items : [];
    const itemsHtml = items
      .map((item) => `<li>${item.qty}× ${item.name} — <strong>${item.price * item.qty} ብር</strong></li>`)
      .join("");

    let elapsedMinutes = 0;
    if (order.status !== "served") {
      if (!orderFirstSeenMap.has(order.orderId)) {
        orderFirstSeenMap.set(order.orderId, Date.now());
      }
      const seenMs = orderFirstSeenMap.get(order.orderId);
      elapsedMinutes = Math.max(0, Math.floor((Date.now() - seenMs) / 60000));
    } else {
      orderFirstSeenMap.delete(order.orderId);
    }

    const isDelayed = order.status !== "served" && elapsedMinutes >= 10;

    const noteHtml =
      order.note && String(order.note).trim()
        ? `<div class="order-note-tag">📝 ማስታወሻ: ${String(order.note).trim()}</div>`
        : "";

    const delayBadgeHtml = isDelayed
      ? `<span style="color: #fca5a5; font-weight: 700; font-size: 0.78rem;">⚠️ ${elapsedMinutes} ደቂቃ ቆይቷል</span>`
      : "";

    let actionBtnHtml = "";
    if (order.status === "new") {
      actionBtnHtml = `<button class="action-btn accept-btn" data-action="accept" data-id="${order.orderId}" type="button">ተቀብያለሁ</button>`;
    } else if (order.status === "preparing") {
      actionBtnHtml = `<button class="action-btn complete-btn" data-action="serve" data-id="${order.orderId}" type="button">ተላከ</button>`;
    }

    return `
      <article class="order-card ${isDelayed ? "order-delayed" : ""}">
        <div class="order-top">
          <span class="table-tag">ጠረጴዛ ቁጥር ${order.table}</span>
          <span class="order-time">🕒 ${order.createdAt || ""} ${delayBadgeHtml}</span>
        </div>
        <ul class="order-items">${itemsHtml}</ul>
        ${noteHtml}
        <div class="order-footer">
          <span class="order-total">ድምር: ${order.total} ብር</span>
          ${actionBtnHtml}
        </div>
      </article>
    `;
  }

  function renderWaiterCalls(calls) {
    if (!waiterSectionEl || !waiterListEl) return;
    const pendingCalls = calls.filter((c) => c.status === "pending");

    if (pendingCalls.length === 0) {
      waiterSectionEl.classList.add("hidden");
      waiterListEl.innerHTML = "";
      return;
    }

    waiterSectionEl.classList.remove("hidden");
    waiterListEl.innerHTML = pendingCalls
      .map(
        (call) => `
        <div class="waiter-call-card">
          <span class="waiter-call-text">ጠረጴዛ ቁጥር ${call.table} አስተናጋጅ ይፈልጋል (${call.time || ""})</span>
          <button class="resolve-call-btn" data-call-id="${call.callId}" type="button">ተመልሷል</button>
        </div>
      `
      )
      .join("");
  }

  function renderTableBills(orders) {
    if (!billsGridEl) return;
    const unsettledOrders = orders.filter((order) => order.settled !== true);

    if (unsettledOrders.length === 0) {
      billsGridEl.innerHTML = `<p class="empty-state">በአሁኑ ጊዜ ክፍት የጠረጴዛ ሂሳብ የለም።</p>`;
      return;
    }

    const tableTotals = {};
    for (const order of unsettledOrders) {
      const t = String(order.table);
      if (!tableTotals[t]) {
        tableTotals[t] = { totalBirr: 0, orderCount: 0 };
      }
      tableTotals[t].totalBirr += Number(order.total) || 0;
      tableTotals[t].orderCount += 1;
    }

    const sortedTables = Object.keys(tableTotals).sort((a, b) => Number(a) - Number(b));

    billsGridEl.innerHTML = sortedTables
      .map((tableKey) => {
        const info = tableTotals[tableKey];
        return `
          <div class="bill-card">
            <span class="bill-table">ጠረጴዛ ቁጥር ${tableKey}</span>
            <strong class="bill-amount">${info.totalBirr} ብር</strong>
            <span class="bill-meta">${info.orderCount} ትዕዛዞች</span>
            <button type="button" class="small-btn clear-table-bill-btn" data-table="${tableKey}" style="margin-top: 6px; border-color: rgba(234, 179, 8, 0.45); color: var(--accent);">🧹 ሂሳብ አጽዳ (Clear Bill)</button>
          </div>
        `;
      })
      .join("");
  }

  function checkNewAlerts(orders, calls) {
    let hasNewAlert = false;

    for (const order of orders) {
      if (order.status === "new" && !knownOrderIds.has(order.orderId)) {
        if (!isFirstLoad) hasNewAlert = true;
      }
      knownOrderIds.add(order.orderId);
    }

    for (const call of calls) {
      if (call.status === "pending" && !knownCallIds.has(call.callId)) {
        if (!isFirstLoad) hasNewAlert = true;
      }
      knownCallIds.add(call.callId);
    }

    if (hasNewAlert) {
      playAlertTone();
    }
    isFirstLoad = false;
  }

  function renderDashboard() {
    checkNewAlerts(currentOrders, currentCalls);

    const newOrders = currentOrders.filter((o) => o.status === "new");
    const prepOrders = currentOrders.filter((o) => o.status === "preparing");
    const servedOrders = currentOrders.filter((o) => o.status === "served");

    if (countNewEl) countNewEl.textContent = newOrders.length;
    if (countPrepEl) countPrepEl.textContent = prepOrders.length;
    if (countServedEl) countServedEl.textContent = servedOrders.length;

    if (ordersNewEl) {
      ordersNewEl.innerHTML =
        newOrders.length > 0
          ? newOrders.map(renderOrderCard).join("")
          : `<p class="empty-state">ምንም አዲስ ትዕዛዝ የለም</p>`;
    }

    if (ordersPrepEl) {
      ordersPrepEl.innerHTML =
        prepOrders.length > 0
          ? prepOrders.map(renderOrderCard).join("")
          : `<p class="empty-state">የሚዘጋጅ ትዕዛዝ የለም</p>`;
    }

    if (ordersServedEl) {
      ordersServedEl.innerHTML =
        servedOrders.length > 0
          ? servedOrders.map(renderOrderCard).join("")
          : `<p class="empty-state">ገና የተላከ ትዕዛዝ የለም</p>`;
    }

    renderWaiterCalls(currentCalls);
    renderTableBills(currentOrders);
  }

  async function syncFromServer() {
    try {
      const res = await fetch("/api/state", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      currentOrders = Array.isArray(data.orders) ? data.orders : [];
      currentCalls = Array.isArray(data.waiterCalls) ? data.waiterCalls : [];
      renderDashboard();
    } catch (err) {}
  }

  if (billsGridEl) {
    billsGridEl.addEventListener("click", async (event) => {
      const btn = event.target.closest(".clear-table-bill-btn");
      if (!btn) return;

      const tableNum = String(btn.dataset.table);
      const confirmed = window.confirm(
        `የጠረጴዛ ቁጥር ${tableNum} ሂሳብ እና የተላኩ ትዕዛዞች ይጸዱ? (የዕለቱ ጠቅላላ የሽያጭ መዝገብ አይቀንስም)`
      );
      if (!confirmed) return;

      try {
        await fetch(`/api/tables/${encodeURIComponent(tableNum)}/clear-bill`, {
          method: "POST"
        });
        await syncFromServer();
      } catch (err) {}
    });
  }

  const boardLayoutEl = document.querySelector(".board-layout");
  if (boardLayoutEl) {
    boardLayoutEl.addEventListener("click", async (event) => {
      const btn = event.target.closest(".action-btn");
      if (!btn) return;

      const orderId = btn.dataset.id;
      const action = btn.dataset.action;
      const nextStatus =
        action === "accept" ? "preparing" : action === "serve" ? "served" : null;
      if (!orderId || !nextStatus) return;

      try {
        await fetch(`/api/orders/${encodeURIComponent(orderId)}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: nextStatus })
        });
        await syncFromServer();
      } catch (err) {}
    });
  }

  if (waiterListEl) {
    waiterListEl.addEventListener("click", async (event) => {
      const btn = event.target.closest(".resolve-call-btn");
      if (!btn) return;

      const callId = btn.dataset.callId;
      if (!callId) return;

      try {
        await fetch(`/api/waiter-calls/${encodeURIComponent(callId)}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: "resolved" })
        });
        await syncFromServer();
      } catch (err) {}
    });
  }

  if (refreshBtn) {
    refreshBtn.addEventListener("click", () => {
      syncFromServer();
    });
  }

  syncFromServer();
  setInterval(syncFromServer, 1500);
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initBartenderPage);
} else {
  initBartenderPage();
}