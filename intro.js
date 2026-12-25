// Intro: the title video plays while the game and the Drift Park track download, then gets out of the way.
// Once per visit: reloads (picking another car, refreshing) go straight to the game.
(() => {
  const SEEN = "fork.introSeen";
  try { if (sessionStorage.getItem(SEEN)) return; } catch {}
  // laptops and phones held sideways get the wide cut, upright phones the tall one
  const name = matchMedia("(orientation: landscape)").matches ? "intro-wide" : "intro";
  const box = document.createElement("div");
  box.id = "titleVideo";
  box.dataset.keep = "1"; // survives the game's clean-up of <body> on a course change
  box.innerHTML = `<style>
    #titleVideo{position:fixed;inset:0;z-index:2147483647;background:#050609;overflow:hidden;transition:opacity .5s}
    #titleVideo::before{content:"";position:absolute;inset:-40px;background:url(${name}.jpg) center/cover;filter:blur(28px) brightness(.45)}
    #titleVideo video{position:absolute;inset:0;width:100%;height:100%;object-fit:contain}
    #titleVideo button{position:absolute;padding:10px 18px;border:1px solid #fff6;border-radius:8px;background:#0a0f17cc;color:#fff;font:700 15px system-ui,sans-serif;cursor:pointer}
    #introGo{right:18px;bottom:max(18px,env(safe-area-inset-bottom));min-width:130px}
    #introGo:disabled{opacity:.75;cursor:default}
    #titleVideo #introTap{left:50%;top:50%;transform:translate(-50%,-50%);padding:16px 30px;border-radius:40px;font-size:19px;white-space:nowrap}
    #titleVideo #introTap[hidden]{display:none}
    #introBar{position:absolute;left:0;right:0;bottom:0;height:4px;background:#fff2}
    #introBar i{display:block;height:100%;background:#ff3b30;transform-origin:left;transform:scaleX(0);transition:transform .3s}
  </style>
  <video src="${name}.mp4" poster="${name}.jpg" playsinline preload="auto"></video>
  <button id="introTap" type="button" hidden>&#9654; Tap to play</button>
  <button id="introGo" type="button" disabled>Loading&#8230;</button>
  <div id="introBar"><i></i></div>`;
  document.body.append(box);
  const video = box.querySelector("video"), tap = box.querySelector("#introTap"), go = box.querySelector("#introGo"), bar = box.querySelector("#introBar i");

  // Sound is on. A browser that blocks sound until the player touches the page waits for a tap, never plays mute.
  video.volume = 0.8;
  const play = () => video.play().then(() => { tap.hidden = true; }, () => { tap.hidden = false; });
  play();
  box.addEventListener("click", (e) => { if (!tap.hidden && e.target !== go) play(); });
  // that tap belongs to the intro, not to the game underneath
  for (const type of ["pointerdown", "pointerup", "click", "touchstart", "touchend"]) box.addEventListener(type, (e) => e.stopPropagation());

  let track = 0, ready = false, over = false;
  (async () => {
    const response = await fetch("park.bin"), total = +response.headers.get("Content-Length");
    const reader = response.body.getReader();
    for (let got = 0, part; !(part = await reader.read()).done; ) {
      got += part.value.length;
      if (total) track = Math.min(0.99, got / total);
    }
  })().catch(() => {}).finally(() => { track = 1; });

  function finish() {
    try { sessionStorage.setItem(SEEN, "1"); } catch {}
    clearInterval(timer);
    removeEventListener("keydown", keys, true);
    video.pause();
    box.style.opacity = "0";
    box.style.pointerEvents = "none";
    setTimeout(() => box.remove(), 600);
  }
  // game keys stay quiet while the intro is up
  function keys(e) {
    e.stopImmediatePropagation();
    if (!["Enter", "Space", "Escape"].includes(e.code)) return;
    e.preventDefault();
    if (!tap.hidden && e.code !== "Escape") play();
    else if (ready) finish();
  }
  addEventListener("keydown", keys, true);
  function open(label) { ready = true; go.disabled = false; go.textContent = label; }
  go.onclick = finish;
  video.onended = video.onerror = () => { over = true; };

  const timer = setInterval(() => {
    const course = document.getElementById("load"); // the game hides this once the 3D world is built
    const game = document.readyState === "complete" && (!course || course.hidden);
    const part = (game ? 0.5 : document.readyState === "loading" ? 0.1 : 0.3) + track / 2;
    bar.style.transform = `scaleX(${part})`;
    if (!ready && game && track === 1) open("Start \u25B8");
    if (!ready) go.textContent = `Loading ${Math.round(part * 100)}%`;
    else if (over) finish();
  }, 200);
  // never trap the player behind the intro
  setTimeout(() => { if (!ready) open("Skip \u25B8"); }, 60000);
})();
