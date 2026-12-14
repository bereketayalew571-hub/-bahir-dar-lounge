const DEFAULT_MENU = [
  { id: "draft_1", name: "ድራፍት (Draft Beer)", price: 65, category: "draft_beer", available: true },
  { id: "st_george", name: "ሴንት ጆርጅ ቢራ (St. George)", price: 85, category: "draft_beer", available: true },
  { id: "walia", name: "ዋልያ ቢራ (Walia Beer)", price: 85, category: "draft_beer", available: true },
  { id: "bedele", name: "በደሌ ስፔሻል (Bedele Special)", price: 90, category: "draft_beer", available: true },
  { id: "coca", name: "ኮካ ኮላ / ስፕራይት", price: 50, category: "soft_water", available: true },
  { id: "water", name: "የታሸገ ውሃ (1 ሊትር)", price: 40, category: "soft_water", available: true },
  { id: "black_label", name: "ብላክ ሌብል (Shot)", price: 350, category: "spirits", available: true },
  { id: "double_black", name: "ደብል ብላክ (Shot)", price: 450, category: "spirits", available: true },
  { id: "tibs", name: "የበሬ ጥብስ (መክሰስ)", price: 420, category: "food", available: true },
  { id: "kitfo", name: "ልዩ ክትፎ", price: 500, category: "food", available: true }
];

function readLocalMenuFallback() {
  try {
    const saved = localStorage.getItem("lounge_menu");
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch (e) {}
  return [...DEFAULT_MENU];
}

async function fetchServerState() {
  try {
    const res = await fetch("/api/state", { cache: "no-store" });
    if (!res.ok) throw new Error("Failed to fetch state");
    return await res.json();
  } catch (err) {
    return null;
  }
}

async function fetchServerMenu() {
  const data = await fetchServerState();
  if (data && Array.isArray(data.menu) && data.menu.length > 0) {
    localStorage.setItem("lounge_menu", JSON.stringify(data.menu));
    return data.menu;
  }
  return readLocalMenuFallback();
}

function initCustomerPage() {
  let MENU_ITEMS = readLocalMenuFallback();

  const urlParams = new URLSearchParams(window.location.search);
  const tableNumber = urlParams.get("table") || "1";

  const tableBadge = document.getElementById("table-badge");
  const menuList = document.getElementById("menu-list");
  const catButtons = document.querySelectorAll(".cat-btn");
  const cartBar = document.getElementById("cart-bar");
  const cartCountEl = document.getElementById("cart-count");
  const cartTotalEl = document.getElementById("cart-total");
  const orderNoteInput = document.getElementById("order-note-input");
  const orderNowBtn = document.getElementById("order-now-btn");
  const callWaiterBtn = document.getElementById("call-waiter-btn");
  const modal = document.getElementById("confirmation-modal");
  const modalIcon = document.getElementById("modal-icon");
  const modalTitle = document.getElementById("modal-title");
  const modalMessage = document.getElementById("modal-message");
  const closeModalBtn = document.getElementById("close-modal-btn");

  const statusCardEl = document.getElementById("customer-order-status");
  const statusTextEl = document.getElementById("customer-status-text");

  if (tableBadge) {
    tableBadge.textContent = `ጠረጴዛ ቁጥር ${tableNumber}`;
  }

  let selectedCategory = "all";
  const cart = {};
  let lastSubmittedOrderId = sessionStorage.getItem(`lounge_last_order_${tableNumber}`) || "";

  function renderCustomerOrderStatus(orders) {
    if (!statusCardEl || !statusTextEl) return;

    const tableOrders = (Array.isArray(orders) ? orders : []).filter(
      (o) => String(o.table) === String(tableNumber) && o.settled !== true
    );

    if (tableOrders.length === 0) {
      statusCardEl.classList.add("hidden");
      return;
    }

    const trackedOrder =
      tableOrders.find((o) => o.orderId === lastSubmittedOrderId) ||
      tableOrders[tableOrders.length - 1];

    let label = "ተልኳል (በመጠባበቅ ላይ)";
    let color = "#facc15";

    if (trackedOrder.status === "preparing") {
      label = "እየተዘጋጀ ነው";
      color = "#60a5fa";
    } else if (trackedOrder.status === "served") {
      label = "ተልኳል / ደርሷል";
      color = "#10b981";
    }

    statusCardEl.classList.remove("hidden");
    statusTextEl.textContent = label;
    statusTextEl.style.color = color;
  }

  function renderMenu() {
    if (!menuList) return;

    const filteredItems =
      selectedCategory === "all"
        ? MENU_ITEMS
        : MENU_ITEMS.filter((item) => item.category === selectedCategory);

    if (filteredItems.length === 0) {
      menuList.innerHTML = `<p class="empty-state">በዚህ ምድብ ዕቃ አልተገኘም።</p>`;
      return;
    }

    menuList.innerHTML = filteredItems
      .map((item) => {
        const isAvailable = item.available !== false;
        const qty = isAvailable ? (cart[item.id] || 0) : 0;

        return `
          <article class="menu-card ${!isAvailable ? "out-of-stock" : ""}">
            <div class="item-info">
              <h2 class="item-name">${item.name}</h2>
              <span class="item-price">${isAvailable ? `${item.price} ብር` : "አልቋል (Out of Stock)"}</span>
            </div>
            <div class="qty-controls">
              ${
                isAvailable
                  ? `
                    ${
                      qty > 0
                        ? `<button class="qty-btn minus-btn" type="button" data-id="${item.id}" aria-label="ቀንስ">-</button>
                           <span class="qty-value">${qty}</span>`
                        : ""
                    }
                    <button class="qty-btn add-btn" type="button" data-id="${item.id}" aria-label="ጨምር">+</button>
                  `
                  : `<span class="sold-out-tag">አልቋል</span>`
              }
            </div>
          </article>
        `;
      })
      .join("");
  }

  function updateCartBar() {
    if (!cartBar || !cartCountEl || !cartTotalEl) return;
    let totalItems = 0;
    let totalPrice = 0;

    for (const item of MENU_ITEMS) {
      if (item.available === false) continue;
      const qty = cart[item.id] || 0;
      if (qty > 0) {
        totalItems += qty;
        totalPrice += qty * item.price;
      }
    }

    if (totalItems > 0) {
      cartBar.classList.remove("hidden");
      cartCountEl.textContent = `${totalItems} ${totalItems === 1 ? "ዕቃ" : "ዕቃዎች"}`;
      cartTotalEl.textContent = `${totalPrice} ብር`;
    } else {
      cartBar.classList.add("hidden");
    }
  }

  async function syncFromServer() {
    const data = await fetchServerState();
    if (!data) return;

    if (Array.isArray(data.menu) && data.menu.length > 0) {
      const changed = JSON.stringify(data.menu) !== JSON.stringify(MENU_ITEMS);
      MENU_ITEMS = data.menu;
      localStorage.setItem("lounge_menu", JSON.stringify(MENU_ITEMS));
      if (changed) {
        renderMenu();
        updateCartBar();
      }
    }

    renderCustomerOrderStatus(data.orders);
  }

  if (menuList) {
    menuList.addEventListener("click", (event) => {
      const addBtn = event.target.closest(".add-btn");
      const minusBtn = event.target.closest(".minus-btn");

      if (addBtn) {
        const id = addBtn.dataset.id;
        const item = MENU_ITEMS.find((m) => m.id === id);
        if (!item || item.available === false) return;

        cart[id] = (cart[id] || 0) + 1;
        renderMenu();
        updateCartBar();
      }

      if (minusBtn) {
        const id = minusBtn.dataset.id;
        if (cart[id] > 1) {
          cart[id] -= 1;
        } else {
          delete cart[id];
        }
        renderMenu();
        updateCartBar();
      }
    });
  }

  catButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      catButtons.forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      selectedCategory = btn.dataset.category;
      renderMenu();
    });
  });

  function showModal(icon, title, message) {
    if (!modal || !modalIcon || !modalTitle || !modalMessage) return;
    modalIcon.textContent = icon;
    modalTitle.textContent = title;
    modalMessage.textContent = message;
    modal.classList.remove("hidden");
  }

  if (closeModalBtn && modal) {
    closeModalBtn.addEventListener("click", () => {
      modal.classList.add("hidden");
    });
  }

  if (orderNowBtn) {
    orderNowBtn.addEventListener("click", async () => {
      const orderedItems = MENU_ITEMS
        .filter((item) => item.available !== false && cart[item.id] > 0)
        .map((item) => ({
          id: item.id,
          name: item.name,
          price: item.price,
          qty: cart[item.id]
        }));

      if (orderedItems.length === 0) return;

      const totalAmount = orderedItems.reduce((sum, item) => sum + item.price * item.qty, 0);
      const noteText = orderNoteInput ? orderNoteInput.value.trim() : "";
      const nowMs = Date.now();
      const orderId = "ORD-" + nowMs;

      const orderPayload = {
        orderId,
        table: tableNumber,
        items: orderedItems,
        total: totalAmount,
        note: noteText,
        status: "new",
        createdAtMs: nowMs,
        createdAt: new Date(nowMs).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
      };

      lastSubmittedOrderId = orderId;
      sessionStorage.setItem(`lounge_last_order_${tableNumber}`, orderId);

      try {
        const res = await fetch("/api/orders", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(orderPayload)
        });
        if (!res.ok) throw new Error("Order failed");
      } catch (err) {
        const existingOrders = JSON.parse(localStorage.getItem("lounge_orders") || "[]");
        existingOrders.push(orderPayload);
        localStorage.setItem("lounge_orders", JSON.stringify(existingOrders));
      }

      for (const key of Object.keys(cart)) {
        delete cart[key];
      }
      if (orderNoteInput) orderNoteInput.value = "";
      renderMenu();
      updateCartBar();
      renderCustomerOrderStatus([orderPayload]);

      showModal(
        "✅",
        "ትዕዛዝዎ ደርሷል!",
        `ለጠረጴዛ ቁጥር ${tableNumber} የታዘዘው ትዕዛዝ ወደ ባርማኑ ተልኳል። በጥቂት ደቂቃዎች ውስጥ ይመጣልዎታል።`
      );
    });
  }

  if (callWaiterBtn) {
    callWaiterBtn.addEventListener("click", async () => {
      const callPayload = {
        callId: "CALL-" + Date.now(),
        table: tableNumber,
        status: "pending",
        time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
      };

      try {
        const res = await fetch("/api/waiter-calls", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(callPayload)
        });
        if (!res.ok) throw new Error("Waiter call failed");
      } catch (err) {
        const waiterCalls = JSON.parse(localStorage.getItem("lounge_waiter_calls") || "[]");
        waiterCalls.push(callPayload);
        localStorage.setItem("lounge_waiter_calls", JSON.stringify(waiterCalls));
      }

      showModal(
        "🔔",
        "አስተናጋጅ ተጠርቷል!",
        `ጠረጴዛ ቁጥር ${tableNumber} አስተናጋጅ እንደሚፈልግ ለባርማኑ ማንቂያ ተልኳል።`
      );
    });
  }

  renderMenu();
  syncFromServer();
  setInterval(syncFromServer, 2000);
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initCustomerPage);
} else {
  initCustomerPage();
}