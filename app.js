const STORAGE_KEY = "randomDraw.items.v1";
const THEME_KEY = "randomDraw.theme.v1";
const FLIP_DURATION = 320;
const FLIP_EASING = "cubic-bezier(.2,.0,.0,1)";

const appShell = document.querySelector("#appShell");
const itemList = document.querySelector("#itemList");
const itemTemplate = document.querySelector("#itemTemplate");
const addForm = document.querySelector("#addForm");
const itemInput = document.querySelector("#itemInput");
const selectedPool = document.querySelector("#selectedPool");
const selectedCount = document.querySelector("#selectedCount");
const remainingBadge = document.querySelector("#remainingBadge");
const drawButton = document.querySelector("#drawButton");
const winnerZone = document.querySelector("#winnerZone");
const historyList = document.querySelector("#historyList");
const toggleLibraryButton = document.querySelector("#toggleLibraryButton");
const hideLibraryButton = document.querySelector("#hideLibraryButton");
const scrim = document.querySelector("#scrim");
const selectAllButton = document.querySelector("#selectAllButton");
const clearSelectionButton = document.querySelector("#clearSelectionButton");
const clearHistoryButton = document.querySelector("#clearHistoryButton");
const exportButton = document.querySelector("#exportButton");
const importFile = document.querySelector("#importFile");
const themeSelect = document.querySelector("#themeSelect");

let items = loadItems();
let selectedIds = new Set();
let currentWinner = null;
let history = [];
let historyCounter = 0;
let currentTheme = localStorage.getItem(THEME_KEY) || "system";

function createId() {
  return globalThis.crypto?.randomUUID?.() ?? `item-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function loadItems() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);

    // Current format.
    if (Array.isArray(parsed?.items)) {
      return normalizeImportedItems(parsed.items);
    }

    // Backward-compatible simple array format.
    if (Array.isArray(parsed)) {
      return normalizeImportedItems(parsed);
    }
  } catch (error) {
    console.warn("Could not load items from localStorage:", error);
  }

  return [];
}

function saveItems() {
  const payload = {
    version: 1,
    items: items.map((item) => ({ id: item.id, text: item.text })),
    updatedAt: new Date().toISOString(),
  };

  localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
}

function normalizeImportedItems(value) {
  const seen = new Set();
  const normalized = [];

  for (const entry of value ?? []) {
    const text = typeof entry === "string" ? entry : entry?.text;
    const cleanText = String(text ?? "").trim();

    if (!cleanText || seen.has(cleanText.toLocaleLowerCase())) continue;

    normalized.push({
      id: typeof entry === "object" && entry?.id ? String(entry.id) : createId(),
      text: cleanText,
    });

    seen.add(cleanText.toLocaleLowerCase());
  }

  return normalized;
}

function captureFlipState() {
  const state = new Map();

  document.querySelectorAll("[data-flip-key]").forEach((element) => {
    state.set(element.dataset.flipKey, element.getBoundingClientRect());
  });

  return state;
}

function playFlipAnimations(firstRects) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  document.querySelectorAll("[data-flip-key]").forEach((element) => {
    const first = firstRects.get(element.dataset.flipKey);
    if (!first) return;

    const last = element.getBoundingClientRect();
    const deltaX = first.left - last.left;
    const deltaY = first.top - last.top;
    const scaleX = first.width / Math.max(last.width, 1);
    const scaleY = first.height / Math.max(last.height, 1);

    const moved = Math.abs(deltaX) > 1 || Math.abs(deltaY) > 1 || Math.abs(scaleX - 1) > 0.02 || Math.abs(scaleY - 1) > 0.02;
    if (!moved) return;

    element.animate(
      [
        {
          transform: `translate(${deltaX}px, ${deltaY}px) scale(${scaleX}, ${scaleY})`,
          transformOrigin: "top left",
        },
        {
          transform: "translate(0, 0) scale(1, 1)",
          transformOrigin: "top left",
        },
      ],
      {
        duration: FLIP_DURATION,
        easing: FLIP_EASING,
      }
    );
  });
}

function animateFromRect(element, sourceRect, options = {}) {
  if (!element || !sourceRect || matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  const targetRect = element.getBoundingClientRect();
  const deltaX = sourceRect.left - targetRect.left;
  const deltaY = sourceRect.top - targetRect.top;
  const scaleX = sourceRect.width / Math.max(targetRect.width, 1);
  const scaleY = sourceRect.height / Math.max(targetRect.height, 1);

  element.animate(
    [
      {
        transform: `translate(${deltaX}px, ${deltaY}px) scale(${scaleX}, ${scaleY})`,
        opacity: options.fromOpacity ?? 0.82,
        borderRadius: options.fromRadius ?? "999px",
        transformOrigin: "top left",
      },
      {
        transform: "translate(0, 0) scale(1, 1)",
        opacity: 1,
        borderRadius: options.toRadius ?? getComputedStyle(element).borderRadius,
        transformOrigin: "top left",
      },
    ],
    {
      duration: options.duration ?? 460,
      easing: "cubic-bezier(.2,.85,.2,1)",
    }
  );
}

function renderWithFlip(options = {}) {
  const firstRects = captureFlipState();

  render(options);

  requestAnimationFrame(() => {
    playFlipAnimations(firstRects);

    if (options.winnerSourceRect) {
      animateFromRect(document.querySelector(".winner-card"), options.winnerSourceRect, {
        duration: 520,
        fromRadius: "999px",
      });
    }

    if (options.historySourceRect && options.historyFlipKey) {
      animateFromRect(document.querySelector(`[data-flip-key="${CSS.escape(options.historyFlipKey)}"]`), options.historySourceRect, {
        duration: 420,
        fromOpacity: 0.9,
        fromRadius: "32px",
      });
    }
  });
}

function render(options = {}) {
  renderItemList();
  renderSelectedPool();
  renderWinner(options);
  renderHistory();

  const count = selectedIds.size;
  selectedCount.textContent = count;
  remainingBadge.textContent = `${count} ready`;
  drawButton.disabled = count === 0;
}

function renderItemList() {
  itemList.replaceChildren();

  if (items.length === 0) {
    const empty = document.createElement("p");
    empty.className = "empty-state";
    empty.textContent = "Add your first item above. It will be saved in this browser.";
    itemList.append(empty);
    return;
  }

  for (const item of items) {
    const row = itemTemplate.content.firstElementChild.cloneNode(true);
    const checkbox = row.querySelector("input");
    const text = row.querySelector(".item-text");
    const deleteButton = row.querySelector(".delete-button");
    const isSelected = selectedIds.has(item.id);

    row.dataset.flipKey = `library-${item.id}`;
    row.dataset.itemId = item.id;
    row.setAttribute("role", "checkbox");
    row.setAttribute("aria-checked", String(isSelected));

    checkbox.checked = isSelected;
    row.classList.toggle("selected", isSelected);
    text.textContent = item.text;

    row.addEventListener("click", (event) => {
      if (event.target.closest(".delete-button")) return;
      event.preventDefault();
      toggleSelected(item.id);
    });

    row.addEventListener("keydown", (event) => {
      if (event.key !== " " && event.key !== "Enter") return;
      event.preventDefault();
      toggleSelected(item.id);
    });

    deleteButton.addEventListener("click", () => {
      deleteItem(item.id);
    });

    itemList.append(row);
  }
}

function renderSelectedPool() {
  selectedPool.replaceChildren();

  const selectedItems = items.filter((item) => selectedIds.has(item.id));

  if (selectedItems.length === 0) {
    const empty = document.createElement("p");
    empty.className = "empty-state";
    empty.textContent = "Select items from the library to build your draw pool.";
    selectedPool.append(empty);
    return;
  }

  for (const item of selectedItems) {
    const chip = document.createElement("button");
    chip.className = "pool-chip";
    chip.type = "button";
    chip.textContent = item.text;
    chip.title = "Remove from current draw";
    chip.dataset.flipKey = `pool-${item.id}`;
    chip.dataset.poolId = item.id;
    chip.addEventListener("click", () => {
      selectedIds.delete(item.id);
      renderWithFlip();
    });
    selectedPool.append(chip);
  }
}

function renderWinner(options = {}) {
  winnerZone.replaceChildren();

  if (!currentWinner) {
    const empty = document.createElement("p");
    empty.className = "empty-state";
    empty.textContent = "Your next drawn item will appear here.";
    winnerZone.append(empty);
    return;
  }

  const winnerCard = document.createElement("div");
  winnerCard.className = options.winnerSourceRect ? "winner-card" : "winner-card pop";
  winnerCard.textContent = currentWinner.text;
  winnerCard.dataset.winnerId = currentWinner.id;
  winnerZone.append(winnerCard);
}

function renderHistory() {
  historyList.replaceChildren();

  if (history.length === 0) {
    const empty = document.createElement("p");
    empty.className = "empty-state";
    empty.textContent = "Previous draws will stack here in order.";
    historyList.append(empty);
    return;
  }

  history.forEach((draw) => {
    const item = document.createElement("li");
    item.className = "history-chip";
    item.dataset.flipKey = `history-${draw.historyNumber}`;

    const number = document.createElement("span");
    number.className = "history-index";
    number.textContent = String(draw.historyNumber);

    const text = document.createElement("span");
    text.textContent = draw.text;

    item.append(number, text);
    historyList.append(item);
  });
}

function toggleSelected(id, forcedState) {
  const shouldSelect = typeof forcedState === "boolean" ? forcedState : !selectedIds.has(id);

  if (shouldSelect) {
    selectedIds.add(id);
  } else {
    selectedIds.delete(id);
  }

  renderWithFlip();
}

function deleteItem(id) {
  const item = items.find((entry) => entry.id === id);
  if (!item) return;

  const shouldDelete = confirm(`Delete "${item.text}" from the saved item library?`);
  if (!shouldDelete) return;

  items = items.filter((entry) => entry.id !== id);
  selectedIds.delete(id);

  if (currentWinner?.id === id) {
    currentWinner = null;
  }

  saveItems();
  renderWithFlip();
}

function addItem(text) {
  const cleanText = text.trim();
  if (!cleanText) return;

  const alreadyExists = items.some((item) => item.text.toLocaleLowerCase() === cleanText.toLocaleLowerCase());
  if (alreadyExists) {
    itemInput.value = "";
    itemInput.focus();
    return;
  }

  const newItem = { id: createId(), text: cleanText };
  items.push(newItem);
  selectedIds.add(newItem.id);

  saveItems();
  renderWithFlip();

  itemInput.value = "";
  itemInput.focus();
}

function drawRandomItem() {
  const selectedItems = items.filter((item) => selectedIds.has(item.id));
  if (selectedItems.length === 0) return;

  const randomIndex = Math.floor(Math.random() * selectedItems.length);
  const winner = selectedItems[randomIndex];

  const winnerSourceRect = document.querySelector(`[data-pool-id="${CSS.escape(winner.id)}"]`)?.getBoundingClientRect() ?? null;
  const previousWinnerRect = document.querySelector(".winner-card")?.getBoundingClientRect() ?? null;
  let historyFlipKey = null;

  if (currentWinner) {
    historyCounter += 1;
    historyFlipKey = `history-${historyCounter}`;

    history.unshift({
      id: currentWinner.id,
      text: currentWinner.text,
      drawnAt: new Date().toISOString(),
      historyNumber: historyCounter,
    });
  }

  currentWinner = {
    id: winner.id,
    text: winner.text,
    drawnAt: new Date().toISOString(),
  };

  selectedIds.delete(winner.id);
  renderWithFlip({
    winnerSourceRect,
    historySourceRect: previousWinnerRect,
    historyFlipKey,
  });
}

function exportItems() {
  const exportPayload = {
    version: 1,
    exportedAt: new Date().toISOString(),
    items: items.map((item) => item.text),
  };

  const blob = new Blob([JSON.stringify(exportPayload, null, 2)], {
    type: "application/json",
  });

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "random-draw-items.json";
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function importItems(file) {
  if (!file) return;

  const reader = new FileReader();

  reader.addEventListener("load", () => {
    try {
      const parsed = JSON.parse(String(reader.result));
      const importedItems = normalizeImportedItems(Array.isArray(parsed) ? parsed : parsed.items);

      if (importedItems.length === 0) {
        alert("No valid items were found in that JSON file.");
        return;
      }

      const shouldReplace = confirm(
        `Import ${importedItems.length} item${importedItems.length === 1 ? "" : "s"} and replace the current saved list?`
      );

      if (!shouldReplace) return;

      items = importedItems;
      selectedIds = new Set();
      currentWinner = null;
      history = [];
      historyCounter = 0;

      saveItems();
      renderWithFlip();
    } catch (error) {
      console.error(error);
      alert("That file is not valid JSON for this app.");
    } finally {
      importFile.value = "";
    }
  });

  reader.addEventListener("error", () => {
    alert("Could not read that file.");
    importFile.value = "";
  });

  reader.readAsText(file);
}

function setLibraryVisible(isVisible) {
  appShell.classList.toggle("library-hidden", !isVisible);

  const isMobile = matchMedia("(max-width: 780px)").matches;
  scrim.hidden = !isMobile || !isVisible;
}

function isLibraryVisible() {
  return !appShell.classList.contains("library-hidden");
}

function applyThemePreference(theme) {
  currentTheme = theme;
  localStorage.setItem(THEME_KEY, theme);

  const prefersDark = matchMedia("(prefers-color-scheme: dark)").matches;
  const resolvedTheme = theme === "system" ? (prefersDark ? "dark" : "light") : theme;
  document.documentElement.dataset.theme = resolvedTheme;

  const themeColor = resolvedTheme === "dark" ? "#141218" : "#6750a4";
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", themeColor);
}

addForm.addEventListener("submit", (event) => {
  event.preventDefault();
  addItem(itemInput.value);
});

drawButton.addEventListener("click", drawRandomItem);

selectAllButton.addEventListener("click", () => {
  selectedIds = new Set(items.map((item) => item.id));
  renderWithFlip();
});

clearSelectionButton.addEventListener("click", () => {
  selectedIds.clear();
  renderWithFlip();
});

clearHistoryButton.addEventListener("click", () => {
  history = [];
  historyCounter = 0;
  renderWithFlip();
});

exportButton.addEventListener("click", exportItems);

importFile.addEventListener("change", () => {
  importItems(importFile.files?.[0]);
});

toggleLibraryButton.addEventListener("click", () => {
  setLibraryVisible(!isLibraryVisible());
});

hideLibraryButton.addEventListener("click", () => {
  setLibraryVisible(false);
});

scrim.addEventListener("click", () => {
  setLibraryVisible(false);
});

themeSelect.addEventListener("change", () => {
  applyThemePreference(themeSelect.value);
});

matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
  if (currentTheme === "system") {
    applyThemePreference("system");
  }
});

window.addEventListener("keydown", (event) => {
  if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
    event.preventDefault();
    drawRandomItem();
  }

  if (event.key === "Escape" && isLibraryVisible() && matchMedia("(max-width: 780px)").matches) {
    setLibraryVisible(false);
  }
});

matchMedia("(max-width: 780px)").addEventListener("change", () => {
  setLibraryVisible(!matchMedia("(max-width: 780px)").matches);
});

// Desktop starts with the library visible; phone/tablet starts focused on the draw area.
setLibraryVisible(!matchMedia("(max-width: 780px)").matches);
themeSelect.value = currentTheme;
applyThemePreference(currentTheme);
render();
