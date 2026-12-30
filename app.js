const CDN = "https://cdn.anaskhan.me/cs50-dubs/gold";

const MODELS = {
  drama3: {
    id: "drama3",
    name: "Fish Audio Drama 3 V2 (Q4_K_S)",
    blindLabel: "Tape 01",
    specs: "Drama 3 V2 (78e5ab79 · FP32 routers · 1080p Gold · -16 LUFS)",
    src: "audio/gold/drama3.mp3",
    video: `${CDN}/drama3.mp4`,
  },
  higgs3: {
    id: "higgs3",
    name: "Higgs Audio v3 (4B)",
    blindLabel: "Tape 02",
    specs: "Boson AI · 9.3 GB · 24 kHz · 96.8/100 verified · 1080p Gold",
    src: "audio/gold/higgs3.mp3",
    video: `${CDN}/higgs3.mp4`,
  },
  fish_s2: {
    id: "fish_s2",
    name: "Fish Audio S2 Pro (4.4B)",
    blindLabel: "Tape 03",
    specs: "Fish Audio · 11.0 GB Dual-AR · 44.1 kHz · 1080p Gold",
    src: "audio/gold/fish_s2.mp3",
    video: `${CDN}/fish_s2.mp4`,
  },
  voxcpm2: {
    id: "voxcpm2",
    name: "VoxCPM2 (2B)",
    blindLabel: "Tape 04",
    specs: "VoxCPM2 (Controllable cloning · 48 kHz · 1080p Gold)",
    src: "audio/gold/voxcpm2.mp3",
    video: `${CDN}/voxcpm2.mp4`,
  },
};

const AUDIT_ROWS = [
  { name: "Fish Audio Drama 3 (Q4_K_S)", size: "35B MoE / 23.0 GiB · 44.1 kHz", lic: "Fish Community (<$500k)", status: "active", label: "Active", note: "V2 upgrade: FP32 routers + Q4_K_S experts + calm sampling (temp 0.70, top_p 0.78) on 24 GB L4 via audio.cpp at RTF 0.74." },
  { name: "Higgs Audio v3 TTS 4B", size: "4B / 9.3 GB · 24 kHz", lic: "Creator Use Grant", status: "active", label: "Active", note: "102 langs, strong technical/foreign words; free for monetized YouTube with Boson AI credit." },
  { name: "Fish Audio S2 Pro", size: "4.4B / 11.0 GB · 44.1 kHz", lic: "Research NC", status: "active", label: "Active", note: "Full 4.4B Dual-AR Fish baseline with calm sampling (temp 0.70, top_p 0.78) for comparing against Drama 3 Q4_K_S." },
  { name: "VoxCPM2", size: "2B / 5.0 GB · 48 kHz", lic: "Apache-2.0", status: "active", label: "Active", note: "V2 upgrade: controllable cloning mode with silence-trimmed reference removes heavy breaths while keeping 48 kHz clarity." },
  { name: "Maya 2 Native", size: "2.5B / 5.0 GB · 24 kHz", lic: "Apache-2.0", status: "archived", label: "Archived", note: "Fastest on L4 (RTF 0.39) and #2 real-time Hindi on VoiceArena, but sounded too dull for CS50 lecture energy." },
  { name: "Chatterbox Multilingual (+ t3_hi)", size: "500M / ~2-3 GB · 24 kHz", lic: "MIT", status: "archived", label: "Archived", note: "Previously hosted on audio.anaskhan.me. Clean Hindi phonology, but wrong voice identity/accent for David." },
  { name: "Coqui XTTS-v2", size: "467M / 2.1 GB · 24 kHz", lic: "CPML NC", status: "archived", label: "Archived", note: "Legacy 2023 baseline; voice identity not copied and crashes on raw Hindi digits." },
  { name: "Voxtral 4B TTS 2603", size: "4B / 8.0 GB · 24 kHz", lic: "CC-BY-NC-4.0", status: "archived", label: "Archived", note: "Open weights omit the audio encoder (preset voices only, no zero-shot cloning); sounded robotic." },
  { name: "OmniVoice (k2-fsa)", size: "0.6B / 2.5 GB · 24 kHz", lic: "CC-BY-NC", status: "testable", label: "Testable", note: "Previously hosted on audio.anaskhan.me (18s clip). 600+ langs with real clone API, kept English accent on Hindi." },
  { name: "SPRING_F5 (SPRINGLab)", size: "330M / 5.0 GB · 24 kHz", lic: "Apache-2.0", status: "testable", label: "Testable", note: "Previously hosted on audio.anaskhan.me (18s clip). 23 Indic + English; bloated on CPU, worth testing on CUDA." },
  { name: "dhee-indic-f5", size: "330M / 1.4 GB · 24 kHz", lic: "CC-BY-NC-4.0", status: "testable", label: "Testable", note: "Previously hosted on audio.anaskhan.me (18s clip). IndicF5 code-mix finetune; needs f5_tts loader rather than AutoModel." },
  { name: "Indic-Mio (SPRINGLab)", size: "0.6B / 1.6 GB · 44.1 kHz", lic: "Apache-2.0", status: "testable", label: "Testable", note: "Previously hosted on audio.anaskhan.me (18s clip). 22 Indic + English via MioCodec; weaker speaker lock than VoxCPM2." },
  { name: "Turbo Hinglish (ketav)", size: "350M / 1.6 GB · 24 kHz", lic: "MIT", status: "testable", label: "Testable", note: "Previously hosted on audio.anaskhan.me (18s clip). Romanized Hinglish only; identity leaks to its single training speaker." },
];

const listEl = document.getElementById("voices");
const submitBtn = document.getElementById("submit-btn");
const nameInput = document.getElementById("voter-name");
const statusEl = document.getElementById("vote-status");
const voterCountEl = document.getElementById("voter-count");
const leaderboardEl = document.getElementById("leaderboard");
const feedbackEl = document.getElementById("feedback-feed");
const blindBtn = document.getElementById("blind-toggle");
const auditBody = document.getElementById("audit-body");
const stageVideo = document.getElementById("stage-video");
const videoTitleEl = document.getElementById("video-title");
const channelBar = document.getElementById("channel-bar");

let activeVideoId = "source";

let state = {
  voted: false,
  ballots: 0,
  summary: {},
  shown: ["drama3", "higgs3", "fish_s2", "voxcpm2"],
  ticket: "",
  rank: ["drama3", "higgs3", "fish_s2", "voxcpm2"],
  ratings: {},
  notes: {},
  blind: false,
};

let activeAudio = null;
let activePlayBtn = null;
let lastPosition = 0;
let dragId = null;

function fmtTime(sec) {
  if (!Number.isFinite(sec) || sec < 0) return "0:00";
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

function stopCurrent() {
  if (activeAudio) {
    lastPosition = activeAudio.currentTime || lastPosition;
    activeAudio.pause();
  }
  if (activePlayBtn) {
    activePlayBtn.classList.remove("is-playing");
    const txt = activePlayBtn.querySelector(".play-text");
    if (txt) txt.textContent = "Play";
  }
  activeAudio = null;
  activePlayBtn = null;
}

function switchVideo(id, autoPlay = false) {
  stopCurrent();
  const wasPlaying = autoPlay || (!stageVideo.paused && !stageVideo.ended);
  const t = stageVideo.currentTime || lastPosition || 0;
  activeVideoId = id;

  const isSource = id === "source";
  const url = isSource ? `${CDN}/source-en.mp4` : MODELS[id].video;
  const label = isSource ? "Original English · David Malan" : displayTitle(id);
  videoTitleEl.textContent = label;

  if (stageVideo.src !== url) {
    stageVideo.src = url;
    stageVideo.onloadedmetadata = () => {
      if (t > 0 && Number.isFinite(stageVideo.duration) && t < stageVideo.duration) {
        stageVideo.currentTime = t;
      }
      if (wasPlaying) stageVideo.play().catch(() => {});
    };
  } else if (wasPlaying) {
    stageVideo.play().catch(() => {});
  }
  renderChannels();
}

function renderChannels() {
  channelBar.innerHTML = "";
  const list = [
    { id: "source", label: "Original English (David Malan)", tag: "REF" },
    ...state.rank.map((id, i) => ({ id, label: displayTitle(id), tag: `#0${i + 1}` })),
  ];
  for (const ch of list) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "chan-btn" + (activeVideoId === ch.id ? " active" : "");
    const left = document.createElement("span");
    left.textContent = ch.label;
    const right = document.createElement("span");
    right.className = "chan-tag";
    right.textContent = ch.tag;
    btn.append(left, right);
    btn.addEventListener("click", () => switchVideo(ch.id, true));
    channelBar.appendChild(btn);
  }
}

stageVideo.addEventListener("play", () => {
  stopCurrent();
});

stageVideo.addEventListener("timeupdate", () => {
  lastPosition = stageVideo.currentTime || lastPosition;
});

document.querySelectorAll(".jump-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    const sec = Number(btn.dataset.sec || 0);
    stageVideo.currentTime = sec;
    lastPosition = sec;
    stageVideo.play().catch(() => {});
  });
});

function wirePlayer(container) {
  const btn = container.querySelector(".play-btn");
  const scrub = container.querySelector(".scrubber");
  const timeEl = container.querySelector(".timecode");
  const audio = container.querySelector("audio");

  audio.addEventListener("loadedmetadata", () => {
    if (Number.isFinite(audio.duration) && audio.duration > 0) {
      scrub.max = audio.duration.toFixed(2);
      timeEl.textContent = `${fmtTime(audio.currentTime)} / ${fmtTime(audio.duration)}`;
    }
  });

  audio.addEventListener("timeupdate", () => {
    scrub.value = audio.currentTime;
    lastPosition = audio.currentTime;
    const dur = Number.isFinite(audio.duration) ? audio.duration : 59.4;
    timeEl.textContent = `${fmtTime(audio.currentTime)} / ${fmtTime(dur)}`;
  });

  audio.addEventListener("ended", () => {
    if (activeAudio === audio) stopCurrent();
  });

  scrub.addEventListener("input", () => {
    audio.currentTime = Number(scrub.value);
    lastPosition = audio.currentTime;
  });

  btn.addEventListener("click", () => {
    if (activeAudio === audio && !audio.paused) {
      stopCurrent();
      return;
    }
    if (!stageVideo.paused) stageVideo.pause();
    stopCurrent();
    activeAudio = audio;
    activePlayBtn = btn;
    btn.classList.add("is-playing");
    const txt = btn.querySelector(".play-text");
    if (txt) txt.textContent = "Pause";
    audio.play().catch(() => stopCurrent());
  });
}

function displayTitle(id) {
  const m = MODELS[id];
  return state.blind ? m.blindLabel : m.name;
}

function renderAudit() {
  auditBody.innerHTML = "";
  for (const row of AUDIT_ROWS) {
    const tr = document.createElement("tr");
    const tdName = document.createElement("td");
    const strong = document.createElement("strong");
    strong.textContent = row.name;
    tdName.appendChild(strong);

    const tdSize = document.createElement("td");
    tdSize.textContent = row.size;

    const tdLic = document.createElement("td");
    tdLic.textContent = row.lic;

    const tdStatus = document.createElement("td");
    const pill = document.createElement("span");
    pill.className = `badge ${row.status}`;
    pill.textContent = row.label;
    tdStatus.appendChild(pill);

    const tdNote = document.createElement("td");
    tdNote.textContent = row.note;

    tr.append(tdName, tdSize, tdLic, tdStatus, tdNote);
    auditBody.appendChild(tr);
  }
}

function renderVoices() {
  stopCurrent();
  listEl.innerHTML = "";

  state.rank.forEach((id, index) => {
    const m = MODELS[id];
    const li = document.createElement("li");
    li.className = "deck-row";
    li.dataset.id = id;
    li.draggable = true;

    li.addEventListener("dragstart", () => {
      dragId = id;
      li.classList.add("dragging");
    });
    li.addEventListener("dragend", () => {
      dragId = null;
      li.classList.remove("dragging");
    });
    li.addEventListener("dragover", (e) => e.preventDefault());
    li.addEventListener("drop", (e) => {
      e.preventDefault();
      if (!dragId || dragId === id) return;
      const from = state.rank.indexOf(dragId);
      const to = state.rank.indexOf(id);
      if (from === -1 || to === -1) return;
      state.rank.splice(from, 1);
      state.rank.splice(to, 0, dragId);
      renderVoices();
    });

    const rankCol = document.createElement("div");
    rankCol.className = "rank-col";
    const num = document.createElement("div");
    num.className = "rank-num";
    num.textContent = `0${index + 1}`;

    const stepBtns = document.createElement("div");
    stepBtns.className = "step-btns";

    const upBtn = document.createElement("button");
    upBtn.type = "button";
    upBtn.className = "step-btn";
    upBtn.disabled = index === 0;
    upBtn.setAttribute("aria-label", `Move ${displayTitle(id)} up`);
    upBtn.innerHTML = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="square"><polyline points="18 15 12 9 6 15"/></svg>`;
    upBtn.addEventListener("click", () => {
      if (index === 0) return;
      [state.rank[index - 1], state.rank[index]] = [state.rank[index], state.rank[index - 1]];
      renderVoices();
    });

    const downBtn = document.createElement("button");
    downBtn.type = "button";
    downBtn.className = "step-btn";
    downBtn.disabled = index === state.rank.length - 1;
    downBtn.setAttribute("aria-label", `Move ${displayTitle(id)} down`);
    downBtn.innerHTML = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="square"><polyline points="6 9 12 15 18 9"/></svg>`;
    downBtn.addEventListener("click", () => {
      if (index === state.rank.length - 1) return;
      [state.rank[index + 1], state.rank[index]] = [state.rank[index], state.rank[index + 1]];
      renderVoices();
    });

    stepBtns.append(upBtn, downBtn);
    rankCol.append(num, stepBtns);

    const body = document.createElement("div");
    body.className = "row-body";

    const top = document.createElement("div");
    top.className = "row-top";

    const headCopy = document.createElement("div");
    const h3 = document.createElement("h3");
    h3.className = "row-title";
    h3.textContent = displayTitle(id);
    const specs = document.createElement("p");
    specs.className = "row-specs";
    specs.textContent = state.blind ? "Blind mode · 59s CS50 clip" : m.specs;
    headCopy.append(h3, specs);

    const syncBtn = document.createElement("button");
    syncBtn.type = "button";
    syncBtn.className = "sync-btn";
    syncBtn.textContent = "Sync play";
    top.append(headCopy, syncBtn);

    const transport = document.createElement("div");
    transport.className = "transport";
    transport.innerHTML = `
      <button type="button" class="play-btn" aria-label="Play ${displayTitle(id)}">
        <svg class="icon-play" width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><polygon points="5 3 20 12 5 21 5 3"/></svg>
        <svg class="icon-pause" width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="5" y="4" width="5" height="16"/><rect x="14" y="4" width="5" height="16"/></svg>
        <span class="play-text">Play</span>
      </button>
      <input type="range" class="scrubber" min="0" max="59.4" value="0" step="0.05" aria-label="Seek">
      <span class="timecode">0:00 / 0:59</span>
      <audio preload="metadata" src="${m.src}"></audio>
    `;
    wirePlayer(transport);

    syncBtn.addEventListener("click", () => {
      const audio = transport.querySelector("audio");
      const btn = transport.querySelector(".play-btn");
      stopCurrent();
      audio.currentTime = Math.min(lastPosition, Number.isFinite(audio.duration) ? Math.max(0, audio.duration - 0.5) : lastPosition);
      activeAudio = audio;
      activePlayBtn = btn;
      btn.classList.add("is-playing");
      btn.querySelector(".play-text").textContent = "Pause";
      audio.play().catch(() => stopCurrent());
    });

    const ratingsGrid = document.createElement("div");
    ratingsGrid.className = "ratings-grid";
    const axes = [
      ["voice", "Voice likeness"],
      ["hindi", "Hindi flow"],
      ["clarity", "Audio clarity"],
    ];
    for (const [ax, label] of axes) {
      const box = document.createElement("div");
      box.className = "axis";
      const lbl = document.createElement("span");
      lbl.className = "axis-name";
      lbl.textContent = label;
      const grp = document.createElement("div");
      grp.className = "seg-group";
      const cur = state.ratings[id]?.[ax] || 0;
      for (let score = 1; score <= 5; score++) {
        const sb = document.createElement("button");
        sb.type = "button";
        sb.className = "seg-btn" + (cur === score ? " active" : "");
        sb.textContent = String(score);
        sb.setAttribute("aria-label", `${label} ${score} of 5 for ${displayTitle(id)}`);
        sb.addEventListener("click", () => {
          state.ratings[id] = state.ratings[id] || {};
          state.ratings[id][ax] = state.ratings[id][ax] === score ? 0 : score;
          grp.querySelectorAll(".seg-btn").forEach((el, i) => {
            el.classList.toggle("active", state.ratings[id][ax] === i + 1);
          });
        });
        grp.appendChild(sb);
      }
      box.append(lbl, grp);
      ratingsGrid.appendChild(box);
    }

    const noteInput = document.createElement("input");
    noteInput.type = "text";
    noteInput.className = "note-field";
    noteInput.maxLength = 280;
    noteInput.placeholder = `Note on ${displayTitle(id)} (breathing, accent, pacing)...`;
    noteInput.value = state.notes[id] || "";
    noteInput.addEventListener("input", () => {
      state.notes[id] = noteInput.value;
    });

    body.append(top, transport, ratingsGrid, noteInput);
    li.append(rankCol, body);
    listEl.appendChild(li);
  });
  renderChannels();
  videoTitleEl.textContent = activeVideoId === "source" ? "Original English · David Malan" : displayTitle(activeVideoId);
}

function renderLeaderboard() {
  voterCountEl.textContent = `${state.ballots} ${state.ballots === 1 ? "ballot" : "ballots"}`;
  const rows = Object.keys(MODELS)
    .map((id) => state.summary[id] || { id, borda: 0, wins: 0, avgRank: null, voiceAvg: null, hindiAvg: null, clarityAvg: null, overallAvg: null, feedback: [] })
    .sort((a, b) => (b.borda - a.borda) || ((b.overallAvg || 0) - (a.overallAvg || 0)));

  const maxBorda = Math.max(1, ...rows.map((r) => r.borda));
  leaderboardEl.innerHTML = "";

  rows.forEach((row, i) => {
    const el = document.createElement("div");
    el.className = "st-row";

    const top = document.createElement("div");
    top.className = "st-top";
    const name = document.createElement("span");
    name.className = "st-name";
    name.textContent = `0${i + 1} · ${displayTitle(row.id)}`;
    const pts = document.createElement("span");
    pts.className = "st-pts";
    pts.textContent = `${row.borda} pts · ${row.wins} #1`;
    top.append(name, pts);

    const track = document.createElement("div");
    track.className = "st-track";
    const fill = document.createElement("div");
    fill.className = "st-fill";
    fill.style.width = `${state.ballots ? Math.round((row.borda / maxBorda) * 100) : 0}%`;
    track.appendChild(fill);

    const meta = document.createElement("div");
    meta.className = "st-meta";
    meta.textContent = `V ${row.voiceAvg ?? "-"} · H ${row.hindiAvg ?? "-"} · C ${row.clarityAvg ?? "-"} · Avg #${row.avgRank ?? "-"}`;

    el.append(top, track, meta);
    leaderboardEl.appendChild(el);
  });

  const allFb = [];
  for (const row of rows) {
    for (const fb of row.feedback || []) {
      allFb.push({ ...fb, modelId: row.id });
    }
  }
  allFb.sort((a, b) => b.at - a.at);

  feedbackEl.innerHTML = "";
  if (!allFb.length) {
    const empty = document.createElement("p");
    empty.className = "block-note";
    empty.textContent = "No notes yet. Add feedback on any voice and submit your ballot.";
    feedbackEl.appendChild(empty);
    return;
  }

  for (const fb of allFb.slice(0, 24)) {
    const item = document.createElement("div");
    item.className = "note-entry";
    const meta = document.createElement("div");
    meta.className = "note-meta";
    const left = document.createElement("span");
    const mSpan = document.createElement("span");
    mSpan.className = "note-model";
    mSpan.textContent = displayTitle(fb.modelId);
    left.append(mSpan, document.createTextNode(` · ${fb.name}`));
    const right = document.createElement("span");
    right.textContent = `${fb.rank ? `#${fb.rank}` : ""}${fb.overall ? ` · ${fb.overall}/5` : ""}`;
    meta.append(left, right);

    const txt = document.createElement("p");
    txt.className = "note-text";
    txt.textContent = fb.text;
    item.append(meta, txt);
    feedbackEl.appendChild(item);
  }
}

async function submitVote() {
  submitBtn.disabled = true;
  statusEl.className = "status-msg";
  statusEl.textContent = "Saving ballot...";

  try {
    const res = await fetch("/api/vote", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        rank: state.rank,
        shown: state.shown,
        ticket: state.ticket,
        name: nameInput.value,
        ratings: state.ratings,
        notes: state.notes,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      statusEl.className = "status-msg err";
      statusEl.textContent = data.error || "Could not save ballot.";
      submitBtn.disabled = false;
      return;
    }

    state.voted = true;
    state.ballots = data.ballots;
    state.summary = data.summary || {};
    state.shown = data.shown || state.rank;
    state.ticket = data.ticket || state.ticket;
    state.blind = false;
    blindBtn.setAttribute("aria-pressed", "false");

    submitBtn.textContent = "Update ballot";
    submitBtn.disabled = false;
    statusEl.className = "status-msg ok";
    statusEl.textContent = data.updated
      ? "Ballot updated for this IP. Live standings refreshed."
      : "Ballot saved for this IP. You can edit and re-submit anytime.";
    renderVoices();
    renderLeaderboard();
  } catch {
    statusEl.className = "status-msg err";
    statusEl.textContent = "Network error while saving ballot.";
    submitBtn.disabled = false;
  }
}

blindBtn.addEventListener("click", () => {
  state.blind = !state.blind;
  blindBtn.setAttribute("aria-pressed", String(state.blind));
  renderVoices();
  renderLeaderboard();
});

submitBtn.addEventListener("click", submitVote);

async function init() {
  wirePlayer(document.querySelector(".ref-player"));
  renderAudit();

  try {
    const res = await fetch("/api/state", { cache: "no-store" });
    const data = await res.json();
    state.voted = Boolean(data.voted);
    state.ballots = data.ballots || 0;
    state.summary = data.summary || {};
    state.shown = data.shown || state.shown;
    state.ticket = data.ticket || "";

    if (data.mine) {
      state.rank = data.mine.rank.slice();
      state.ratings = data.mine.ratings || {};
      state.notes = data.mine.notes || {};
      nameInput.value = data.mine.name || "";
      submitBtn.textContent = "Update ballot";
      statusEl.className = "status-msg ok";
      statusEl.textContent = "Loaded your saved ballot for this IP.";
    } else {
      state.rank = state.shown.slice();
      if (state.voted) {
        submitBtn.textContent = "Update ballot";
        statusEl.textContent = "This IP already has a ballot. A new one replaces it.";
      }
    }
  } catch {
    statusEl.className = "status-msg err";
    statusEl.textContent = "Could not load live standings.";
  }

  renderVoices();
  renderLeaderboard();
}

init();
