// ============================================================
// ROUND DATA - edit this to change the game
// ============================================================
// seconds  : countdown length
// pace     : assessment speed (1 = normal, bigger = slower)
// messages : shown one at a time during the assessment
const rounds = [
  {
    rarity: "Plankton",
    colour: "#B6BDBB",
    category: "Something sold in a supermarket.",
    seconds: 30,
    hint: "Keep it simple.",
    gift: "Chocolates",
    why: "A universally acceptable Christmas gift.",
    messages: ["Reviewing submission."],
    pace: 0.95
  },
  {
    rarity: "Too Clever",
    colour: "#E9AC76",
    category: "Something that might bring harmony into someone's life.",
    seconds: 30,
    hint: "Overthinking is encouraged.",
    gift: "A guide to feng shui",
    why: "An attempt to improve your feng shui and address your chronic need to drum on things.",
    messages: ["Evaluating unnecessary cleverness."],
    pace: 1.05
  },
  {
    rarity: "Schooler",
    colour: "#84B4DB",
    category: "Something available in multiple sizes.",
    seconds: 30,
    hint: "Nothing too obvious.",
    gift: "Graphic T-shirt",
    why: "Demonstrates a competent understanding of your wardrobe.",
    messages: ["Consulting the Christmas committee."],
    pace: 1
  },
  {
    rarity: "Rare",
    colour: "#8BC6A1",
    category: "An inanimate representation of something living.",
    seconds: 30,
    hint: "Think a little harder.",
    gift: "LEGO Bonsai Tree",
    why: "Evidence of extensive and highly targeted stalking of your Notes app.",
    messages: ["Consulting the Christmas committee."],
    pace: 1.05
  },
  {
    rarity: "Deep Cut",
    colour: "#BD98E5",
    category: "Something you might find in Spitalfields.",
    seconds: 60,
    hint: "The more obscure, the better.",
    gift: "P&Co cap",
    why: "Requires knowledge of a specific excursion to Spitalfields.",
    messages: ["Reviewing obscure references."],
    pace: 1.1
  },
  {
    rarity: "One in a Krillion",
    colour: "#E5C77B",
    category: "Something irreplaceable.",
    seconds: 60,
    hint: "Make this one count.",
    gift: "You.",
    why: "", // the last round deliberately has no justification
    messages: ["Finalising classification."],
    pace: 1.15
  }
];

// How long each assessment line stays before the next one (milliseconds)
const timings = {
  received: 1500,
  assessing: 1700,
  message: 2300,
  awarded: 1600
};

const SAVE_KEY = "krillion-christmas";

// ============================================================
// GAME STATE
// ============================================================
let currentRoundIndex = 0;
let answers = [];
let currentState = "intro"; // intro, question, assessing, result, finished
let timerDeadline = 0;
let timerInterval = null;
let hasSubmitted = false;
let pendingTimeouts = [];
let soundOn = true;
let audio = null;

const app = document.getElementById("app");
const particles = document.getElementById("particles");
const muteButton = document.getElementById("mute");

// ============================================================
// HELPERS
// ============================================================
function later(action, delay) {
  pendingTimeouts.push(setTimeout(action, delay));
}

// Swap the screen and tidy up anything left from the old one
function showScreen(html) {
  stopTimer();
  pendingTimeouts.forEach(clearTimeout);
  pendingTimeouts = [];
  particles.innerHTML = "";
  document.body.classList.remove("final");
  app.innerHTML = '<section class="screen">' + html + "</section>";
  window.scrollTo(0, 0);
}

function setAccent(index) {
  document.documentElement.style.setProperty("--accent", rounds[index].colour);
  document.documentElement.style.setProperty("--level", index + 1);
}

// Progress is kept while the tab is open, so a phone reloading
// the page mid-unwrapping does not send him back to the start.
// Closing the tab clears it.
function saveProgress() {
  try {
    sessionStorage.setItem(SAVE_KEY, JSON.stringify({ currentRoundIndex, answers }));
  } catch (error) { /* storage blocked: the game still works */ }
}

function loadProgress() {
  try {
    return JSON.parse(sessionStorage.getItem(SAVE_KEY));
  } catch (error) {
    return null;
  }
}

// ============================================================
// SOUND - short generated tones, no audio files
// ============================================================
function playNotes(frequencies) {
  if (!soundOn || !audio) return;
  frequencies.forEach(function (frequency, i) {
    const start = audio.currentTime + i * 0.11;
    const tone = audio.createOscillator();
    const volume = audio.createGain();
    tone.frequency.value = frequency;
    volume.gain.setValueAtTime(0.05, start);
    volume.gain.exponentialRampToValueAtTime(0.001, start + 0.45);
    tone.connect(volume);
    volume.connect(audio.destination);
    tone.start(start);
    tone.stop(start + 0.5);
  });
}

// Browsers only allow audio after a tap or key press
function unlockAudio() {
  const AudioContext = window.AudioContext || window.webkitAudioContext;
  if (!audio && AudioContext) audio = new AudioContext();
  if (audio && audio.state === "suspended") audio.resume();
}

// ============================================================
// SCREENS
// ============================================================
function renderIntro() {
  currentState = "intro";
  const dots = rounds.map(function (round) {
    return '<span style="--dot:' + round.colour + '"></span>';
  }).join("");

  showScreen(
    '<p class="label">25 December 2026</p>' +
    "<h1>KRILLION</h1>" +
    '<p class="subtitle">Christmas Edition</p>' +
    '<p class="spaced">Six rounds. Six rarities. Six presents.</p>' +
    '<div class="dots" aria-hidden="true">' + dots + "</div>" +
    '<p class="muted">For each category, submit an answer that matches the target rarity to unlock a Christmas gift.</p>' +
    '<button id="begin" type="button" class="spaced">Begin game</button>' +
    '<p class="label spaced">Made for an audience of exactly one.</p>'
  );
  document.getElementById("begin").addEventListener("click", startGame);
}

function startGame() {
  if (currentState !== "intro") return;
  unlockAudio();
  currentRoundIndex = 0;
  answers = [];
  renderQuestion();
}

function renderQuestion() {
  currentState = "question";
  hasSubmitted = false;
  saveProgress();
  setAccent(currentRoundIndex);
  const round = rounds[currentRoundIndex];

  const segments = rounds.map(function (item, i) {
    let type = "";
    if (i < currentRoundIndex) type = "done";
    if (i === currentRoundIndex) type = "current";
    return '<li class="' + type + '" style="--dot:' + item.colour + '"></li>';
  }).join("");

  showScreen(
    '<p class="label">Round ' + (currentRoundIndex + 1) + " of " + rounds.length + "</p>" +
    '<ol class="segments" aria-label="' + currentRoundIndex + " of " + rounds.length + ' rounds completed">' + segments + "</ol>" +
    '<div id="clock">' +
      '<div class="timer" id="time" role="timer" aria-label="Time remaining"></div>' +
      '<div class="timer-track"><div class="timer-bar" id="bar"></div></div>' +
      '<p class="extension" id="extension" aria-live="polite"></p>' +
    "</div>" +
    '<p class="label">Target rarity</p>' +
    '<p class="rarity">' + round.rarity + "</p>" +
    '<div class="card"><h2>' + round.category + "</h2></div>" +
    '<form id="form" autocomplete="off">' +
      '<label class="label" for="answer">Your answer</label>' +
      '<input id="answer" type="text" maxlength="150" enterkeyhint="send">' +
      '<button id="submit" type="submit" disabled>Submit answer</button>' +
      '<p class="hint">' + round.hint + "</p>" +
    "</form>"
  );

  const input = document.getElementById("answer");
  const button = document.getElementById("submit");
  input.addEventListener("input", function () {
    button.disabled = input.value.trim() === "";
  });
  document.getElementById("form").addEventListener("submit", submitAnswer);

  // Only auto-focus with a mouse: on phones the keyboard would cover the question
  if (window.matchMedia("(pointer: fine)").matches) {
    input.focus({ preventScroll: true });
  }
  startTimer(round.seconds);
}

// ============================================================
// TIMER - based on a deadline, so it stays accurate in the background
// ============================================================
function startTimer(seconds) {
  stopTimer();
  timerDeadline = Date.now() + seconds * 1000;
  updateTimer();
  timerInterval = setInterval(updateTimer, 200);
}

function updateTimer() {
  if (currentState !== "question") return;
  const total = rounds[currentRoundIndex].seconds;
  const msLeft = Math.max(0, timerDeadline - Date.now());
  const secondsLeft = Math.ceil(msLeft / 1000);
  const minutes = Math.floor(secondsLeft / 60);

  document.getElementById("time").textContent =
    minutes + ":" + String(secondsLeft % 60).padStart(2, "0");
  document.getElementById("bar").style.transform = "scaleX(" + msLeft / (total * 1000) + ")";
  document.getElementById("clock").classList.toggle("low", secondsLeft <= 10);

  if (msLeft === 0) {
    document.getElementById("extension").textContent =
      "An extension has been granted due to festive goodwill.";
    stopTimer();
  }
}

function stopTimer() {
  clearInterval(timerInterval);
  timerInterval = null;
}

// ============================================================
// SUBMITTING AND ASSESSING
// ============================================================
function submitAnswer(event) {
  event.preventDefault();
  if (currentState !== "question" || hasSubmitted) return;
  const answer = document.getElementById("answer").value.trim();
  if (answer === "") return;

  hasSubmitted = true;
  answers[currentRoundIndex] = answer;
  unlockAudio();
  playNotes([440]);
  assessAnswer();
}

function assessAnswer() {
  currentState = "assessing";
  const round = rounds[currentRoundIndex];

  // Work out when each line appears
  const lines = [];
  let time = 0;
  lines.push({ text: "Submission received.", at: time });
  time += timings.received * round.pace;
  lines.push({ text: "Assessing rarity...", at: time });
  time += timings.assessing * round.pace;
  round.messages.forEach(function (message) {
    lines.push({ text: message, at: time });
    time += timings.message * round.pace;
  });
  lines.push({ text: "Target rarity awarded.", at: time, awarded: true });
  const loadTime = time;
  time += timings.awarded * round.pace;

  showScreen(
    '<p class="label">Your submission</p>' +
    '<p class="answer" id="given"></p>' +
    '<ul class="log" id="log" aria-live="polite"></ul>' +
    '<div class="load-track" aria-hidden="true"><div class="load-bar" style="animation-duration:' + loadTime + 'ms"></div></div>'
  );
  // textContent means anything he types is shown as plain text
  document.getElementById("given").textContent = answers[currentRoundIndex];

  lines.forEach(function (line) {
    later(function () {
      const item = document.createElement("li");
      item.textContent = line.text;
      if (line.awarded) {
        item.className = "awarded";
        playNotes([523, 659]);
      }
      document.getElementById("log").appendChild(item);
    }, line.at);
  });

  later(function () {
    if (currentRoundIndex === rounds.length - 1) {
      renderFinalScreen();
    } else {
      renderResult();
    }
  }, time);
}

// ============================================================
// RESULTS
// ============================================================
function renderResult() {
  currentState = "result";
  saveProgress();
  setAccent(currentRoundIndex);
  const round = rounds[currentRoundIndex];

  showScreen(
    '<p class="label">Target achieved</p>' +
    '<h1 class="rarity" tabindex="-1" id="heading">' + round.rarity + "</h1>" +
    '<p class="answer" id="given"></p>' +
    "<hr>" +
    '<div class="gift">' +
      '<p class="label">My submission</p>' +
      "<h2>" + round.gift + "</h2>" +
      '<p class="why">' + round.why + "</p>" +
    "</div>" +
    '<p class="unlocked">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round" aria-hidden="true">' +
      '<path d="M4 11h16v10H4zM3 7h18v4H3zM12 7v14M12 7C10 2 5 3 7 6c1 1 3 1 5 1zm0 0c2-5 7-4 5-1-1 1-3 1-5 1z"/></svg>' +
      "Present " + (currentRoundIndex + 1) + " unlocked." +
    "</p>" +
    '<button id="next" type="button" disabled>Next round</button>'
  );
  document.getElementById("given").textContent = answers[currentRoundIndex];
  document.getElementById("heading").focus({ preventScroll: true });

  const next = document.getElementById("next");
  next.addEventListener("click", nextRound);
  // A short pause stops an accidental double tap skipping the reveal
  later(function () { next.disabled = false; }, 1600);
  later(function () {
    playNotes([523, 659, 784, 1047].slice(0, 2 + Math.floor(currentRoundIndex / 2)));
    addParticles([0, 0, 10, 20, 32][currentRoundIndex] || 0);
  }, 700);
}

function addParticles(amount) {
  for (let i = 0; i < amount; i++) {
    const dot = document.createElement("span");
    dot.style.left = Math.random() * 100 + "%";
    dot.style.animationDelay = Math.random() * 1.5 + "s";
    dot.style.animationDuration = 2.5 + Math.random() * 2 + "s";
    dot.style.setProperty("--drift", Math.random() * 60 - 30 + "px");
    particles.appendChild(dot);
  }
}

function nextRound() {
  if (currentState !== "result") return;
  currentRoundIndex++;
  renderQuestion();
}

function renderFinalScreen() {
  currentState = "finished";
  saveProgress();
  const last = rounds.length - 1;
  setAccent(last);
  const round = rounds[last];

  showScreen(
    '<div class="finale">' +
      '<p class="label step" style="--delay:0.3s">Final round</p>' +
      '<h1 class="rarity step" style="--delay:1s" tabindex="-1" id="heading">' + round.rarity + "</h1>" +
      '<hr class="step" style="--delay:3s">' +
      '<p class="label step" style="--delay:3.5s">My submission</p>' +
      '<p class="big you step" style="--delay:5.5s">' + round.gift + "</p>" +
      '<hr class="step" style="--delay:8s">' +
      '<p class="muted step" style="--delay:8.5s">6 of 6 rarities collected.</p>' +
    "</div>"
  );
  document.body.classList.add("final");
  document.getElementById("heading").focus({ preventScroll: true });
  playNotes([392, 523, 659]);
}

// ============================================================
// START UP
// ============================================================
muteButton.addEventListener("click", function () {
  soundOn = !soundOn;
  muteButton.textContent = soundOn ? "Sound on" : "Sound off";
  muteButton.setAttribute("aria-pressed", String(!soundOn));
});

// Refresh the clock straight away when he comes back to the tab
document.addEventListener("visibilitychange", updateTimer);

const saved = loadProgress();
if (saved && rounds[saved.currentRoundIndex]) {
  currentRoundIndex = saved.currentRoundIndex;
  answers = saved.answers || [];
  if (!answers[currentRoundIndex]) {
    renderQuestion();
  } else if (currentRoundIndex === rounds.length - 1) {
    renderFinalScreen();
  } else {
    renderResult();
  }
} else {
  renderIntro();
}
