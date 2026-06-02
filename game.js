const app = document.querySelector("#app");
const mainTheme = document.querySelector("#main-theme");
const birthdaySong = document.querySelector("#birthday-song");

const imagePath = (name) => `assets/images/${name}.png`;
const audioPath = (name) => `assets/audio/${name}.mp3`;

const spirits = {
  bagel: {
    name: "Bagel",
    title: "Spirit of Curiosity",
    portrait: imagePath("bagel_spirit"),
  },
  jack: {
    name: "Jack",
    title: "Spirit of Loyalty",
    portrait: imagePath("jack_spirit"),
  },
  monrrick: {
    name: "Monrrick",
    title: "Spirit of Wisdom",
    portrait: imagePath("monrrick_spirit"),
  },
};

const runes = {
  Moon: { image: imagePath("moon_rune"), note: audioPath("moon_note"), volume: 1 },
  Star: { image: imagePath("star_rune"), note: audioPath("star_note"), volume: 0.75 },
  Leaf: { image: imagePath("leaf_rune"), note: audioPath("leaf_note"), volume: 0.75 },
};
const runeAudio = Object.fromEntries(
  Object.entries(runes).map(([rune, config]) => [rune, new Audio(config.note)]),
);
const longRuneAudio = Object.fromEntries(
  Object.keys(runes).map((rune) => [rune, new Audio(audioPath(`${rune.toLowerCase()}_note_long`))]),
);
const longRuneAudioAvailable = Object.fromEntries(Object.keys(runes).map((rune) => [rune, null]));

const mainThemeVolume = 0.23;
const puzzleThemeVolume = 0.02;
const runeSequenceDelay = 1100;
const gateSong = ["Moon", "Star", "Leaf"];
const forestSpots = [
  { id: "moss", correct: false, message: "Only a firefly.", x: 19, y: 34 },
  { id: "branch", correct: false, message: "Just reflected moonlight.", x: 64, y: 30 },
  { id: "stone", correct: false, message: "Bagel keeps searching.", x: 42, y: 45 },
  { id: "fern", correct: false, message: "Only a firefly.", x: 78, y: 52 },
  { id: "moon", correct: true, message: "", x: 28, y: 58 },
];

const state = {
  screen: "title",
  muted: false,
  collected: [],
  log: "",
  songInput: [],
  gateSongSequence: shuffleRunes(),
  gateInput: [],
};
let activeRuneAudio = null;
let mainFadeFrame = null;

function setScreen(screen) {
  state.screen = screen;
  render();
}

function playMainTheme() {
  stopBirthdaySong();
  cancelMainThemeFade();
  mainTheme.muted = state.muted;
  mainTheme.volume = state.muted ? 0 : mainThemeVolume;
  mainTheme.play().catch(() => {});
}

function setMainThemeVolume(volume) {
  mainTheme.volume = state.muted ? 0 : volume;
}

function pauseMainThemeForPuzzle() {
  cancelMainThemeFade();
  mainTheme.pause();
  mainTheme.volume = state.muted ? 0 : puzzleThemeVolume;
}

function resumeMainThemeAfterPuzzle() {
  cancelMainThemeFade();
  if (state.muted || isBirthdayScreen()) return;
  mainTheme.volume = mainThemeVolume;
  mainTheme.muted = false;
  mainTheme.play().catch(() => {});
}

function toggleMute() {
  state.muted = !state.muted;
  mainTheme.muted = state.muted;
  birthdaySong.muted = state.muted;

  if (state.muted) {
    stopActiveRuneNote();
    if (isBirthdayScreen()) {
      stopBirthdaySong();
    }
  } else if (isBirthdayScreen()) {
    mainTheme.pause();
    birthdaySong.play().catch(() => {});
  }

  render();
}

function resetGameState({ generateSequence = true } = {}) {
  state.collected = [];
  state.log = "";
  state.songInput = [];
  if (generateSequence) {
    state.gateSongSequence = shuffleRunes();
  }
  state.gateInput = [];
}

function startGame() {
  resetGameState({ generateSequence: false });
  unlockAudio();
  playMainTheme();
  setScreen("bagelVideo");
}

function restartToTitle() {
  stopActiveRuneNote();
  stopBirthdaySong();
  cancelMainThemeFade();
  mainTheme.pause();
  mainTheme.currentTime = 0;
  resetGameState();
  setScreen("title");
}

function finishBagelVideo() {
  if (state.screen !== "bagelVideo") return;
  setScreen("mission");
}

function collectRune(rune) {
  if (!state.collected.includes(rune)) {
    state.collected.push(rune);
  }
}

function hasRune(rune) {
  return state.collected.includes(rune);
}

async function playRuneNote(rune) {
  const runeName = rune[0].toUpperCase() + rune.slice(1).toLowerCase();
  if (state.muted) return Promise.resolve();
  if (state.screen === "ending" || state.screen === "endingMessage") return Promise.resolve();
  stopActiveRuneNote();
  const primaryAudio = longRuneAudioAvailable[runeName] === false ? runeAudio[runeName] : longRuneAudio[runeName];

  try {
    await playAudioElement(primaryAudio);
    if (primaryAudio === longRuneAudio[runeName]) {
      longRuneAudioAvailable[runeName] = true;
    }
  } catch {
    if (primaryAudio === longRuneAudio[runeName]) {
      longRuneAudioAvailable[runeName] = false;
      await playAudioElement(runeAudio[runeName]).catch(() => {});
    }
  }
}

async function playRuneSequence(sequence) {
  for (const rune of sequence) {
    if (state.screen === "ending" || state.screen === "endingMessage") break;
    await playRuneNote(rune);
    await wait(runeSequenceDelay);
  }
}

async function playAudioElement(audio) {
  audio.pause();
  audio.currentTime = 0;
  audio.volume = 1;
  activeRuneAudio = audio;
  audio.addEventListener("ended", () => {
    if (activeRuneAudio === audio) activeRuneAudio = null;
  }, { once: true });
  await audio.play();
}

function unlockAudio() {
  if (state.muted) return;
  [...Object.values(runeAudio), ...Object.values(longRuneAudio)].forEach((audio) => {
    const originalMuted = audio.muted;
    const originalVolume = audio.volume;
    audio.muted = true;
    audio.volume = 0;
    audio.play()
      .then(() => {
        audio.pause();
        audio.currentTime = 0;
        audio.muted = originalMuted;
        audio.volume = originalVolume || 1;
      })
      .catch(() => {
        audio.muted = originalMuted;
        audio.volume = originalVolume || 1;
      });
  });
}

function stopActiveRuneNote() {
  if (!activeRuneAudio) return;
  activeRuneAudio.pause();
  activeRuneAudio.currentTime = 0;
  activeRuneAudio = null;
}

function stopBirthdaySong() {
  birthdaySong.pause();
  birthdaySong.currentTime = 0;
}

function isBirthdayScreen() {
  return state.screen === "ending" || state.screen === "endingMessage";
}

function cancelMainThemeFade() {
  if (!mainFadeFrame) return;
  cancelAnimationFrame(mainFadeFrame);
  mainFadeFrame = null;
}

function fadeMainThemeTo(targetVolume, duration) {
  cancelMainThemeFade();

  return new Promise((resolve) => {
    const startVolume = mainTheme.volume;
    const startedAt = performance.now();

    function step(now) {
      const progress = Math.min((now - startedAt) / duration, 1);
      mainTheme.volume = startVolume + ((targetVolume - startVolume) * progress);

      if (progress < 1) {
        mainFadeFrame = requestAnimationFrame(step);
        return;
      }

      mainFadeFrame = null;
      resolve();
    }

    mainFadeFrame = requestAnimationFrame(step);
  });
}

async function enterBirthdayEnding() {
  stopActiveRuneNote();

  if (state.muted) {
    cancelMainThemeFade();
    mainTheme.pause();
    mainTheme.currentTime = 0;
    stopBirthdaySong();
    setScreen("ending");
    return;
  }

  await fadeMainThemeTo(0, 1500);
  mainTheme.pause();
  mainTheme.currentTime = 0;

  birthdaySong.currentTime = 0;
  birthdaySong.volume = 0.86;
  birthdaySong.muted = false;
  birthdaySong.play().catch(() => {});

  setScreen("ending");
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function spiritLabel(spirit) {
  return `${spirit.name} - ${spirit.title}`;
}

function layout(content, actions = "", image = imagePath("forest"), label = "", spirit = null, figure = null, options = {}) {
  const figureImage = figure || spirit?.portrait;
  const figureAlt = figure === imagePath("gatekeeper") ? "Gatekeeper" : spirit ? `${spirit.name}, ${spirit.title}` : "";
  const figureMarkup = figureImage
    ? `<img class="spirit-figure ${options.figureClass || ""}" src="${figureImage}" alt="${figureAlt}" />`
    : "";

  return `
    <section class="scene ${options.sceneClass || ""}" style="--scene-image: url('${image}')">
      <div class="topbar">
        <div class="location-tag">${label || "The Gate of Years"}</div>
        <div class="stats">
          ${renderInventory()}
          <button class="mute-btn" type="button" data-action="mute" aria-label="${state.muted ? "Unmute" : "Mute"}">${state.muted ? "Muted" : "Sound"}</button>
        </div>
      </div>
      ${figureMarkup}
      <div class="content">${content}</div>
      <div class="actions">${actions}</div>
    </section>
  `;
}

function renderInventory() {
  return `
    <div class="rune-inventory" aria-label="Rune inventory">
      ${["Moon", "Star", "Leaf"].map((rune) => `
        <div class="inventory-slot ${hasRune(rune) ? "filled" : ""}">
          ${hasRune(rune) ? `<img src="${runes[rune].image}" alt="${rune} Rune" />` : `<span>${rune[0]}</span>`}
        </div>
      `).join("")}
    </div>
  `;
}

function dialogue(spirit, title, text, extra = "") {
  return `
    <div class="dialogue">
      ${spirit ? `<div class="guide-name">${spiritLabel(spirit)}</div>` : ""}
      <h2>${title}</h2>
      ${text ? `<p class="body-copy">${text}</p>` : ""}
      ${state.log ? `<p class="favor-note">${state.log}</p>` : ""}
      ${extra}
    </div>
  `;
}

function button(label, action, className = "primary") {
  return `<button class="${className}" type="button" data-action="${action}">${label}</button>`;
}

function choiceButtons(choices, action) {
  return `
    <div class="choice-grid adventure-choice-grid">
      ${choices.map((label) => `<button class="choice wide" type="button" data-action="${action}" data-value="${label}">${label}</button>`).join("")}
    </div>
  `;
}

function runeButtons(action, enabledRunes = ["Moon", "Star", "Leaf"]) {
  return `
    <div class="rune-button-grid">
      ${enabledRunes.map((rune) => `
        <button class="rune-button" type="button" data-action="${action}" data-value="${rune}">
          <img src="${runes[rune].image}" alt="${rune} Rune" />
          <span>${rune}</span>
        </button>
      `).join("")}
    </div>
  `;
}

function renderTitle() {
  app.innerHTML = `
    <section class="title-panel">
      <div>
        <h1>The Gate of Years</h1>
        <p class="subtitle">Recover the runes. Open the gate.</p>
      </div>
      ${button("Tap to Begin", "start")}
    </section>
  `;
}

function renderBagelVideo() {
  app.innerHTML = `
    <section class="video-scene">
      <video
        class="intro-video"
        src="assets/video/bagel_intro.mp4"
        autoplay
        muted
        playsinline
        preload="auto"
      ></video>
      <div class="video-shade"></div>
      <div class="video-actions">
        <button class="secondary" type="button" data-action="skip-video">Continue</button>
      </div>
    </section>
  `;

  const video = app.querySelector(".intro-video");
  if (!video) {
    finishBagelVideo();
    return;
  }

  video.addEventListener("ended", finishBagelVideo, { once: true });
  video.addEventListener("error", finishBagelVideo, { once: true });
  video.play().catch(finishBagelVideo);
}

function finishMonrrickVideo() {
  if (state.screen !== "monrrickVideo") return;
  setScreen("glade");
}

function finishJackVideo() {
  if (state.screen !== "jackVideo") return;
  setScreen("river");
}

function renderJackVideo() {
  app.innerHTML = `
    <section class="video-scene">
      <video
        class="intro-video"
        src="assets/video/jack_intro.mp4"
        autoplay
        muted
        playsinline
        preload="auto"
      ></video>
      <div class="video-shade"></div>
      <div class="video-actions">
        <button class="secondary" type="button" data-action="skip-jack-video">Continue</button>
      </div>
    </section>
  `;

  const video = app.querySelector(".intro-video");
  if (!video) {
    finishJackVideo();
    return;
  }

  video.addEventListener("ended", finishJackVideo, { once: true });
  video.addEventListener("error", finishJackVideo, { once: true });
  video.play().catch(finishJackVideo);
}

function renderMonrrickVideo() {
  setMainThemeVolume(mainThemeVolume);
  app.innerHTML = `
    <section class="video-scene">
      <video
        class="intro-video"
        src="assets/video/monrrick_intro.mp4"
        autoplay
        muted
        playsinline
        preload="auto"
      ></video>
      <div class="video-shade"></div>
      <div class="video-actions">
        <button class="secondary" type="button" data-action="skip-monrrick-video">Continue</button>
      </div>
    </section>
  `;

  const video = app.querySelector(".intro-video");
  if (!video) {
    finishMonrrickVideo();
    return;
  }

  video.addEventListener("ended", finishMonrrickVideo, { once: true });
  video.addEventListener("error", finishMonrrickVideo, { once: true });
  video.play().catch(finishMonrrickVideo);
}

function renderMission() {
  app.innerHTML = layout(
    `
      <div class="dialogue">
        <h2>Mission</h2>
        <p class="body-copy">Bagel has found something in the forest. The Gate of Years opens only when three runes are restored: Moon, Star, and Leaf.</p>
      </div>
    `,
    button("Enter the Forest", "to-forest"),
    imagePath("forest"),
    "Mission",
    spirits.bagel,
  );
}

function renderForest() {
  const extra = `
    <div class="forest-search">
      ${forestSpots.map((spot) => `
        <button
          class="moon-hotspot ${spot.correct ? "true-rune" : ""}"
          type="button"
          data-action="moon-hotspot"
          data-value="${spot.id}"
          aria-label="Glowing forest spot"
          style="--spot-x: ${spot.x}%; --spot-y: ${spot.y}%;"
        ></button>
      `).join("")}
    </div>
  `;

  app.innerHTML = layout(
    dialogue(spirits.bagel, "Hidden Moon Rune", "Search the glowing spots.", extra),
    "",
    imagePath("forest"),
    "Forest",
    spirits.bagel,
  );
}

function findMoonRune(spotId) {
  const spot = forestSpots.find((item) => item.id === spotId);
  if (!spot?.correct) {
    state.log = spot?.message || "Bagel keeps searching.";
    renderForest();
    return;
  }

  collectRune("Moon");
  state.log = "";
  playRuneNote("Moon");
  setScreen("moonReward");
}

function renderMoonReward() {
  app.innerHTML = layout(
    dialogue(spirits.bagel, "Moon Rune Restored", "", runeRewardImage("Moon")),
    button("Continue to the River", "to-river"),
    imagePath("forest"),
    "Moon Rune",
    spirits.bagel,
  );
}

function renderRiver() {
  app.innerHTML = layout(
    dialogue(spirits.jack, "River Crossing", "A frightened fox is trapped between stones. A larger animal waits nearby."),
    choiceButtons(["Help Jack protect the fox", "Keep moving toward the Gate", "Chase the larger animal"], "river-choice"),
    imagePath("river_crossing"),
    "River Crossing",
    spirits.jack,
    null,
    { figureClass: "jack-figure" },
  );
}

function chooseRiver(value) {
  if (value === "Help Jack protect the fox") {
    collectRune("Star");
    state.log = "Loyalty protects what matters.";
    playRuneNote("Star");
    setScreen("starReward");
    return;
  }

  state.log = value === "Keep moving toward the Gate"
    ? "Jack refuses to follow."
    : "It vanishes. The fox is still trapped.";
  renderRiver();
}

function renderStarReward() {
  app.innerHTML = layout(
    dialogue(spirits.jack, "Star Rune", "Star Rune restored.", runeRewardImage("Star")),
    button("Continue to Monrrick", "to-glade"),
    imagePath("river_crossing"),
    "Star Rune",
    spirits.jack,
    null,
    { figureClass: "jack-figure" },
  );
}

function renderGlade() {
  const extra = `
    <div class="rune-board">
      <div class="rune-hint">Listen, then repeat the song.</div>
      <div class="progress-row">${progressSlots(state.songInput)}</div>
    </div>
  `;

  pauseMainThemeForPuzzle();
  app.innerHTML = layout(
    dialogue(spirits.monrrick, "Sound Memory", "The Gate remembers a song. Listen carefully.", extra),
    `
      ${runeButtons("song-rune")}
      <div class="choice-grid adventure-choice-grid">
        <button class="secondary wide" type="button" data-action="play-gate-song">Play Gate Song</button>
        <button class="secondary wide" type="button" data-action="reset-song">Reset</button>
      </div>
    `,
    imagePath("monrricks_glade"),
    "Monrrick's Glade",
    spirits.monrrick,
  );
}

async function chooseSongRune(rune) {
  await playRuneNote(rune);
  state.songInput.push(rune);

  if (state.songInput.length < state.gateSongSequence.length) {
    state.log = "";
    renderGlade();
    return;
  }

  if (matches(state.songInput, state.gateSongSequence)) {
    collectRune("Leaf");
    state.log = "Wisdom remembers the pattern.";
    state.songInput = [];
    await playRuneNote("Leaf");
    resumeMainThemeAfterPuzzle();
    setScreen("leafReward");
    return;
  }

  state.songInput = [];
  state.log = "Wrong order. Try again.";
  renderGlade();
}

function renderLeafReward() {
  app.innerHTML = layout(
    dialogue(spirits.monrrick, "Leaf Rune", "Leaf Rune restored.", runeRewardImage("Leaf")),
    button("Go to the Gate", "to-gate"),
    imagePath("monrricks_glade"),
    "Leaf Rune",
    spirits.monrrick,
  );
}

function renderGatePuzzle() {
  pauseMainThemeForPuzzle();
  const extra = `
    <div class="rune-board">
      <div class="progress-row">${progressSlots(state.gateInput)}</div>
    </div>
  `;

  app.innerHTML = layout(
    dialogue(null, "The Gatekeeper", "The Gatekeeper listens for Monrrick's song. Repeat the song Monrrick taught you.", extra),
    `
      ${runeButtons("gate-rune", ["Moon", "Star", "Leaf"])}
      <button class="secondary wide" type="button" data-action="reset-gate">Reset</button>
    `,
    imagePath("gatekeeper"),
    "Gatekeeper",
  );
}

async function chooseGateRune(rune) {
  await playRuneNote(rune);
  state.gateInput.push(rune);

  if (state.gateInput.length < state.gateSongSequence.length) {
    state.log = "";
    renderGatePuzzle();
    return;
  }

  if (matches(state.gateInput, state.gateSongSequence)) {
    state.log = "";
    resumeMainThemeAfterPuzzle();
    state.screen = "gatekeeper";
    state.gateInput = [];
    render();
    return;
  }

  state.gateInput = [];
  state.log = "The Gate waits for the true song.";
  renderGatePuzzle();
}

function renderGatekeeper() {
  setMainThemeVolume(mainThemeVolume);
  app.innerHTML = layout(
    dialogue(null, "Gatekeeper Test", "The Gatekeeper recognizes the song."),
    button("Trust Your Friends", "gatekeeper-continue"),
    imagePath("gatekeeper"),
    "Gatekeeper",
  );
}

function renderOpenGate() {
  const extra = `
    <div class="spirit-party">
      <img src="${spirits.bagel.portrait}" alt="Bagel" />
      <img src="${spirits.jack.portrait}" alt="Jack" />
      <img src="${spirits.monrrick.portrait}" alt="Monrrick" />
    </div>
  `;

  app.innerHTML = layout(
    dialogue(null, "Gate Opened", "Curiosity reveals. Loyalty protects. Wisdom opens the way.", extra),
    button("Open the Gate", "ending"),
    imagePath("gate_of_years"),
    "The Gate Opens",
  );
}

function renderEnding() {
  app.innerHTML = layout(
    `
      <div class="celebration-effects" aria-hidden="true">
        <span></span>
        <span></span>
        <span></span>
        <span></span>
        <span></span>
        <span></span>
      </div>
      <div class="cake-glow" aria-hidden="true"></div>
      <div class="dialogue ending-reveal">
        <div class="ending-lines">
          <p>Level Achieved: 20</p>
          <p>Happy Birthday Daniel</p>
        </div>
      </div>
    `,
    button("See Their Message", "ending-message"),
    imagePath("birthday_reveal"),
    "Happy Birthday",
    null,
    null,
    { sceneClass: "birthday-scene birthday-reveal-scene" },
  );
}

function renderEndingMessage() {
  const extra = `
    <div class="spirit-party">
      <img src="${spirits.bagel.portrait}" alt="Bagel" />
      <img src="${spirits.jack.portrait}" alt="Jack" />
      <img src="${spirits.monrrick.portrait}" alt="Monrrick" />
    </div>
  `;

  app.innerHTML = layout(
    `
      <div class="celebration-effects" aria-hidden="true">
        <span></span>
        <span></span>
        <span></span>
        <span></span>
        <span></span>
        <span></span>
      </div>
      <div class="cake-glow" aria-hidden="true"></div>
      <div class="dialogue">
        <div class="guide-name">The Gate Opens</div>
        ${extra}
        <div class="ending-lines">
          <p>Bagel: "Never stop exploring."</p>
          <p>Jack: "Never walk alone."</p>
          <p>Monrrick: "Every year teaches something worth keeping."</p>
        </div>
      </div>
    `,
    button("Play Again", "restart", "secondary"),
    imagePath("birthday_reveal"),
    "Happy Birthday",
    null,
    null,
    { sceneClass: "birthday-scene message-scene" },
  );
}

function runeRewardImage(rune) {
  return `<img class="reward-rune" src="${runes[rune].image}" alt="${rune} Rune" />`;
}

function progressSlots(input) {
  const slots = [...input, ...Array(3 - input.length).fill("?")];
  return slots.map((rune) => `<span class="rune">${rune}</span>`).join("");
}

function matches(input, answer) {
  return input.length === answer.length && input.every((item, index) => item === answer[index]);
}

function shuffleRunes() {
  const shuffled = [...gateSong];
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[index]];
  }
  return shuffled;
}

function render() {
  const renderers = {
    title: renderTitle,
    bagelVideo: renderBagelVideo,
    mission: renderMission,
    forest: renderForest,
    moonReward: renderMoonReward,
    jackVideo: renderJackVideo,
    river: renderRiver,
    starReward: renderStarReward,
    glade: renderGlade,
    monrrickVideo: renderMonrrickVideo,
    leafReward: renderLeafReward,
    gatePuzzle: renderGatePuzzle,
    gatekeeper: renderGatekeeper,
    openGate: renderOpenGate,
    ending: renderEnding,
    endingMessage: renderEndingMessage,
  };

  renderers[state.screen]();
}

app.addEventListener("click", (event) => {
  const buttonElement = event.target.closest("button");
  if (!buttonElement) return;

  const { action, value } = buttonElement.dataset;
  if (action === "start") startGame();
  if (action === "skip-video") finishBagelVideo();
  if (action === "skip-jack-video") finishJackVideo();
  if (action === "skip-monrrick-video") finishMonrrickVideo();
  if (action === "to-forest") {
    state.log = "";
    setScreen("forest");
  }
  if (action === "moon-hotspot") findMoonRune(value);
  if (action === "to-river") {
    state.log = "";
    setScreen("jackVideo");
  }
  if (action === "river-choice") chooseRiver(value);
  if (action === "to-glade") {
    state.log = "";
    state.songInput = [];
    setScreen("monrrickVideo");
  }
  if (action === "song-rune") chooseSongRune(value);
  if (action === "play-gate-song") playRuneSequence(state.gateSongSequence);
  if (action === "reset-song") {
    state.songInput = [];
    state.log = "Song reset.";
    renderGlade();
  }
  if (action === "to-gate") {
    state.log = "";
    setScreen("gatePuzzle");
  }
  if (action === "gate-rune") chooseGateRune(value);
  if (action === "reset-gate") {
    state.gateInput = [];
    state.log = "Gate reset.";
    renderGatePuzzle();
  }
  if (action === "gatekeeper-continue") setScreen("openGate");
  if (action === "ending") {
    enterBirthdayEnding();
  }
  if (action === "ending-message") setScreen("endingMessage");
  if (action === "restart") restartToTitle();
  if (action === "mute") toggleMute();
});

render();
