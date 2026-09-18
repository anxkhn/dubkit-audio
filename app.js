const list = document.getElementById("voices");
const submit = document.getElementById("submit");
const status = document.getElementById("vote-status");
const nameInput = document.getElementById("voter-name");
const finePointer = window.matchMedia("(pointer: fine)").matches;

let shown = [];
let ticket = "";
let voted = false;
let dragEl = null;

function items() {
  return [...list.querySelectorAll(".voice")];
}

function order() {
  return items().map((el) => el.dataset.id);
}

function number() {
  items().forEach((el, i) => {
    el.querySelector(".rank").textContent = String(i + 1);
    el.querySelector(".up").disabled = voted || i === 0;
    el.querySelector(".down").disabled = voted || i === items().length - 1;
    el.draggable = !voted && finePointer;
  });
}

function dirty() {
  return shown.length > 0 && order().some((id, i) => id !== shown[i]);
}

function named() {
  return nameInput.value.trim().length > 0;
}

function hint() {
  if (voted) return;
  if (!ticket) {
    status.textContent = "Could not load rankings.";
    return;
  }
  if (!dirty() && !named()) status.textContent = "Move the list and add your name.";
  else if (!dirty()) status.textContent = "Move something before you submit.";
  else if (!named()) status.textContent = "Add your name.";
  else status.textContent = "Best at the top.";
}

function syncSubmit() {
  if (voted) {
    submit.disabled = true;
    nameInput.disabled = true;
    submit.textContent = "Saved";
    return;
  }
  submit.disabled = !(ticket && dirty() && named());
  submit.textContent = "Submit";
}

function applyOrder(ids) {
  ids.forEach((id) => {
    const el = list.querySelector(`[data-id="${id}"]`);
    if (el) list.appendChild(el);
  });
  shown = ids.slice();
  number();
  syncSubmit();
}

function move(el, dir) {
  if (voted) return;
  const sibling = dir < 0 ? el.previousElementSibling : el.nextElementSibling;
  if (!sibling) return;
  if (dir < 0) list.insertBefore(el, sibling);
  else list.insertBefore(sibling, el);
  number();
  syncSubmit();
  hint();
}

function onlyOne(player) {
  document.querySelectorAll("audio").forEach((other) => {
    if (other !== player) other.pause();
  });
}

function paintScores(tally, ballots) {
  const ranked = items().slice().sort((a, b) => {
    const sa = tally[a.dataset.id]?.score || 0;
    const sb = tally[b.dataset.id]?.score || 0;
    if (sb !== sa) return sb - sa;
    return a.dataset.id.localeCompare(b.dataset.id);
  });
  ranked.forEach((el) => list.appendChild(el));
  items().forEach((el) => {
    const row = tally[el.dataset.id] || { score: 0 };
    const score = el.querySelector(".score");
    score.hidden = false;
    score.textContent = ballots ? `${row.score} pts` : "0 pts";
  });
  number();
}

function lock() {
  voted = true;
  list.classList.add("locked");
  number();
  syncSubmit();
}

list.addEventListener("click", (e) => {
  const btn = e.target.closest("button");
  if (!btn || voted) return;
  const voice = btn.closest(".voice");
  if (!voice) return;
  if (btn.classList.contains("up")) move(voice, -1);
  if (btn.classList.contains("down")) move(voice, 1);
});

list.addEventListener("dragstart", (e) => {
  const voice = e.target.closest(".voice");
  if (!voice || voted || !finePointer || e.target.closest("audio, button")) {
    e.preventDefault();
    return;
  }
  dragEl = voice;
  voice.classList.add("dragging");
  e.dataTransfer.effectAllowed = "move";
  e.dataTransfer.setData("text/plain", voice.dataset.id);
});

list.addEventListener("dragend", () => {
  dragEl?.classList.remove("dragging");
  dragEl = null;
  number();
  syncSubmit();
  hint();
});

list.addEventListener("dragover", (e) => {
  e.preventDefault();
  const over = e.target.closest(".voice");
  if (!dragEl || !over || over === dragEl) return;
  const rect = over.getBoundingClientRect();
  const before = e.clientY < rect.top + rect.height / 2;
  list.insertBefore(dragEl, before ? over : over.nextElementSibling);
});

document.querySelectorAll("audio").forEach((player) => {
  player.addEventListener("play", () => onlyOne(player));
});

nameInput.addEventListener("input", () => {
  syncSubmit();
  hint();
});

nameInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !submit.disabled) submit.click();
});

submit.addEventListener("click", async () => {
  if (voted || !ticket || !dirty() || !named()) return;
  submit.disabled = true;
  try {
    const res = await fetch("/api/rank", {
      method: "POST",
      headers: { "content-type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({
        rank: order(),
        shown,
        ticket,
        name: nameInput.value,
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "save failed");
    lock();
    paintScores(data.tally, data.ballots);
    const who = data.name || nameInput.value.trim();
    status.textContent = data.ballots === 1
      ? `Saved, ${who}. First ranking in.`
      : `Saved, ${who}. ${data.ballots} rankings in.`;
  } catch (err) {
    syncSubmit();
    status.textContent = err.message === "already ranked"
      ? "You already ranked these."
      : err.message === "need a name"
        ? "Add your name."
        : "Could not save.";
  }
});

async function boot() {
  try {
    const res = await fetch("/api/rank", { credentials: "same-origin" });
    const data = await res.json();
    if (data.voted) {
      if (data.name) nameInput.value = data.name;
      lock();
      paintScores(data.tally, data.ballots);
      status.textContent = data.name
        ? `Already ranked as ${data.name}.`
        : "You already ranked these.";
      return;
    }
    if (Array.isArray(data.shown) && data.ticket) {
      ticket = data.ticket;
      applyOrder(data.shown);
      hint();
      return;
    }
  } catch {
    /* fall through */
  }
  ticket = "";
  syncSubmit();
  status.textContent = "Could not load rankings.";
}

boot();
