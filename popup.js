const STORAGE_KEY = "lazyfill_config";

const FIELD_IDS = [
  "payrollNumber", "firstName", "lastName",
  "w1MonIn","w1MonOut","w1TueIn","w1TueOut","w1WedIn","w1WedOut","w1ThuIn","w1ThuOut","w1FriIn","w1FriOut",
  "w2SameAsW1",
  "w2MonIn","w2MonOut","w2TueIn","w2TueOut","w2WedIn","w2WedOut","w2ThuIn","w2ThuOut","w2FriIn","w2FriOut"
];

const ENTRY = {
  payrollNumber: "entry.1964915659",
  lastName:      "entry.1797063111",
  firstName:     "entry.1040501057",
  w1MonIn:  "entry.1284507694",
  w1MonOut: "entry.1149975853",
  w1TueIn:  "entry.338073373",
  w1TueOut: "entry.2003299282",
  w1WedIn:  "entry.858512325",
  w1WedOut: "entry.172679775",
  w1ThuIn:  "entry.1033241628",
  w1ThuOut: "entry.1570744316",
  w1FriIn:  "entry.1213484971",
  w1FriOut: "entry.1478712873",
  w2MonIn:  "entry.195945042",
  w2MonOut: "entry.843357759",
  w2TueIn:  "entry.1644695452",
  w2TueOut: "entry.1404214458",
  w2WedIn:  "entry.258274348",
  w2WedOut: "entry.1140156958",
  w2ThuIn:  "entry.816510806",
  w2ThuOut: "entry.1148200310",
  w2FriIn:  "entry.108579610",
  w2FriOut: "entry.1516401575"
};

const FORM_PREFILL_BASE =
  "https://docs.google.com/forms/d/e/1FAIpQLSeCLNkRPStBgpDVvX2ImhiH0b03jUphhXoBFeWAp_3VvWVdBw/viewform?usp=pp_url";

const W1_TO_W2 = [
  ["w1MonIn",  "w2MonIn"],
  ["w1MonOut", "w2MonOut"],
  ["w1TueIn",  "w2TueIn"],
  ["w1TueOut", "w2TueOut"],
  ["w1WedIn",  "w2WedIn"],
  ["w1WedOut", "w2WedOut"],
  ["w1ThuIn",  "w2ThuIn"],
  ["w1ThuOut", "w2ThuOut"],
  ["w1FriIn",  "w2FriIn"],
  ["w1FriOut", "w2FriOut"]
];

function $(id) {
  return document.getElementById(id);
}

function setStatus(msg) {
  const el = $("status");
  if (el) el.textContent = msg;
}

function copyWeek1ToWeek2() {
  for (const [w1, w2] of W1_TO_W2) {
    const a = $(w1), b = $(w2);
    if (a && b) b.value = a.value;
  }
}

function setWeek2Disabled(disabled) {
  for (const [, w2] of W1_TO_W2) {
    const el = $(w2);
    if (el) el.disabled = disabled;
  }
}

function applySameAsWeek1UI() {
  const cb = $("w2SameAsW1");
  const same = !!cb?.checked;
  if (same) copyWeek1ToWeek2();
  setWeek2Disabled(same);
}

function readForm() {
  const data = {};
  for (const id of FIELD_IDS) {
    const el = $(id);
    if (!el) { data[id] = ""; continue; }
    if (el.type === "checkbox") data[id] = !!el.checked;
    else data[id] = el.value.trim();
  }
  return data;
}

function writeForm(data) {
  for (const id of FIELD_IDS) {
    const el = $(id);
    if (!el) continue;
    if (el.type === "checkbox") el.checked = !!data?.[id];
    else if (typeof data?.[id] === "string") el.value = data[id];
  }
}

async function saveConfig() {
  applySameAsWeek1UI();
  const data = readForm();
  await chrome.storage.local.set({ [STORAGE_KEY]: { data, savedAt: Date.now() } });
  const autofillBtn = $("autofillBtn");
  if (autofillBtn) autofillBtn.disabled = false;
  setStatus("Saved ✅");
}

async function loadConfig() {
  const res = await chrome.storage.local.get(STORAGE_KEY);
  const cfg = res?.[STORAGE_KEY];
  if (cfg?.data) {
    writeForm(cfg.data);
    const autofillBtn = $("autofillBtn");
    if (autofillBtn) autofillBtn.disabled = false;
    setStatus("Loaded saved config ✅");
  } else {
    const autofillBtn = $("autofillBtn");
    if (autofillBtn) autofillBtn.disabled = true;
    setStatus("No saved config yet. Fill fields and hit Save.");
  }
}

function buildPrefillUrl(formPrefillBaseUrl, data) {
  const url = new URL(formPrefillBaseUrl);
  for (const [key, entryName] of Object.entries(ENTRY)) {
    const value = (data[key] ?? "").toString().trim();
    if (!value) continue;
    url.searchParams.set(entryName, value);
  }
  return url.toString();
}

async function openPrefilledFormFromStorage() {
  const res = await chrome.storage.local.get(STORAGE_KEY);
  const cfg = res?.[STORAGE_KEY];
  if (!cfg?.data) {
    setStatus("Save first before autofill.");
    return;
  }

  const data = { ...cfg.data };
  if (data.w2SameAsW1) {
    for (const [w1, w2] of W1_TO_W2) data[w2] = data[w1] || "";
  }

  const prefillUrl = buildPrefillUrl(FORM_PREFILL_BASE, data);

  try {
    await chrome.tabs.create({ url: prefillUrl });
    setStatus("Opened prefilled form ");
  } catch (e) {
    setStatus("tabs.create failed");
  }
}

document.addEventListener("DOMContentLoaded", async () => {
  const saveBtn = $("saveBtn");
  const autofillBtn = $("autofillBtn");
  const statusEl = $("status");

  if (!saveBtn || !autofillBtn || !statusEl) {
    setStatus("Missing required elements in popup.html");
    return;
  }

  try {
    await loadConfig();
  } catch (e) {
    setStatus("loadConfig failed");
  }

  applySameAsWeek1UI();

  const sameCb = $("w2SameAsW1");
  if (sameCb) {
    sameCb.addEventListener("change", () => {
      applySameAsWeek1UI();
    });

    for (const [w1] of W1_TO_W2) {
      const el = $(w1);
      if (!el) continue;
      el.addEventListener("input", () => {
        if ($("w2SameAsW1")?.checked) copyWeek1ToWeek2();
      });
    }
  }

  saveBtn.addEventListener("click", async () => {
    try {
      await saveConfig();
    } catch (e) {
      setStatus("Save failed");
    }
  });

  autofillBtn.addEventListener("click", async () => {
    setStatus("Autofill clicked…");
    await openPrefilledFormFromStorage();
  });
});

