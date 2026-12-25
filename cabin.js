// Cabin life for -34°: hands on controls, car screens, drift gadgets, storm on the car. Rules: CARS.md.
// Coordinates are model metres (x right, y up, -z ahead), measured by raycasting each cars.js model.
window.CABIN = (() => {
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
  const clockText = (t) => { const s = Math.max(0, Math.floor(t || 0)); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); };

  // Where each car keeps its controls. screen: [x, y, z, width, height, tiltX, turnY]
  const LAYOUT = {
    amg: {
      screen: ["tex", -0.08, 0.845, -0.56, 0.079, 0.935, -0.5], touch: false, // the model's display quad
      selector: [-0.02, 0.574, -0.318, 0.062], media: [0.035, 0.594, -0.198], brake: [-0.1, 0.56, -0.338, 0.32],
      gadget: [0.14, 0.958, -0.66], clock: [0, 0.806, -0.428, 0.021], mfd: [-0.3733, 0.8694, -0.5955, 0.027],
      paddle: [0.15, 0.02]
    },
    escalade: {
      screen: ["MAIN_MENU", -0.17, 1.3, -1.1, 0.17, 1.47, -0.99], touch: true, // the model's curved centre OLED
      hidden: 0.14, // bottom share of that display behind the dash trim: draw above it
      selector: [-0.04, 1.148, -0.74, 0.085], media: null, brake: [-0.15, 1.13, -0.76, 0.2],
      gadget: [0.45, 1.44, -1.4], paddle: [0.15, 0.02]
    }
  };

  // D<->R has no shift animation in the physics: give it one, for every car.
  function reverseWatch() {
    let gear = null, from = 0, to = 0, t0 = -9, last = 0;
    return (st) => {
      const t = st.t ?? 0, now = st.gear < 0 ? -1 : 1;
      if (t < last - 0.5) { t0 = -9; gear = null; last = t; } // restart or replay rewind
      // the motion-blur pass poses a slightly older frame first: it may read the reach, never restart it
      if (t >= last) {
        if (gear !== null && now !== gear) { from = gear; to = now; t0 = t; }
        gear = now;
        last = t;
      }
      const p = (t - t0) / 1.1;
      return p >= 0 && p < 1 ? { p, from, to } : null;
    };
  }

  // One-off reach to a radio control, started by the player's own key or tap.
  let pressAt = -9, pressed = false;
  addEventListener("pioneer-press", () => { pressed = true; });
  function pressWatch() {
    return (t) => {
      if (pressed) { pressed = false; pressAt = t; }
      const p = (t - pressAt) / 0.9;
      return p >= 0 && p < 1 ? p : -1;
    };
  }

  // BMW: the built-in H-pattern cockpit keeps its own lever; feed it reverse and radio reaches.
  function bmw() {
    const reverse = reverseWatch(), press = pressWatch();
    const radio = { x: 0.29, y: 0.685, z: -0.615 };
    return (st, knob) => {
      const r = reverse(st);
      if (r) return { progress: r.p, from: r.from < 0 ? -1 : 0, to: r.to < 0 ? -1 : 1, knob };
      const p = press(st.t ?? 0);
      if (p >= 0 && st.shift < 0) return { progress: p, from: st.gear, to: st.gear, knob: radio };
      return null;
    };
  }

  function panel(T, w, h, px, parent) {
    const sheet = document.createElement("canvas");
    sheet.width = px;
    sheet.height = Math.round(px * h / w);
    const map = new T.CanvasTexture(sheet);
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = 4;
    const mesh = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map, color: 0xcccccc, toneMapped: false }));
    parent.add(mesh);
    return { sheet, g: sheet.getContext("2d"), map, mesh };
  }

  // Shared bits of the two graphic screens. Progress bar sits at 82 % height and the three
  // tap zones are thirds, matching the pointer handler below.
  function tools(g, W, H, info, t) {
    const [artist, ...rest] = info.title.split(/ — | - /);
    const song = rest.join(" - ") || artist, by = rest.length ? artist : "";
    let hue = 0;
    for (const c of info.title) hue = (hue * 31 + c.charCodeAt(0)) % 360;
    const text = (str, x, y, size, color, align = "left", weight = 500, room = 0) => {
      g.font = `${weight} ${H * size}px system-ui`;
      g.fillStyle = color;
      g.textAlign = align;
      if (!room) return g.fillText(str, x * W, y * H);
      const over = g.measureText(str).width - room * W;
      const slide = over > 0 ? clamp((t % (over / 40 + 4) - 2) * 40, 0, over) : 0;
      g.save(); g.beginPath(); g.rect(x * W, 0, room * W, H); g.clip();
      g.fillText(str, x * W - slide, y * H);
      g.restore();
    };
    const box = (x, y, w, h, color) => { g.fillStyle = color; g.fillRect(x * W, y * H, w * W, h * H); };
    const cover = (x, y, size) => {
      const px = x * W, py = y * H, s = size * H, fill = g.createLinearGradient(px, py, px + s, py + s);
      fill.addColorStop(0, `hsl(${hue} 70% 55%)`);
      fill.addColorStop(1, `hsl(${(hue + 70) % 360} 70% 18%)`);
      g.fillStyle = fill; g.fillRect(px, py, s, s);
      g.save(); g.translate(px + s / 2, py + s / 2); g.rotate(info.playing ? info.time * 1.4 : 0);
      g.strokeStyle = "#ffffffaa"; g.lineWidth = H * 0.008;
      for (const r of [0.32, 0.22]) { g.beginPath(); g.arc(0, 0, s * r, 0, 5.2); g.stroke(); }
      g.restore();
    };
    const bars = (x, y, w, h, color) => {
      for (let i = 0; i < 16; i++) {
        const v = info.playing ? clamp(info.level * (0.55 + 0.45 * Math.sin(i * 1.7 + t * 9) * Math.sin(i * 0.6 - t * 5.3)) + 0.05) : 0.05;
        box(x + i * w / 16, y - v * h, w / 16 * 0.7, v * h, color);
      }
    };
    const clock = new Date().toTimeString().slice(0, 5);
    return { song, by, text, box, cover, bars, clock, done: clamp(info.time / (info.duration || 1)) };
  }

  // Mercedes COMAND (CLS facelift): status bar, Navi/Radio/Media/Tel/Vehicle bar, track display,
  // cover in the side area, media menu and the climate strip. Layout from the 2015 CLS COMAND manual.
  function comand(g, W, H, info, t, park) {
    const k = tools(g, W, H, info, t);
    const bg = g.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, "#1b222d"); bg.addColorStop(1, "#07090e");
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    k.text(k.clock, 0.04, 0.085, 0.065, "#dfe5ee");
    k.text("N", 0.96, 0.085, 0.065, "#dfe5ee", "right");
    k.box(0, 0.11, 1, 0.11, "#2a3340");
    ["Navi", "Radio", "Media", "Tel/⌁", "Vehicle"].forEach((name, i) => {
      if (i === 2) k.box(0.4, 0.11, 0.2, 0.11, "#b9c3d1");
      k.text(name, 0.1 + i * 0.2, 0.192, 0.07, i === 2 ? "#0b0f15" : "#c6cfdb", "center", 600);
    });
    k.text("USB", 0.04, 0.3, 0.06, "#8fa0b8", "left", 600);
    k.text(info.has ? `${info.idx + 1}/${info.count}` : "0/0", 0.66, 0.3, 0.06, "#8fa0b8", "right");
    k.text(info.has ? k.by || "Unknown artist" : "No music", 0.04, 0.39, 0.075, "#aab6c8", "left", 500, 0.62);
    k.box(0.02, 0.42, 0.66, 0.13, "#31425c");
    k.text((info.playing ? "▶ " : "❚❚ ") + (info.has ? k.song : "Press O to add songs"), 0.04, 0.513, 0.085, "#ffffff", "left", 600, 0.62);
    k.cover(0.71, 0.25, 0.46);
    k.bars(0.04, 0.68, 0.62, 0.1, "#7f93b3");
    k.text(clockText(info.time), 0.04, 0.78, 0.06, "#dfe5ee");
    k.text("-" + clockText((info.duration || 0) - info.time), 0.96, 0.78, 0.06, "#dfe5ee", "right");
    k.box(0.04, 0.815, 0.92, 0.022, "#384457");
    k.box(0.04, 0.815, 0.92 * k.done, 0.022, "#e6ecf5");
    ["Options", "Search", "Devices", "Sound"].forEach((name, i) => k.text(name, 0.13 + i * 0.247, 0.9, 0.06, "#aab6c8", "center"));
    k.box(0, 0.925, 1, 0.075, "#10151d");
    k.text(park ? "18.0°C" : "24.0°C", 0.04, 0.985, 0.055, "#dfe5ee");
    k.text("AUTO     A/C     AUTO", 0.5, 0.985, 0.05, "#8fa0b8", "center");
    k.text(park ? "18.0°C" : "24.0°C", 0.96, 0.985, 0.055, "#dfe5ee", "right");
  }

  // Cadillac infotainment audio page: source list on the left, cover and title, transport
  // controls, and the home-icon status strip with outside temperature and time.
  function cadillac(g, W, H, info, t, park) {
    const k = tools(g, W, H, info, t);
    g.fillStyle = "#000"; g.fillRect(0, 0, W, H);
    // the display's top edge curves down on the right, so the right-hand side starts lower and ends sooner
    ["⌂", "♪", "➤", "✆", "⚙"].forEach((icon, i) => k.text(icon, 0.05 + i * 0.085, 0.14, 0.075, i === 1 ? "#ffffff" : "#77808c", "center"));
    k.text((park ? "4°" : "-34°") + "   " + k.clock, 0.6, 0.15, 0.065, "#dfe5ee", "right");
    k.box(0, 0.175, 1, 0.006, "#262b33");
    ["Favorites", "FM", "AM", "SiriusXM", "Bluetooth", "USB"].forEach((name, i) => {
      if (name === "USB") k.box(0, 0.2 + i * 0.095, 0.012, 0.07, "#ffffff");
      k.text(name, 0.04, 0.255 + i * 0.095, 0.058, name === "USB" ? "#ffffff" : "#6d7682", "left", name === "USB" ? 700 : 500);
    });
    k.cover(0.23, 0.21, 0.52);
    const x = 0.23 + 0.52 * H / W + 0.035;
    k.text(info.has ? k.song : "No music", x, 0.36, 0.11, "#ffffff", "left", 300, 0.76 - x);
    k.text(info.has ? k.by : "Press O to add songs", x, 0.47, 0.075, "#9aa3af", "left", 300, 0.81 - x);
    k.text(info.has ? `${info.idx + 1} of ${info.count}` : "", x, 0.57, 0.055, "#6d7682");
    k.bars(x, 0.71, 0.86 - x, 0.1, "#3d8bd6");
    k.text(clockText(info.time), 0.04, 0.81, 0.055, "#9aa3af");
    k.text(clockText(info.duration), 0.91, 0.81, 0.055, "#9aa3af", "right");
    k.box(0.04, 0.84, 0.92, 0.012, "#2b313a");
    k.box(0.04, 0.84, 0.92 * k.done, 0.012, "#ffffff");
    k.box(0.04 + 0.92 * k.done - 0.006, 0.825, 0.012, 0.042, "#ffffff");
    ["☰", "⏮", info.playing ? "⏸" : "▶", "⏭", "☆"].forEach((icon, i) => k.text(icon, 0.1 + i * 0.2, 0.97, 0.095, "#ffffff", "center"));
  }

  // BMW Business RDS cassette (E34 era, built by Pioneer): two rows of five wide keys, a small
  // display top right, volume bottom left, cassette slot along the bottom, station rocker right.
  function e34Face(T) {
    const c = document.createElement("canvas");
    c.width = 1092; c.height = 312;
    const g = c.getContext("2d"), amber = "#ff9a2e";
    const key = (x, y, w, h, label, size = 24) => {
      g.fillStyle = "#1b1b1d"; g.fillRect(x, y, w, h);
      g.fillStyle = "#2c2c30"; g.fillRect(x, y, w, 4);
      g.fillStyle = amber; g.font = `600 ${size}px Arial`; g.textAlign = "center"; g.textBaseline = "middle";
      g.fillText(label, x + w / 2, y + h / 2 + 2);
    };
    g.fillStyle = "#0b0b0c"; g.fillRect(0, 0, 1092, 312);
    ["1  TP", "2  REG", "3  PTY", "4  AF", "5  SC"].forEach((s, i) => key(20 + i * 124, 18, 116, 54, s));
    ["6  FM", "AM", "m", "SCAN", "DOLBY"].forEach((s, i) => key(20 + i * 124, 84, 116, 54, s));
    g.fillStyle = "#000"; g.fillRect(656, 18, 416, 120);
    g.strokeStyle = "#333338"; g.lineWidth = 4; g.strokeRect(656, 18, 416, 120);
    key(150, 156, 90, 40, "⏏", 28); key(248, 156, 90, 40, "◀◀", 22); key(346, 156, 90, 40, "▶▶", 22); key(444, 156, 130, 40, "SIDE 1·2", 20);
    g.fillStyle = "#000"; g.fillRect(170, 214, 620, 30);
    g.strokeStyle = "#3a3a40"; g.strokeRect(170, 214, 620, 30);
    g.fillStyle = "#9b9da3"; g.font = "700 30px Arial"; g.textAlign = "center";
    g.fillText("BMW  Business  RDS", 480, 280);
    key(860, 170, 90, 110, "◀", 34); key(960, 170, 90, 110, "▶", 34);
    g.fillStyle = amber; g.font = "600 22px Arial"; g.fillText("VOL", 80, 292);
    const map = new T.CanvasTexture(c);
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = 4;
    return map;
  }

  function create(o) {
    const { T, carId, body, wc, canvas, mat, shift, park, hands, amgCab, rimTurn, paint, windscreen, wipers, chase } = o;
    const L = LAYOUT[carId];
    if (!L) return null;
    const at = (mesh, [x, y, z]) => { mesh.position.set(x, y, z + shift); return mesh; };
    const solid = (geometry, material, parent) => { const m = new T.Mesh(geometry, material); parent.add(m); return m; };
    const black = mat([0.03, 0.032, 0.038], 0.5), leather = mat([0.05, 0.045, 0.04], 0.2), silver = mat([0.55, 0.57, 0.6], 0.9, { metal: 1 });
    const red = mat([0.6, 0.03, 0.03], 0.5, { glow: 0.6 });

    // selector lever, shaped after the real one (electric: it springs back to the middle)
    const [sx, sy, sz, sl] = L.selector, selector = new T.Group();
    body.add(at(selector, [sx, sy, sz]));
    const part = (geometry, material, y, z = 0, x = 0) => { const m = solid(geometry, material, selector); m.position.set(x, y, z); return m; };
    // small printed legends on the grip
    const legend = (text, w, h, y, z) => {
      const face = panel(T, w, h, 128, selector);
      face.g.fillStyle = "#101114"; face.g.fillRect(0, 0, 128, 128 * h / w);
      face.g.fillStyle = "#e8ebf0"; face.g.textAlign = "center"; face.g.textBaseline = "middle";
      face.g.font = `700 ${128 * h / w * 0.72}px Arial`; face.g.fillText(text, 64, 64 * h / w);
      face.mesh.position.set(0, y, z);
      face.mesh.rotation.x = -Math.PI / 2;
    };
    if (carId === "amg") {
      // AMG E-SELECT: a short squat grip in black leather, brushed top plate, P button ahead of it
      part(new T.CylinderGeometry(0.03, 0.038, 0.012, 24), black, 0.006);
      part(new T.CylinderGeometry(0.009, 0.012, sl, 16), silver, sl / 2);
      part(new T.CylinderGeometry(0.031, 0.026, 0.036, 4, 1, false, Math.PI / 4), leather, sl + 0.016).scale.z = 1.25;
      part(new T.BoxGeometry(0.042, 0.004, 0.052), silver, sl + 0.036);
      legend("AMG", 0.032, 0.012, sl + 0.0385, 0.008);
      part(new T.CylinderGeometry(0.008, 0.008, 0.005, 16), black, sl + 0.039, -0.018);
      legend("P", 0.009, 0.009, sl + 0.042, -0.018);
    } else {
      // Cadillac Electronic Precision Shift: a joystick lever, P on top, interlock button on its side
      part(new T.CylinderGeometry(0.038, 0.045, 0.014, 32), silver, 0.007);
      part(new T.CylinderGeometry(0.015, 0.022, sl, 20), black, sl / 2);
      part(new T.SphereGeometry(0.03, 24, 16), leather, sl + 0.012, 0.006).scale.set(1, 0.8, 1.35);
      part(new T.TorusGeometry(0.019, 0.003, 8, 32), silver, sl - 0.006).rotation.x = Math.PI / 2;
      part(new T.CylinderGeometry(0.011, 0.011, 0.006, 24), silver, sl + 0.037, -0.004);
      legend("P", 0.012, 0.012, sl + 0.0405, -0.004);
      part(new T.BoxGeometry(0.008, 0.02, 0.016), silver, sl + 0.01, 0.01, -0.031);
    }

    // drift hydraulic handbrake: what the right hand really pulls on a drift build
    const [bx, by, bz, bl] = L.brake, brake = new T.Group();
    body.add(at(brake, [bx, by, bz]));
    solid(new T.CylinderGeometry(0.009, 0.009, bl, 12), silver, brake).position.y = bl / 2;
    solid(new T.CylinderGeometry(0.019, 0.019, 0.11, 16), black, brake).position.y = bl - 0.03;
    solid(new T.CylinderGeometry(0.012, 0.012, 0.014, 16), red, brake).position.y = bl + 0.03;
    solid(new T.BoxGeometry(0.05, 0.03, 0.09), black, brake);

    // media control the hand reaches for (CLS rotary on the console; Escalade taps the screen)
    let dial = null;
    if (L.media) {
      dial = solid(new T.CylinderGeometry(0.028, 0.03, 0.022, 28), silver, body);
      at(dial, L.media);
      solid(new T.BoxGeometry(0.005, 0.004, 0.022), black, dial).position.set(0, 0.012, -0.012);
    }

    // paddles turn with the wheel and flick on each gearchange
    const paddles = [-1, 1].map((side) => {
      const pivot = new T.Group();
      pivot.position.set(side * L.paddle[0], 0, L.paddle[1] - 0.06);
      rimTurn.add(pivot);
      const blade = solid(new T.BoxGeometry(0.045, 0.085, 0.012), silver, pivot);
      blade.position.x = side * 0.012;
      return pivot;
    });

    // centre screen: painted onto the model's own display triangles, so shape, curve and bezel all match
    const [part_, x0, y0, z0, x1, y1, z1] = L.screen;
    const sheet = document.createElement("canvas"), map = new T.CanvasTexture(sheet);
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = 4;
    let screen = null, centre = null; // [x, y, z, width, height] in model metres, once the model has loaded
    function fitScreen() {
      const tri = [], a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3();
      const inside = (v) => v.x > x0 && v.x < x1 && v.y > y0 && v.y < y1 && v.z > z0 && v.z < z1;
      body.traverse((o) => {
        if (!o.isMesh || !o.userData.part?.includes(part_)) return;
        const points = o.geometry.attributes.position, index = o.geometry.index.array;
        for (let i = 0; i < index.length; i += 3) {
          a.fromBufferAttribute(points, index[i]); b.fromBufferAttribute(points, index[i + 1]); c.fromBufferAttribute(points, index[i + 2]);
          if (![a, b, c].every(inside)) continue;
          const n = b.clone().sub(a).cross(c.clone().sub(a)).normalize();
          if (Math.abs(n.z) > 0.85) tri.push(a.clone(), b.clone(), c.clone());
        }
      });
      if (!tri.length) return;
      const g = new T.BufferGeometry().setFromPoints(tri), bb = new T.Box3().setFromPoints(tri);
      const size = bb.getSize(new T.Vector3()), mid = bb.getCenter(new T.Vector3());
      const cut = (L.hidden || 0) * size.y, seen = size.y - cut; // the canvas covers only what the driver can see
      g.setAttribute("uv", new T.Float32BufferAttribute(tri.flatMap((v) => [(v.x - bb.min.x) / size.x, (v.y - bb.min.y - cut) / seen]), 2));
      sheet.width = 640;
      sheet.height = Math.round(640 * seen / size.x);
      const mesh = new T.Mesh(g, new T.MeshBasicMaterial({ map, color: 0xcccccc, toneMapped: false, side: T.DoubleSide }));
      mesh.position.z = shift + 0.0015;
      body.add(mesh);
      screen = { sheet, g: sheet.getContext("2d"), map, mesh };
      centre = [mid.x, mid.y, mid.z, size.x, size.y];
      life.screen = centre;
    }
    const ray = new T.Raycaster(), pointer = new T.Vector2();
    canvas.addEventListener("pointerdown", (e) => {
      if (chase() || !screen) return;
      const box = canvas.getBoundingClientRect();
      pointer.set((e.clientX - box.left) / box.width * 2 - 1, 1 - (e.clientY - box.top) / box.height * 2);
      ray.setFromCamera(pointer, wc);
      const hit = ray.intersectObject(screen.mesh)[0];
      if (!hit) return;
      const { x, y } = hit.uv;
      if (y > 0.09 && y < 0.24) window.pioneer.control("seek", clamp((x - 0.04) / 0.92));
      else window.pioneer.control(x < 0.36 ? "prev" : x > 0.64 ? "next" : "toggle");
    });

    // CLS: digital centre of the speedometer and the IWC analogue clock between the vents
    let mfd = null, watch = null;
    if (L.mfd) {
      const [x, y, z, r] = L.mfd;
      mfd = panel(T, r * 2, r * 2, 192, body);
      mfd.mesh.position.set(x, y + 0.001, z + shift + 0.003);
      mfd.mesh.rotation.x = -0.35;
      mfd.mesh.material.transparent = true;
      watch = panel(T, L.clock[3] * 2, L.clock[3] * 2, 128, body);
      at(watch.mesh, L.clock);
      watch.mesh.rotation.x = -0.1;
      watch.mesh.material.transparent = true;
    }

    // drift gadget
    let gadget;
    if (carId === "amg") {
      // AMG-style g/angle pod on the dash
      const pod = new T.Group();
      body.add(at(pod, L.gadget));
      pod.rotation.set(-0.12, -0.3, 0, "YXZ");
      solid(new T.CylinderGeometry(0.038, 0.042, 0.035, 32), black, pod).rotation.x = Math.PI / 2;
      solid(new T.BoxGeometry(0.014, 0.03, 0.02), black, pod).position.y = -0.042;
      solid(new T.TorusGeometry(0.038, 0.003, 8, 40), silver, pod).position.z = 0.018;
      const face = panel(T, 0.07, 0.07, 192, pod);
      face.mesh.position.z = 0.0185;
      face.mesh.material.transparent = true;
      let peak = 0;
      gadget = (st) => {
        const g = face.g, gx = clamp((st.ax || 0) / 9.81, -1, 1), gz = clamp((st.az || 0) / 9.81, -1, 1);
        const angle = st.speed > 3 ? Math.abs(st.beta || 0) * 180 / Math.PI : 0, hot = angle > 12;
        peak = hot ? Math.max(peak, angle) : peak;
        g.clearRect(0, 0, 192, 192);
        g.fillStyle = "#07090d"; g.beginPath(); g.arc(96, 96, 95, 0, 7); g.fill();
        g.strokeStyle = hot ? "#ff7a1a" : "#33404f"; g.lineWidth = hot ? 9 : 4;
        g.beginPath(); g.arc(96, 96, 86, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (hot ? clamp(angle / 60) : 1)); g.stroke();
        g.strokeStyle = "#263241"; g.lineWidth = 2;
        g.beginPath(); g.arc(96, 96, 45, 0, 7); g.moveTo(20, 96); g.lineTo(172, 96); g.moveTo(96, 20); g.lineTo(96, 172); g.stroke();
        g.fillStyle = hot ? "#ff7a1a" : "#19d3ff";
        g.beginPath(); g.arc(96 + gx * 70, 96 + gz * 70, 13, 0, 7); g.fill();
        g.textAlign = "center"; g.fillStyle = "#f4f7fb"; g.font = "700 40px system-ui";
        g.fillText(Math.round(angle) + "°", 96, 150);
        g.font = "600 17px system-ui"; g.fillStyle = "#93a1b3"; g.fillText("BEST " + Math.round(peak) + "°", 96, 56);
        face.map.needsUpdate = true;
      };
    } else {
      // nodding dog on the Escalade's dash: a spring head that lags the car
      const dog = new T.Group();
      body.add(at(dog, L.gadget));
      dog.rotation.y = -0.5;
      const fur = mat([0.38, 0.2, 0.08], 0.15, { glow: 0.12 }), dark = mat([0.09, 0.05, 0.03], 0.2);
      const ball = (r, m, parent, x, y, z, k = [1, 1, 1]) => { const b = solid(new T.SphereGeometry(r, 20, 14), m, parent); b.position.set(x, y, z); b.scale.set(...k); return b; };
      ball(0.034, fur, dog, 0, 0.032, -0.01, [1, 0.85, 1.35]);
      for (const x of [-0.022, 0.022]) { ball(0.011, fur, dog, x, 0.008, 0.028); ball(0.011, fur, dog, x, 0.008, -0.045); }
      const neck = new T.Group();
      neck.position.set(0, 0.055, 0.022);
      dog.add(neck);
      ball(0.031, fur, neck, 0, 0.022, 0.008);
      ball(0.017, fur, neck, 0, 0.012, 0.035, [1, 0.8, 1.15]);
      ball(0.006, dark, neck, 0, 0.017, 0.054);
      for (const x of [-0.011, 0.011]) ball(0.0045, dark, neck, x, 0.032, 0.035);
      const ears = [-1, 1].map((s) => {
        const ear = new T.Group();
        ear.position.set(s * 0.027, 0.038, 0.004);
        neck.add(ear);
        ball(0.012, dark, ear, s * 0.004, -0.018, 0, [0.55, 1.8, 1]);
        return ear;
      });
      let rx = 0, rz = 0, vx = 0, vz = 0;
      gadget = (st, step) => {
        for (let left = step; left > 0; left -= 1 / 120) {
          const h = Math.min(left, 1 / 120);
          vx += (-90 * rx - 2.2 * vx - 4.2 * (st.az || 0) + Math.sin((st.t || 0) * 23) * (st.speed || 0) * 0.12) * h;
          vz += (-70 * rz - 1.6 * vz + 4.6 * (st.ax || 0) + 9 * (st.beta || 0)) * h;
          rx = clamp(rx + vx * h, -0.55, 0.55);
          rz = clamp(rz + vz * h, -0.7, 0.7);
        }
        neck.rotation.set(rx, rz * 0.35, rz);
        ears[0].rotation.z = -clamp(-vz * 0.12 + 0.1, 0, 1.2);
        ears[1].rotation.z = clamp(vz * 0.12 + 0.1, 0, 1.2);
      };
    }

    // storm on the windscreen: flakes land and melt, the wipers clear their own arcs
    let storm = null;
    if (windscreen && !park) {
      const [y, z, upY, upZ, length, ...pivots] = windscreen, height = Math.hypot(upY, upZ), width = 1.55;
      const glass = panel(T, width, height, 640, body), g = glass.g, W = glass.sheet.width, H = glass.sheet.height;
      glass.mesh.material.transparent = true;
      glass.mesh.material.depthWrite = false;
      glass.mesh.material.opacity = 0.8;
      glass.mesh.position.set(0, y + upY / 2, z + upZ / 2 + shift - 0.012);
      glass.mesh.rotation.x = -Math.atan2(upY, upZ) + Math.PI / 2;
      let owed = 0, angle = 0.04;
      storm = (st, step) => {
        g.globalCompositeOperation = "destination-out";
        g.fillStyle = `rgba(0,0,0,${clamp(step * 0.35, 0, 1)})`;
        g.fillRect(0, 0, W, H);
        const now = wipers[0] ? wipers[0].rotation.z : angle;
        for (const px of pivots) {
          const ox = (px + width / 2) / width * W, tip = (a) => [ox + Math.cos(a) * length * W / width, H - Math.sin(a) * length * H / height];
          g.fillStyle = g.strokeStyle = "#000";
          g.lineWidth = 9;
          g.beginPath(); g.moveTo(ox, H); g.lineTo(...tip(angle)); g.lineTo(...tip(now)); g.closePath(); g.fill(); g.stroke();
        }
        angle = now;
        g.globalCompositeOperation = "source-over";
        owed += step * (16 + Math.min(40, Math.abs(st.speed || 0)) * 2.2);
        for (; owed >= 1; owed--) {
          const x = Math.random() * W, fy = Math.random() * H, r = 0.7 + Math.random() ** 3 * 3.4;
          g.fillStyle = `rgba(214,228,255,${0.2 + Math.random() * 0.4})`;
          g.beginPath(); g.arc(x, fy, r, 0, 7); g.fill();
        }
        glass.map.needsUpdate = true;
      };
    }

    const reverse = reverseWatch(), press = pressWatch(), knob = new T.Vector3(), handle = new T.Vector3();
    let drawn = 0, lastT = 0, frost = 1;
    const local = (target, v) => v.set(target[0], target[1], target[2] + shift).sub(amgCab.position);

    const life = (st, step) => {
      const t = st.t ?? 0;
      if (t < lastT) { drawn = 0; frost = 1; }
      lastT = t;

      // --- hands and controls ---
      const r = reverse(st), p = press(t);
      let progress = 0, lever = 0;
      if (r) {
        progress = r.p;
        lever = (r.to < 0 ? -1 : 1) * smooth(0.33, 0.45, r.p) * (1 - smooth(0.6, 0.72, r.p));
        local([sx, sy + sl + 0.03, sz - lever * 0.025], knob);
      } else if (p >= 0 && (centre || !L.touch)) {
        progress = p;
        local(L.touch ? [centre[0] - centre[3] * 0.2, centre[1] - centre[4] * 0.3, centre[2] + 0.05] : [L.media[0], L.media[1] + 0.015, L.media[2]], knob);
        if (dial) dial.rotation.y = -smooth(0.35, 0.65, p) * 1.2;
      }
      selector.rotation.x = -lever * 0.3;
      const lift = st.hbLift || 0, held = st.hbReach || 0;
      brake.rotation.x = 0.1 + lift * 0.42;
      handle.set(0, bl - 0.02, 0).applyQuaternion(brake.quaternion).add(brake.position).sub(amgCab.position);
      hands.move(progress, st.angle || 0, hands.hub, knob, {
        gripMotion: st.gripMotion || 0, hbReach: held, hbLift: lift,
        leftHold: held > 0 ? st.leftHold : undefined, leftGrip: held > 0 ? st.leftGrip : 0
      }, handle, brake.rotation.x);

      const change = st.shift >= 0 ? Math.sin(Math.PI * clamp(st.shift / 0.5)) : 0, up = (st.nextGear ?? 0) > (st.fromGear ?? 0);
      paddles[0].rotation.y = up ? 0 : -change * 0.28;
      paddles[1].rotation.y = up ? change * 0.28 : 0;

      gadget(st, step);
      storm?.(st, step);
      if (!park) {
        frost = clamp(frost + step * (0.03 - Math.abs(st.speed || 0) * 0.0016), 0.45, 1.9);
        paint.uniforms.snow.value = frost;
      }

      // --- screens, 12 times a second ---
      if (!screen) fitScreen();
      if (t - drawn < 0.08) return;
      drawn = t;
      const info = window.pioneer.info();
      if (screen) {
        (carId === "amg" ? comand : cadillac)(screen.g, screen.sheet.width, screen.sheet.height, info, t, park);
        screen.map.needsUpdate = true;
      }
      if (mfd) {
        const g = mfd.g, gear = st.gear < 0 ? "R" : (st.speed > 0.5 ? "M" : "D") + (st.gear || 1);
        g.clearRect(0, 0, 192, 192);
        g.fillStyle = "#06080c"; g.beginPath(); g.arc(96, 96, 95, 0, 7); g.fill();
        g.textAlign = "center";
        g.fillStyle = "#f4f7fb"; g.font = "700 62px system-ui"; g.fillText(Math.round(Math.abs(st.speed) * 3.6), 96, 100);
        g.fillStyle = "#e8404a"; g.font = "700 30px system-ui"; g.fillText(gear, 96, 138);
        g.fillStyle = "#93a1b3"; g.font = "500 18px system-ui"; g.fillText("AMG", 96, 36); g.fillText(park ? "+4°C" : "-34°C", 96, 166);
        mfd.map.needsUpdate = true;
        const now = new Date(), w = watch.g;
        w.clearRect(0, 0, 128, 128);
        w.fillStyle = "#e9e6dd"; w.beginPath(); w.arc(64, 64, 62, 0, 7); w.fill();
        w.strokeStyle = "#15171c"; w.lineCap = "round";
        const spoke = (turns, from, to, width) => { const a = turns * Math.PI * 2; w.lineWidth = width; w.beginPath(); w.moveTo(64 + Math.sin(a) * from, 64 - Math.cos(a) * from); w.lineTo(64 + Math.sin(a) * to, 64 - Math.cos(a) * to); w.stroke(); };
        for (let i = 0; i < 12; i++) spoke(i / 12, 48, 58, 4);
        spoke((now.getHours() % 12 + now.getMinutes() / 60) / 12, 0, 32, 8);
        spoke((now.getMinutes() + now.getSeconds() / 60) / 60, 0, 48, 5);
        w.strokeStyle = "#c0141c"; spoke(now.getSeconds() / 60, -10, 54, 2);
        watch.map.needsUpdate = true;
      }
    };
    return life;
  }

  // Escalade instrument panel (the middle 14" OLED), drawn over the model's still picture.
  function escaladeCluster(g, st, park) {
    const kmh = Math.round(Math.abs(st.speed) * 3.6), gear = st.gear < 0 ? "R" : "D" + (st.gear || 1);
    const revs = clamp((st.rpm || 0) / 6500), angle = st.speed > 3 ? Math.abs(st.beta || 0) * 180 / Math.PI : 0;
    g.fillStyle = "#04060a"; g.fillRect(0, 0, 512, 256);
    for (let i = 0; i < 40; i++) {
      g.fillStyle = i >= revs * 40 ? "#1b222c" : i > 33 ? "#ff3b30" : "#19d3ff";
      g.fillRect(16 + i * 12, 34 - i / 4, 8, 22 + i / 4);
    }
    g.textAlign = "center";
    g.fillStyle = "#f2f6fa"; g.font = "600 122px sans-serif"; g.fillText(kmh, 256, 185);
    g.fillStyle = "#8b98a8"; g.font = "500 26px sans-serif"; g.fillText("km/h", 256, 220);
    g.fillStyle = "#19d3ff"; g.font = "600 50px sans-serif"; g.fillText(gear, 448, 170);
    g.fillStyle = angle > 12 ? "#ff7a1a" : "#8b98a8"; g.font = "600 40px sans-serif"; g.fillText(Math.round(angle) + "°", 66, 140);
    g.font = "500 20px sans-serif"; g.fillStyle = "#8b98a8"; g.fillText("V-MODE ANGLE", 82, 172);
    g.fillText(new Date().toTimeString().slice(0, 5), 450, 214);
    g.fillText(park ? "+4°C" : "-34°C", 66, 214);
    const info = window.pioneer.info();
    if (info.playing) g.fillText("♪ " + info.title.slice(0, 34), 256, 249);
  }

  return { create, bmw, escaladeCluster, e34Face };
})();
