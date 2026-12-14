if (sessionStorage.getItem("lounge_auth_role") !== "admin") {
  window.location.href = "login.html";
}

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

const CATEGORY_LABELS = {
  draft_beer: "ድራፍትና ቢራ",
  soft_water: "ለስላሳና ውሃ",
  spirits: "ውስኪና አረቄ",
  food: "ምግብና መክሰስ"
};

function initAdminPage() {
  const logoutBtn = document.getElementById("logout-btn");
  const statRevenueEl = document.getElementById("stat-revenue");
  const statOrdersEl = document.getElementById("stat-orders");
  const statTopItemEl = document.getElementById("stat-top-item");

  const addItemForm = document.getElementById("add-item-form");
  const itemNameInput = document.getElementById("item-name-input");
  const itemPriceInput = document.getElementById("item-price-input");
  const itemCatInput = document.getElementById("item-cat-input");
  const adminMenuListEl = document.getElementById("admin-menu-list");

  const qrTableInput = document.getElementById("qr-table-input");
  const generateQrBtn = document.getElementById("generate-qr-btn");
  const qrImageEl = document.getElementById("qr-image");
  const qrLabelEl = document.getElementById("qr-label");
  const qrUrlTextEl = document.getElementById("qr-url-text");
  const downloadQrBtn = document.getElementById("download-qr-btn");
  const printQrBtn = document.getElementById("print-qr-btn");

  const changePinForm = document.getElementById("change-pin-form");
  const pinTargetRoleEl = document.getElementById("pin-target-role");
  const currentAdminPinInput = document.getElementById("current-admin-pin-input");
  const newPinInput = document.getElementById("new-pin-input");
  const toggleCurrentPinBtn = document.getElementById("toggle-current-pin-btn");
  const toggleNewPinBtn = document.getElementById("toggle-new-pin-btn");
  const pinChangeStatusEl = document.getElementById("pin-change-status");

  const resetDayBtn = document.getElementById("reset-day-btn");

  let currentMenu = [...DEFAULT_MENU];
  let currentSales = [];

  if (logoutBtn) {
    logoutBtn.addEventListener("click", () => {
      sessionStorage.removeItem("lounge_auth_role");
      sessionStorage.removeItem("lounge_auth_time");
      window.location.href = "login.html";
    });
  }

  function renderStats() {
    if (!statRevenueEl || !statOrdersEl || !statTopItemEl) return;
    let totalRevenue = 0;
    const itemCounts = {};

    for (const order of currentSales) {
      totalRevenue += Number(order.total) || 0;
      for (const item of order.items || []) {
        itemCounts[item.name] = (itemCounts[item.name] || 0) + (Number(item.qty) || 0);
      }
    }

    statRevenueEl.textContent = `${totalRevenue} ብር`;
    statOrdersEl.textContent = String(currentSales.length);

    let topName = "-";
    let topQty = 0;
    for (const [name, qty] of Object.entries(itemCounts)) {
      if (qty > topQty) {
        topQty = qty;
        topName = `${name} (${qty})`;
      }
    }
    statTopItemEl.textContent = topName;
  }

  function renderAdminMenu() {
    if (!adminMenuListEl) return;

    if (currentMenu.length === 0) {
      adminMenuListEl.innerHTML = `<p class="empty-state">በሜኑ ውስጥ የተመዘገበ ዕቃ የለም።</p>`;
      return;
    }

    adminMenuListEl.innerHTML = currentMenu
      .map((item) => {
        const catLabel = CATEGORY_LABELS[item.category] || item.category;
        const isAvail = item.available !== false;
        return `
          <div class="admin-menu-row" data-id="${item.id}">
            <div class="admin-item-meta">
              <span class="admin-item-name">${item.name}</span>
              <span class="admin-item-cat">${catLabel}</span>
            </div>
            <div class="admin-item-actions">
              <input
                type="number"
                class="price-edit-input"
                value="${item.price}"
                min="1"
                aria-label="ዋጋ ያስተካክሉ"
              />
              <button type="button" class="small-btn save-price-btn">ዋጋ ቀይር</button>
              <button type="button" class="small-btn stock-btn ${isAvail ? "in" : "out"}">
                ${isAvail ? "አለ (In Stock)" : "አልቋል (Out)"}
              </button>
              <button type="button" class="small-btn delete-btn">ሰርዝ</button>
            </div>
          </div>
        `;
      })
      .join("");
  }

  async function persistMenuToServer(updatedMenu) {
    currentMenu = updatedMenu;
    localStorage.setItem("lounge_menu", JSON.stringify(currentMenu));
    renderAdminMenu();
    try {
      await fetch("/api/menu", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ menu: currentMenu })
      });
    } catch (err) {}
  }

  async function syncFromServer() {
    try {
      const res = await fetch("/api/state", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data.menu) && data.menu.length > 0) {
        currentMenu = data.menu;
        localStorage.setItem("lounge_menu", JSON.stringify(currentMenu));
      }
      currentSales = Array.isArray(data.dailySales) ? data.dailySales : [];
      renderStats();
      renderAdminMenu();
    } catch (err) {}
  }

  if (addItemForm) {
    addItemForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      const name = itemNameInput.value.trim();
      const price = Number(itemPriceInput.value);
      const category = itemCatInput.value;

      if (!name || price <= 0) return;

      const updated = [
        {
          id: "item_" + Date.now(),
          name,
          price,
          category,
          available: true
        },
        ...currentMenu
      ];

      addItemForm.reset();
      await persistMenuToServer(updated);
    });
  }

  if (adminMenuListEl) {
    adminMenuListEl.addEventListener("click", async (event) => {
      const row = event.target.closest(".admin-menu-row");
      if (!row) return;

      const id = row.dataset.id;
      let updated = [...currentMenu];

      if (event.target.classList.contains("save-price-btn")) {
        const input = row.querySelector(".price-edit-input");
        const newPrice = Number(input.value);
        if (newPrice > 0) {
          updated = updated.map((item) => (item.id === id ? { ...item, price: newPrice } : item));
          await persistMenuToServer(updated);
        }
      }

      if (event.target.classList.contains("stock-btn")) {
        updated = updated.map((item) =>
          item.id === id ? { ...item, available: item.available === false ? true : false } : item
        );
        await persistMenuToServer(updated);
      }

      if (event.target.classList.contains("delete-btn")) {
        updated = updated.filter((item) => item.id !== id);
        await persistMenuToServer(updated);
      }
    });
  }

  function getCleanTableNumber() {
    return Math.max(1, Number(qrTableInput && qrTableInput.value) || 1);
  }

  function generateTableQR(tableNum) {
    if (!qrTableInput || !qrLabelEl || !qrUrlTextEl || !qrImageEl) return;
    const cleanTable = Math.max(1, Number(tableNum) || 1);
    const basePath = window.location.href.replace(/admin\.html.*$/i, "index.html");
    const targetUrl = `${basePath}?table=${cleanTable}`;

    qrLabelEl.textContent = `ጠረጴዛ ቁጥር ${cleanTable}`;
    qrUrlTextEl.textContent = targetUrl;
    qrImageEl.src = `https://api.qrserver.com/v1/create-qr-code/?size=240x240&data=${encodeURIComponent(targetUrl)}`;
  }

  if (generateQrBtn) {
    generateQrBtn.addEventListener("click", () => {
      generateTableQR(qrTableInput.value);
    });
  }

  if (downloadQrBtn) {
    downloadQrBtn.addEventListener("click", async () => {
      const cleanTable = getCleanTableNumber();
      const src = qrImageEl.src;
      if (!src) return;

      try {
        const response = await fetch(src);
        const blob = await response.blob();
        const blobUrl = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = blobUrl;
        link.download = `bahir-dar-lounge-table-${cleanTable}-qr.png`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(blobUrl);
      } catch (err) {
        window.open(src, "_blank", "noopener,noreferrer");
      }
    });
  }

  if (printQrBtn) {
    printQrBtn.addEventListener("click", () => {
      const cleanTable = getCleanTableNumber();
      const imgSrc = qrImageEl.src;
      const urlText = qrUrlTextEl.textContent;
      const printWin = window.open("", "_blank", "width=420,height=520");
      if (!printWin) return;

      printWin.document.write(`
        <!DOCTYPE html>
        <html lang="am">
        <head>
          <meta charset="UTF-8" />
          <title>ጠረጴዛ ቁጥር ${cleanTable} — QR Code</title>
          <style>
            body {
              font-family: system-ui, sans-serif;
              display: flex;
              flex-direction: column;
              align-items: center;
              justify-content: center;
              min-height: 92vh;
              margin: 0;
              text-align: center;
              color: #111827;
            }
            .card {
              border: 2px solid #eab308;
              border-radius: 16px;
              padding: 24px;
              max-width: 300px;
            }
            h2 { margin: 0 0 6px; font-size: 1.25rem; }
            .table-num { font-size: 1.5rem; font-weight: 800; color: #b45309; margin: 8px 0 14px; }
            img { width: 210px; height: 210px; }
            p { font-size: 0.78rem; color: #4b5563; word-break: break-all; margin-top: 12px; }
          </style>
        </head>
        <body>
          <div class="card">
            <h2>Bahir Dar Lounge</h2>
            <div class="table-num">ጠረጴዛ ቁጥር ${cleanTable}</div>
            <img src="${imgSrc}" alt="QR Code" onload="window.print();" />
            <p>${urlText}</p>
          </div>
        </body>
        </html>
      `);
      printWin.document.close();
    });
  }

  function bindPinToggle(btn, input) {
    if (!btn || !input) return;
    btn.addEventListener("click", () => {
      const isPassword = input.type === "password";
      input.type = isPassword ? "text" : "password";
      btn.textContent = isPassword ? "🙈" : "👁";
    });
  }

  bindPinToggle(toggleCurrentPinBtn, currentAdminPinInput);
  bindPinToggle(toggleNewPinBtn, newPinInput);

  if (newPinInput && pinChangeStatusEl) {
    newPinInput.addEventListener("input", () => {
      const len = newPinInput.value.trim().length;
      if (len === 0) {
        pinChangeStatusEl.textContent = "አዲሱ PIN ወዲያውኑ በመግቢያ ገጽ ላይ ይሠራል።";
        pinChangeStatusEl.style.color = "";
      } else if (len < 4) {
        pinChangeStatusEl.textContent = `የአዲሱ PIN ርዝመት: ${len}/4 (ቢያንስ 4 አሃዝ ያስፈልጋል)`;
        pinChangeStatusEl.style.color = "#fcd34d";
      } else {
        pinChangeStatusEl.textContent = `✓ የPIN ርዝመት በቂ ነው (${len} አሃዝ)`;
        pinChangeStatusEl.style.color = "#6ee7b7";
      }
    });
  }

  if (changePinForm) {
    changePinForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      const currentAdminPin = currentAdminPinInput.value.trim();
      const newPin = newPinInput.value.trim();
      const targetRole = pinTargetRoleEl.value;

      try {
        const res = await fetch("/api/pins", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ currentAdminPin, targetRole, newPin })
        });
        const data = await res.json();

        if (!res.ok || !data.ok) {
          if (data.error === "Invalid current admin PIN") {
            pinChangeStatusEl.textContent = "✗ የአሁኑ የባለቤት PIN ትክክል አይደለም።";
            currentAdminPinInput.focus();
          } else {
            pinChangeStatusEl.textContent = "✗ አዲሱ PIN ቢያንስ 4 አሃዝ መሆን አለበት።";
            newPinInput.focus();
          }
          pinChangeStatusEl.style.color = "#fca5a5";
          return;
        }

        if (data.pins) {
          localStorage.setItem("lounge_pins", JSON.stringify(data.pins));
        }
        currentAdminPinInput.value = "";
        newPinInput.value = "";
        currentAdminPinInput.type = "password";
        newPinInput.type = "password";
        if (toggleCurrentPinBtn) toggleCurrentPinBtn.textContent = "👁";
        if (toggleNewPinBtn) toggleNewPinBtn.textContent = "👁";

        pinChangeStatusEl.textContent = `✓ ${targetRole === "admin" ? "የባለቤት" : "የባርማን"} PIN በተሳካ ሁኔታ ተቀይሯል።`;
        pinChangeStatusEl.style.color = "#6ee7b7";
      } catch (err) {
        pinChangeStatusEl.textContent = "✗ ከሰርቨሩ ጋር መገናኘት አልተቻለም።";
        pinChangeStatusEl.style.color = "#fca5a5";
      }
    });
  }

  if (resetDayBtn) {
    resetDayBtn.addEventListener("click", async () => {
      const confirmed = window.confirm(
        "እርግጠኛ ነህ? የዛሬውን ሁሉንም ትዕዛዞች፣ የጠረጴዛ ሂሳቦች እና የዕለት ገቢ ያጸዳል።"
      );
      if (!confirmed) return;

      try {
        await fetch("/api/reset-day", { method: "POST" });
        await syncFromServer();
      } catch (err) {}
    });
  }

  syncFromServer();
  setInterval(syncFromServer, 1500);
  generateTableQR(qrTableInput ? qrTableInput.value || 1 : 1);
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initAdminPage);
} else {
  initAdminPage();
}