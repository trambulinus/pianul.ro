const root = document.documentElement;
const say = (ro, en) => root.lang === "en" ? en : ro;
const byId = id => document.getElementById(id);
const audio = byId("audio");
const sun = byId("sun");
const appName = say("Auz Muzical", "Ear Training");
byId("name").textContent = appName;
document.title = "Pianul: " + appName;
byId("back").href = "../index.html?lang=" + root.lang + "&theme=" + root.dataset.theme + "#auz";
byId("first").setAttribute("aria-label", say("Treapta 1", "Degree 1"));
byId("second").setAttribute("aria-label", say("Treapta 2", "Degree 2"));
byId("rephrase").textContent = say("Reascultă fraza", "Replay phrase");
byId("repeat").textContent = say("Reascultă nota", "Replay note");
byId("auzAvailability").textContent = say("În curând", "Coming soon");
//FIXED: Open the policy in the exercise's language and theme.
byId("auzPrivacy").textContent = say("Confidențialitate", "Privacy Policy");
byId("auzPrivacy").href = (location.protocol === "file:" ? "privacy/index.html" : "privacy/") + "?lang=" + root.lang + "&theme=" + root.dataset.theme;

let degree, phase = "ready", track = "phrase", attempt = 0;
const listening = () => ["phrase", "note", "resolution"].includes(phase);
let context, analyser, samples, lastSample = 0, fromLevel = 0, toLevel = 0;

// Browsers restrict analysis of file:// media. The local preview samples the
// same recording's saved RMS levels at the audio element's playback position.
async function enableMeter() {
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (location.protocol === "file:" || !Audio) return;
  try {
    context ??= new Audio();
    await context.resume();
    if (analyser) return;
    const source = context.createMediaElementSource(audio);
    source.connect(context.destination);
    const channels = context.createChannelSplitter(2);
    const meter = context.createAnalyser();
    meter.fftSize = 2 ** Math.ceil(Math.log2(context.sampleRate * 0.1));
    source.connect(channels);
    channels.connect(meter, 0);
    analyser = meter;
    samples = new Float32Array(meter.fftSize);
  } catch { /* Native playback and the saved meter remain available. */ }
}

function audioLevel(now) {
  if (!listening() || audio.paused || audio.ended) return 0;
  if (!analyser) return MusicalShape.recordedLevel(phraseLevels[track], audio.currentTime);
  if (now - lastSample >= 100) {
    analyser.getFloatTimeDomainData(samples);
    const count = Math.round(context.sampleRate / 10);
    let sum = 0;
    for (let i = samples.length - count; i < samples.length; i++) sum += samples[i] ** 2;
    fromLevel = toLevel;
    toLevel = Math.min(1, 4 * Math.sqrt(sum / count));
    lastSample = now;
  }
  return fromLevel + (toLevel - fromLevel) * Math.min(1, (now - lastSample) / 100);
}
const refreshShape = MusicalShape.attach(sun, audioLevel, listening);

function render(message) {
  const guessing = phase === "guess";
  const active = document.activeElement;
  sun.hidden = guessing;
  byId("answers").hidden = byId("replays").hidden = !guessing;
  byId("heading").textContent = guessing ? say("Ce treaptă ai auzit?", "Which scale degree did you hear?")
    : phase === "note" ? say("Ascultă nota.", "Listen to the note.")
    : phase === "resolution" ? say("Așa se rezolvă.", "Hear the resolution.")
    : phase === "done" ? say("Mai încerci o dată?", "Try another round?")
    : say("Ascultă fraza.", "Listen to the phrase.");
  byId("prompt").textContent = message;
  const label = listening() ? say("Oprește", "Stop") : say("Ascultă fraza", "Listen to the phrase");
  sun.setAttribute("aria-label", label);
  sun.title = label;
  if (guessing && active === sun) byId("first").focus({preventScroll: true});
  if (!guessing && active.closest(".answers, .replays")) sun.focus({preventScroll: true});
  refreshShape();
}
function ready() {
  audio.pause();
  phase = "ready";
  render(say("Atinge forma. Vei auzi o frază, apoi o singură notă.", "Tap the shape. You’ll hear a phrase, then a single note."));
}
function listen(part) {
  const request = ++attempt;
  phase = part;
  const stem = degree === 1 ? "one" : "two";
  track = part === "phrase" ? "phrase" : part === "resolution" ? stem + "-resolution" : stem;
  audio.src = track + ".m4a";
  fromLevel = toLevel = lastSample = 0;
  render(say("Atinge forma pentru a opri sunetul.", "Tap the shape to stop playback."));
  audio.play().catch(() => {
    if (request !== attempt) return;
    ready();
    render(say("Sunetul nu a pornit. Încearcă din nou.", "Audio could not start. Try again."));
  });
}
function activate() {
  if (listening()) { ++attempt; ready(); return; }
  enableMeter();
  degree = Math.random() < 0.5 ? 1 : 2;
  listen("phrase");
}
function guess(value) {
  if (degree === value) listen("resolution");
  else render(say("Mai ascultă nota și încearcă din nou.", "Listen to the note again and give it another try."));
}
sun.onclick = activate;
byId("first").onclick = () => guess(1);
byId("second").onclick = () => guess(2);
byId("rephrase").onclick = () => listen("phrase");
byId("repeat").onclick = () => listen("note");
audio.onended = () => {
  if (phase === "phrase") listen("note");
  else if (phase === "note") { phase = "guess"; render(say("Poți reasculta fraza sau nota.", "You can replay the phrase or the note.")); }
  else if (phase === "resolution") {
    phase = "done";
    render(say("Ai recunoscut treapta " + degree + ".", "You recognised degree " + degree + "."));
  }
};
ready();
