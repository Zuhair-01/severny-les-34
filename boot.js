// Loads the files pack.py made (gzip, bytes shuffled) and starts the game. Only the packed build in dist/ uses this.
(() => {
  // one file: u32 header length, JSON header { parts: [[length, stride]], info }, then the parts
  async function unpack(name) {
    const res = await fetch(name);
    if (!res.ok) throw new Error(res.status + " " + name);
    const buf = await new Response(res.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
    const size = new DataView(buf).getUint32(0, true);
    const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, size)));
    const data = new Uint8Array(buf.byteLength - 4 - size); // the parts, put back together from offset 0
    let at = 0;
    const parts = head.parts.map(([length, stride]) => {
      const from = new Uint8Array(buf, 4 + size + at, length), to = data.subarray(at, at += length);
      const n = Math.floor(length / stride);
      for (let s = 0; s < stride; s++) for (let i = 0, j = s, k = s * n; i < n; i++, j += stride) to[j] = from[k++];
      to.set(from.subarray(n * stride), n * stride);
      return to;
    });
    return { info: head.info, parts, buffer: data.buffer };
  }
  const binary = (bytes) => {
    let s = "";
    for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 32768));
    return s;
  };
  const url = (bytes, type) => URL.createObjectURL(new Blob([bytes], { type }));

  let car = "bmw";
  try { car = localStorage.getItem("fork.car") || car; } catch {}
  if (!window.FORK_CARS[car]) car = "bmw";

  // only the chosen car: its shape and pictures arrive on their own, the game does not wait for them
  const model = window.FORK_CARS[car], shape = unpack(`car-${car}.bin`);
  model.buf = shape.then((p) => p.buffer);
  model.maps = Object.fromEntries(model.maps.map(([name, type], i) => [name, shape.then((p) => url(p.parts[i + 1], type))]));

  const game = unpack("game.bin");
  // sounds are wanted at the first drive, not for the menu: asked for after the game so they do not slow it
  window.__sounds = game.then(() => Promise.all([unpack("snd.bin"), unpack(`eng-${car}.bin`)])).then(([sounds, engine]) => {
    window.__snd = sounds.parts.map(binary);
    for (const [name, json] of Object.entries(engine.info))
      window[name] = JSON.parse(json, (k, v) => (v && v["§"] !== undefined ? btoa(binary(engine.parts[v["§"]])) : v));
  });
  window.__sounds.catch((e) => console.error("sounds", e));

  window.parkData = () => unpack("park.bin").then(({ info, parts, buffer }) => ({
    glb: buffer, // the track is the first parts, so it starts at offset 0
    detail: Object.fromEntries(info.detail.map((name, i) => [name, url(parts[parts.length - info.detail.length + i], "image/jpeg")])),
  }));

  game.then(({ parts }) => {
    const script = document.createElement("script");
    script.textContent = new TextDecoder().decode(parts[0]);
    document.body.append(script);
  }).catch((e) => {
    console.error("game", e);
    const load = document.getElementById("load");
    if (load) load.textContent = northLocale.tr("Не удалось запустить 3D. Открой файл в Chrome с аппаратным ускорением WebGL 2.");
  });
  window.unpack = unpack; // verify.mjs reads the files through the same code
})();
