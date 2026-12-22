// "Fun: Black Hole Accretion Disks" on the about page: a Novikov–Thorne thin disk around a Kerr
// black hole, as a distant observer sees it, from pre-rendered ipole maps.
//
// For every (spin a*, inclination i) of the grid, ipole (Mościbrodzka & Gammie 2018) traced each
// pixel's photon back to the disk once (tools/make_disk_maps.py, model thin_disk_web, mode 4) and
// stored, per pixel: the emission radius r, the redshift g = ν_obs/ν_emit (Doppler + gravitational,
// light bending included) and μ = |cos| of the emission angle in the fluid frame. The browser then
// evaluates ipole's own emission formula on those maps (thin_disk: fbbpolemis, mode 0):
//     I_ν = g³ f⁻⁴ B_ν(ν/g, f T(r)) [× Chandrasekhar limb darkening I(μ)],
// with the Novikov–Thorne (Page–Thorne) temperature T(r) of the ipole model, and zero emission
// outside r_ISCO < r < r_out, as in ipole. So mass, accretion rate, photon energy, colour correction
// and limb darkening are free; spin and inclination are the ipole grid values.
// Since I_ν/ν³ is invariant, I_ν = f⁻⁴ 2hν³/c² / (exp(hν/kT_obs) − 1) with T_obs = g f T(r): each
// pixel is a blackbody at its observed colour temperature, which is what the spectrum sums.
//
// Overlays ("show ... radius"): the shadow edge is the critical curve (Bardeen 1973). The prograde
// photon orbit, the ISCO and the outer horizon are equatorial circles; they are drawn where the observer
// sees them: the direct image of each circle and, below the hole at high inclination, the secondary
// one (rays that pass outside the disk first), ray traced here (see crossings).
//
// All text on the canvases is LaTeX, laid over them by tex-labels.js.
(function () {
  const root = document.getElementById("disk-widget");
  if (!root) return;
  const $ = (id) => document.getElementById(id);
  const DATA = "/assets/data/disk/";
  const TT = window.TexText;

  // ipole's constants (src/constants.h), cgs
  const CL = 2.99792458e10, HPL = 6.6260693e-27, KBOL = 1.3806505e-16, SIG = 5.6704e-5;
  const GNEWT = 6.6742e-8, MP = 1.67262171e-24, MSUN = 1.989e33, SIGMA_T = 0.665245873e-24;
  const KEV = 1.602176634e-9; // erg
  const YEAR = 3.15576e7; // s

  // Opening view (index.json's "default" only sets the order in which the maps were rendered).
  const VIEW = { a: 0.7, i: 85 };

  // Colour maps (matplotlib afmhot, RdBu, cividis; 64 steps): sequential for I, diverging around
  // g = 1 for the redshift, sequential for r.
  const LUTS = {
    hot: "0000000800001000001800002000002800003000003800004000004800005000005800006000006800007000007800008202008a0a009212009a1a00a22200aa2a00b23200ba3a00c24200ca4a00d25200da5a00e26200ea6a00f27200fa7a00ff8405ff8c0dff9415ff9c1dffa425ffac2dffb435ffbc3dffc445ffcc4dffd455ffdc5dffe465ffec6dfff475fffc7dffff87ffff8fffff97ffff9fffffa7ffffafffffb7ffffbfffffc7ffffcfffffd7ffffdfffffe7ffffeffffff7ffffff",
    rdbu: "67001f7304217f08238a0b25960f27a21328ae172ab61f2ebb2a34c13639c6413ecc4c44d25849d7634fdc6e57e17860e6866aeb9172f09c7bf4a683f6af8ef7b799f8bfa4fac8affbd0b9fdd9c4fcdecdfbe3d4fae7dcf9ebe3f9f0ebf8f4f2f3f5f6edf2f5e7f0f4e1edf3dbeaf2d5e7f1cfe4efc5dfecbbdaeab1d5e7a7d0e49dcbe193c6de87beda7bb6d66eaed25fa5cd529dc84695c43f8ec03a87bd3480b92f79b52a71b2246aae1f63a81b5a9c1752901249840e417909386d053061",
    cividis: "00224e00255400285b002b62002e6a0030700533711235701a386f213b6e273e6e2d416d32436d36466c3b496c3f4c6c444f6c48526c4c556c50576c545a6d575d6d5b606e5e636f62656f656870696b716c6e727071737374757777767a7a787e7d788280798683798a86788e8978928c78958f779992779d9576a19975a59c74a99f73ada272b1a570b6a96fbaac6dbfb06bc3b369c7b767ccba64d0be62d4c15fd9c55cddc858e1cc55e6d051ead34cefd748f3db42f8df3cfde334fee838",
  };
  const lut = {};
  for (const [name, hex] of Object.entries(LUTS)) {
    const n = hex.length / 6;
    lut[name] = Array.from({ length: n }, (_, k) => [0, 2, 4].map((o) => parseInt(hex.substr(6 * k + o, 2), 16)));
  }
  // Colour at v ∈ [0, 1], linear between the 64 steps.
  function colourAt(name, v) {
    const L = lut[name];
    const x = Math.min(1, Math.max(0, v)) * (L.length - 1);
    const k = Math.min(L.length - 2, Math.floor(x));
    const t = x - k;
    return [0, 1, 2].map((c) => L[k][c] + t * (L[k + 1][c] - L[k][c]));
  }

  // Overlay curves: colours on the (always dark) image, the same as the swatches in the buttons.
  const OVERLAY = {
    ph: { colour: "#ff6ec7" }, // prograde photon orbit, lensed
    isco: { colour: "#3ddc84" }, // ISCO, lensed
    hor: { colour: "#4fc3f7" }, // outer horizon, lensed
    sh: { colour: "#ffffff", dash: [6, 4] }, // shadow edge (critical curve)
  };

  const state = {
    show: "inu", // inu | bol | g | r
    scale: "lin", // lin | log
    ai: 0, // index into index.spins
    ii: 0, // index into index.incls
    logM: 0.5, // log10(M/Msun): M = 3.16 Msun
    logMdot: Math.log10(0.2), // log10(Mdot/Mdot_Edd)
    logE: 0, // log10(E/keV)
    fcol: 1,
    limb: 1,
    ov: { ph: false, isco: false, hor: false, sh: false }, // overlays on the image
  };
  let moreOpen = false; // the collapsible part (spectrum, more settings, readouts)

  let index = null; // assets/data/disk/index.json
  const cache = new Map(); // file name -> { g, r, mu } Float32Arrays
  let maps = null; // the current one
  let derived = null; // per-pixel quantities for the current physics (see derive)

  // ------------------------------------------------------------ physics (as the ipole model)

  const iscoRadius = (a) => {
    const z1 = 1 + Math.cbrt(1 - a * a) * (Math.cbrt(1 + a) + Math.cbrt(1 - a));
    const z2 = Math.sqrt(3 * a * a + z1 * z1);
    return 3 + z2 - Math.sign(a || 1) * Math.sqrt((3 - z1) * (3 + z1 + 2 * z2));
  };
  const horizon = (a) => 1 + Math.sqrt(1 - a * a);
  // Circular equatorial photon orbit, prograde (dir = +1) or retrograde (−1); Bardeen et al. 1972.
  const photonOrbit = (a, dir = 1) => 2 * (1 + Math.cos((2 / 3) * Math.acos(-dir * a)));
  // Specific energy of the circular orbit at the ISCO (disk co-rotating with +φ; a < 0 is retrograde).
  const iscoEnergy = (a) => {
    const r = iscoRadius(a);
    const sr = Math.sqrt(r);
    return (r * sr - 2 * sr + a) / (Math.pow(r, 0.75) * Math.sqrt(r * sr - 3 * sr + 2 * a));
  };

  // Page–Thorne / Novikov–Thorne factor (ipole thin_disk krolikc).
  function krolikc(r, a, risco) {
    const y = Math.sqrt(r);
    const yms = Math.sqrt(risco);
    const y1 = 2 * Math.cos((Math.acos(a) - Math.PI) / 3);
    const y2 = 2 * Math.cos((Math.acos(a) + Math.PI) / 3);
    const y3 = -2 * Math.cos(Math.acos(a) / 3);
    const term = (yk, yl, ym) => ((3 * (yk - a) ** 2) / (y * yk * (yk - yl) * (yk - ym))) * Math.log((y - yk) / (yms - yk));
    return 1 - yms / y - ((3 * a) / (2 * y)) * Math.log(y / yms) - term(y1, y2, y3) - term(y2, y1, y3) - term(y3, y1, y2);
  }

  // Mass, accretion rate and the temperature scale T0 of the ipole model.
  function scales() {
    const M = Math.pow(10, state.logM) * MSUN;
    const Lunit = (GNEWT * M) / (CL * CL); // GM/c² [cm]
    const MdotEdd = (4 * Math.PI * GNEWT * M * MP) / 0.1 / CL / SIGMA_T; // L_Edd/(0.1 c²) [g/s]
    const Mdot = Math.pow(10, state.logMdot) * MdotEdd;
    const T0 = Math.pow(((3 / 8 / Math.PI) * GNEWT * M * Mdot) / Lunit ** 3 / SIG, 0.25);
    return { M, Lunit, MdotEdd, Mdot, T0, LEdd: 0.1 * MdotEdd * CL * CL };
  }

  const temperature = (r, a, risco, T0) => T0 * Math.pow(krolikc(r, a, risco) / (1 - 3 / r + (2 * a) / r ** 1.5) / r ** 3, 0.25);

  // Chandrasekhar's Table 24 (electron-scattering atmosphere), linear in μ as in ipole.
  function limbFactor(mu) {
    if (!state.limb) return 1;
    const tab = index.chandra;
    const m = Math.min(mu, 1 - 1e-12);
    let k = 0;
    while (k < tab.length - 2 && tab[k + 1][0] < m) k += 1;
    const w = (m - tab[k][0]) / (tab[k + 1][0] - tab[k][0]);
    return (1 - w) * tab[k][1] + w * tab[k + 1][1];
  }

  // Specific intensity of a blackbody of temperature T at frequency nu, divided by f⁴ by the caller.
  const planck = (nu, T) => (2 * HPL * nu ** 3) / (CL * CL) / Math.expm1((HPL * nu) / (KBOL * T));

  // Per-pixel observed colour temperature T_obs = g f T(r) and weight f⁻⁴ I_limb(μ).
  function derive() {
    const a = index.spins[state.ai];
    const risco = iscoRadius(a);
    const sc = scales();
    const n = maps.g.length;
    const Tobs = new Float32Array(n);
    const wt = new Float32Array(n);
    const on = [];
    let Tmax = 0;
    let gmin = Infinity;
    let gmax = 0;
    const f4 = Math.pow(state.fcol, -4);
    for (let k = 0; k < n; k += 1) {
      const g = maps.g[k];
      const r = maps.r[k];
      if (!(g > 0 && r > risco && r < index.r_out)) continue;
      const T = temperature(r, a, risco, sc.T0);
      Tobs[k] = g * state.fcol * T;
      wt[k] = f4 * limbFactor(maps.mu[k]);
      on.push(k);
      if (Tobs[k] > Tmax) Tmax = Tobs[k];
      if (g < gmin) gmin = g;
      if (g > gmax) gmax = g;
    }
    // Local (fluid-frame) peak temperature of the disk, on a fine radial grid.
    let Tpeak = 0;
    let rpeak = risco;
    for (let k = 1; k <= 2000; k += 1) {
      const r = risco * Math.pow(index.r_out / risco, k / 2000);
      const T = temperature(Math.min(r, index.r_out * 0.999999), a, risco, sc.T0);
      if (T > Tpeak) {
        Tpeak = T;
        rpeak = r;
      }
    }
    const dA = ((index.fov / index.npix) * sc.Lunit) ** 2; // pixel area at the black hole [cm²]
    derived = { a, risco, sc, Tobs, wt, on: Int32Array.from(on), TobsMax: Tmax, gmin, gmax, Tpeak, rpeak, dA };
    derived.spectrum = spectrum();
  }

  // Apparent νL_ν = 4π D² ν F_ν [erg/s] of the ipole image, and of the same disk without relativistic
  // effects (flat space, no Doppler or gravitational shift, no light bending, seen at the same i).
  function spectrum() {
    const d = derived;
    const kTc = (KBOL * d.TobsMax) / KEV;
    const Emin = kTc / 1000;
    const Emax = kTc * 30;
    const n = 120;
    const E = [];
    const rel = [];
    const cls = [];
    const a = d.a;
    const incl = (index.incls[state.ii] * Math.PI) / 180;
    const limbCl = limbFactor(Math.cos(incl));
    const f4 = Math.pow(state.fcol, -4);
    // radial grid for the flat-space disk
    const nr = 600;
    const rr = [];
    for (let k = 0; k <= nr; k += 1) rr.push(d.risco * Math.pow(index.r_out / d.risco, k / nr));
    const Tr = rr.map((r, k) => (k === 0 ? 0 : temperature(Math.min(r, index.r_out * 0.999999), a, d.risco, d.sc.T0)));
    // Pixels binned in ln T_obs (4000 bins; weight sum and weighted mean T per bin): the spectrum is
    // then a sum of 4000 blackbodies instead of one per pixel.
    let tlo = Infinity;
    for (let q = 0; q < d.on.length; q += 1) tlo = Math.min(tlo, d.Tobs[d.on[q]]);
    const nb = 4000;
    const lnlo = Math.log(tlo);
    const span = Math.log(d.TobsMax) - lnlo || 1;
    const W = new Float64Array(nb);
    const WT = new Float64Array(nb);
    for (let q = 0; q < d.on.length; q += 1) {
      const k = d.on[q];
      const b = Math.min(nb - 1, Math.floor(((Math.log(d.Tobs[k]) - lnlo) / span) * nb));
      W[b] += d.wt[k];
      WT[b] += d.wt[k] * d.Tobs[k];
    }
    const bins = [];
    for (let b = 0; b < nb; b += 1) if (W[b] > 0) bins.push([W[b], WT[b] / W[b]]);
    for (let j = 0; j < n; j += 1) {
      const e = Emin * Math.pow(Emax / Emin, j / (n - 1));
      const nu = (e * KEV) / HPL;
      let sum = 0;
      const c = (2 * HPL * nu ** 3) / (CL * CL);
      for (const [w, T] of bins) sum += w / Math.expm1((HPL * nu) / (KBOL * T));
      rel.push(nu * 4 * Math.PI * c * sum * d.dA);
      let flat = 0;
      for (let k = 1; k <= nr; k += 1) {
        const r1 = rr[k - 1];
        const r2 = rr[k];
        const i1 = k - 1 === 0 ? 0 : f4 * planck(nu, state.fcol * Tr[k - 1]) * r1;
        const i2 = f4 * planck(nu, state.fcol * Tr[k]) * r2;
        flat += 0.5 * (i1 + i2) * (r2 - r1);
      }
      cls.push(nu * 4 * Math.PI * Math.cos(incl) * limbCl * 2 * Math.PI * flat * d.sc.Lunit ** 2);
      E.push(e);
    }
    // Plot range: where either curve is within 10⁻⁴ of the peak, plus a little margin.
    const top = Math.max(...rel, ...cls);
    const inside = E.map((_, k) => Math.max(rel[k], cls[k]) > 1e-4 * top);
    const k0 = Math.max(0, inside.indexOf(true) - 3);
    const k1 = Math.min(n - 1, inside.lastIndexOf(true) + 3);
    return { E: E.slice(k0, k1 + 1), rel: rel.slice(k0, k1 + 1), cls: cls.slice(k0, k1 + 1) };
  }

  // Value shown at pixel k for the current "show" setting (null: no disk emission there).
  function pixelValue(k) {
    if (!derived || !(derived.Tobs[k] > 0)) return null;
    switch (state.show) {
      case "g":
        return maps.g[k];
      case "r":
        return maps.r[k];
      case "bol":
        return ((derived.wt[k] * state.fcol ** 4 * SIG) / Math.PI) * (derived.Tobs[k] / state.fcol) ** 4;
      default: {
        const nu = (Math.pow(10, state.logE) * KEV) / HPL;
        return derived.wt[k] * planck(nu, derived.Tobs[k]);
      }
    }
  }

  // ------------------------------------------------------------ radii on the image (ray tracing)
  //
  // Units GM/c² (M = 1), E = 1. An image point (α, β) of an observer at inclination i has
  //   λ = L/E = −α sin i,   η = Q/E² = (α² − a²) cos² i + β²
  // (Bardeen 1973; α > 0 to the right, β > 0 towards the projected spin axis, the approaching side of a
  // prograde disk on the left, as in the ipole maps). In Mino time τ (dτ = dτ_proper/Σ):
  //   (du/dτ)² = U(u) = η + (a² − η − λ²) u² − a² u⁴,        u = cos θ,
  //   (dx/dτ)² = X(x) = 1 + A x² + 2C x³ − a² η x⁴,          x = 1/r,
  // with A = a² − η − λ², C = η + (λ − a)²  (X = R(r)/r⁴ for the usual radial potential R).
  // θ part: with U = (u₊² − u²)(a² u² − a² u₋²) and u = u₊ sin φ, du/√U = dφ/√(P sin²φ + Q),
  // P = a² u₊², Q = −a² u₋², whose integral from 0 to φ is sin φ R_F(Q cos²φ, Q + P sin²φ, Q).
  // The first crossing of the equator (u = 0) comes after G = F(φ_o) if β ≤ 0 (the ray heads straight
  // for the equator), or G = 2F(π/2) − F(φ_o) if β > 0 (over the turning point u₊), sin φ_o = cos i/u₊.
  // The n-th crossing (n = 0 first, the direct image; n = 1 the second) comes 2n F(π/2) later.
  // Radial part: d²x/dτ² = X'(x)/2 from the camera (x = 1/r_cam, inward) for those Mino times, with an
  // adaptive Dormand–Prince 5(4) step; turning points and the horizon need no special treatment.
  // x = 1/r at those moments is where the ray crosses the equator; the image of the circle r = R is the
  // contour x = 1/R of that map (marching squares). The ipole camera sits at r_cam = 1000: its screen
  // coordinates are (1 + 2/r_cam) times the impact parameters at infinity used here. With that, and
  // emission from the first crossing that lands on the disk (n = 0, else 1, ...), this reproduces the
  // emission radius stored in the ipole maps to a median 0.05–0.3 % (99th percentile < 0.8 %) for every
  // spin and inclination checked, 5° to 85°.

  // Carlson's R_F (duplication; Numerical Recipes, rf), at most one argument zero.
  function carlsonRF(x, y, z) {
    let xt = x;
    let yt = y;
    let zt = z;
    let ave;
    let dx;
    let dy;
    let dz;
    for (let it = 0; it < 100; it += 1) {
      const sx = Math.sqrt(xt);
      const sy = Math.sqrt(yt);
      const sz = Math.sqrt(zt);
      const lam = sx * (sy + sz) + sy * sz;
      xt = 0.25 * (xt + lam);
      yt = 0.25 * (yt + lam);
      zt = 0.25 * (zt + lam);
      ave = (xt + yt + zt) / 3;
      dx = (ave - xt) / ave;
      dy = (ave - yt) / ave;
      dz = (ave - zt) / ave;
      if (Math.max(Math.abs(dx), Math.abs(dy), Math.abs(dz)) < 0.0025) break;
    }
    const e2 = dx * dy - dz * dz;
    const e3 = dx * dy * dz;
    return (1 + (e2 / 24 - 0.1 - (3 * e3) / 44) * e2 + e3 / 14) / Math.sqrt(ave);
  }

  // Dormand–Prince 5(4) tableau.
  const DP_A = [
    [],
    [1 / 5],
    [3 / 40, 9 / 40],
    [44 / 45, -56 / 15, 32 / 9],
    [19372 / 6561, -25360 / 2187, 64448 / 6561, -212 / 729],
    [9017 / 3168, -355 / 33, 46732 / 5247, 49 / 176, -5103 / 18656],
    [35 / 384, 0, 500 / 1113, 125 / 192, -2187 / 6784, 11 / 84],
  ];
  const DP_B = [35 / 384, 0, 500 / 1113, 125 / 192, -2187 / 6784, 11 / 84, 0];
  const DP_E = [71 / 57600, 0, -71 / 16695, 71 / 1920, -17253 / 339200, 22 / 525, -1 / 40];
  const KX = new Float64Array(7);
  const KV = new Float64Array(7);

  // x = 1/r after the Mino times times[0] < times[1] < ... from x0 (moving inward), written to out;
  // 0 once the ray has escaped, xcap once it has fallen to r < 1/xcap. The first value continues
  // smoothly inside the horizon x = xh (so that its contour at r₊ is clean), but a ray that has
  // entered the horizon is captured: every later crossing is xcap.
  function radialX(A, C, E4, times, x0, xh, xcap, out) {
    const acc = (x) => x * (A + x * (3 * C - 2 * E4 * x)); // X'(x)/2
    let x = x0;
    let v = Math.sqrt(Math.max(0, 1 + x0 * x0 * (A + x0 * (2 * C - E4 * x0))));
    let t = 0;
    let k = 0;
    let h = Math.min(times[0], 0.02);
    let captured = false;
    for (let step = 0; step < 40000 && k < times.length; step += 1) {
      const T = times[k];
      const last = t + h >= T;
      if (last) h = T - t;
      for (let s = 0; s < 7; s += 1) {
        let xs = x;
        let vs = v;
        for (let j = 0; j < s; j += 1) {
          xs += h * DP_A[s][j] * KX[j];
          vs += h * DP_A[s][j] * KV[j];
        }
        KX[s] = vs;
        KV[s] = acc(xs);
      }
      let xn = x;
      let vn = v;
      let ex = 0;
      let ev = 0;
      for (let s = 0; s < 7; s += 1) {
        xn += h * DP_B[s] * KX[s];
        vn += h * DP_B[s] * KV[s];
        ex += h * DP_E[s] * KX[s];
        ev += h * DP_E[s] * KV[s];
      }
      const err = Math.max(Math.abs(ex) / (1e-9 + 1e-7 * Math.max(Math.abs(x), Math.abs(xn))), Math.abs(ev) / (1e-9 + 1e-7 * Math.max(Math.abs(v), Math.abs(vn))));
      if (err <= 1) {
        x = xn;
        v = vn;
        t = last ? T : t + h;
        if (x > xcap) return out.fill(xcap, k);
        if (x < 0) return out.fill(0, k);
        if (x > xh) captured = true;
        if (last) {
          out[k] = x;
          k += 1;
        }
        if (captured && k > 0) return out.fill(xcap, k);
      }
      h *= Math.min(5, Math.max(0.2, 0.9 * Math.pow(Math.max(err, 1e-12), -0.2)));
    }
    return out.fill(x, k);
  }

  // x = 1/r at the first `count` crossings of the equatorial plane by the ray of the ipole screen
  // point (α, β) (see above): out[n] for the (n+1)-th crossing.
  function crossings(a, incl, alpha, beta, rcam, xcap, count = 1) {
    const out = new Float64Array(count);
    const cam = 1 + 2 / rcam;
    const al = alpha * cam;
    const be = beta * cam;
    const so = Math.sin(incl);
    const co = Math.cos(incl);
    const lam = -al * so;
    const eta = (al * al - a * a) * co * co + be * be;
    if (!(eta > 1e-12)) return out.fill(xcap); // never reaches the equator (η ≤ 0): falls in
    const a2 = a * a;
    const A = a2 - eta - lam * lam;
    const D = Math.sqrt(A * A + 4 * a2 * eta);
    const up2 = A > 0 ? (A + D) / (2 * a2) : (2 * eta) / (D - A); // u₊²
    const P = a2 * up2;
    const Q = A > 0 ? (2 * a2 * eta) / (A + D) : (D - A) / 2; // −a² u₋²
    const s = Math.min(1, co / Math.sqrt(up2));
    const Fo = s * carlsonRF(Q * (1 - s * s), Q + P * s * s, Q);
    const K = carlsonRF(0, Q + P, Q);
    const G0 = be > 0 ? 2 * K - Fo : Fo;
    const times = Array.from({ length: count }, (_, n) => G0 + 2 * n * K);
    return radialX(A, eta + (lam - a) ** 2, a2 * eta, times, 1 / rcam, 1 / (1 + Math.sqrt(1 - a2)), xcap, out);
  }
  const crossX = (a, incl, al, be, rcam, xcap, n = 0) => crossings(a, incl, al, be, rcam, xcap, n + 1)[n];

  // Contour v = level of a field on an N×N grid over [−L, L]² (row 0 at β = +L): segments
  // [α1, β1, α2, β2, ...] (marching squares, saddles resolved by the cell average). keep(p): optional
  // filter on grid points; a cell is used if at least two of its corners pass. Cells where the field
  // jumps from an escaped ray (0) to one beyond the level (a fall-in/escape boundary near the critical
  // curve, not a crossing at the level) are skipped.
  function contour(V, N, L, level, keep) {
    const out = [];
    const h = (2 * L) / (N - 1);
    for (let j = 0; j < N - 1; j += 1) {
      for (let i = 0; i < N - 1; i += 1) {
        if (keep) {
          const p = j * N + i;
          if (keep(p) + keep(p + 1) + keep(p + N) + keep(p + N + 1) < 2) continue;
        }
        const v = [V[j * N + i] - level, V[j * N + i + 1] - level, V[(j + 1) * N + i + 1] - level, V[(j + 1) * N + i] - level];
        const idx = (v[0] > 0 ? 1 : 0) | (v[1] > 0 ? 2 : 0) | (v[2] > 0 ? 4 : 0) | (v[3] > 0 ? 8 : 0);
        if (idx === 0 || idx === 15) continue;
        if (v.some((d) => d === -level)) continue; // an escaped ray (0) next to one beyond the level
        const al = -L + i * h;
        const be = L - j * h;
        const f = (p, q) => p / (p - q);
        // edges: 0 top (corners 0-1), 1 right (1-2), 2 bottom (3-2), 3 left (0-3)
        const P = [
          () => [al + f(v[0], v[1]) * h, be],
          () => [al + h, be - f(v[1], v[2]) * h],
          () => [al + f(v[3], v[2]) * h, be - h],
          () => [al, be - f(v[0], v[3]) * h],
        ];
        let pairs;
        if (idx === 5 || idx === 10) {
          const centre = (v[0] + v[1] + v[2] + v[3]) / 4 > 0;
          // idx 5: corners 0 and 2 above; idx 10: corners 1 and 3 above
          pairs = (idx === 5) === centre ? [[0, 1], [2, 3]] : [[3, 0], [1, 2]];
        } else {
          const cut = [0, 1, 2, 3].filter((e) => (v[e] > 0) !== (v[(e + 1) % 4] > 0));
          // edge e joins corners e and e+1 (edge 2 joins 2 and 3, edge 3 joins 3 and 0)
          pairs = [[cut[0], cut[1]]];
        }
        for (const [p, q] of pairs) out.push(...P[p](), ...P[q]());
      }
    }
    return Float32Array.from(out);
  }

  // Critical curve (shadow edge) for an observer at infinity (Bardeen 1973): spherical photon orbits
  // of radius r between the prograde and retrograde equatorial ones,
  //   λ = (r²(3 − r) − a²(r + 1)) / (a(r − 1)),   η = r³(4a² − r(r − 3)²) / (a²(r − 1)²),
  //   α = −λ / sin i,   β = ±√(η + a² cos² i − λ² cot² i).
  // Also its mean radius about its centre, (1/2π)∮R dϑ. (On the ipole screen, divide by 1 + 2/r_cam.)
  function criticalCurve(a, incl) {
    const pts = [];
    if (a < 1e-6) {
      const R = Math.sqrt(27);
      for (let k = 0; k <= 360; k += 1) pts.push([R * Math.cos((2 * Math.PI * k) / 360), R * Math.sin((2 * Math.PI * k) / 360)]);
      return { pts, mean: R, centre: 0 };
    }
    const so = Math.sin(incl);
    const co = Math.cos(incl);
    const lam = (r) => (r * r * (3 - r) - a * a * (r + 1)) / (a * (r - 1));
    const eta = (r) => (r ** 3 * (4 * a * a - r * (r - 3) ** 2)) / (a * a * (r - 1) ** 2);
    const b2 = (r) => eta(r) + a * a * co * co - ((lam(r) * co) / so) ** 2;
    const r1 = photonOrbit(a, 1);
    const r2 = photonOrbit(a, -1);
    let rm = r1;
    for (let k = 1; k < 400; k += 1) {
      const r = r1 + ((r2 - r1) * k) / 400;
      if (b2(r) > b2(rm)) rm = r;
    }
    const zero = (lo, hi) => {
      // b2(lo) and b2(hi) of opposite signs
      const slo = b2(lo) > 0;
      for (let it = 0; it < 100; it += 1) {
        const mid = 0.5 * (lo + hi);
        if (b2(mid) > 0 === slo) lo = mid;
        else hi = mid;
      }
      return 0.5 * (lo + hi);
    };
    const ra = b2(r1) >= 0 ? r1 : zero(r1, rm);
    const rb = b2(r2) >= 0 ? r2 : zero(rm, r2);
    const n = 360;
    const upper = [];
    for (let k = 0; k <= n; k += 1) {
      const r = ra + ((rb - ra) * (1 - Math.cos((Math.PI * k) / n))) / 2;
      upper.push([-lam(r) / so, Math.sqrt(Math.max(0, b2(r)))]);
    }
    for (const p of upper) pts.push(p);
    for (let k = upper.length - 2; k >= 1; k -= 1) pts.push([upper[k][0], -upper[k][1]]);
    pts.push(pts[0]);
    const xs = pts.map((p) => p[0]);
    const centre = (Math.min(...xs) + Math.max(...xs)) / 2;
    let sum = 0;
    let turn = 0;
    for (let k = 1; k < pts.length; k += 1) {
      const t0 = Math.atan2(pts[k - 1][1], pts[k - 1][0] - centre);
      const t1 = Math.atan2(pts[k][1], pts[k][0] - centre);
      let dt = t1 - t0;
      dt -= 2 * Math.PI * Math.round(dt / (2 * Math.PI));
      sum += 0.5 * (Math.hypot(pts[k - 1][0] - centre, pts[k - 1][1]) + Math.hypot(pts[k][0] - centre, pts[k][1])) * Math.abs(dt);
      turn += Math.abs(dt);
    }
    return { pts, mean: sum / turn, centre };
  }

  // Ray-traced rings, per ipole map (a*, i): computed in slices between frames, then cached.
  const TRACE_N = 221; // grid points per side
  const TRACE_L = 11; // half-width of the traced square [GM/c²]
  const traced = new Map(); // map key -> { ph, isco, hor } contour segments
  const shadows = new Map(); // map key -> critical curve
  let tracing = null;

  function traceJob(key, a, incl) {
    const N = TRACE_N;
    const L = TRACE_L;
    const rp = horizon(a);
    const xcap = 1.6 / rp;
    const rcam = index.rcam || 1000;
    const V0 = new Float32Array(N * N); // first crossing, x = 1/r
    const V1 = new Float32Array(N * N); // second crossing
    const job = { key, j: 0 };
    tracing = job;
    const slice = () => {
      if (tracing !== job) return; // superseded
      const t0 = performance.now();
      while (job.j < N && performance.now() - t0 < 12) {
        const be = L - (2 * L * job.j) / (N - 1);
        for (let i = 0; i < N; i += 1) {
          const x = crossings(a, incl, -L + (2 * L * i) / (N - 1), be, rcam, xcap, 2);
          V0[job.j * N + i] = x[0];
          V1[job.j * N + i] = x[1];
        }
        job.j += 1;
      }
      if (job.j < N) {
        setTimeout(slice, 0);
        return;
      }
      tracing = null;
      // The second image is drawn where the first crossing passes outside the disk (r > r_out): the
      // underside of the far disk seen below the hole at high inclination. (Rays whose first crossing
      // falls in the gap between the horizon and the ISCO also show the disk again, but only in a
      // sliver about one pixel wide, next to the shadow edge; that image is left out.)
      const xout = 1 / index.r_out;
      const outside = (p) => V0[p] < xout;
      const both = (R) => ({ direct: contour(V0, N, L, 1 / R), second: contour(V1, N, L, 1 / R, outside) });
      if (traced.size >= 12) traced.delete(traced.keys().next().value);
      traced.set(key, { ph: both(photonOrbit(a, 1)), isco: both(iscoRadius(a)), hor: both(rp) });
      redraw();
    };
    setTimeout(slice, 0);
  }

  // Rings of the current map, or null while they are being traced (tracing starts if needed).
  function rings() {
    if (!mapsKey) return null;
    const done = traced.get(mapsKey);
    if (done) return done;
    if (!tracing || tracing.key !== mapsKey) traceJob(mapsKey, derived.a, (index.incls[state.ii] * Math.PI) / 180);
    return null;
  }
  function shadow() {
    if (!shadows.has(mapsKey)) shadows.set(mapsKey, criticalCurve(derived.a, (index.incls[state.ii] * Math.PI) / 180));
    return shadows.get(mapsKey);
  }

  // ------------------------------------------------------------ drawing

  const imgCanvas = $("disk-canvas");
  const specCanvas = $("disk-spectrum");
  const ictx = imgCanvas.getContext("2d");
  const sctx = specCanvas.getContext("2d");
  const imgLabels = TT.layer($("disk-image-labels"));
  const specLabels = TT.layer($("disk-spectrum-labels"));
  const off = document.createElement("canvas");
  const octx = off.getContext("2d");
  let layout = null; // image placement, for hover

  function colours() {
    const css = getComputedStyle(document.documentElement);
    const v = (name) => css.getPropertyValue(name).trim();
    return { bg: v("--kerr-canvas-bg"), text: v("--global-text-color-light"), ink: v("--global-text-color"), grid: v("--kerr-grid"), accent: v("--global-theme-color"), divider: v("--global-divider-color") };
  }

  // Height set here from the width (heightOf(width) gives the drawing height in CSS px), so the layout
  // never depends on CSS aspect-ratio support or on a cached stylesheet.
  function sizeCanvas(cv, ctx, heightOf) {
    const dpr = window.devicePixelRatio || 1;
    const w = cv.clientWidth;
    const h = Math.round(heightOf(w));
    const border = cv.offsetHeight - cv.clientHeight; // the CSS height includes the border (border-box)
    if (cv.style.height !== `${h + border}px`) cv.style.height = `${h + border}px`;
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(h * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return [w, h];
  }

  // Numbers. sci: plain text for the readouts table (1.2e+7 -> "1.2×10⁷"); sciTex: the same in TeX.
  const SUP = { "-": "⁻", 0: "⁰", 1: "¹", 2: "²", 3: "³", 4: "⁴", 5: "⁵", 6: "⁶", 7: "⁷", 8: "⁸", 9: "⁹" };
  function mantissa(x, digits) {
    let e = Math.floor(Math.log10(Math.abs(x)));
    let ms = (x / 10 ** e).toPrecision(digits);
    if (Math.abs(parseFloat(ms)) >= 10) {
      e += 1;
      ms = (x / 10 ** e).toPrecision(digits);
    }
    return [ms, e];
  }
  function sci(x, digits = 2) {
    if (!Number.isFinite(x)) return "–";
    if (x === 0) return "0";
    const e0 = Math.floor(Math.log10(Math.abs(x)));
    if (e0 >= -2 && e0 <= 3) return String(+x.toPrecision(digits));
    const [ms, e] = mantissa(x, digits);
    const pow = `10${String(e).split("").map((c) => SUP[c]).join("")}`;
    return ms === "1" || ms === "1.0" ? pow : `${ms}×${pow}`;
  }
  function sciTex(x, digits = 2) {
    if (!Number.isFinite(x)) return "\\text{–}";
    if (x === 0) return "0";
    const e0 = Math.floor(Math.log10(Math.abs(x)));
    if (e0 >= -2 && e0 <= 3) return String(+x.toPrecision(digits));
    const [ms, e] = mantissa(x, digits);
    return ms === "1" || ms === "1.0" ? `10^{${e}}` : `${ms}\\times 10^{${e}}`;
  }
  function fmtE(e) {
    if (e >= 1) return `${+e.toPrecision(3)} keV`;
    if (e >= 1e-3) return `${+(e * 1e3).toPrecision(3)} eV`;
    return `${+(e * 1e6).toPrecision(3)} meV`;
  }
  function fmtETex(e) {
    if (e >= 1) return `${+e.toPrecision(3)}\\,\\mathrm{keV}`;
    if (e >= 1e-3) return `${+(e * 1e3).toPrecision(3)}\\,\\mathrm{eV}`;
    return `${+(e * 1e6).toPrecision(3)}\\,\\mathrm{meV}`;
  }
  const UNIT_GM = "GM/c^2";

  // Approximate width of a TeX label in px (to choose one or two caption lines before typesetting).
  function texWidth(ctx, tex) {
    ctx.font = "13px 'Times New Roman', serif";
    return ctx.measureText(TT.plain(tex)).width * 1.1;
  }

  function displayRange() {
    const d = derived;
    if (state.show === "g") {
      // Diverging around g = 1 (no shift), in ln g; each side spans its own data range.
      return { kind: "g", lo: Math.min(d.gmin, 0.99), hi: Math.max(d.gmax, 1.01) };
    }
    if (state.show === "r") return { kind: "r", lo: d.risco, hi: index.r_out };
    let vmax = 0;
    for (let q = 0; q < d.on.length; q += 1) vmax = Math.max(vmax, pixelValue(d.on[q]) || 0);
    return { kind: state.show, lo: state.scale === "log" ? vmax * 1e-3 : 0, hi: vmax };
  }

  // Normalised colour coordinate of a value, for the current range.
  function norm(v, rg) {
    if (rg.kind === "g") {
      const L = Math.log(v);
      return L < 0 ? 0.5 - (0.5 * L) / Math.log(rg.lo) : 0.5 + (0.5 * L) / Math.log(rg.hi);
    }
    if (rg.kind === "r") return (v - rg.lo) / (rg.hi - rg.lo);
    if (!(rg.hi > 0)) return 0;
    if (state.scale === "log") return v > 0 ? 1 + Math.log10(v / rg.hi) / 3 : 0;
    return v / rg.hi;
  }
  const lutName = () => (state.show === "g" ? "rdbu" : state.show === "r" ? "cividis" : "hot");

  // Colour-bar caption (TeX): quantity and units, on one line or two when it is wider than the canvas.
  function colourbarCaption() {
    switch (state.show) {
      case "g":
        return ["\\text{redshift } g = \\nu_{\\rm obs}/\\nu_{\\rm emit}", "\\text{(red: } g < 1\\text{, blue: } g > 1\\text{)}"];
      case "r":
        return [`\\text{emission radius } r\\ \\ [${UNIT_GM}]`, "\\text{(inner edge: ISCO)}"];
      case "bol":
        return ["\\text{bolometric intensity } I", "[\\mathrm{erg\\,s^{-1}\\,cm^{-2}\\,sr^{-1}}]"];
      default:
        return [`\\text{specific intensity } I_\\nu \\text{ at } ${fmtETex(Math.pow(10, state.logE))}`, "[\\mathrm{erg\\,s^{-1}\\,cm^{-2}\\,Hz^{-1}\\,sr^{-1}}]"];
    }
  }
  function captionLines(width) {
    const [what, unit] = colourbarCaption();
    const one = `${what}\\quad ${unit}`;
    return texWidth(ictx, one) <= width - 8 ? [one] : [what, unit];
  }

  // Ticks of the colour bar; fewer on a narrow bar (the labels are about 60 px wide).
  function colourbarTicks(rg, S) {
    if (rg.kind === "g") {
      const vals = [rg.lo, Math.sqrt(rg.lo), 1, Math.sqrt(rg.hi), rg.hi];
      return vals.map((v) => [v, v.toFixed(2)]);
    }
    if (rg.kind === "r") {
      const vals = [rg.lo, 5, 10, 15, 20].filter((v, k) => k === 0 || v > rg.lo + 2);
      return vals.map((v, k) => [v, k === 0 ? v.toFixed(2) : String(v)]);
    }
    if (!(rg.hi > 0)) return [];
    if (state.scale === "log") return [-3, -2, -1, 0].map((e) => [rg.hi * 10 ** e, sciTex(rg.hi * 10 ** e)]);
    return (S < 360 ? [0, 0.5, 1] : [0, 0.25, 0.5, 0.75, 1]).map((t) => [t * rg.hi, t === 0 ? "0" : sciTex(t * rg.hi)]);
  }

  const LINE = 17; // caption line height [px]

  function drawImage(message) {
    // 8 top + S image + 40 axis + 12 bar + 18 ticks + one line per caption line + 6
    const [W, H] = sizeCanvas(imgCanvas, ictx, (w) => w - 56 + 8 + 40 + 12 + 18 + LINE * captionLines(w).length + 6);
    const c = colours();
    ictx.clearRect(0, 0, W, H);
    imgLabels.begin();
    if (!derived) {
      if (message) imgLabels.html("message", message, W / 2, H / 2, { maxWidth: W - 40, cls: "ink" });
      imgLabels.end();
      return;
    }
    const left = 46;
    const right = 10;
    const top = 8;
    const S = W - left - right;
    const cbTop = top + S + 40;
    layout = { left, top, S };

    // pixels
    const N = index.npix;
    if (off.width !== N) {
      off.width = N;
      off.height = N;
    }
    const img = octx.createImageData(N, N);
    const rg = displayRange();
    const name = lutName();
    for (let k = 0; k < N * N; k += 1) {
      const v = pixelValue(k);
      let rgb = [0, 0, 0];
      if (v !== null) rgb = colourAt(name, norm(v, rg));
      img.data[4 * k] = rgb[0];
      img.data[4 * k + 1] = rgb[1];
      img.data[4 * k + 2] = rgb[2];
      img.data[4 * k + 3] = 255;
    }
    octx.putImageData(img, 0, 0);
    ictx.imageSmoothingEnabled = true;
    ictx.drawImage(off, left, top, S, S);
    if (!(rg.hi > 0)) {
      // I_ν underflows to 0 in every pixel: E is far above the Wien cutoff of the hottest pixel.
      const kTobs = (KBOL * derived.TobsMax) / KEV;
      imgLabels.html(
        "message",
        `No measurable emission at \\(E = ${fmtETex(Math.pow(10, state.logE))}\\): the hottest pixel has \\(kT_{\\rm obs} = ${fmtETex(kTobs)}\\) (Wien cutoff).`,
        left + S / 2,
        top + S / 2,
        { maxWidth: S - 40, cls: "on-image" },
      );
    }
    ictx.strokeStyle = c.divider;
    ictx.lineWidth = 1;
    ictx.strokeRect(left + 0.5, top + 0.5, S - 1, S - 1);

    // axes: α (horizontal), β (vertical) in GM/c²
    const half = index.fov / 2;
    const X = (al) => left + ((al + half) / index.fov) * S;
    const Y = (be) => top + ((half - be) / index.fov) * S;
    drawOverlays(X, Y, left, top, S);
    ictx.strokeStyle = c.text;
    for (const t of [-20, -10, 0, 10, 20]) {
      ictx.beginPath();
      ictx.moveTo(X(t), top + S);
      ictx.lineTo(X(t), top + S + 4);
      ictx.moveTo(left, Y(t));
      ictx.lineTo(left - 4, Y(t));
      ictx.stroke();
      imgLabels.tex(`ax${t}`, String(t), X(t), top + S + 6, { ax: 0.5, ay: 0 });
      imgLabels.tex(`ay${t}`, String(t), left - 6, Y(t), { ax: 1, ay: 0.5 });
    }
    imgLabels.tex("alpha", `\\alpha\\ \\ [${UNIT_GM}]`, left + S / 2, top + S + 21, { ax: 0.5, ay: 0 });
    imgLabels.tex("beta", `\\beta\\ \\ [${UNIT_GM}]`, 11, top + S / 2, { rotate: -90 });
    imgLabels.tex("corner", `a_* = ${derived.a},\\ \\ i = ${index.incls[state.ii]}^\\circ`, left + 8, top + 7, { ax: 0, ay: 0, cls: "on-image" });

    // colour bar
    const cbH = 12;
    const grad = ictx.createLinearGradient(left, 0, left + S, 0);
    for (let k = 0; k <= 32; k += 1) {
      const [r, g, b] = colourAt(name, k / 32);
      grad.addColorStop(k / 32, `rgb(${r},${g},${b})`);
    }
    ictx.fillStyle = grad;
    ictx.fillRect(left, cbTop, S, cbH);
    ictx.strokeStyle = c.divider;
    ictx.strokeRect(left + 0.5, cbTop + 0.5, S - 1, cbH - 1);
    ictx.strokeStyle = c.text;
    colourbarTicks(rg, S).forEach(([v, label], k) => {
      const x = left + Math.min(1, Math.max(0, norm(v, rg))) * S;
      ictx.beginPath();
      ictx.moveTo(x, cbTop + cbH);
      ictx.lineTo(x, cbTop + cbH + 4);
      ictx.stroke();
      imgLabels.tex(`cb${k}`, label, x, cbTop + cbH + 5, { ax: x < left + 10 ? 0 : x > left + S - 10 ? 1 : 0.5, ay: 0 });
    });
    captionLines(W).forEach((line, k) => imgLabels.tex(`cap${k}`, line, W / 2, cbTop + cbH + 23 + LINE * k, { ax: 0.5, ay: 0 }));
    imgLabels.end();
  }

  // Overlays on the image: lensed rings (ray traced) and the shadow edge, with a legend.
  function drawOverlays(X, Y, left, top, S) {
    const keys = ["ph", "isco", "hor", "sh"].filter((k) => state.ov[k]);
    if (!keys.length) return;
    const tr = keys.some((k) => k !== "sh") ? rings() : null;
    const sh = state.ov.sh ? shadow() : null;
    ictx.save();
    ictx.beginPath();
    ictx.rect(left, top, S, S);
    ictx.clip();
    ictx.lineJoin = "round";
    ictx.lineCap = "round";
    const stroke = (path, { colour, dash }, width = 1.75) => {
      ictx.setLineDash([]);
      ictx.strokeStyle = "rgba(0, 0, 0, 0.6)";
      ictx.lineWidth = width + 2.25;
      ictx.stroke(path);
      ictx.setLineDash(dash || []);
      ictx.strokeStyle = colour;
      ictx.lineWidth = width;
      ictx.stroke(path);
      ictx.setLineDash([]);
    };
    const segments = (segs) => {
      const path = new Path2D();
      for (let q = 0; q < segs.length; q += 4) {
        path.moveTo(X(segs[q]), Y(segs[q + 1]));
        path.lineTo(X(segs[q + 2]), Y(segs[q + 3]));
      }
      return path;
    };
    for (const k of ["hor", "ph", "isco"]) {
      if (!state.ov[k] || !tr) continue;
      stroke(segments(tr[k].second), OVERLAY[k], 1.25); // secondary image, where visible
      stroke(segments(tr[k].direct), OVERLAY[k]);
    }
    if (sh) {
      const cam = 1 + 2 / (index.rcam || 1000);
      const path = new Path2D();
      sh.pts.forEach(([al, be], q) => (q ? path.lineTo(X(al / cam), Y(be / cam)) : path.moveTo(X(al / cam), Y(be / cam))));
      stroke(path, OVERLAY.sh);
    }
    ictx.restore();

    // legend, bottom left inside the image
    const a = derived.a;
    const wait = tr ? "" : "\\ \\ (\\text{tracing}\\ldots)";
    const text = {
      ph: `r_{\\rm ph} = ${photonOrbit(a, 1).toFixed(2)}${wait}`,
      isco: `r_{\\rm ISCO} = ${iscoRadius(a).toFixed(2)}${wait}`,
      hor: `r_+ = ${horizon(a).toFixed(2)}${wait}`,
      sh: sh ? `\\bar R_{\\rm sh} = ${sh.mean.toFixed(2)}` : "",
    };
    const rowH = 18;
    const boxW = 34 + Math.max(...keys.map((k) => texWidth(ictx, text[k]))) + 8;
    const boxH = rowH * keys.length + 8;
    const bx = left + 6;
    const by = top + S - 6 - boxH;
    ictx.fillStyle = "rgba(0, 0, 0, 0.55)";
    ictx.fillRect(bx, by, boxW, boxH);
    keys.forEach((k, q) => {
      const y = by + 4 + rowH * (q + 0.5);
      const path = new Path2D();
      path.moveTo(bx + 6, y);
      path.lineTo(bx + 28, y);
      stroke(path, OVERLAY[k]);
      imgLabels.tex(`leg-${k}`, text[k], bx + 34, y, { ax: 0, ay: 0.5, cls: "on-image" });
    });
  }

  // ---- spectrum: log-log νL_ν vs E, one axis
  let specLayout = null;
  const LEGEND = ["\\text{ipole image (relativistic)}", "\\text{same disk, flat space, no shifts}"];
  function legendRows(width) {
    const total = LEGEND.reduce((sum, label) => sum + 28 + texWidth(sctx, label) + 18, 0);
    return total <= width - 52 ? 1 : 2;
  }

  function drawSpectrum(hoverX) {
    const [W, H] = sizeCanvas(specCanvas, sctx, (w) => (w * 11) / 16 + 16 * (legendRows(w) - 1));
    const c = colours();
    sctx.clearRect(0, 0, W, H);
    specLabels.begin();
    if (!derived) {
      specLabels.end();
      return;
    }
    const sp = derived.spectrum;
    const rows = legendRows(W);
    const left = 52;
    const right = 12;
    const top = 30 + 16 * (rows - 1);
    const bottom = 38;
    const pw = W - left - right;
    const ph = H - top - bottom;
    const ymax = Math.max(...sp.rel, ...sp.cls);
    const y0 = Math.floor(Math.log10(ymax)) - 3;
    const y1 = Math.log10(ymax) + 0.25;
    const x0 = Math.log10(sp.E[0]);
    const x1 = Math.log10(sp.E[sp.E.length - 1]);
    const X = (e) => left + ((Math.log10(e) - x0) / (x1 - x0)) * pw;
    const Y = (v) => top + (1 - (Math.log10(Math.max(v, 1e-300)) - y0) / (y1 - y0)) * ph;
    specLayout = { left, pw, X, x0, x1 };

    // grid and decade ticks
    sctx.strokeStyle = c.grid;
    sctx.lineWidth = 1;
    for (let e = Math.ceil(x0); e <= x1; e += 1) {
      const x = X(10 ** e);
      sctx.beginPath();
      sctx.moveTo(x, top);
      sctx.lineTo(x, top + ph);
      sctx.stroke();
      specLabels.tex(`x${e}`, `10^{${e}}`, x, top + ph + 4, { ax: 0.5, ay: 0 });
    }
    for (let e = Math.ceil(y0); e <= y1; e += 1) {
      const y = Y(10 ** e);
      sctx.beginPath();
      sctx.moveTo(left, y);
      sctx.lineTo(left + pw, y);
      sctx.stroke();
      specLabels.tex(`y${e}`, `10^{${e}}`, left - 5, y, { ax: 1, ay: 0.5 });
    }
    sctx.strokeStyle = c.divider;
    sctx.strokeRect(left + 0.5, top + 0.5, pw - 1, ph - 1);
    specLabels.tex("xtitle", "\\text{photon energy } E\\ \\ [\\mathrm{keV}]", left + pw / 2, top + ph + 21, { ax: 0.5, ay: 0 });
    specLabels.tex("ytitle", "\\nu L_\\nu = 4\\pi D^2\\,\\nu F_\\nu\\ \\ [\\mathrm{erg\\,s^{-1}}]", 11, top + ph / 2, { rotate: -90 });

    // selected energy
    const Esel = Math.pow(10, state.logE);
    if (Esel < sp.E[0] || Esel > sp.E[sp.E.length - 1]) {
      const below = Esel < sp.E[0];
      specLabels.tex(
        "esel",
        below ? `\\blacktriangleleft\\ E = ${fmtETex(Esel)}` : `E = ${fmtETex(Esel)}\\ \\blacktriangleright`,
        below ? left + 6 : left + pw - 6,
        top + 6,
        { ax: below ? 0 : 1, ay: 0 },
      );
    } else {
      sctx.strokeStyle = c.text;
      sctx.setLineDash([2, 3]);
      sctx.beginPath();
      sctx.moveTo(X(Esel), top);
      sctx.lineTo(X(Esel), top + ph);
      sctx.stroke();
      sctx.setLineDash([]);
    }

    // curves: ipole (solid, accent) and no relativistic effects (dashed, muted)
    const line = (vals, colour, dash) => {
      sctx.save();
      sctx.beginPath();
      sctx.rect(left, top, pw, ph);
      sctx.clip();
      sctx.strokeStyle = colour;
      sctx.lineWidth = 2;
      sctx.setLineDash(dash);
      sctx.beginPath();
      vals.forEach((v, k) => (k ? sctx.lineTo(X(sp.E[k]), Y(v)) : sctx.moveTo(X(sp.E[k]), Y(v))));
      sctx.stroke();
      sctx.restore();
    };
    line(sp.cls, c.text, [6, 4]);
    line(sp.rel, c.accent, []);

    // legend (always present for two series), above the plot
    let lx = left;
    let ly = 14;
    [
      [LEGEND[0], c.accent, []],
      [LEGEND[1], c.text, [6, 4]],
    ].forEach(([label, colour, dash], k) => {
      sctx.strokeStyle = colour;
      sctx.lineWidth = 2;
      sctx.setLineDash(dash);
      sctx.beginPath();
      sctx.moveTo(lx, ly);
      sctx.lineTo(lx + 22, ly);
      sctx.stroke();
      sctx.setLineDash([]);
      specLabels.tex(`leg${k}`, label, lx + 28, ly, { ax: 0, ay: 0.5, cls: "ink" });
      if (rows === 1) lx += 28 + texWidth(sctx, label) + 18;
      else ly += 16;
    });

    // hover crosshair
    if (hoverX !== undefined && hoverX >= left && hoverX <= left + pw) {
      const lx2 = x0 + ((hoverX - left) / pw) * (x1 - x0);
      const k = Math.round(((lx2 - x0) / (x1 - x0)) * (sp.E.length - 1));
      sctx.strokeStyle = c.ink;
      sctx.lineWidth = 1;
      sctx.beginPath();
      sctx.moveTo(X(sp.E[k]), top);
      sctx.lineTo(X(sp.E[k]), top + ph);
      sctx.stroke();
      for (const [v, colour] of [[sp.rel[k], c.accent], [sp.cls[k], c.text]]) {
        sctx.fillStyle = colour;
        sctx.strokeStyle = c.bg;
        sctx.lineWidth = 2;
        sctx.beginPath();
        sctx.arc(X(sp.E[k]), Y(v), 4.5, 0, 2 * Math.PI);
        sctx.fill();
        sctx.stroke();
      }
      showTip(
        $("disk-spectrum-tip"),
        `\\(E = ${fmtETex(sp.E[k])}\\)<br><span class="tip-swatch solid"></span>ipole: \\(\\nu L_\\nu = ${sciTex(sp.rel[k], 3)}\\ \\mathrm{erg\\,s^{-1}}\\)` +
          `<br><span class="tip-swatch dashed"></span>flat: \\(\\nu L_\\nu = ${sciTex(sp.cls[k], 3)}\\ \\mathrm{erg\\,s^{-1}}\\)`,
        X(sp.E[k]),
        Math.min(Y(sp.rel[k]), Y(sp.cls[k])),
        W,
      );
    } else {
      hideTip($("disk-spectrum-tip"));
    }
    specLabels.end();
  }

  function showTip(tip, html, x, y, W) {
    TT.html(tip, html);
    tip.hidden = false;
    const tw = tip.offsetWidth;
    tip.style.left = `${Math.min(Math.max(4, x + 12), W - tw - 4)}px`;
    tip.style.top = `${Math.max(4, y - tip.offsetHeight - 8)}px`;
  }
  const hideTip = (tip) => {
    tip.hidden = true;
  };

  // ------------------------------------------------------------ readouts

  const setStatus = (html) => TT.html($("disk-status"), html);

  function updateReadouts() {
    const d = derived;
    const sc = d.sc;
    const eta = 1 - iscoEnergy(d.a);
    const L = eta * sc.Mdot * CL * CL;
    $("disk-rplus").textContent = horizon(d.a).toFixed(3);
    $("disk-rph").textContent = photonOrbit(d.a, 1).toFixed(3);
    $("disk-risco").textContent = d.risco.toFixed(3);
    $("disk-rsh").textContent = shadow().mean.toFixed(3);
    $("disk-eta").textContent = eta.toFixed(3);
    $("disk-mdot").textContent = sci((sc.Mdot * YEAR) / MSUN, 3);
    $("disk-lum").textContent = sci(L, 3);
    $("disk-lum-edd").textContent = sci(L / sc.LEdd, 2);
    $("disk-tmax").textContent = `${sci(d.Tpeak, 3)} at ${d.rpeak.toFixed(2)}`;
    $("disk-ktc").textContent = fmtE((KBOL * state.fcol * d.Tpeak) / KEV);
    $("disk-grange").textContent = `${d.gmin.toFixed(2)} – ${d.gmax.toFixed(2)}`;
    $("disk-M-label").textContent = sci(Math.pow(10, state.logM), 3);
    $("disk-mdot-label").textContent = sci(Math.pow(10, state.logMdot), 3);
    $("disk-E-label").textContent = fmtE(Math.pow(10, state.logE));
    const peak = d.spectrum.E[d.spectrum.rel.indexOf(Math.max(...d.spectrum.rel))];
    setStatus(
      `ipole map \\(a_* = ${d.a}\\), \\(i = ${index.incls[state.ii]}^\\circ\\): disk from the ISCO (\\(r = ${d.risco.toFixed(2)}\\,${UNIT_GM}\\)) ` +
        `to \\(r = ${index.r_out}\\,${UNIT_GM}\\), redshift \\(${d.gmin.toFixed(2)} \\le g \\le ${d.gmax.toFixed(2)}\\); ` +
        `the spectrum peaks at \\(E = ${fmtETex(peak)}\\). Hover the image${moreOpen ? " or the spectrum" : ""} to read values.`,
    );
  }

  // ------------------------------------------------------------ UI

  let physicsDirty = true;
  let pending = false;
  function redraw() {
    if (pending) return;
    pending = true;
    requestAnimationFrame(async () => {
      pending = false;
      const got = await ensureMaps();
      if (got === "stale") return; // a newer choice was made while this map loaded; its redraw draws
      if (got !== "ok") {
        derived = null;
        drawImage(got);
        if (moreOpen) drawSpectrum();
        return;
      }
      if (physicsDirty) {
        derive();
        physicsDirty = false;
      }
      drawImage();
      if (moreOpen) drawSpectrum();
      updateReadouts();
      drawn = `${mapsKey}|${moreOpen}|${JSON.stringify(state)}`;
    });
  }
  let drawn = ""; // what the last complete redraw showed (for tests)
  const touchPhysics = () => {
    physicsDirty = true;
    redraw();
  };

  async function loadFile(file) {
    if (cache.has(file)) return cache.get(file);
    if (loading.has(file)) return loading.get(file);
    const job = fetchMaps(file);
    loading.set(file, job);
    try {
      return await job;
    } finally {
      loading.delete(file);
    }
  }
  const loading = new Map();
  async function fetchMaps(file) {
    const res = await fetch(DATA + file, { cache: "no-cache" });
    if (!res.ok) throw new Error(`${file}: HTTP ${res.status}`);
    let buf = await res.arrayBuffer();
    const head = new Uint8Array(buf, 0, 2);
    if (head[0] === 0x1f && head[1] === 0x8b) {
      // gzip, unless the server already decoded it
      buf = await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
    }
    const n = index.npix * index.npix;
    const u = new Uint16Array(buf);
    if (u.length !== 3 * n) throw new Error(`${file}: unexpected size`);
    const g = new Float32Array(n);
    const r = new Float32Array(n);
    const mu = new Float32Array(n);
    for (let k = 0; k < n; k += 1) {
      g[k] = (u[k] / 65535) * index.ranges.g;
      r[k] = (u[n + k] / 65535) * index.ranges.r;
      mu[k] = (u[2 * n + k] / 65535) * index.ranges.mu;
    }
    const m = { g, r, mu };
    cache.set(file, m);
    return m;
  }

  // Makes `maps` the ipole maps of the chosen (a*, i). Returns "ok"; "stale" if the choice changed
  // while they loaded (then nothing is drawn: the newer choice's own redraw draws); or the message to
  // show if they are missing or could not be loaded.
  let mapsKey = null;
  const currentKey = () =>
    `a${index.spins[state.ai] >= 0 ? "+" : ""}${index.spins[state.ai].toFixed(3)}_i${String(index.incls[state.ii]).padStart(2, "0")}`;
  async function ensureMaps() {
    const key = currentKey();
    if (mapsKey === key) return "ok";
    const file = index.files[key];
    if (!file) {
      maps = null;
      mapsKey = null;
      const msg = `The ipole map for \\(a_* = ${index.spins[state.ai]}\\), \\(i = ${index.incls[state.ii]}^\\circ\\) has not been rendered.`;
      setStatus(msg);
      return msg;
    }
    if (!cache.has(file)) setStatus("Loading the ipole map…");
    try {
      const m = await loadFile(file);
      if (currentKey() !== key) return "stale";
      maps = m;
      mapsKey = key;
      physicsDirty = true;
      return "ok";
    } catch (error) {
      if (currentKey() !== key) return "stale";
      maps = null;
      mapsKey = null;
      const msg = `Could not load the ipole map (${error.message}).`;
      setStatus(msg);
      return msg;
    }
  }

  // Slider + number box. The slider may hold a transformed value (log10, grid index).
  function bind(key, { toBox, fromBox, digits = 3, physics = true }) {
    const range = $(`disk-${key}`);
    const box = $(`disk-${key}-num`);
    const set = (value, from) => {
      const min = parseFloat(range.min);
      const max = parseFloat(range.max);
      state[key] = Math.min(max, Math.max(min, value));
      if (from !== range) range.value = state[key];
      range.style.setProperty("--fill", `${(100 * (state[key] - min)) / (max - min)}%`);
      if (from !== box) box.value = toBox ? toBox(state[key]) : state[key].toFixed(digits);
      if (physics) touchPhysics();
      else redraw();
    };
    range.addEventListener("input", () => set(parseFloat(range.value), range));
    box.addEventListener("change", () => {
      const v = fromBox ? fromBox(box.value) : parseFloat(box.value);
      if (Number.isFinite(v)) set(v, null);
      else box.value = toBox ? toBox(state[key]) : state[key].toFixed(digits);
    });
    return set;
  }

  const nearestIndex = (list, v) => list.reduce((best, x, k) => (Math.abs(x - v) < Math.abs(list[best] - v) ? k : best), 0);
  const sig = (x, n) => String(+x.toPrecision(n));

  // Button groups for one state key (the "show" buttons are split between the panel and the
  // collapsible part, so a key may have buttons in several groups: [data-seg="key"]).
  function segmented(key, physics) {
    const buttons = root.querySelectorAll(`[data-seg="${key}"] button`);
    const select = (value) => {
      state[key] = isNaN(+value) ? value : +value;
      buttons.forEach((b) => {
        const on = b.dataset.value === String(value);
        b.classList.toggle("active", on);
        b.setAttribute("aria-pressed", String(on));
      });
      if (key === "show") root.querySelector('[data-seg="scale"]').hidden = !(value === "inu" || value === "bol");
      if (physics) touchPhysics();
      else redraw();
    };
    buttons.forEach((b) => b.addEventListener("click", () => select(b.dataset.value)));
    return select;
  }

  // Hover on the image: read one pixel.
  imgCanvas.addEventListener("mousemove", (ev) => {
    if (!layout || !derived) return;
    const rect = imgCanvas.getBoundingClientRect();
    const x = ev.clientX - rect.left;
    const y = ev.clientY - rect.top;
    const { left, top, S } = layout;
    const tip = $("disk-image-tip");
    if (x < left || x >= left + S || y < top || y >= top + S) return hideTip(tip);
    const N = index.npix;
    const i = Math.floor(((x - left) / S) * N);
    const j = Math.floor(((y - top) / S) * N);
    const k = j * N + i;
    const al = ((i + 0.5) / N - 0.5) * index.fov;
    const be = (0.5 - (j + 0.5) / N) * index.fov;
    let html = `\\(\\alpha = ${al.toFixed(1)},\\ \\beta = ${be.toFixed(1)}\\ \\ [${UNIT_GM}]\\)<br>`;
    if (!(derived.Tobs[k] > 0)) {
      html += "no disk emission on this ray";
    } else {
      const nu = (Math.pow(10, state.logE) * KEV) / HPL;
      html +=
        `emitted at \\(r = ${maps.r[k].toFixed(2)}\\,${UNIT_GM}\\)<br>\\(g = ${maps.g[k].toFixed(3)},\\ \\cos\\theta_{\\rm em} = ${maps.mu[k].toFixed(2)}\\)<br>` +
        `\\(I_\\nu = ${sciTex(derived.wt[k] * planck(nu, derived.Tobs[k]), 3)}\\ \\mathrm{erg\\,s^{-1}\\,cm^{-2}\\,Hz^{-1}\\,sr^{-1}}\\)`;
    }
    showTip(tip, html, x, y, rect.width);
  });
  imgCanvas.addEventListener("mouseleave", () => hideTip($("disk-image-tip")));
  specCanvas.addEventListener("mousemove", (ev) => {
    if (!derived) return;
    const rect = specCanvas.getBoundingClientRect();
    drawSpectrum(ev.clientX - rect.left);
  });
  specCanvas.addEventListener("mouseleave", () => drawSpectrum());

  // The collapsible part: spectrum, more settings and readouts (collapsed at first).
  function setMore(open) {
    moreOpen = open;
    const more = $("disk-more");
    const toggle = $("disk-more-toggle");
    more.classList.toggle("open", open);
    if (open) more.removeAttribute("inert");
    else more.setAttribute("inert", "");
    toggle.setAttribute("aria-expanded", String(open));
    if (open) redraw();
  }

  async function init() {
    try {
      const res = await fetch(`${DATA}index.json`, { cache: "no-cache" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      index = await res.json();
    } catch (error) {
      setStatus(`Could not load the ipole maps (${error.message}).`);
      return;
    }
    if (!("DecompressionStream" in window)) {
      setStatus("This browser cannot unpack the ipole maps (it lacks DecompressionStream); please use a recent browser.");
      return;
    }
    $("disk-ai").max = index.spins.length - 1;
    $("disk-ii").max = index.incls.length - 1;
    const pick = (list, v, fallback) => (list.indexOf(v) >= 0 ? list.indexOf(v) : Math.max(0, list.indexOf(fallback)));
    state.ai = pick(index.spins, VIEW.a, index.default.a);
    state.ii = pick(index.incls, VIEW.i, index.default.i);

    bind("ai", { toBox: (k) => index.spins[k].toFixed(3), fromBox: (s) => nearestIndex(index.spins, parseFloat(s)) })(state.ai, null);
    bind("ii", { toBox: (k) => String(index.incls[k]), fromBox: (s) => nearestIndex(index.incls, parseFloat(s)) })(state.ii, null);
    const setM = bind("logM", { toBox: (v) => sig(Math.pow(10, v), 3), fromBox: (s) => Math.log10(parseFloat(s)) });
    const setMdot = bind("logMdot", { toBox: (v) => sig(Math.pow(10, v), 3), fromBox: (s) => Math.log10(parseFloat(s)) });
    const setE = bind("logE", { toBox: (v) => sig(Math.pow(10, v), 3), fromBox: (s) => Math.log10(parseFloat(s)), physics: false });
    bind("fcol", { digits: 2 })(state.fcol, null);
    setM(state.logM, null);
    setMdot(state.logMdot, null);
    setE(state.logE, null);

    segmented("show", false)(state.show);
    segmented("scale", false)(state.scale);
    segmented("limb", true)(state.limb);

    root.querySelectorAll("[data-disk-preset]").forEach((btn) =>
      btn.addEventListener("click", () => {
        const p = btn.dataset.diskPreset;
        if (p === "xrb") {
          setM(1, null);
          setMdot(-1, null);
          setE(0, null);
        } else if (p === "agn") {
          setM(8, null);
          setMdot(-1, null);
          setE(-2, null);
        } else if (p === "peak" && derived) {
          const sp = derived.spectrum;
          setE(Math.log10(sp.E[sp.rel.indexOf(Math.max(...sp.rel))]), null);
        }
      }),
    );

    root.querySelectorAll("[data-overlay]").forEach((btn) =>
      btn.addEventListener("click", () => {
        const k = btn.dataset.overlay;
        state.ov[k] = !state.ov[k];
        btn.classList.toggle("active", state.ov[k]);
        btn.setAttribute("aria-pressed", String(state.ov[k]));
        redraw();
      }),
    );

    $("disk-more-toggle").addEventListener("click", () => setMore(!moreOpen));
    setMore(false);

    document.addEventListener("themechange", redraw);
    if (window.ResizeObserver) {
      const ro = new ResizeObserver(redraw);
      ro.observe(imgCanvas);
      ro.observe(specCanvas);
    }
    window.addEventListener("resize", redraw);
    TT.onReady(redraw); // MathJax has loaded: LaTeX labels and status
    touchPhysics();
  }

  init();

  // Exposed for checking numbers from the browser console.
  window.Disk = {
    state, iscoRadius, iscoEnergy, krolikc, temperature, scales, planck, pixelValue,
    horizon, photonOrbit, crossings, crossX, criticalCurve, contour, carlsonRF, setMore,
    get derived() { return derived; }, get maps() { return maps; }, get index() { return index; },
    get drawn() { return drawn; }, get key() { return mapsKey; }, get rings() { return traced.get(mapsKey) || null; },
  };
})();
