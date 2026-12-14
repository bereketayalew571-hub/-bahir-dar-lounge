const DEFAULT_PINS = {
  bartender: "0000",
  admin: "1234"
};

let activePins = { ...DEFAULT_PINS };

try {
  const saved = JSON.parse(localStorage.getItem("lounge_pins") || "{}");
  activePins = {
    bartender: String((saved && saved.bartender) || DEFAULT_PINS.bartender).trim(),
    admin: String((saved && saved.admin) || DEFAULT_PINS.admin).trim()
  };
} catch (e) {}

const ROLE_META = {
  bartender: {
    redirectTo: "bartender.html",
    label: "ባርማን / ካሸር"
  },
  admin: {
    redirectTo: "admin.html",
    label: "ባለቤት / አስተዳዳሪ"
  }
};

function initLoginPage() {
  const loginForm = document.getElementById("login-form");
  const roleSelect = document.getElementById("role-select");
  const pinInput = document.getElementById("pin-input");
  const togglePinBtn = document.getElementById("toggle-pin-btn");
  const pinStatusText = document.getElementById("pin-status-text");
  const loginError = document.getElementById("login-error");

  function updatePinStatus() {
    if (!pinInput || !roleSelect || !pinStatusText) return;
    const val = pinInput.value.trim();
    const role = roleSelect.value;
    const expectedPin = activePins[role] || "";

    if (!val) {
      pinStatusText.textContent = "የተመረጠውን ሚና PIN ኮድ ያስገቡ";
      pinStatusText.style.color = "";
      return;
    }

    if (val === expectedPin) {
      pinStatusText.textContent = "✓ የPIN ኮድ ትክክል ነው — ለመግባት 'ግባ' ይጫኑ";
      pinStatusText.style.color = "#6ee7b7";
    } else if (val.length < expectedPin.length) {
      pinStatusText.textContent = `የገባው ቁጥር ${val.length}/${expectedPin.length} አሃዝ ነው`;
      pinStatusText.style.color = "#fcd34d";
    } else {
      pinStatusText.textContent = "✗ የPIN ኮድ ከተመረጠው ሚና ጋር አይጣጣምም";
      pinStatusText.style.color = "#fca5a5";
    }
  }

  async function syncPinsFromServer() {
    try {
      const res = await fetch("/api/state", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      if (data && data.pins) {
        activePins = {
          bartender: String(data.pins.bartender || DEFAULT_PINS.bartender).trim(),
          admin: String(data.pins.admin || DEFAULT_PINS.admin).trim()
        };
        localStorage.setItem("lounge_pins", JSON.stringify(activePins));
        updatePinStatus();
      }
    } catch (err) {}
  }

  if (togglePinBtn && pinInput) {
    togglePinBtn.addEventListener("click", () => {
      const isPassword = pinInput.type === "password";
      pinInput.type = isPassword ? "text" : "password";
      togglePinBtn.textContent = isPassword ? "🙈" : "👁";
    });
  }

  if (roleSelect) {
    roleSelect.addEventListener("change", () => {
      if (loginError) loginError.classList.add("hidden");
      updatePinStatus();
    });
  }

  if (pinInput) {
    pinInput.addEventListener("input", () => {
      if (loginError) loginError.classList.add("hidden");
      updatePinStatus();
    });
  }

  if (loginForm) {
    loginForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      await syncPinsFromServer();

      const selectedRole = roleSelect ? roleSelect.value : "bartender";
      const enteredPin = pinInput ? pinInput.value.trim() : "";
      const meta = ROLE_META[selectedRole];

      if (!meta || enteredPin !== activePins[selectedRole]) {
        if (loginError) {
          loginError.textContent = `የገባው PIN ለ${meta ? meta.label : "ተመረጠው ሚና"} ትክክል አይደለም። እንደገና ይሞክሩ።`;
          loginError.classList.remove("hidden");
        }
        if (pinInput) pinInput.focus();
        return;
      }

      sessionStorage.setItem("lounge_auth_role", selectedRole);
      sessionStorage.setItem("lounge_auth_time", String(Date.now()));
      window.location.href = meta.redirectTo;
    });
  }

  updatePinStatus();
  syncPinsFromServer();
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initLoginPage);
} else {
  initLoginPage();
}