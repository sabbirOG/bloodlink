"use strict";
/* A blood donation camp on the UIU campus, from day to night. Visitors queue, register,
   donate, rest with a drink and go home; nobody follows a fixed loop.
   Units match the campus drawing (1690 x 1190, starting at -190, -170). y is where feet touch the ground. */
(() => {
  const box = document.querySelector(".camp-scene");
  if (!box) return;
  const canvas = box.querySelector("canvas"), c = canvas.getContext("2d"), pause = document.querySelector(".camp-scene-toggle");
  const layer = (n) => box.querySelector("." + n);
  const [dusk, night, nightCampus, lightsA, lightsB] = ["dusk", "night", "night-campus", "lights-a", "lights-b"].map(layer);
  const LEFT = -190, TOP = 540, WIDTH = 1690, HEIGHT = 480, TURN = 64;
  const INK = "#2b2a30", RED = "#c22338", STEEL = "#8c949e";
  const between = (a, b) => a + Math.random() * (b - a), pick = (list) => list[Math.floor(Math.random() * list.length)];
  const clamp = (n, a = 0, b = 1) => Math.min(b, Math.max(a, n));
  const ramp = (t, a, b) => { const x = clamp((t - a) / (b - a)); return x * x * (3 - 2 * x); };

  /* ---------- Drawing helpers ---------- */
  const fill = (color, path) => { c.fillStyle = color; c.beginPath(); path(); c.fill(); };
  const line = (color, width, path) => { c.strokeStyle = color; c.lineWidth = width; c.beginPath(); path(); c.stroke(); };
  const poly = (color, ...p) => fill(color, () => { p.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); });
  const oval = (color, x, y, rx, ry, turn = 0) => fill(color, () => c.ellipse(x, y, rx, ry, turn, 0, 7));
  const block = (color, x, y, w, h, r = 0) => fill(color, () => c.roundRect(x, y, w, h, r));
  const at = (x, y, s, draw, flip = 1, turn = 0) => { c.save(); c.translate(x, y); c.scale(s * flip, s); if (turn) c.rotate(turn); draw(); c.restore(); };
  const shadow = (x, y, rx, ry) => oval("rgba(28,32,40,.22)", x, y, rx, ry);
  /* A limb that narrows from one end to the other, with a soft shaded side. */
  function limb(color, points, from, to) {
    const n = points.length - 1, part = (tone, k, dx, dy) => {
      for (let i = 0; i < n; i++) {
        const [ax, ay] = points[i], [bx, by] = points[i + 1], ra = (from + ((to - from) * i) / n) * k, rb = (from + ((to - from) * (i + 1)) / n) * k, a = Math.atan2(by - ay, bx - ax);
        fill(tone, () => { c.arc(ax + dx, ay + dy, ra, a + Math.PI / 2, a - Math.PI / 2); c.arc(bx + dx, by + dy, rb, a - Math.PI / 2, a + Math.PI / 2); c.closePath(); });
      }
    };
    part(color, 1, 0, 0);
    part("rgba(20,16,30,.13)", 0.55, from * 0.3, to * 0.3);
  }

  /* ---------- People. Facing right, about 180 units tall, feet at 0,0. ---------- */
  const SKINS = ["#a86f4b", "#b97f58", "#8f5b3c", "#c48d66"], TOPS = ["#2f6f9f", "#d8a23a", "#5b7f5a", "#7a5a94", "#d7dde4", "#b5523f", "#36506e"], LEGS = ["#2c3a52", "#3b3f49", "#5a5147", "#22304a"];
  const look = (o = {}) => ({ skin: pick(SKINS), hair: pick(["#17130f", "#231a14"]), top: pick(TOPS), legs: pick(LEGS), style: pick(["short", "short", "long", "scarf"]), scarf: pick(["#8d3f57", "#3f6f73", "#c9a07a"]), ...o });

  function head(p, x, y, turn = 0, o = {}) {
    at(x, y, 1, () => {
      const scarf = p.style === "scarf";
      if (p.style === "long") fill(p.hair, () => { c.moveTo(-13, -8); c.quadraticCurveTo(-19, 14, -12, 26); c.lineTo(2, 24); c.lineTo(4, -10); c.closePath(); });
      if (scarf) fill(p.scarf, () => { c.moveTo(-14, -6); c.quadraticCurveTo(-17, 20, -13, 30); c.quadraticCurveTo(2, 36, 13, 26); c.quadraticCurveTo(10, 14, 10, 8); c.closePath(); });
      else limb(p.skin, [[-1, 6], [-2, 21]], 5.5, 6);
      fill(p.skin, () => { c.moveTo(-10, -8); c.bezierCurveTo(-9, -19, 10, -19, 11.5, -6); c.lineTo(12.4, -1); c.lineTo(14.2, 3.4); c.lineTo(11.8, 5); c.bezierCurveTo(12, 14, 5, 16.5, 0, 14.5); c.bezierCurveTo(-8, 11, -11, 3, -10, -8); });
      fill("rgba(60,20,10,.13)", () => { c.moveTo(-9, 2); c.bezierCurveTo(-6, 10, 2, 13, 11, 9); c.bezierCurveTo(9, 15, 3, 16, 0, 14.5); c.bezierCurveTo(-6, 12, -9, 7, -9, 2); });
      if (o.mask) { fill("#a9d3e6", () => { c.moveTo(-1, 2); c.lineTo(13.4, 0.5); c.quadraticCurveTo(15, 9, 10, 13.5); c.quadraticCurveTo(4, 16.5, 0, 12); c.closePath(); }); line("#eef7fb", 0.9, () => { c.moveTo(-1, 3); c.lineTo(-7, -2); }); }
      else { line("#7b3b33", 1.2, () => { c.moveTo(7, 8.6); c.quadraticCurveTo(9.5, 10.4, 11.6, o.smile ? 7.4 : 8.6); }); }
      if (o.shut) line(INK, 1.3, () => { c.moveTo(4.6, -2); c.quadraticCurveTo(6.5, -0.4, 8.6, -2); });
      else { oval("#fff", 6.7, -2.4, 2.3, 1.6); oval("#201612", 7.4, -2.3, 1.2, 1.5); }
      line(p.hair, 1.4, () => { c.moveTo(3.8, -6.4); c.quadraticCurveTo(7, -8.2, 10, -6.2); });
      if (scarf) fill(p.scarf, () => { c.moveTo(9, -13); c.bezierCurveTo(2, -26, -19, -20, -15, 4); c.quadraticCurveTo(-12, 18, 1, 19); c.quadraticCurveTo(-7, 8, -4, -4); c.quadraticCurveTo(0, -11, 9, -13); });
      else {
        fill(p.hair, () => { c.moveTo(11, -9); c.bezierCurveTo(11, -23, -14, -25, -13.5, -4); c.quadraticCurveTo(-13, 4, -8.5, 7); c.quadraticCurveTo(-8, -1, -4.5, -3); c.quadraticCurveTo(-3, -9, 11, -9); });
        oval(p.skin, -4.6, 0.5, 2.4, 3.4);
      }
      if (o.cap) { poly("#fbfcfd", [-13, -14], [10, -15], [12, -25], [-11, -26]); poly("#dfe5ea", [-13, -14], [10, -15], [10.4, -17.5], [-12.7, -17]); block(RED, -2, -23.6, 2.6, 6.8); block(RED, -4.1, -21.5, 6.8, 2.6); }
    }, 1, turn);
  }
  function torso(p, lean = 0) {
    fill(p.top, () => { c.moveTo(-15, -146); c.quadraticCurveTo(0, -154, 13, -146); c.bezierCurveTo(19, -130, 14, -108, 14, -84); c.lineTo(-14, -84); c.bezierCurveTo(-15, -108, -20, -128, -15, -146); });
    fill("rgba(20,16,30,.12)", () => { c.moveTo(-15, -146); c.bezierCurveTo(-20, -128, -15, -108, -14, -84); c.lineTo(-5, -84); c.bezierCurveTo(-6, -110, -9, -130, -8, -149); c.closePath(); });
  }
  const shoe = (x, y) => { fill("#26262c", () => { c.moveTo(x - 6, y - 6); c.lineTo(x + 3, y - 7); c.quadraticCurveTo(x + 13, y - 3, x + 13, y); c.lineTo(x - 6, y); c.closePath(); }); block("#e9e9ec", x - 6, y - 1.6, 19, 2); };
  function arm(p, hand, elbow, glove, bare) {
    const s = [-1, -140];
    if (bare) { limb(p.skin, [s, elbow, hand], 6, 3.8); limb(p.top, [s, [s[0] + (elbow[0] - s[0]) * 0.6, s[1] + (elbow[1] - s[1]) * 0.6]], 8.2, 7.4); }
    else { limb(p.top, [s, elbow, [elbow[0] + (hand[0] - elbow[0]) * 0.86, elbow[1] + (hand[1] - elbow[1]) * 0.86]], 7.8, 5); }
    oval(glove || p.skin, hand[0], hand[1], 4.8, 4.4);
  }
  /* Standing or walking. stride is the step angle; pace 0 stands still. */
  function person(p, o = {}) {
    const { stride = 0, pace = 0, breathe = 0 } = o, a = Math.sin(stride) * pace, lift = Math.abs(Math.cos(stride)) * 2.5 * pace;
    shadow(0, 0, 27, 6);
    const leg = (swing, tone) => {
      const foot = [swing * 27, -Math.max(0, -Math.cos(stride) * Math.sign(swing || 1)) * 7 * pace], knee = [swing * 14 + 5 * pace, -44];
      limb(tone, [[0, -88 - lift], knee, [foot[0] - 1, foot[1] - 7]], 10, 6);
      shoe(foot[0], foot[1]);
    };
    leg(-a, p.legsBack || p.legs);
    c.translate(0, -lift);
    if (!o.farHand) arm({ ...p, top: p.top }, [-a * -26 + 3, -84], [-a * -12 - 3, -112], o.glove, !o.long);
    c.translate(0, lift);
    leg(a, p.legs);
    c.translate(0, -lift - breathe);
    if (o.coat) { fill(p.top, () => { c.moveTo(-15, -100); c.lineTo(14, -100); c.quadraticCurveTo(18, -76, 17, -50); c.lineTo(-17, -50); c.quadraticCurveTo(-17, -76, -15, -100); }); fill("rgba(20,16,30,.1)", () => { c.moveTo(-15, -100); c.lineTo(-6, -100); c.lineTo(-6, -50); c.lineTo(-17, -50); c.closePath(); }); }
    torso(p);
    if (o.badge) { block("#fff", 3, -134, 9, 6, 1); block(RED, 3, -134, 9, 2); }
    head(p, 1, -165, o.nod || 0, o);
    if (o.farHand) arm(p, o.farHand, o.farElbow, o.glove, !o.long);
    if (o.hold) o.hold();
    arm(p, o.hand || [a * -26 + 6, -83], o.elbow || [a * -12 - 1, -111], o.glove, !o.long);
  }

  /* ---------- Furniture ---------- */
  function couch() {
    shadow(-20, 2, 120, 9);
    line(STEEL, 4, () => { c.moveTo(-62, -58); c.lineTo(-40, -3); c.moveTo(-30, -58); c.lineTo(-66, -3); c.moveTo(56, -56); c.lineTo(74, -3); c.moveTo(84, -56); c.lineTo(52, -3); c.moveTo(-60, -20); c.lineTo(70, -20); });
    limb("#c9d4dc", [[-124, -146], [-62, -66]], 9, 9);
    limb("#e8eef2", [[-126, -149], [-61, -70]], 7, 7);
    limb("#c9d4dc", [[-60, -64], [92, -62]], 9, 9);
    limb("#e8eef2", [[-60, -68], [92, -66]], 6.5, 6.5);
    limb("#fff", [[-128, -160], [-112, -139]], 8, 8);
  }
  function lying(p, o) {
    const b = o.breathe;
    limb(p.legsBack || p.legs, [[-46, -82], [4, -95], [55, -80]], 11.5, 6.5);
    limb(p.legs, [[-48, -82], [0, -88], [56, -76]], 12, 6.8);
    at(66, -80, 1, () => shoe(0, 6), 1, -1.25);
    at(0, 0, 1, () => {
      fill(p.top, () => { c.moveTo(-42, -70); c.lineTo(-99, -120); c.quadraticCurveTo(-104, -131, -94, -137); c.bezierCurveTo(-76, -142 - b, -44, -108 - b, -33, -88); c.quadraticCurveTo(-31, -74, -42, -70); });
      fill("rgba(20,16,30,.13)", () => { c.moveTo(-42, -70); c.lineTo(-99, -120); c.quadraticCurveTo(-90, -118, -44, -80); c.closePath(); });
    });
    head(p, -107, -151, -0.62 + o.nod, { smile: true, shut: o.shut });
    // Arm on its rest, sleeve rolled up.
    block("#aeb9c2", -66, -84, 72, 7, 3); line(STEEL, 4, () => { c.moveTo(-28, -78); c.lineTo(-28, -62); });
    limb(p.skin, [[-86, -122], [-52, -92], [-8, -93]], 6.8, 4);
    limb(p.top, [[-86, -122], [-66, -104]], 8.8, 8);
    oval(p.skin, -3, -94, 5.6, 5); oval(RED, 1.5, -95, 5.5, 5.5 - o.squeeze * 1.7); line(p.skin, 3, () => { c.moveTo(-4, -98); c.lineTo(3.5, -99.5); });
  }
  /* Blood runs from the arm to a bag that rocks on its mixer. */
  function mixer(level, t) {
    shadow(38, 16, 36, 6);
    line(STEEL, 3.5, () => { c.moveTo(14, -36); c.lineTo(14, 12); c.moveTo(62, -36); c.lineTo(62, 12); c.moveTo(14, -8); c.lineTo(62, -8); });
    block("#dfe6eb", 6, -44, 64, 10, 3); block("#f7fafb", 12, -58, 52, 15, 4); block("#24404c", 17, -54, 17, 7, 1.5);
    c.fillStyle = "#8ff0c0"; c.font = "700 6px monospace"; c.textAlign = "left"; c.fillText(String(Math.round(level * 450)), 18.5, -48.4);
    at(39, -61, 1, () => {
      block("#cfd8de", -28, -2, 56, 4, 2); block("#f3e4e4", -20, -12, 40, 10, 4);
      c.save(); c.beginPath(); c.roundRect(-20, -12, 40, 10, 4); c.clip(); block("#a3152b", -20, -2 - 10 * level, 40, 10); c.restore();
      block("#fff", -7, -10, 14, 5.5, 1); block(RED, -1, -9.5, 2, 4.5); block(RED, -3.2, -8.2, 6.4, 2);
    }, 1, Math.sin(t * 2.2) * 0.1);
  }
  const tube = (t, on) => {
    const path = () => { c.moveTo(-47, -96); c.bezierCurveTo(-34, -60, -30, -26, -8, -30); c.bezierCurveTo(8, -34, 4, -66, 20, -68); };
    line("#f6e9ea", 3.4, path); if (on) { line("#a3152b", 2.2, path); c.setLineDash([5, 16]); c.lineDashOffset = -t * 26; line("#e2566a", 1.3, path); c.setLineDash([]); }
    block("#fff", -53, -101, 10, 7, 1.5);
  };
  const NURSE = look({ skin: "#b97f58", style: "long", top: "#f6f9fb", legs: "#e6ecf0", hair: "#1b1410" }), GLOVE = "#7fb6d6";
  function station(s, t) {
    const busy = s.donor && s.lying, look2 = Math.sin(t * 0.55 + s.phase), work = Math.sin(t * 1.7 + s.phase) * 1.5;
    // Nurse stands behind the couch and reaches over to the arm.
    at(s.nurseX, -12, 1, () => {
      const reach = busy ? 1 : 0;
      person(s.nurse, { coat: true, long: true, mask: true, cap: true, badge: true, glove: GLOVE, breathe: Math.sin(t * 1.5) * 0.6, nod: (busy ? 0.26 : 0.05) + look2 * 0.05, farHand: reach ? [28, -112] : [14, -100], farElbow: [16, -118], hand: reach ? [12, -112] : [18, -98], elbow: [6, -116],
        hold: reach ? null : () => { block("#a56a3a", 10, -116, 20, 26, 2); block("#fff", 12, -113, 16, 21); } });
    }, -1);
    couch();
    if (busy) {
      lying(s.donor, { breathe: Math.sin(t * 1.3 + s.phase) * 1.3, nod: look2 * 0.03, squeeze: clamp(Math.sin(t * 2.1 + s.phase)), shut: Math.sin(t * 0.9 + s.phase) > 0.965 });
      tube(t, true);
      // Gloved hands steady the needle.
      const nx = s.nurseX;
      limb("#f6f9fb", [[nx - 4, -150], [nx - 14, -124], [-39, -104 + work * 0.4]], 7.5, 5);
      oval(GLOVE, -42, -101 + work * 0.4, 5.4, 4.6); line(GLOVE, 3, () => { c.moveTo(-43, -100); c.lineTo(-49, -97.5 + work * 0.3); });
    }
    mixer(busy ? s.level : 0, busy ? t : 0);
  }
  function table(w, cloth, items) {
    shadow(w / 2, 1, w / 2 + 8, 7);
    block(cloth, 0, -66, w, 62, 2); block("rgba(20,16,30,.1)", 0, -66, w, 7); for (let x = 14; x < w; x += 22) line("rgba(20,16,30,.09)", 3, () => { c.moveTo(x, -58); c.lineTo(x + 2, -6); });
    block("#fbfbf9", -5, -72, w + 10, 8, 2); items();
  }

  /* ---------- Tent ---------- */
  const T = { l: 318, r: 1004, eave: 716, back: 902, front: 992 };
  function tentBack() {
    poly("#d9cfc0", [T.l - 34, T.front + 14], [T.r + 34, T.front + 14], [T.r - 22, T.back], [T.l + 22, T.back]);
    poly("rgba(255,255,255,.25)", [T.l + 180, T.front + 14], [T.r - 180, T.front + 14], [T.r - 210, T.back], [T.l + 210, T.back]);
    const g = c.createLinearGradient(0, T.eave, 0, T.back); g.addColorStop(0, "#c9bfb2"); g.addColorStop(1, "#efe8dd");
    c.fillStyle = g; c.fillRect(T.l + 20, T.eave, T.r - T.l - 40, T.back - T.eave);
    for (let x = T.l + 62; x < T.r - 30; x += 46) line("rgba(90,70,60,.13)", 3, () => { c.moveTo(x, T.eave); c.lineTo(x, T.back); });
    // Poster and information board on the back wall.
    block("#fff", 528, 770, 62, 84, 2); block(RED, 528, 770, 62, 20, 2); c.fillStyle = "#fff"; c.font = "800 11px Arial"; c.textAlign = "center"; c.fillText("GIVE BLOOD", 559, 784, 52);
    fill(RED, () => { c.moveTo(559, 798); c.bezierCurveTo(546, 818, 544, 838, 559, 839); c.bezierCurveTo(574, 838, 572, 818, 559, 798); });
    block("#fff", 868, 776, 78, 58, 2); for (let i = 0; i < 4; i++) block(i ? "#c8cfd6" : RED, 876, 784 + i * 12, i ? 60 - i * 8 : 44, 5, 2);
    for (const x of [T.l + 24, T.r - 24]) block("#aeb4bb", x - 3, T.eave - 6, 6, T.back - T.eave + 8);
  }
  function tentFront(t, dark) {
    const { l, r, eave, front } = T, mid = (l + r) / 2, top = 596;
    for (const x of [l, r]) { shadow(x, front + 2, 12, 4); block("#c3c9cf", x - 4, eave - 4, 8, front - eave + 6); block("#eef1f3", x - 4, eave - 4, 3, front - eave + 6); }
    poly("#a81c30", [l - 26, eave], [r + 26, eave], [r - 110, top + 6], [l + 110, top + 6]);
    const n = 9; for (let i = 0; i < n; i++) { const a = l - 26 + ((r - l + 52) * i) / n, b = l - 26 + ((r - l + 52) * (i + 1)) / n, p = l + 110 + ((r - l - 220) * i) / n, q = l + 110 + ((r - l - 220) * (i + 1)) / n; poly(i % 2 ? "#f7f2ec" : "#c4273b", [a, eave], [b, eave], [q, top + 6], [p, top + 6]); }
    const g = c.createLinearGradient(0, top, 0, eave); g.addColorStop(0, "rgba(255,255,255,.22)"); g.addColorStop(1, "rgba(60,10,20,.2)"); poly(g, [l - 26, eave], [r + 26, eave], [r - 110, top + 6], [l + 110, top + 6]);
    limb("#8f1527", [[l + 110, top + 6], [r - 110, top + 6]], 5, 5);
    // Name board.
    block("rgba(40,10,16,.25)", mid - 214, 634, 432, 58, 6); block("#fffdfa", mid - 216, 630, 432, 58, 6);
    c.fillStyle = "#a81c30"; c.font = "800 32px Manrope, Arial, sans-serif"; c.textAlign = "center"; c.fillText("BLOOD DONATION CAMP", mid + 22, 670, 356);
    oval(RED, mid - 186, 659, 20, 20); block("#fff", mid - 189.5, 647, 7, 24); block("#fff", mid - 198, 655.5, 24, 7);
    // Valance moves a little in the breeze.
    const w = (r - l + 52) / 22; for (let i = 0; i < 22; i++) { const x = l - 26 + i * w, h = 21 + Math.sin(t * 1.6 + i * 0.7) * 2; fill(i % 2 ? "#f7f2ec" : "#b92138", () => { c.moveTo(x, eave - 2); c.lineTo(x + w, eave - 2); c.lineTo(x + w, eave + h - 9); c.quadraticCurveTo(x + w / 2, eave + h + 5, x, eave + h - 9); c.closePath(); }); }
    // Lamps on a string.
    for (let i = 0; i < 6; i++) { const x = l + 70 + i * ((r - l - 140) / 5), y = eave + 34; line("#4a4a50", 1.5, () => { c.moveTo(x, eave + 12); c.lineTo(x, y); }); oval(dark > 0.05 ? "#fff3c9" : "#f4f1e6", x, y + 5, 5, 6.5); }
  }
  function van() {
    shadow(130, 2, 150, 10);
    fill("#fbfcfd", () => { c.moveTo(0, -16); c.lineTo(0, -112); c.quadraticCurveTo(2, -124, 16, -124); c.lineTo(186, -124); c.quadraticCurveTo(204, -122, 216, -100); c.lineTo(230, -72); c.quadraticCurveTo(262, -66, 264, -48); c.lineTo(264, -16); c.closePath(); });
    block(RED, 0, -58, 264, 11); block("rgba(20,30,50,.08)", 0, -30, 264, 14);
    poly("#7fa3bb", [170, -110], [188, -110], [212, -76], [170, -76]); poly("#a8c5d6", [170, -110], [180, -110], [196, -76], [170, -76]); block("#8fb0c4", 118, -108, 40, 30, 3);
    line("rgba(20,30,50,.18)", 1.6, () => { c.moveTo(164, -118); c.lineTo(164, -18); c.moveTo(108, -118); c.lineTo(108, -18); });
    block(RED, 44, -106, 12, 38); block(RED, 31, -93, 38, 12); block("#d9433f", 90, -134, 34, 10, 4); block("#fff1b8", 252, -52, 11, 12, 3);
    for (const x of [54, 206]) { oval("#23252b", x, -14, 21, 21); oval("#aeb5bd", x, -14, 11, 11); oval("#5c636c", x, -14, 4, 4); }
  }

  /* ---------- Visitors ---------- */
  const QUEUE = [[52, 962], [-2, 968], [-58, 960], [-114, 968]], EXIT = [1560, 975], DESK = [96, 958];
  const small = { x: 440, y: 918, s: 0.8, phase: 2, nurseX: 14, nurse: look({ style: "scarf", scarf: "#f2f6f8", top: "#f6f9fb", legs: "#e6ecf0", skin: "#a86f4b" }), donor: null, lying: false, level: 0 };
  const main = { x: 756, y: 990, s: 1.18, phase: 0, nurseX: 12, nurse: NURSE, donor: look({ skin: "#a86f4b", style: "short", top: "#c9384c", legs: "#2c3a52" }), lying: true, level: 0.35 };
  const SEATS = [[1086, 962], [1140, 962]], people = [], seats = [null, null];
  let time = 14, arrive = 3;
  const newcomer = (x = -260) => people.push({ ...look(), x, y: between(955, 975), pace: 0, stride: between(0, 6), speed: between(56, 68), state: "queue", wait: 0, path: [], face: 1 });
  const walk = (p, ...path) => { p.path = path; };
  const desk = (p) => p.state === "desk", inLine = () => people.filter((p) => p.state === "queue").sort((a, b) => a.id - b.id);
  function act(p, dt) {
    if (p.path.length) {
      const [tx, ty] = p.path[0], dx = tx - p.x, dy = ty - p.y, d = Math.hypot(dx, dy * 1.6), go = p.speed * dt;
      if (Math.abs(dx) > 2) p.face = Math.sign(dx);
      if (d <= go) { p.x = tx; p.y = ty; p.path.shift(); } else { p.x += (dx / d) * go; p.y += (dy / d) * go; }
      p.pace += ((p.path.length ? 1 : 0) - p.pace) * Math.min(1, dt * 7); p.stride += dt * 6.6;
      return;
    }
    p.pace += -p.pace * Math.min(1, dt * 8);
    p.wait -= dt;
    if (p.state === "desk") { p.face = 1; if (p.wait <= 0 && !small.donor) { small.donor = p; p.state = "to bed"; walk(p, [196, 996], [330, 960], [388, 930]); } }
    else if (p.state === "to bed") { p.state = "giving"; p.wait = between(17, 22); p.full = p.wait; small.lying = true; small.level = 0; }
    else if (p.state === "giving") { small.level = clamp(1 - p.wait / p.full); if (p.wait <= 0) { small.lying = false; small.donor = null; p.x = 500; p.y = 926; const seat = seats.findIndex((s) => !s); if (seat < 0) { p.state = "leaving"; walk(p, [960, 908], [1060, 990], EXIT); } else { seats[seat] = p; p.seat = seat; p.state = "to seat"; walk(p, [620, 906], [968, 908], [SEATS[seat][0], SEATS[seat][1]]); } } }
    else if (p.state === "to seat") { p.state = "resting"; p.wait = between(11, 18); p.face = 1; }
    else if (p.state === "resting") { if (p.wait <= 0) { seats[p.seat] = null; p.state = "leaving"; walk(p, [p.x + 30, 992], EXIT); } }
    else if (p.state === "leaving") p.gone = true;
  }
  let ids = 0;
  function step(dt) {
    time += dt; arrive -= dt;
    main.level = (time % 46) / 46;
    if (arrive <= 0 && people.filter((p) => p.state === "queue").length < 4) { newcomer(); people[people.length - 1].id = ids++; arrive = between(9, 17); }
    inLine().forEach((p, i) => {
      if (i === 0 && !people.some(desk) && Math.abs(p.x - QUEUE[0][0]) < 3) { p.state = "desk"; p.wait = between(4, 7); walk(p, DESK); return; }
      const [x, y] = QUEUE[Math.min(i, 3)];
      if (!p.path.length && Math.abs(p.x - x) > 3) walk(p, [x, y]); else if (p.path.length) p.path[p.path.length - 1] = [x, y];
    });
    for (const p of people) act(p, dt);
    for (let i = people.length; i--; ) if (people[i].gone) people.splice(i, 1);
  }
  const depth = (y) => 0.8 + (y - 918) * 0.0032;
  const sitting = (p, t) => {
    shadow(0, 0, 26, 6); block("#e9eef1", -20, -52, 34, 6, 2); block("#e9eef1", -22, -96, 6, 48, 2); line(STEEL, 3, () => { c.moveTo(-17, -46); c.lineTo(-19, 0); c.moveTo(11, -46); c.lineTo(13, 0); });
    limb(p.legs, [[-6, -56], [26, -54], [27, -8]], 11, 6.5); shoe(27, 0);
    c.save(); c.translate(-6, 34); torso(p); const sip = Math.max(0, Math.sin(t * 0.8 + p.stride)); head(p, 1, -165, -0.05 - sip * 0.08, { smile: true });
    const hand = [18 - sip * 3, -112 - sip * 40]; block("#f0a02c", hand[0] - 1, hand[1] - 13, 9, 14, 1.5); line("#fff", 1.6, () => { c.moveTo(hand[0] + 5, hand[1] - 13); c.lineTo(hand[0] + 8, hand[1] - 20); }); arm(p, hand, [8, -112], null, true); c.restore();
  };

  /* ---------- One picture ---------- */
  const helper = look({ style: "scarf", scarf: "#3f6f73", top: "#c4273b", skin: "#c48d66" }), host = look({ style: "short", top: "#c4273b", skin: "#8f5b3c", legs: "#3b3f49" });
  function draw() {
    const k = canvas.width / WIDTH, t = time, p = (t % TURN) / TURN;
    const dark = ramp(p, 0.42, 0.54) * (1 - ramp(p, 0.86, 0.96)), glow = ramp(p, 0.3, 0.42) * (1 - ramp(p, 0.47, 0.56)) + ramp(p, 0.83, 0.89) * (1 - ramp(p, 0.91, 0.99));
    night.style.opacity = nightCampus.style.opacity = dark; dusk.style.opacity = clamp(glow); lightsA.style.opacity = ramp(p, 0.42, 0.48) * (1 - ramp(p, 0.86, 0.92)); lightsB.style.opacity = ramp(p, 0.5, 0.56) * (1 - ramp(p, 0.7, 0.78));
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, canvas.width, canvas.height); c.setTransform(k, 0, 0, k, -LEFT * k, -TOP * k); c.lineCap = "round"; c.lineJoin = "round";
    // Lawn and paved walk, over the football pitch.
    let g = c.createLinearGradient(0, 812, 0, 1020); g.addColorStop(0, "#6f9f5a"); g.addColorStop(1, "#88b368"); c.fillStyle = g; c.fillRect(LEFT, 812, WIDTH, 210);
    for (let i = 0; i < 46; i++) { const x = LEFT + ((i * 397) % WIDTH), y = 826 + ((i * 61) % 60); line("rgba(50,90,45,.35)", 1.6, () => { c.moveTo(x, y); c.lineTo(x + 3, y - 7); c.moveTo(x + 4, y); c.lineTo(x + 8, y - 6); }); }
    g = c.createLinearGradient(0, 900, 0, 1020); g.addColorStop(0, "#cfc6b8"); g.addColorStop(1, "#e2dacd"); c.fillStyle = g; c.fillRect(LEFT, 900, WIDTH, 120); line("rgba(110,95,80,.28)", 2, () => { for (const y of [932, 972]) { c.moveTo(LEFT, y); c.lineTo(1500, y); } for (let x = -400; x < 2000; x += 92) { c.moveTo(655 + (x - 655) * 0.9, 900); c.lineTo(x, 1020); } });
    at(1196, 894, 1.05, van);
    tentBack();
    const things = [
      [small.y, () => at(small.x, small.y, small.s, () => station(small, t))],
      [main.y, () => at(main.x, main.y, main.s, () => station(main, t + 5))],
      [940, () => at(176, 940, 0.9, () => person(host, { breathe: Math.sin(t) * 0.5, nod: 0.12 + Math.sin(t * 0.7) * 0.06, hand: [20 + Math.sin(t * 5) * 1.5, -100], elbow: [4, -112], badge: true }), -1)],
      [952, () => at(112, 952, 1, () => table(104, "#b92138", () => { block("#fff", 16, -76, 30, 4); block("#f3f3f0", 54, -86, 20, 14, 2); block("#2f6f9f", 82, -84, 12, 12, 2); c.fillStyle = "#fff"; c.font = "700 12px Arial"; c.textAlign = "center"; c.fillText("REGISTER HERE", 52, -32, 92); }))],
      [934, () => at(1236, 934, 0.88, () => person(helper, { breathe: Math.sin(t + 2) * 0.5, nod: 0.1, hand: [22, -96 + Math.sin(t * 1.3) * 3], elbow: [6, -114], badge: true }), -1)],
      [946, () => at(1180, 946, 1, () => table(118, "#f4eee4", () => { for (let i = 0; i < 6; i++) { block(i % 2 ? "#f0a02c" : "#e2563f", 12 + i * 13, -88, 9, 16, 1.5); } block("#c98f52", 92, -80, 20, 8, 4); c.fillStyle = RED; c.font = "700 12px Arial"; c.textAlign = "center"; c.fillText("JUICE & SNACKS", 59, -32, 102); }))],
    ];
    for (const v of people) {
      if (v.state === "giving") continue;
      if (v.state === "resting") things.push([v.y, () => at(v.x, v.y, 0.94, () => sitting(v, t))]);
      else things.push([v.y, () => at(v.x, v.y, depth(v.y), () => person(v, { stride: v.stride, pace: v.pace, breathe: Math.sin(t * 1.4 + v.stride) * 0.5 * (1 - v.pace), ...(v.state === "desk" && !v.path.length ? { hand: [20, -92 + Math.sin(t * 6)], elbow: [4, -112], nod: 0.18 } : {}) }), v.face)]);
    }
    seats.forEach((s, i) => { if (!s || s.state !== "resting") things.push([SEATS[i][1] - 1, () => at(SEATS[i][0], SEATS[i][1], 0.94, () => { shadow(0, 0, 24, 6); block("#e9eef1", -20, -52, 34, 6, 2); block("#e9eef1", -22, -96, 6, 48, 2); line(STEEL, 3, () => { c.moveTo(-17, -46); c.lineTo(-19, 0); c.moveTo(11, -46); c.lineTo(13, 0); }); })]); });
    things.sort((a, b) => a[0] - b[0]).forEach(([, show]) => show());
    tentFront(t, dark);
    if (dark > 0.01) {
      c.globalCompositeOperation = "source-atop"; c.fillStyle = "rgba(12,20,48," + 0.56 * dark + ")"; c.fillRect(LEFT, TOP, WIDTH, HEIGHT);
      c.globalCompositeOperation = "soft-light";
      const light = (x, y, r, a) => { const w = c.createRadialGradient(x, y, 4, x, y, r); w.addColorStop(0, "rgba(255,226,160," + a * dark + ")"); w.addColorStop(1, "rgba(255,226,160,0)"); c.fillStyle = w; c.fillRect(x - r, y - r, 2 * r, 2 * r); };
      for (let i = 0; i < 6; i++) light(388 + i * 109, 790, 190, 0.95);
      c.globalCompositeOperation = "lighter"; for (let i = 0; i < 6; i++) light(388 + i * 109.2, 755, 120, 0.2); light(1462, 850, 90, 0.3);
      c.globalCompositeOperation = "source-over";
    }
  }

  /* ---------- Run only while visible ---------- */
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let frame = 0, last = 0, visible = false, paused = false;
  const tick = (now) => { step(Math.min((now - last) / 1000, 0.05)); last = now; draw(); frame = requestAnimationFrame(tick); };
  function sync() {
    cancelAnimationFrame(frame);
    pause.hidden = reduced.matches; pause.textContent = paused ? "Play animation" : "Pause animation";
    if (visible && !paused && !reduced.matches) { last = performance.now(); frame = requestAnimationFrame(tick); } else draw();
  }
  // Start with the camp already busy.
  for (const x of [-60, -2, 52]) { newcomer(x); people[people.length - 1].id = 2 - ids++; }
  for (let i = 0; i < 700; i++) step(0.05);
  time = 6;
  new ResizeObserver(() => { const sharp = Math.min(devicePixelRatio || 1, 2); canvas.width = Math.min(3000, Math.round(canvas.clientWidth * sharp)); canvas.height = Math.round((canvas.width * HEIGHT) / WIDTH); draw(); }).observe(canvas);
  new IntersectionObserver((e) => { visible = e[e.length - 1].isIntersecting; sync(); }).observe(box);
  reduced.addEventListener("change", sync);
  pause.addEventListener("click", () => { paused = !paused; sync(); });
  sync();
})();
