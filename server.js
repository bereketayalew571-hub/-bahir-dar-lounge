const express = require("express");
const fs = require("fs");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;

const ROOT_DIR = __dirname;
const DATA_DIR = path.join(ROOT_DIR, "data");
const DB_FILE = path.join(DATA_DIR, "lounge-db.json");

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

const DEFAULT_DB = {
  menu: DEFAULT_MENU,
  orders: [],
  waiterCalls: [],
  dailySales: [],
  dayResetFlag: false,
  pins: {
    bartender: "0000",
    admin: "1234"
  }
};

function ensureDbFile() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(DB_FILE)) {
    fs.writeFileSync(DB_FILE, JSON.stringify(DEFAULT_DB, null, 2), "utf8");
  }
}

function readDb() {
  ensureDbFile();
  try {
    const raw = fs.readFileSync(DB_FILE, "utf8");
    const parsed = JSON.parse(raw);
    return {
      menu: Array.isArray(parsed.menu) && parsed.menu.length > 0 ? parsed.menu : [...DEFAULT_MENU],
      orders: Array.isArray(parsed.orders) ? parsed.orders : [],
      waiterCalls: Array.isArray(parsed.waiterCalls) ? parsed.waiterCalls : [],
      dailySales: Array.isArray(parsed.dailySales) ? parsed.dailySales : [],
      dayResetFlag: Boolean(parsed.dayResetFlag),
      pins: {
        bartender: (parsed.pins && parsed.pins.bartender) || "0000",
        admin: (parsed.pins && parsed.pins.admin) || "1234"
      }
    };
  } catch (err) {
    return {
      ...DEFAULT_DB,
      menu: [...DEFAULT_MENU],
      pins: { ...DEFAULT_DB.pins }
    };
  }
}

function writeDb(data) {
  ensureDbFile();
  fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2), "utf8");
}

app.use(express.json());
app.use(express.static(ROOT_DIR));

// ሙሉ state ማግኘት
app.get("/api/state", (req, res) => {
  const db = readDb();
  res.json(db);
});

// ሜኑ ማስቀመጥ
app.put("/api/menu", (req, res) => {
  const db = readDb();
  if (Array.isArray(req.body.menu)) {
    db.menu = req.body.menu;
    writeDb(db);
  }
  res.json({ ok: true, menu: db.menu });
});

// አዲስ ትዕዛዝ መላክ (ከደንበኛ ገጽ)
app.post("/api/orders", (req, res) => {
  const db = readDb();
  const newOrder = req.body;
  if (!newOrder || !Array.isArray(newOrder.items) || newOrder.items.length === 0) {
    return res.status(400).json({ ok: false, error: "Invalid order" });
  }

  db.dayResetFlag = false;
  db.orders.push(newOrder);

  const salesIds = new Set(db.dailySales.map((s) => s && s.orderId).filter(Boolean));
  if (!newOrder.orderId || !salesIds.has(newOrder.orderId)) {
    db.dailySales.push(newOrder);
  }

  writeDb(db);
  res.status(201).json({ ok: true, order: newOrder });
});

// የትዕዛዝ ሁኔታ ወይም የጠረጴዛ ሂሳብ ማዘመን
app.patch("/api/orders/:orderId", (req, res) => {
  const db = readDb();
  const { orderId } = req.params;
  db.orders = db.orders.map((order) =>
    order.orderId === orderId ? { ...order, ...req.body } : order
  );
  writeDb(db);
  res.json({ ok: true, orders: db.orders });
});

// የጠረጴዛ ሂሳብ ማጽዳት (Clear Bill)
app.post("/api/tables/:table/clear-bill", (req, res) => {
  const db = readDb();
  const tableNum = String(req.params.table);
  db.orders = db.orders
    .map((order) =>
      String(order.table) === tableNum && order.settled !== true
        ? { ...order, settled: true }
        : order
    )
    .filter((order) => !(String(order.table) === tableNum && order.status === "served"));
  writeDb(db);
  res.json({ ok: true, orders: db.orders });
});

// የአስተናጋጅ ጥሪ መላክ
app.post("/api/waiter-calls", (req, res) => {
  const db = readDb();
  const call = req.body;
  if (!call || !call.table) {
    return res.status(400).json({ ok: false, error: "Invalid call" });
  }
  db.waiterCalls.push(call);
  writeDb(db);
  res.status(201).json({ ok: true, call });
});

// የአስተናጋጅ ጥሪ መዝጋት
app.patch("/api/waiter-calls/:callId", (req, res) => {
  const db = readDb();
  const { callId } = req.params;
  db.waiterCalls = db.waiterCalls.map((c) =>
    c.callId === callId ? { ...c, ...req.body } : c
  );
  writeDb(db);
  res.json({ ok: true, waiterCalls: db.waiterCalls });
});

// PIN ማረጋገጥ ወይም መቀየር
app.put("/api/pins", (req, res) => {
  const db = readDb();
  const { currentAdminPin, targetRole, newPin } = req.body || {};

  if (String(currentAdminPin || "").trim() !== String(db.pins.admin)) {
    return res.status(403).json({ ok: false, error: "Invalid current admin PIN" });
  }
  if (!["bartender", "admin"].includes(targetRole)) {
    return res.status(400).json({ ok: false, error: "Invalid target role" });
  }
  if (String(newPin || "").trim().length < 4) {
    return res.status(400).json({ ok: false, error: "New PIN must be at least 4 digits" });
  }

  db.pins[targetRole] = String(newPin).trim();
  writeDb(db);
  res.json({ ok: true, pins: db.pins });
});

// የቀኑን ሂሳብ እና ትዕዛዞች ማጽዳት (Reset Day)
app.post("/api/reset-day", (req, res) => {
  const db = readDb();
  db.orders = [];
  db.waiterCalls = [];
  db.dailySales = [];
  db.dayResetFlag = true;
  writeDb(db);
  res.json({ ok: true });
});

app.listen(PORT, "0.0.0.0", () => {
  ensureDbFile();
  console.log(`Bahir Dar Lounge server running at http://localhost:${PORT}`);
});