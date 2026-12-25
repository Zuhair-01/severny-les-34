// Fourth mode, "Drift Park": a night course beside the snow modes, lit by the car's headlights and the moon.
// Track: "Drift Race Track Free" by Nicholas-3D (Sketchfab, CC BY-ND 4.0), used unmodified.
// Its data is park-track.js (built by make_park.py, not committed). Personal local use only.
window.createDriftPark = (T, { scene, registerTree, clearTrees }) => {
  const spawn = { x: 97, s: -205, body: 0 }; // entrance road, heading into the drift pad
  const OFF_ROAD = 4.4; // fed to stepCar as "distance from road centre": loose surface, no snow bank
  const group = new T.Group();
  scene.add(group);

  // ---- asphalt mask (2 cells per metre), used by the tyres ----
  const X0 = -170, Z0 = -140, CELL = 0.5, W = 680, H = 800;
  let mask = null;
  function off(x, s) {
    if (!mask) return 0;
    const i = Math.floor((x - X0) / CELL), j = Math.floor((-s - Z0) / CELL);
    return i >= 0 && j >= 0 && i < W && j < H && mask[j * W + i] ? 0 : OFF_ROAD;
  }

  // ---- daylight ----
  const sun = new T.Vector3(-0.2, 0.2, -0.96).normalize(); // the moon
  const beam = { head: { value: new T.Vector3() }, aim: { value: new T.Vector3(0, 0, -1) }, beamOn: { value: 1 },
    grass: { value: null }, gravel: { value: null },
    floods: { value: Array.from({ length: 8 }, () => new T.Vector3(0, -999, 0)) } };
  const SKY = `
    const vec3 HAZE=vec3(.016,.026,.05), ZENITH=vec3(.002,.005,.016);
    vec3 skyColour(vec3 d){ return mix(HAZE, ZENITH, pow(clamp(d.y,0.,1.),.55)); }`;
  const material = (map, { cut = 0, wet = 0, tint = [1, 1, 1], under = false, grain = 0, retro = 0, ground = 0 } = {}) => new T.ShaderMaterial({
    side: T.DoubleSide,
    polygonOffset: under, polygonOffsetFactor: 4, polygonOffsetUnits: 4,
    uniforms: { map: { value: map }, useMap: { value: map ? 1 : 0 }, cut: { value: cut }, wet: { value: wet }, grain: { value: grain }, retro: { value: retro }, ground: { value: ground }, tint: { value: new T.Vector3(...tint) }, sun: { value: sun }, ...beam },
    vertexShader: "varying vec3 P,N;varying vec2 q;void main(){P=position;N=normal;q=uv;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}",
    fragmentShader: `uniform sampler2D map;uniform float useMap,cut,wet,grain,retro,ground;uniform sampler2D grass,gravel;uniform vec3 floods[8];uniform vec3 tint,sun,head,aim;uniform float beamOn;varying vec3 P,N;varying vec2 q;${SKY}
    float rnd(vec2 p){p=mod(p,289.);return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
    float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
      return mix(mix(rnd(i),rnd(i+vec2(1.,0.)),f.x),mix(rnd(i+vec2(0.,1.)),rnd(i+1.),f.x),f.y);}
    void main(){
      vec4 t=useMap>.5?texture2D(map,q):vec4(1.);
      if(t.a<cut)discard;
      vec3 base=pow(t.rgb*tint,vec3(2.2)), v=normalize(cameraPosition-P), n=normalize(N);
      if(dot(n,v)<0.)n=-n;
      // world-space grain: the maps are too coarse to read as gravel or tarmac from the driver's seat
      if(grain>0.){
        float near=exp(-length(cameraPosition-P)/40.);
        float fine=noise(P.xz*grain)*.65+noise(P.xz*grain*.27)*.35;
        base*=mix(1.,.35+1.3*fine,near*(1.-.7*ground))*(.78+.44*noise(P.xz*.13));
        // photo detail on the ground: grass where the painted map is green, gravel where it is brown
        if(ground>.5){
          vec3 g=pow(texture2D(grass,P.xz/3.).rgb,vec3(2.2)), s=pow(texture2D(gravel,P.xz/2.5).rgb,vec3(2.2));
          float green=smoothstep(-.01,.03,t.g-t.r);
          float detail=mix(dot(s,vec3(.33))/0.3842,dot(g,vec3(.33))/0.0424,green);
          base*=mix(1.,clamp(detail,.25,2.5),near);
        }
      }
      float lit=cut>0.?.5:max(dot(n,sun),0.);
      // headlights: a cone ahead of the car that falls off with distance
      vec3 hd=P-head; float hl=length(hd); vec3 hv=hd/max(hl,.01);
      float cone=smoothstep(.76,.95,dot(hv,aim))*beamOn;
      float lamp=cone*min(3.4,800./(hl*hl+120.))*(cut>0.?.7:max(dot(n,-hv),.5));
      float pool=0.;
      for(int i=0;i<8;i++){
        vec3 fd=floods[i]-P; float q=dot(fd,fd);
        pool+=(cut>0.?.5:max(dot(n,fd*inversesqrt(q)),.15))*max(0.,240./(q+50.)-.16);
      }
      vec3 c=base*(vec3(.03,.045,.09)*(.6+.4*n.y)+vec3(.1,.14,.24)*lit+vec3(1.,.9,.72)*lamp*(1.+retro*2.)+vec3(1.,.91,.76)*pool);
      if(wet>0.){
        float f=.03+.97*pow(1.-max(dot(n,v),0.),5.);
        c=mix(c,skyColour(reflect(-v,n)),min(.3,f*wet));
        c+=vec3(1.,.9,.7)*pow(max(dot(n,normalize(sun+v)),0.),220.)*wet*.4;
        c+=vec3(1.,.9,.7)*cone*pow(max(dot(reflect(hv,n),v),0.),20.)*wet*4.;
      }
      float d=length(cameraPosition-P);
      gl_FragColor=vec4(mix(HAZE,c,exp(-max(0.,d-35.)*.0042)),1.);
    }`
  });

  const sky = new T.Mesh(new T.SphereGeometry(700, 32, 20), new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false, uniforms: { sun: { value: sun } },
    vertexShader: "varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*viewMatrix*modelMatrix*vec4(position,1.);}",
    fragmentShader: `uniform vec3 sun;varying vec3 d;${SKY}
    float h(float x){return fract(sin(x*91.7)*43758.5);}
    float n(float x){float i=floor(x),f=fract(x);return mix(h(i),h(i+1.),f*f*(3.-2.*f));}
    void main(){
      vec3 v=normalize(d);float a=atan(v.z,v.x);
      float ridge=.035+.05*n(a*5.)+.02*n(a*17.);
      vec3 c=skyColour(v);
      vec3 cell=floor(v*320.);
      float r=fract(sin(dot(cell,vec3(12.9898,78.233,37.719)))*43758.5453);
      c+=vec3(.9,.95,1.)*smoothstep(.996,1.,r)*(.4+.6*fract(r*97.))*smoothstep(.02,.08,v.y);
      float md=dot(v,normalize(sun));
      c+=vec3(.95,.97,1.)*smoothstep(.9996,.9998,md)*1.3+vec3(.18,.24,.4)*pow(max(md,0.),90.);
      c=mix(c,vec3(.004,.007,.012),1.-smoothstep(ridge-.003,ridge+.003,v.y));
      gl_FragColor=vec4(c,1.);
    }`
  }));
  sky.renderOrder = -10;
  sky.frustumCulled = false;
  group.add(sky);

  // ---- tyre marks: a ring of quads laid on the road ----
  const MARKS = 3000, markPos = new Float32Array(MARKS * 12), markInk = new Float32Array(MARKS * 4);
  const markGeo = new T.BufferGeometry();
  markGeo.setAttribute("position", new T.BufferAttribute(markPos, 3));
  markGeo.setAttribute("ink", new T.BufferAttribute(markInk, 1));
  markGeo.setIndex([...Array(MARKS).keys()].flatMap((i) => [0, 1, 2, 2, 1, 3].map((k) => i * 4 + k)));
  const marks = new T.Mesh(markGeo, new T.ShaderMaterial({
    transparent: true, depthWrite: false, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
    vertexShader: "attribute float ink;varying float a;void main(){a=ink;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}",
    fragmentShader: "varying float a;void main(){gl_FragColor=vec4(.008,.007,.007,a);}"
  }));
  marks.frustumCulled = false;
  marks.renderOrder = 1;
  group.add(marks);

  // ---- tyre smoke: billowing textured puffs that keep part of the car's speed, rise, spread and thin out ----
  const PUFFS = 900, puffPos = new Float32Array(PUFFS * 3), age = new Float32Array(PUFFS).fill(1), vel = new Float32Array(PUFFS * 3), seed = new Float32Array(PUFFS);
  for (let i = 0; i < PUFFS; i++) seed[i] = Math.random();
  const puffGeo = new T.BufferGeometry();
  puffGeo.setAttribute("position", new T.BufferAttribute(puffPos, 3));
  puffGeo.setAttribute("age", new T.BufferAttribute(age, 1));
  puffGeo.setAttribute("seed", new T.BufferAttribute(seed, 1));
  const smoke = new T.Points(puffGeo, new T.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { high: { value: 700 } },
    vertexShader: "attribute float age,seed;uniform float high;varying float a,k,d;void main(){a=age;k=seed;vec4 v=viewMatrix*vec4(position,1.);d=-v.z;gl_PointSize=age<1.?min(460.,(.5+2.6*sqrt(age))*(.75+.5*seed)*projectionMatrix[1][1]*high*.5/max(.8,d)):0.;gl_Position=projectionMatrix*v;}",
    fragmentShader: `varying float a,k,d;
      float rnd(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
      float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(rnd(i),rnd(i+vec2(1,0)),f.x),mix(rnd(i+vec2(0,1)),rnd(i+1.),f.x),f.y);}
      void main(){
        vec2 p=(gl_PointCoord-.5)*2.;float turn=k*6.283+a*(k-.5)*2.4;p=mat2(cos(turn),-sin(turn),sin(turn),cos(turn))*p;
        float n=noise(p*2.2+k*31.)*.62+noise(p*5.1+k*57.+a*2.)*.38;
        float body=smoothstep(1.,.15,length(p)+(n-.5)*.9);
        float alpha=body*(.35+.65*n)*smoothstep(0.,.07,a)*pow(1.-a,1.4)*.42*smoothstep(1.,4.,d);
        vec3 c=mix(vec3(.62,.63,.66),vec3(.24,.27,.34),a)*(.8+.35*(n-p.y*.25));
        gl_FragColor=vec4(c,alpha);
      }`
  }));
  smoke.frustumCulled = false;
  smoke.renderOrder = 2;
  // puff sizes are in pixels of what is being drawn into: the mirror picture is far shorter than the screen
  smoke.onBeforeRender = (renderer, scene, camera) => {
    smoke.material.uniforms.high.value = camera.userData.pixelsHigh ?? innerHeight * Math.min(2, devicePixelRatio);
    smoke.material.uniformsNeedUpdate = true;
  };
  group.add(smoke);

  /** How strongly a rear tyre marks the road, 0 (nothing) to 1 (black stripe). Drives marks and smoke. */
  function skidStrength(wheel, car) {
    // TODO(human): tune when a tyre leaves a mark. wheel.lat = slip angle (rad), wheel.slip = wheelspin or lock
    // ratio, car.speed in m/s, car.hand = handbrake 0..1. This default: sideways slip or wheelspin, above walking pace.
    const sideways = Math.max(0, Math.abs(wheel.lat) - 0.12) * 4;
    const spinning = Math.max(0, Math.abs(wheel.slip) - 0.12) * 3;
    return car.speed > 2 ? Math.min(1, sideways + spinning) : 0;
  }

  // ---- driving line: chevrons on the road, and the next two turns with a speed, like the sprint notes ----
  // Waypoints as [x, s] metres. ponytail: hand-drawn line for this one track; redraw it if the track changes.
  const ENTRY = [[95.5,-185],[98,-135],[95,-75],[62.5,-40],[10,-26.3],[-35,-20],[-62.5,-16.3],[-76.3,-12.5]];
  const LAP = [[-76.3,-12.5],[-52.5,-38.8],[-20,-70],[10,-98.8],[30,-110],[48.8,-101.3],[63.8,-96.3],[73.8,-107.5],[73.8,-127.5],[66.3,-147.5],[55,-166.3],[42.5,-171.3],[27.5,-162.5],[-7.5,-127.5],[-57.5,-80],[-107.5,-32.5],[-137.5,0],[-146.3,27.5],[-137.5,60],[-120,96.3],[-97.5,117.5],[-75,121.3],[-45,113.8],[5,97.5],[42.5,83.8],[63.8,65],[76.3,43.8],[70,35],[42.5,20],[10,5],[-15,10],[-40,25],[-60,48.8],[-78.8,52.5],[-92,67],[-103,75.5],[-113,68],[-118,56],[-123.8,35],[-118.8,15],[-100,2.5],[-90,-7.5],[-76.3,-12.5]];
  LAP.reverse(); // driven this way round so the entry road runs straight into the lap
  function spline(p, closed) {
    const out = [], n = p.length;
    for (let i = 0; i < n - 1; i++) {
      const a = p[i ? i - 1 : closed ? n - 2 : 0], b = p[i], c = p[i + 1], d = p[i + 2 < n ? i + 2 : closed ? 1 : n - 1];
      const steps = Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]));
      for (let j = 0; j < steps; j++) {
        const u = j / steps;
        out.push([0, 1].map((k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * u + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * u * u + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * u ** 3)));
      }
    }
    return out; // about one point per metre
  }
  const entry = spline(ENTRY, false), route = [...entry, ...spline(LAP, true)], lapStart = entry.length;
  const at = (i) => route[i < route.length ? Math.max(0, i) : lapStart + (i - lapStart) % (route.length - lapStart)];
  // signed bend per point (rad per metre, + is a right turn)
  const bend = route.map((_, i) => {
    const a = at(i - 7), b = at(i), c = at(i + 7);
    let turn = Math.atan2(c[0] - b[0], c[1] - b[1]) - Math.atan2(b[0] - a[0], b[1] - a[1]);
    turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    return turn / (0.5 * (Math.hypot(b[0] - a[0], b[1] - a[1]) + Math.hypot(c[0] - b[0], c[1] - b[1])) || 1);
  });
  // advised speed: 7.5 m/s2 sideways, what the asphalt tyres here hold with a little in reserve
  const speedAt = (k) => Math.min(120, Math.round(3.6 * Math.sqrt(7.5 / Math.max(Math.abs(k), 1e-4)) / 5) * 5);
  const turns = [];
  for (let i = 0, open = null; i < route.length; i++) {
    const k = bend[i], sharp = Math.abs(k) > 1 / 55, side = Math.sign(k);
    if (open && (!sharp || side !== open.side)) { if (open.end - open.start > 5) turns.push(open); open = null; }
    if (!sharp) continue;
    open ||= { start: i, end: i, side, peak: 0 };
    open.end = i;
    open.peak = Math.max(open.peak, Math.abs(k));
  }
  for (const turn of turns) { turn.speed = speedAt(turn.peak); turn.grade = turn.speed <= 50 ? "tight" : turn.speed <= 65 ? "medium" : "easy"; }
  const INK = { easy: [0.9, 0.93, 0.97], medium: [1, 0.7, 0.2], tight: [1, 0.25, 0.18] };

  const arrowPos = [], arrowInk = [];
  for (let i = 6; i < route.length - 2; i += 9) {
    const [x, s] = at(i), [nx, ns] = at(i + 2);
    const length = Math.hypot(nx - x, ns - s) || 1, fx = (nx - x) / length, fz = -(ns - s) / length;
    const turn = turns.find((t) => i >= t.start - 25 && i <= t.end); // colour changes where you should brake
    const corner = (along, across) => [x + fx * along - fz * across, 0.02, -s + fz * along + fx * across];
    for (const side of [-1, 1]) {
      arrowPos.push(...corner(0.9, 0), ...corner(-0.5, side * 1.1), ...corner(-1.1, side * 1.1), ...corner(0.9, 0), ...corner(-1.1, side * 1.1), ...corner(0.3, 0));
      for (let k = 0; k < 6; k++) arrowInk.push(...INK[turn?.grade ?? "easy"]);
    }
  }
  const arrowGeo = new T.BufferGeometry();
  arrowGeo.setAttribute("position", new T.Float32BufferAttribute(arrowPos, 3));
  arrowGeo.setAttribute("ink", new T.Float32BufferAttribute(arrowInk, 3));
  const arrows = new T.Mesh(arrowGeo, new T.ShaderMaterial({
    transparent: true, depthWrite: false, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
    vertexShader: "attribute vec3 ink;varying vec3 c;varying float d;void main(){c=ink;vec4 v=viewMatrix*vec4(position,1.);d=-v.z;gl_Position=projectionMatrix*v;}",
    fragmentShader: "varying vec3 c;varying float d;void main(){gl_FragColor=vec4(c,.55*(1.-smoothstep(50.,110.,d)));}"
  }));
  arrows.frustumCulled = false;
  arrows.renderOrder = 1;
  group.add(arrows);

  const note = document.createElement("div");
  note.dir = "ltr";
  note.id = "driftCue";
  note.className = "driftUi";
  note.innerHTML = '<svg viewBox="0 0 32 32" width="38" height="38" fill="none" stroke="currentColor" stroke-width="3.2"><path/></svg><div><div></div><div style="font-size:.7em;opacity:.85"></div></div><div style="font-size:.6em;opacity:.65;border-left:1px solid #fff5;padding-left:12px"></div>';
  document.body.append(note);
  const [icon, lines, after] = note.children;
  const PATHS = { easy: "M8 28V24Q8 19 14 13L24 3M14 3H24V13", medium: "M7 28V21Q7 11 15 9L26 6M16 1L26 6L20 16", tight: "M6 28V18Q6 10 14 10H27M20 3L27 10L20 17" };
  const word = (t) => (t.side > 0 ? "RIGHT" : "LEFT");
  let here = 0, told = 0;
  function guide(car, h) {
    if ((told += h) < 0.1) return;
    told = 0;
    let best = Infinity, found = here;
    const search = (from, to) => { for (let i = from; i < to; i++) { const p = at(i), d = Math.hypot(p[0] - car.x, p[1] - car.s); if (d < best) { best = d; found = i; } } };
    search(here - 15, here + 40); // near where we were, so crossing lanes do not steal the position
    if (best > 14) { best = Infinity; search(0, route.length); }
    here = found >= route.length ? lapStart + (found - lapStart) % (route.length - lapStart) : Math.max(0, found);
    const ahead = turns.filter((t) => t.end > here), laps = turns.filter((t) => t.start >= lapStart);
    const next = ahead[0] ?? laps[0], then = ahead[1] ?? laps[ahead.length ? 0 : 1];
    if (!next) return;
    const away = next.start - here + (ahead[0] ? 0 : route.length - lapStart);
    icon.firstChild.setAttribute("d", PATHS[next.grade]);
    icon.style.transform = next.side < 0 ? "scaleX(-1)" : "";
    const over = car.speed * 3.6 > next.speed + 8 && away < 45;
    note.style.color = over ? "#ff8878" : "rgb(" + INK[next.grade].map((v) => v * 255) + ")";
    lines.children[0].textContent = away > 3 ? Math.ceil(away / 5) * 5 + " m  " + word(next) : word(next) + " NOW";
    lines.children[1].textContent = (over ? "SLOW TO " : "\u2248 ") + next.speed + " km/h";
    lines.children[1].style.color = over ? "#ffab70" : "";
    after.textContent = then ? "then " + word(then) + " " + then.speed : "";
  }

  // ---- drift score: angle times speed while sliding, banked 1.2 s after the slide ends ----
  if (!document.getElementById("driftStyle")) {
    const style = document.createElement("style");
    style.id = "driftStyle";
    style.dataset.keep = "1";
    style.textContent = `@font-face{font-family:Drift;src:url(drift-font.woff2) format("woff2");font-weight:800;font-display:swap}
      .driftUi{position:fixed;left:50%;transform:translateX(-50%);z-index:5;pointer-events:none;color:#fff;font-family:Drift,"Bahnschrift Condensed","Arial Narrow",system-ui,sans-serif;font-weight:800;font-variant-numeric:tabular-nums;white-space:nowrap;text-shadow:0 2px 10px #000c}
      #driftScore{top:21%;text-align:center;line-height:1}
      #driftScore b{display:block;font-size:clamp(34px,9vmin,64px);font-style:italic;letter-spacing:.02em}
      #driftScore i{display:inline-block;margin-left:8px;padding:0 8px;border-radius:4px;background:#ff5a2a;font-size:.42em;vertical-align:middle;text-shadow:none}
      #driftScore u{display:block;height:4px;margin:4px auto 0;width:150px;border-radius:2px;background:#fff3;overflow:hidden;text-decoration:none}
      #driftScore u s{display:block;height:100%;background:linear-gradient(90deg,#ffd24a,#ff5a2a);transform-origin:left}
      #driftScore small{font-size:13px;letter-spacing:.22em;opacity:.75}
      #driftPop{top:36%;font-style:italic;font-size:clamp(52px,17vmin,120px);opacity:0;color:#ffd24a;text-shadow:0 0 24px #ff5a2acc,0 4px 0 #000a}
      #driftCue{top:8px;display:flex;gap:12px;align-items:center;padding:6px 16px 6px 12px;border-radius:10px;border-left:5px solid currentColor;background:linear-gradient(90deg,#0a0f17e0,#0a0f1799);font-size:26px;line-height:1.05;letter-spacing:.02em}
      #driftCue div{color:#fff}`;
    document.head.append(style);
  }
  const board = document.createElement("div");
  board.id = "driftScore";
  board.className = "driftUi";
  board.innerHTML = "<small></small><b></b><u><s></s></u>";
  const pop = document.createElement("div");
  pop.id = "driftPop";
  pop.className = "driftUi";
  document.body.append(board, pop);
  const [label, figure, meter] = board.children;
  // 100, 300, 500, 1000, then every 500
  const nextStep = (mark) => mark < 100 ? 100 : mark < 300 ? 300 : mark < 500 ? 500 : mark < 1000 ? 1000 : mark + 500;
  const WORDS = { 100: "NICE", 300: "SMOOTH", 500: "SICK", 1000: "INSANE" };
  let run = 0, held = 0, calm = 0, shown = 0, best = 0, passed = 0, target = 100;
  try { best = Number(localStorage.getItem("fork.park.best")) || 0; } catch {}
  function cheer(mark) {
    pop.textContent = mark + (WORDS[mark] ? " " + WORDS[mark] : "");
    pop.animate([
      { opacity: 0, transform: "translateX(-50%) scale(.3) rotate(-6deg)" },
      { opacity: 1, transform: "translateX(-50%) scale(1.18) rotate(-3deg)", offset: 0.18 },
      { opacity: 1, transform: "translateX(-50%) scale(1) rotate(-3deg)", offset: 0.7 },
      { opacity: 0, transform: "translateX(-50%) translateY(-40px) scale(1.05) rotate(-3deg)" }
    ], { duration: 1100, easing: "cubic-bezier(.2,.8,.2,1)" });
  }
  function score(car, h) {
    const angle = Math.abs(car.beta), sliding = angle > 0.2 && angle < 2 && car.speed > 6 && !off(car.x, car.s);
    const times = Math.min(4, 1 + Math.floor(held / 2.5));
    if (sliding) {
      held += h; calm = 0; run += angle * car.speed * h * 12 * times;
      if (run >= target) {
        while (run >= target) { passed = target; target = nextStep(target); }
        cheer(passed);
      }
    } else if (run && (calm += h) > 1.2) {
      if (run > best) { best = run; try { localStorage.setItem("fork.park.best", Math.round(best)); } catch {} }
      run = held = passed = 0;
      target = 100;
    }
    if ((shown += h) < 0.05) return;
    shown = 0;
    label.textContent = run ? "DRIFT  " + Math.round(angle * 57.3) + "\u00b0" : best ? "BEST" : "";
    figure.textContent = run ? Math.round(run) : best ? Math.round(best) : "";
    if (run && times > 1) figure.insertAdjacentHTML("beforeend", "<i>x" + times + "</i>");
    meter.style.display = run ? "block" : "none";
    meter.firstChild.style.transform = "scaleX(" + Math.min(1, (run - passed) / (target - passed)) + ")";
    board.style.opacity = run ? "1" : "0.6";
  }

  const last = [null, null];
  let nextMark = 0, nextPuff = 0, owed = 0;
  function step(car, h) {
    park.car = car;
    score(car, h);
    guide(car, h);
    const cb = Math.cos(car.body), sb = Math.sin(car.body);
    for (let side = 0; side < 2; side++) {
      const w = car.wheels[2 + side];
      const x = car.x + cb * w.b + sb * w.z, z = -(car.s + cb * w.z - sb * w.b);
      const k = off(x, -z) ? 0 : skidStrength(w, car);
      if (k < 0.05) { last[side] = null; continue; }
      const p = last[side];
      const gap = p ? Math.hypot(x - p.x, z - p.z) : Infinity;
      if (gap < 0.25) continue;
      if (gap < 2) {
        const n = 0.12 / gap, ox = -(z - p.z) * n, oz = (x - p.x) * n;
        markPos.set([p.x + ox, 0.012, p.z + oz, p.x - ox, 0.012, p.z - oz, x + ox, 0.012, z + oz, x - ox, 0.012, z - oz], nextMark * 12);
        markInk.fill(0.15 + 0.6 * k, nextMark * 4, nextMark * 4 + 4);
        nextMark = (nextMark + 1) % MARKS;
        markGeo.attributes.position.needsUpdate = markGeo.attributes.ink.needsUpdate = true;
      }
      last[side] = { x, z };
      owed += k * Math.min(4, 0.8 + car.speed * 0.14);
      for (; owed >= 1; owed--) {
        const i = nextPuff = (nextPuff + 1) % PUFFS;
        puffPos.set([x + (Math.random() - 0.5) * 0.5, 0.18, z + (Math.random() - 0.5) * 0.5], i * 3);
        const carried = 0.32 * car.speed, way = car.body + car.beta;
        vel.set([Math.sin(way) * carried + (Math.random() - 0.5) * 2, 0.35 + Math.random() * 0.8, -Math.cos(way) * carried + (Math.random() - 0.5) * 2], i * 3);
        age[i] = 0;
      }
    }
    for (let i = 0; i < PUFFS; i++) {
      if (age[i] >= 1) continue;
      age[i] = Math.min(1, age[i] + h / (2.2 + seed[i] * 1.4));
      for (let k = 0; k < 3; k++) {
        puffPos[i * 3 + k] += vel[i * 3 + k] * h;
        if (k !== 1) vel[i * 3 + k] *= 1 - 1.7 * h; // air drag
      }
    }
    puffGeo.attributes.position.needsUpdate = puffGeo.attributes.age.needsUpdate = true;
  }

  // Called once per drawn frame: keep the winter scene hidden, the sky around the eye,
  // and soft "sun" lamps beside the car so its night-lit paint reads in daylight.
  function frame(car, camera, keep, lamps) {
    for (const o of scene.children) if (o !== group && !keep.includes(o)) o.visible = false;
    // the chase-view snow spray and the water beads on the glass are switched on again by the car's own
    // pose(), so turn off their materials instead (this mode only; the car code is untouched)
    for (const o of scene.children) if (o !== group && o.isPoints) o.material.visible = false;
    for (const root of keep) root.traverse((o) => { if (o.material?.uniforms?.lo) o.material.visible = false; });
    if (!lines.children[0].textContent) guide(car, 1); // show the first turn before the car moves
    // the game writes "hit a tree" into its crash panel after this file has run; here it is a guard rail
    const crash = document.getElementById("crashTitle"), rail = northLocale.tr("Удар в ограждение");
    if (crash && crash.textContent !== rail) crash.textContent = rail;
    sky.position.copy(camera.position);
    const sb = Math.sin(car.body), cb = Math.cos(car.body);
    beam.head.value.set(car.x + sb * 1.9, 0.7, -(car.s - cb * 1.9));
    beam.aim.value.set(sb, -0.07, -cb).normalize();
    scene.background = null;
    for (let i = 0; i < lamps.length; i++) lamps[i].set(0, 4096, 4096 + 32 * i, -1);
    lamps[0].set(car.x + 4, 4, -car.s - 3, 0);
    lamps[1].set(car.x - 4, 4, -car.s + 4, 0);
  }

  // ---- the track itself: a small GLB reader (positions, normals, uvs, base-colour textures) ----
  async function load(data) {
    const buf = data;
    const view = new DataView(buf), jsonLength = view.getUint32(12, true);
    const gltf = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, jsonLength)));
    const bin = 28 + jsonLength;
    const read = (index) => {
      const a = gltf.accessors[index], bv = gltf.bufferViews[a.bufferView];
      const Type = { 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }[a.componentType];
      const n = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type], size = Type.BYTES_PER_ELEMENT;
      const start = bin + (bv.byteOffset || 0) + (a.byteOffset || 0), stride = bv.byteStride || n * size;
      if (stride === n * size) return new Type(buf.slice(start, start + a.count * stride));
      const out = new Type(a.count * n);
      for (let i = 0; i < a.count; i++) out.set(new Type(buf.slice(start + i * stride, start + i * stride + n * size)), i * n);
      return out;
    };
    const parts = new Map(), v = new T.Vector3();
    const visit = (index, parent) => {
      const node = gltf.nodes[index], local = new T.Matrix4();
      if (node.matrix) local.fromArray(node.matrix);
      else local.compose(new T.Vector3(...(node.translation || [0, 0, 0])), new T.Quaternion(...(node.rotation || [0, 0, 0, 1])), new T.Vector3(...(node.scale || [1, 1, 1])));
      const world = parent.clone().multiply(local), turn = new T.Matrix3().getNormalMatrix(world);
      for (const prim of node.mesh === undefined ? [] : gltf.meshes[node.mesh].primitives) {
        let part = parts.get(prim.material);
        if (!part) parts.set(prim.material, part = { pos: [], nor: [], uv: [], index: [] });
        const pos = read(prim.attributes.POSITION), nor = read(prim.attributes.NORMAL);
        const uv = prim.attributes.TEXCOORD_0 === undefined ? null : read(prim.attributes.TEXCOORD_0);
        const base = part.pos.length / 3;
        for (let i = 0; i < pos.length; i += 3) {
          v.fromArray(pos, i).applyMatrix4(world);
          part.pos.push(v.x, v.y, v.z);
          v.fromArray(nor, i).applyMatrix3(turn).normalize();
          part.nor.push(v.x, v.y, v.z);
          part.uv.push(uv ? uv[(i / 3) * 2] : 0, uv ? uv[(i / 3) * 2 + 1] : 0);
        }
        for (const i of read(prim.indices)) part.index.push(base + i);
      }
      for (const child of node.children || []) visit(child, world);
    };
    for (const root of gltf.scenes[gltf.scene || 0].nodes) visit(root, new T.Matrix4());

    const textures = new Map();
    async function texture(info) {
      if (!info) return null;
      const source = gltf.textures[info.index].source;
      if (!textures.has(source)) {
        const image = gltf.images[source], bv = gltf.bufferViews[image.bufferView];
        const bitmap = await createImageBitmap(new Blob([new Uint8Array(buf, bin + (bv.byteOffset || 0), bv.byteLength)], { type: image.mimeType }));
        const tex = new T.Texture(bitmap);
        tex.flipY = false;
        tex.wrapS = tex.wrapT = T.RepeatWrapping;
        tex.minFilter = T.LinearMipmapLinearFilter;
        tex.anisotropy = 8;
        tex.needsUpdate = true;
        textures.set(source, tex);
      }
      return textures.get(source);
    }
    for (const [key, url] of Object.entries(window.PARK_DETAIL || {})) {
      const bitmap = await createImageBitmap(await (await fetch(url)).blob());
      const tex = new T.Texture(bitmap);
      tex.wrapS = tex.wrapT = T.RepeatWrapping;
      tex.minFilter = T.LinearMipmapLinearFilter;
      tex.anisotropy = 8;
      tex.needsUpdate = true;
      beam[key].value = tex;
    }
    let cleared = false;
    for (const [id, part] of parts) {
      const m = gltf.materials[id], pbr = m.pbrMetallicRoughness || {};
      const map = await texture(pbr.baseColorTexture);
      const geo = new T.BufferGeometry();
      geo.setAttribute("position", new T.Float32BufferAttribute(part.pos, 3));
      geo.setAttribute("normal", new T.Float32BufferAttribute(part.nor, 3));
      geo.setAttribute("uv", new T.Float32BufferAttribute(part.uv, 2));
      geo.setIndex(part.index);
      geo.computeBoundingSphere();
      if (!cleared) { clearTrees(); cleared = true; } // drop the hidden winter forest's trunks
      const colour = (pbr.baseColorFactor || [1, 1, 1]).slice(0, 3).map((c) => Math.pow(c, 1 / 2.2));
      const skin = material(map, { cut: m.alphaMode === "MASK" ? m.alphaCutoff ?? 0.5 : 0, wet: m.name === "Asphalt" ? 0.12 : 0, grain: m.name === "Asphalt" ? 24 : m.name === "Ground" ? 9 : 0, tint: colour, under: m.name === "Ground", ground: m.name === "Ground" ? 1 : 0, retro: m.name === "Metal" ? 1 : 0 });
      for (const piece of squares(geo, part)) group.add(new T.Mesh(piece, skin));
      if (m.name === "Asphalt") { buildMask(part); buildEdges(part); }
      if (m.name === "Metal") buildWalls(part);
    }
  }

  // The same triangles, sorted into map squares, so the graphics chip skips the track behind the camera.
  // The squares share the vertex buffers; each only has its own triangle list and bounds.
  function squares(geo, { pos, index }) {
    const size = 110, cells = new Map();
    for (let i = 0; i < index.length; i += 3) {
      const a = index[i] * 3, b = index[i + 1] * 3, c = index[i + 2] * 3;
      const key = Math.floor((pos[a] + pos[b] + pos[c]) / 3 / size) + "," + Math.floor((pos[a + 2] + pos[b + 2] + pos[c + 2]) / 3 / size);
      if (!cells.has(key)) cells.set(key, []);
      cells.get(key).push(index[i], index[i + 1], index[i + 2]);
    }
    const point = new T.Vector3();
    return [...cells.values()].map((list) => {
      const piece = new T.BufferGeometry();
      for (const name of ["position", "normal", "uv"]) piece.setAttribute(name, geo.getAttribute(name));
      piece.setIndex(list);
      // set the bounds by hand: three.js would measure every vertex in the shared buffer
      const box = new T.Box3();
      for (const i of list) box.expandByPoint(point.fromArray(pos, i * 3));
      piece.boundingBox = box;
      piece.boundingSphere = box.getBoundingSphere(new T.Sphere());
      return piece;
    });
  }

  function buildMask({ pos, index }) {
    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    const g = canvas.getContext("2d", { willReadFrequently: true });
    g.fillStyle = g.strokeStyle = "#fff";
    for (let i = 0; i < index.length; i += 3) {
      g.beginPath();
      for (let k = 0; k < 3; k++) {
        const at = index[i + k] * 3;
        g[k ? "lineTo" : "moveTo"]((pos[at] - X0) / CELL, (pos[at + 2] - Z0) / CELL);
      }
      g.closePath();
      g.fill();
      g.stroke();
    }
    const pixels = g.getImageData(0, 0, W, H).data;
    mask = new Uint8Array(W * H);
    for (let i = 0; i < mask.length; i++) mask[i] = pixels[i * 4 + 3] > 127 ? 1 : 0;
  }

  // painted edge lines: an asphalt edge used by only one triangle is the border of the road
  function buildEdges({ pos, index }) {
    const key = (a) => Math.round(pos[a * 3] * 20) + "," + Math.round(pos[a * 3 + 2] * 20);
    const edges = new Map();
    for (let i = 0; i < index.length; i += 3) {
      for (let k = 0; k < 3; k++) {
        const a = index[i + k], b = index[i + ((k + 1) % 3)], id = [key(a), key(b)].sort().join("|");
        edges.set(id, edges.has(id) ? null : [a, b, index[i + ((k + 2) % 3)]]);
      }
    }
    const out = [];
    for (const edge of edges.values()) {
      if (!edge) continue;
      const [a, b, c] = edge.map((i) => ({ x: pos[i * 3], z: pos[i * 3 + 2] }));
      const length = Math.hypot(b.x - a.x, b.z - a.z);
      if (length < 0.01) continue;
      let nx = -(b.z - a.z) / length, nz = (b.x - a.x) / length; // unit normal, turned into the road
      if (nx * (c.x - a.x) + nz * (c.z - a.z) < 0) { nx = -nx; nz = -nz; }
      const at = (p, d) => [p.x + nx * d, 0.008, p.z + nz * d];
      out.push(...at(a, 0.12), ...at(b, 0.12), ...at(a, 0.27), ...at(a, 0.27), ...at(b, 0.12), ...at(b, 0.27));
    }
    buildFloods(out);
    const geo = new T.BufferGeometry();
    geo.setAttribute("position", new T.Float32BufferAttribute(out, 3));
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    group.add(new T.Mesh(geo, material(null, { tint: [0.78, 0.77, 0.72] })));
  }

  // floodlight poles 2.5 m outside the road, at least 34 m apart, nearest the start first
  function buildFloods(lines) {
    const spots = [];
    for (let i = 0; i < lines.length; i += 18) {
      const ax = lines[i], az = lines[i + 2], bx = lines[i + 6], bz = lines[i + 8]; // inner and outer corner of the line
      const length = Math.hypot(bx - ax, bz - az) || 1, inx = (bx - ax) / length, inz = (bz - az) / length;
      spots.push([ax - inx * 2.6, az - inz * 2.6]);
    }
    spots.sort((p, q) => Math.hypot(p[0] - spawn.x, p[1] + spawn.s) - Math.hypot(q[0] - spawn.x, q[1] + spawn.s));
    const chosen = [];
    const steel = material(null, { tint: [0.35, 0.37, 0.4] }), bulb = new T.MeshBasicMaterial({ color: 0xfff0cc });
    for (const [x, z] of spots) {
      if (chosen.length === 8) break;
      if (!off(x, -z) || chosen.some(([px, pz]) => Math.hypot(px - x, pz - z) < 34)) continue;
      beam.floods.value[chosen.length].set(x, 7, z);
      chosen.push([x, z]);
      const pole = new T.Mesh(new T.CylinderGeometry(0.09, 0.13, 7, 8), steel);
      pole.geometry.translate(x, 3.5, z);
      const head = new T.Mesh(new T.BoxGeometry(0.7, 0.28, 0.7), bulb);
      head.position.set(x, 7.1, z);
      group.add(pole, head);
      registerTree(x, -z, 0.2);
    }
    park.floods = chosen.length;
  }

  // guard rails and posts become solid: small circles every 0.35 m along their low edges
  function buildWalls({ pos, index }) {
    const seen = new Set();
    const solid = (x, z) => {
      const key = Math.round(x / 0.35) + "," + Math.round(z / 0.35);
      if (seen.has(key)) return;
      seen.add(key);
      registerTree(x, -z, 0.2);
    };
    for (let i = 0; i < index.length; i += 3) {
      for (let k = 0; k < 3; k++) {
        const a = index[i + k] * 3, b = index[i + ((k + 1) % 3)] * 3;
        if (Math.min(pos[a + 1], pos[b + 1]) > 1.1 || Math.max(pos[a + 1], pos[b + 1]) < 0.2) continue;
        const n = Math.min(40, Math.ceil(Math.hypot(pos[b] - pos[a], pos[b + 2] - pos[a + 2]) / 0.35)) || 1;
        for (let j = 0; j <= n; j++) solid(pos[a] + (pos[b] - pos[a]) * (j / n), pos[a + 2] + (pos[b + 2] - pos[a + 2]) * (j / n));
      }
    }
    park.walls = seen.size;
  }

  const title = document.getElementById("crashTitle");
  if (title) title.textContent = "Удар в ограждение";

  const park = { scene, spawn, off, step, frame, ready: false, error: null, walls: 0, route, turns, note };
  window.parkData().then(({ glb, detail }) => { window.PARK_DETAIL = detail; return load(glb); }).then(() => { park.ready = true; park.onready?.(); }).catch((e) => console.error("drift park", park.error = e));
  window.driftPark = park;
  return park;
};
