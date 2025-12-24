const timeEl = document.getElementById("time");
const startBtn = document.getElementById("startBtn");
const stopBtn  = document.getElementById("stopBtn");
const resetBtn = document.getElementById("resetBtn");

let running = false;
let startTime = 0;
let elapsed = 0;
let rafId = null;

function pad2(n){ return String(n).padStart(2, "0"); }

function format(ms){
  const centis = Math.floor(ms / 10) % 100;
  const seconds = Math.floor(ms / 1000) % 60;
  const minutes = Math.floor(ms / 60000);
  return `${pad2(minutes)}:${pad2(seconds)}.${pad2(centis)}`;
}

function render(ms){
  timeEl.textContent = format(ms);
}

function tick(now){
  render(elapsed + (now - startTime));
  rafId = requestAnimationFrame(tick);
}

function syncButtons(){
  startBtn.disabled = running;
  stopBtn.disabled  = !running;
}

startBtn.addEventListener("click", () => {
  if (running) return;
  running = true;
  startTime = performance.now();
  rafId = requestAnimationFrame(tick);
  syncButtons();
});

stopBtn.addEventListener("click", () => {
  if (!running) return;
  running = false;
  cancelAnimationFrame(rafId);
  rafId = null;
  elapsed += performance.now() - startTime;
  render(elapsed);
  syncButtons();
});

resetBtn.addEventListener("click", () => {
  running = false;
  if (rafId) cancelAnimationFrame(rafId);
  rafId = null;
  elapsed = 0;
  startTime = 0;
  render(0);
  syncButtons();
});

render(0);
syncButtons();
