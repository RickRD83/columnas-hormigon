/* ==========================================================================
 * columnas_motor.js — Motor Matemático y Normativo Unificado (Fuente Única)
 * Referencias: NEC-SE-HM 2015, ACI 318-25 y procedimientos académicos.
 * 100% offline, sin dependencias externas, compatible con GitHub Pages.
 * ========================================================================== */
(function(global) {
  'use strict';

  const ES = 200000; // MPa (ACI 318-25 20.2.2.2)
  const ECU = 0.003; // Deformación última del hormigón (ACI 318-25 22.2.2.1)
  const COMMERCIAL_DIAMS_DEFAULT = [12, 14, 16, 18, 20, 22, 25, 28, 32];

  const STATES = {
    CUMPLE: 'CUMPLE',
    NO_CUMPLE: 'NO_CUMPLE',
    PENDIENTE: 'PENDIENTE',
    NO_APLICA: 'NO_APLICA'
  };

  function stateLabel(st) {
    if (st === STATES.CUMPLE) return 'Cumple';
    if (st === STATES.NO_CUMPLE) return 'No cumple';
    if (st === STATES.PENDIENTE) return 'Pendiente de evaluación';
    if (st === STATES.NO_APLICA) return 'No aplica';
    return String(st || '—');
  }

  function stateTone(st) {
    if (st === STATES.CUMPLE) return 'ok';
    if (st === STATES.NO_CUMPLE) return 'fail';
    if (st === STATES.PENDIENTE) return 'warn';
    return 'info';
  }

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const barArea = d => (d > 0 ? (Math.PI * d * d) / 4 : 0);

  function calcBeta1(fc) {
    if (fc <= 28) return 0.85;
    if (fc >= 55) return 0.65;
    return 0.85 - (0.05 * (fc - 28)) / 7;
  }

  function calcPhi(et, ey, isSpiral) {
    const phiComp = isSpiral ? 0.75 : 0.65;
    if (et <= ey) return phiComp;
    if (et >= ey + 0.003) return 0.90;
    return phiComp + (0.90 - phiComp) * ((et - ey) / 0.003);
  }

  function validateBaseInputs(raw) {
    const errors = [];
    const warnings = [];
    const num = (k, def) => {
      const v = Number(raw[k]);
      return Number.isFinite(v) ? v : def;
    };
    const fc = num('fc', NaN);
    const fy = num('fy', NaN);
    const lu = num('lu', NaN);
    const r = num('r', 40);
    const de = num('de', 10);
    const dagg = num('dagg', 19);
    const pu = num('pu', 0);
    const mu = num('mu', 0);

    if (!Number.isFinite(fc) || fc < 14 || fc > 100) errors.push('La resistencia f\'c debe estar entre 14 MPa y 100 MPa.');
    if (!Number.isFinite(fy) || fy < 240 || fy > 600) errors.push('La fluencia fy debe estar entre 240 MPa y 600 MPa.');
    if (!Number.isFinite(lu) || lu < 400 || lu > 25000) errors.push('La longitud libre lu debe estar entre 400 mm y 25000 mm.');
    if (!Number.isFinite(r) || r < 15 || r > 120) errors.push('El recubrimiento libre r debe estar entre 15 mm y 120 mm.');
    if (!Number.isFinite(de) || de < 6 || de > 20) errors.push('El diámetro de estribo Øe debe estar entre 6 mm y 20 mm.');
    if (!Number.isFinite(pu) || pu < 0) errors.push('La carga axial última Pu no puede ser negativa en este módulo de flexocompresión.');
    if (!Number.isFinite(mu) || mu < 0) errors.push('El momento último Mu debe ingresarse en magnitud positiva (kN·m).');
    if (raw.b !== undefined && raw.h !== undefined) {
      const b = num('b', NaN), h = num('h', NaN);
      if (!Number.isFinite(b) || b < 150 || !Number.isFinite(h) || h < 150) {
        errors.push('Las dimensiones b y h deben ser al menos 150 mm.');
      } else if (2 * (r + de + 16) >= Math.min(b, h)) {
        errors.push('El recubrimiento y estribo dejan un núcleo nulo o inválido para las dimensiones b × h dadas.');
      }
      if (Math.min(b, h) < 300) {
        warnings.push('Dimensión menor < 300 mm: para pórticos especiales sísmicos (NEC-SE-HM / ACI 318-25 §18.7.2.1) el lado mínimo es 300 mm.');
      }
    }
    return { valid: errors.length === 0, errors, warnings };
  }

  function layerSymbol(idx, total) {
    if (idx === 1) return 'A\'s';
    if (idx === total) return 'As';
    return 'As' + (idx - 1);
  }

  /**
   * Construye la disposición exacta de barras longitudinales y capas.
   * Evita duplicar barras de esquina y calcula el centroide ponderado real de cada capa.
   */
  function buildReinforcementSection(params) {
    const b = Number(params.b);
    const h = Number(params.h);
    const r = Number(params.r || 40);
    const de = Number(params.de || 10);
    const is4 = Number(params.caras) === 4;
    const d1 = Math.max(8, Number(params.d1 || 18));
    const d2 = is4 ? Math.max(8, Number(params.d2 || d1)) : d1;
    const nCara = Math.max(2, Math.round(Number(params.ncara || params.nCara || 2)));
    const nInterm = is4 ? Math.max(0, Math.round(Number(params.ninterm !== undefined ? params.ninterm : (params.nInterm || 0)))) : 0;

    const a1 = barArea(d1);
    const a2 = barArea(d2);

    // Coordenadas de centros cuando cada barra apoya contra la rama interna del estribo (r + de)
    const yCornerComp = r + de + d1 / 2;
    const yInnerComp = r + de + d2 / 2;
    const zCornerTop = r + de + d1 / 2;
    const zCornerBot = b - zCornerTop;
    const zInnerTop = r + de + d2 / 2;
    const zInnerBot = b - zInnerTop;

    const makeZsAlongB = count => {
      if (count <= 1) return [b / 2];
      const arr = [];
      for (let i = 0; i < count; i++) {
        arr.push(zCornerTop + (zCornerBot - zCornerTop) * (i / (count - 1)));
      }
      return arr;
    };

    const faceZs = makeZsAlongB(nCara);
    const numLayers = 2 + nInterm;
    const layers = [];
    const allBars = [];

    // Capa 1 (cara extrema derecha / superior de compresión)
    const buildExtremeLayer = (idx, isTensionFace) => {
      let c1 = 0, c2 = 0, sumA = 0, sumAY = 0;
      const bars = [];
      for (let i = 0; i < nCara; i++) {
        const isCorner = (i === 0 || i === nCara - 1);
        const useD1 = isCorner || !is4 || d1 === d2;
        const dia = useD1 ? d1 : d2;
        const area = useD1 ? a1 : a2;
        const yBar = isTensionFace
          ? (h - (r + de + dia / 2))
          : (r + de + dia / 2);
        if (useD1) c1++; else c2++;
        sumA += area;
        sumAY += area * yBar;
        const barObj = { z: faceZs[i], y: yBar, dia, area, isPrimary: useD1, isCorner };
        bars.push(barObj);
        allBars.push(barObj);
      }
      const yCentroid = sumA > 0 ? sumAY / sumA : (isTensionFace ? h - yCornerComp : yCornerComp);
      const parts = [];
      if (c1 > 0) parts.push(c1 + 'Ø' + d1);
      if (c2 > 0) parts.push(c2 + 'Ø' + d2);
      return {
        index: idx,
        sym: layerSymbol(idx, numLayers),
        y: yCentroid,
        area: sumA,
        n1: c1,
        n2: c2,
        desc: parts.join(' + '),
        bars
      };
    };

    layers.push(buildExtremeLayer(1, false));

    // Capas intermedias (2 barras por capa: una en cara superior zInnerTop y otra en inferior zInnerBot)
    for (let k = 1; k <= nInterm; k++) {
      const yMid = yCornerComp + (h - 2 * yCornerComp) * (k / (nInterm + 1));
      const useD1 = d2 === d1;
      const bTop = { z: zInnerTop, y: yMid, dia: d2, area: a2, isPrimary: useD1, isCorner: false };
      const bBot = { z: zInnerBot, y: yMid, dia: d2, area: a2, isPrimary: useD1, isCorner: false };
      allBars.push(bTop, bBot);
      layers.push({
        index: k + 1,
        sym: layerSymbol(k + 1, numLayers),
        y: yMid,
        area: 2 * a2,
        n1: useD1 ? 2 : 0,
        n2: useD1 ? 0 : 2,
        desc: '2Ø' + d2,
        bars: [bTop, bBot]
      });
    }

    // Última capa (cara extrema en tracción)
    layers.push(buildExtremeLayer(numLayers, true));

    const Ast = layers.reduce((s, L) => s + L.area, 0);
    const actualN1 = layers.reduce((s, L) => s + L.n1, 0);
    const actualN2 = layers.reduce((s, L) => s + L.n2, 0);
    const nTot = actualN1 + actualN2;
    const dbMax = actualN2 > 0 ? Math.max(d1, d2) : d1;
    const dbMin = actualN2 > 0 ? Math.min(d1, d2) : d1;

    // Separaciones libres y centro a centro en cara b y cara h
    const compBars = layers[0].bars;
    let sClearB = Infinity, hxB = 0;
    for (let i = 0; i < compBars.length - 1; i++) {
      const cc = Math.abs(compBars[i + 1].z - compBars[i].z);
      const cl = cc - compBars[i].dia / 2 - compBars[i + 1].dia / 2;
      if (cl < sClearB) sClearB = cl;
      if (cc > hxB) hxB = cc;
    }

    let sClearH = Infinity, hxH = 0;
    if (is4) {
      // Barras a lo largo de la cara superior (z ~ zCornerTop / zInnerTop)
      const ySeq = [yCornerComp];
      const dSeq = [d1];
      for (let k = 1; k <= nInterm; k++) {
        ySeq.push(yCornerComp + (h - 2 * yCornerComp) * (k / (nInterm + 1)));
        dSeq.push(d2);
      }
      ySeq.push(h - yCornerComp);
      dSeq.push(d1);
      for (let i = 0; i < ySeq.length - 1; i++) {
        const cc = ySeq[i + 1] - ySeq[i];
        const cl = cc - dSeq[i] / 2 - dSeq[i + 1] / 2;
        if (cl < sClearH) sClearH = cl;
        if (cc > hxH) hxH = cc;
      }
    } else {
      const cc = (h - yCornerComp) - yCornerComp;
      sClearH = cc - d1;
      hxH = cc;
    }

    const sLibreReal = is4 ? Math.min(sClearB, sClearH) : sClearB;
    const hxMax = is4 ? Math.max(hxB, hxH) : hxB;
    const dp = layers[0].y;
    const d = layers[layers.length - 1].y;
    const dt = Math.max(...allBars.map(br => br.y));
    const gammaExact = (h - 2 * dp) / h;

    const labelParts = [];
    if (actualN1 > 0) labelParts.push(actualN1 + 'Ø' + d1);
    if (actualN2 > 0) labelParts.push(actualN2 + 'Ø' + d2);

    return {
      dp, d, dt, gammaExact,
      layers, allBars,
      Ast, nTot, actualN1, actualN2,
      d1, d2, caras: is4 ? 4 : 2, nCara, nInterm,
      nBarsAlongB: nCara,
      nBarsAlongH: is4 ? (2 + nInterm) : 2,
      dbMax, dbMin,
      sClearB, sClearH, sLibreReal,
      hxB, hxH, hxMax,
      label: labelParts.join(' + ')
    };
  }

  /**
   * Evalúa equilibrio por compatibilidad de deformaciones para una profundidad de eje neutro c (mm).
   * Por defecto descuenta el hormigón desplazado (0.85*f'c*As) para barras dentro del bloque 'a',
   * garantizando continuidad exacta con Po cuando c -> infinito.
   */
  function evalSectionAtC(c, p, reinf, beta1, ey, opts) {
    const deductConcrete = !opts || opts.deductDisplacedConcrete !== false;
    const isSpiral = Boolean(p.trans === 'espiral' || p.isSpiral);
    const a = Math.min(beta1 * c, p.h);
    const Cc = (0.85 * p.fc * a * p.b) / 1000; // kN
    let Cs = 0, Ts = 0, sumFsM = 0;

    const layerRes = reinf.layers.map(L => {
      // Evaluamos cada barra individual de la capa por si combina diámetros con distinto y_j
      let layerF = 0, layerM = 0, epsSum = 0, fsSum = 0;
      L.bars.forEach(br => {
        const eps = ECU * (c - br.y) / c;
        const fs = clamp(eps * ES, -p.fy, p.fy);
        const displaced = (deductConcrete && br.y <= a && fs > 0) ? (0.85 * p.fc) : 0;
        const fNet = fs - displaced;
        const Fbar = (br.area * fNet) / 1000;
        layerF += Fbar;
        layerM += Fbar * ((p.h / 2 - br.y) / 1000);
        epsSum += eps;
        fsSum += fs;
      });
      const nB = L.bars.length || 1;
      const epsAvg = epsSum / nB;
      const fsAvg = fsSum / nB;
      if (layerF >= 0) Cs += layerF; else Ts += -layerF;
      sumFsM += layerM;
      return {
        index: L.index, sym: L.sym, y: L.y, desc: L.desc, area: L.area,
        eps: epsAvg, fs: fsAvg, F: layerF,
        state: layerF >= 0 ? 'Compresión' : 'Tracción'
      };
    });

    const Pn = Cc + Cs - Ts;
    const Mn = Cc * ((p.h / 2 - a / 2) / 1000) + sumFsM;
    const et = ECU * ((reinf.dt || reinf.d) - c) / c;
    const epsPrime = ECU * (c - reinf.dp) / c;
    const fsTens = clamp(et * ES, -p.fy, p.fy);
    const fsComp = clamp(epsPrime * ES, -p.fy, p.fy);
    const phi = calcPhi(et, ey, isSpiral);

    return {
      c, a, Cc, Cs, Ts, Pn, Mn,
      et, epsPrime, fsTens, fsComp,
      phi, phiMn: phi * Mn, phiPn: phi * Pn,
      layerRes
    };
  }

  function findPureBendingC(p, reinf, beta1, ey, opts) {
    let lo = 0.5, hi = p.h * 2.0;
    for (let i = 0; i < 65; i++) {
      const mid = (lo + hi) / 2;
      if (evalSectionAtC(mid, p, reinf, beta1, ey, opts).Pn > 0) hi = mid; else lo = mid;
    }
    return (lo + hi) / 2;
  }

  /**
   * Resuelve capacidad sobre la envolvente resistente de diseño:
   * 1) phiMnAtPu: capacidad de momento de diseño exacta al nivel de carga axial Pu.
   * 2) Intersección radial a excentricidad e = Mu / Pu.
   */
  function verifyDemandOnEnvelope(Pu, MuEff, p, reinf, beta1, ey, Po, phiPo, Pmax, opts) {
    const cPuro = findPureBendingC(p, reinf, beta1, ey, opts);
    const eqPuro = evalSectionAtC(cPuro, p, reinf, beta1, ey, opts);

    // Muestreo denso de c desde compresión alta hasta flexión pura
    const N = 90;
    const samples = [];
    const cHigh = p.h * 4.0;
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      const c = cHigh * Math.pow(cPuro / cHigh, t);
      const r = evalSectionAtC(c, p, reinf, beta1, ey, opts);
      samples.push({
        c, Pn: r.Pn, Mn: r.Mn, phi: r.phi,
        rawPhiPn: r.phiPn, rawPhiMn: r.phiMn,
        phiPn: Math.min(r.phiPn, Pmax),
        phiMn: r.phiPn > Pmax ? r.phiMn : r.phiMn
      });
    }

    // Encontrar c donde rawPhiPn(c) == Pmax (esquina derecha de la meseta horizontal)
    let cPlat = cHigh;
    for (let i = 0; i < samples.length - 1; i++) {
      if (samples[i].rawPhiPn >= Pmax && samples[i + 1].rawPhiPn <= Pmax) {
        let lo = samples[i + 1].c, hi = samples[i].c;
        for (let k = 0; k < 45; k++) {
          const mid = (lo + hi) / 2;
          if (evalSectionAtC(mid, p, reinf, beta1, ey, opts).phiPn > Pmax) hi = mid; else lo = mid;
        }
        cPlat = (lo + hi) / 2;
        break;
      }
    }
    const rPlat = evalSectionAtC(cPlat, p, reinf, beta1, ey, opts);
    const phiMnPlateau = rPlat.phiMn;

    // 1) Capacidad de momento phiMn(Pu) al nivel de carga axial Pu
    let phiMnAtPu = 0;
    let cAtPu = Infinity;
    if (Pu > Pmax + 1e-6) {
      phiMnAtPu = 0;
      cAtPu = Infinity;
    } else if (Math.abs(Pu - Pmax) <= 1e-6) {
      phiMnAtPu = phiMnPlateau;
      cAtPu = cPlat;
    } else if (Pu <= 1e-6) {
      phiMnAtPu = eqPuro.phiMn;
      cAtPu = cPuro;
    } else {
      // Buscar segmento por debajo de cPlat donde rawPhiPn cruza Pu (tomando el mayor phiMn si hubiera no-monotonía)
      let bestM = 0, bestC = cPlat;
      for (let i = 0; i < samples.length - 1; i++) {
        const s1 = samples[i], s2 = samples[i + 1];
        if ((s1.rawPhiPn >= Pu && s2.rawPhiPn <= Pu) || (s1.rawPhiPn <= Pu && s2.rawPhiPn >= Pu)) {
          let lo = Math.min(s1.c, s2.c), hi = Math.max(s1.c, s2.c);
          const inc = s2.rawPhiPn < s1.rawPhiPn;
          for (let k = 0; k < 50; k++) {
            const mid = (lo + hi) / 2;
            const val = evalSectionAtC(mid, p, reinf, beta1, ey, opts).phiPn;
            if (inc ? (val > Pu) : (val < Pu)) hi = mid; else lo = mid;
          }
          const cMid = (lo + hi) / 2;
          const rMid = evalSectionAtC(cMid, p, reinf, beta1, ey, opts);
          if (rMid.phiMn >= bestM) {
            bestM = rMid.phiMn;
            bestC = cMid;
          }
        }
      }
      phiMnAtPu = bestM;
      cAtPu = bestC;
    }

    // 2) Intersección radial a excentricidad eDisM = MuEff / Pu
    let radialPhiPn = 0, radialPhiMn = 0, radialC = cPuro, radialPhi = 0.90, capped = false;
    if (Pu <= 1e-6) {
      radialPhiPn = 0;
      radialPhiMn = eqPuro.phiMn;
      radialC = cPuro;
      radialPhi = eqPuro.phi;
    } else if (MuEff <= 1e-6) {
      radialPhiPn = Pmax;
      radialPhiMn = 0;
      radialC = Infinity;
      radialPhi = p.trans === 'espiral' ? 0.75 : 0.65;
      capped = true;
    } else {
      const eM = MuEff / Pu; // m
      let lo = cPuro, hi = p.h * 8;
      for (let k = 0; k < 60; k++) {
        const mid = (lo + hi) / 2;
        const r = evalSectionAtC(mid, p, reinf, beta1, ey, opts);
        if (r.Mn - r.Pn * eM > 0) lo = mid; else hi = mid;
      }
      radialC = (lo + hi) / 2;
      const rSol = evalSectionAtC(radialC, p, reinf, beta1, ey, opts);
      radialPhi = rSol.phi;
      if (rSol.phiPn > Pmax) {
        capped = true;
        radialPhiPn = Pmax;
        radialPhiMn = Pmax * eM;
      } else {
        radialPhiPn = rSol.phiPn;
        radialPhiMn = rSol.phiMn;
      }
    }

    const dcAxial = Pmax > 0 ? Pu / Pmax : Infinity;
    const dcRadial = Pu > 1e-6
      ? (radialPhiPn > 0 ? Pu / radialPhiPn : Infinity)
      : (eqPuro.phiMn > 0 ? MuEff / eqPuro.phiMn : (MuEff === 0 ? 0 : Infinity));
    const dcMomentAtPu = Pu > Pmax + 1e-6
      ? Infinity
      : (phiMnAtPu > 1e-6 ? MuEff / phiMnAtPu : (MuEff <= 1e-6 ? 0 : Infinity));

    const insideEnvelope = (Pu <= Pmax + 1e-6) && (MuEff <= phiMnAtPu + 1e-4) && (dcRadial <= 1.0001);

    return {
      insideEnvelope,
      state: insideEnvelope ? STATES.CUMPLE : STATES.NO_CUMPLE,
      phiPn: radialPhiPn,
      phiMn: radialPhiMn,
      phiMnAtPu,
      cAtPu,
      c: radialC,
      phi: radialPhi,
      capped,
      cPlat,
      phiMnPlateau,
      dcAxial,
      dcRadial,
      dcMomentAtPu,
      dcGov: Math.max(dcAxial, dcRadial)
    };
  }

  // ==========================================================================
  // Reconstrucción Numérica de Diagramas Adimensionales (Ref. ACI R3-60 / R4-60)
  // ==========================================================================
  function evalAciDim(cOverH, gamma, rho, fcAb, fyAb) {
    const fca = fcAb || 21;
    const fya = fyAb || 420;
    const a = Math.min(calcBeta1(fca) * cOverH, 1.0);
    const kc = 0.85 * a;
    const mc = kc * (0.5 - a / 2);
    const ys = [(1 - gamma) / 2, 0.5, (1 + gamma) / 2];
    const ws = [3 / 8, 2 / 8, 3 / 8];
    let ks = 0, ms = 0;
    for (let i = 0; i < 3; i++) {
      const eps = ECU * (cOverH - ys[i]) / cOverH;
      const fs = clamp(eps * ES, -fya, fya);
      const disp = (ys[i] <= a && fs > 0) ? (0.85 * fca) : 0;
      const fi = ws[i] * rho * ((fs - disp) / fca);
      ks += fi;
      ms += fi * (0.5 - ys[i]);
    }
    return { Kn: kc + ks, Rn: mc + ms };
  }

  function findAciZeroC(gamma, rho, fcAb, fyAb) {
    let lo = 0.01, hi = 1.2;
    for (let i = 0; i < 45; i++) {
      const mid = (lo + hi) / 2;
      if (evalAciDim(mid, gamma, rho, fcAb, fyAb).Kn > 0) hi = mid; else lo = mid;
    }
    return (lo + hi) / 2;
  }

  function solveAciKnAtRhoAndEcc(gamma, rho, eOverH, fcAb, fyAb) {
    const fca = fcAb || 21, fya = fyAb || 420;
    const Ko = 0.85 * (1 - rho) + rho * (fya / fca);
    const Kmax = 0.80 * Ko;
    if (eOverH <= 1e-6) return { Kn: Kmax, Rn: 0, Kmax, Ko };
    const cZero = findAciZeroC(gamma, rho, fca, fya);
    let lo = cZero, hi = 5.0;
    for (let i = 0; i < 50; i++) {
      const mid = (lo + hi) / 2;
      const pt = evalAciDim(mid, gamma, rho, fca, fya);
      if (pt.Rn - pt.Kn * eOverH > 0) lo = mid; else hi = mid;
    }
    const sol = evalAciDim((lo + hi) / 2, gamma, rho, fca, fya);
    const KnCap = Math.min(sol.Kn, Kmax);
    return { Kn: KnCap, Rn: KnCap * eOverH, rawKn: sol.Kn, Kmax, Ko };
  }

  function solveAciRhoCurveOnly(gamma, RnTarget, KnTarget, fcAb, fyAb) {
    const fca = fcAb || 21, fya = fyAb || 420;
    if (KnTarget <= 1e-6 && RnTarget <= 1e-6) return 0;
    const eTarget = KnTarget > 1e-6 ? RnTarget / KnTarget : 50;
    let lo = 0.0001, hi = 0.14;
    for (let i = 0; i < 45; i++) {
      const mid = (lo + hi) / 2;
      const cZero = findAciZeroC(gamma, mid, fca, fya);
      let cLo = cZero, cHi = 5.0;
      for (let j = 0; j < 42; j++) {
        const cMid = (cLo + cHi) / 2;
        const pt = evalAciDim(cMid, gamma, mid, fca, fya);
        if (pt.Rn - pt.Kn * eTarget > 0) cLo = cMid; else cHi = cMid;
      }
      const kSol = evalAciDim((cLo + cHi) / 2, gamma, mid, fca, fya).Kn;
      if (kSol < KnTarget) lo = mid; else hi = mid;
    }
    return (lo + hi) / 2;
  }

  function getBracketingGammas(g) {
    const gs = [0.6, 0.7, 0.8, 0.9];
    if (g <= 0.6) return [0.6, 0.7];
    if (g >= 0.9) return [0.8, 0.9];
    for (let i = 0; i < gs.length - 1; i++) {
      if (g >= gs[i] && g <= gs[i + 1]) return [gs[i], gs[i + 1]];
    }
    return [0.7, 0.8];
  }

  function evalAbacusDesign(b, h, p) {
    const Ag = b * h;
    const isR4 = p.fc > 24;
    const family = isR4 ? 'R4-60' : 'R3-60';
    const fcAb = isR4 ? 28 : 21;
    const fyAb = 420;
    const muUse = p.muMagnified !== undefined ? p.muMagnified : p.mu;
    const eReal = p.pu > 0 ? (muUse * 1000) / p.pu : 0;
    const eMin = 15 + 0.03 * h;
    const eDis = p.pu > 0 ? Math.max(eReal, eMin) : 0;
    const eOverH = h > 0 ? eDis / h : 0;
    const phiRef = p.d1Ref || 20;
    const dpEst = p.r + p.de + phiRef / 2;
    const gammaH = h - 2 * dpEst;
    const gamma = gammaH / h;
    const phiAssumed = p.trans === 'espiral' ? 0.75 : 0.65;
    const alphaAssumed = p.trans === 'espiral' ? 0.85 : 0.80;
    const Kn = p.pu > 0 ? (p.pu * 1000) / (phiAssumed * p.fc * Ag) : 0;
    const Rn = p.pu > 0 ? Kn * eOverH : (muUse * 1e6) / (0.90 * p.fc * Ag * h);

    const [g1, g2] = getBracketingGammas(gamma);
    const rho1 = solveAciRhoCurveOnly(g1, Rn, Kn, fcAb, fyAb);
    const rho2 = solveAciRhoCurveOnly(g2, Rn, Kn, fcAb, fyAb);
    const t = g2 !== g1 ? clamp((gamma - g1) / (g2 - g1), 0, 1) : 0;
    const rhoCurva = Math.max(0, rho1 + t * (rho2 - rho1));
    const rhoKmax = p.pu > 0 ? Math.max(0, (Kn / alphaAssumed - 0.85) / (p.fy / p.fc - 0.85)) : 0;
    const rhoCalc = Math.max(rhoCurva, rhoKmax);
    const rhoMin = p.rhoMin !== undefined ? p.rhoMin : 0.01;
    const adoptedMin = rhoCalc < rhoMin;
    const rhoReq = Math.max(rhoCalc, rhoMin);
    const AstReq = rhoReq * Ag;

    return {
      b, h, Ag, family, fcAb, fyAb,
      isReconstructed: true,
      methodNote: 'Reconstrucción numérica por compatibilidad de deformaciones (referencia académica tipo ' + family + ').',
      eReal, eMin, eDis, eOverH,
      dpEst, gammaH, gamma, Kn, Rn,
      g1, g2, rho1, rho2, rhoCurva, rhoKmax, rhoCalc, adoptedMin, rhoReq, AstReq
    };
  }

  // ==========================================================================
  // Esbeltez y Efectos de Segundo Orden (ACI 318-25 §6.2.5 y §6.6.4)
  // ==========================================================================
  function evalSlenderness(b, h, p) {
    const braced = (p.braced === 'si' || p.braced === 'arriostrado' || p.braced === true);
    const k = Number(p.k || 1.0);
    const lu = Number(p.lu || p.H || 3000);
    const rGiro = 0.30 * h; // Análisis alrededor del eje perpendicular al peralte h
    const rGiroWeak = 0.30 * Math.min(b, h);
    const lambda = (k * lu) / rGiro;
    const lambdaWeak = (k * lu) / rGiroWeak;

    // Convención ACI 318-25 §6.2.5.1(b): M1/M2 negativo en curvatura simple, positivo en doble curvatura
    const hasM1M2 = p.m1m2 !== undefined && p.m1m2 !== '' && p.m1m2 !== null && !Number.isNaN(Number(p.m1m2));
    const m1m2 = hasM1M2 ? clamp(Number(p.m1m2), -1, 1) : -0.5;
    const lambdaLim = braced ? Math.min(40, 34 + 12 * m1m2) : 22;
    const isShort = lambda <= lambdaLim;

    const Ec = 4700 * Math.sqrt(p.fc);
    const Ig = (b * Math.pow(h, 3)) / 12;
    const betaDns = Number.isFinite(Number(p.betaDns)) ? clamp(Number(p.betaDns), 0, 1) : 0.60;
    const EIeff = (0.40 * Ec * Ig) / (1 + betaDns); // ACI 318-25 Ec. 6.6.4.4.4a
    const Pc = (Math.PI * Math.PI * EIeff) / Math.pow(k * lu, 2) / 1000; // kN

    const eMin = 15 + 0.03 * h;
    const M2min = (p.pu * eMin) / 1000;
    const M2 = Math.max(p.mu, M2min);

    let state = STATES.CUMPLE;
    let magState = STATES.NO_APLICA;
    let Cm = 1.0;
    let deltaNs = 1.0;
    let Mc = M2;
    let reason = 'Columna corta en la dirección analizada (λ ≤ λ_lím); se desprecian efectos de segundo orden.';

    if (!isShort) {
      if (lambda > 100) {
        state = STATES.NO_CUMPLE;
        magState = STATES.NO_CUMPLE;
        reason = 'Esbeltez excesiva λ = ' + lambda.toFixed(2) + ' > 100 (ACI 318-25 §6.2.6): requiere análisis estructural completo de segundo orden o aumentar sección.';
      } else if (braced) {
        Cm = clamp(0.60 - 0.40 * m1m2, 0.40, 1.0);
        if (p.pu >= 0.75 * Pc) {
          state = STATES.NO_CUMPLE;
          magState = STATES.NO_CUMPLE;
          deltaNs = Infinity;
          reason = 'Inestabilidad por pandeo axial: Pu ≥ 0.75 Pc (' + (0.75 * Pc).toFixed(1) + ' kN). Aumente las dimensiones de la columna.';
        } else {
          deltaNs = Math.max(1.0, Cm / (1 - p.pu / (0.75 * Pc)));
          Mc = deltaNs * M2;
          if (!hasM1M2) {
            state = STATES.PENDIENTE;
            magState = STATES.PENDIENTE;
            reason = 'Columna esbelta (λ > λ_lím): se estimó δns con M1/M2 = -0.5 por defecto; confirme la relación real de momentos extremos M1/M2 y βdns.';
          } else {
            state = deltaNs <= 1.40 ? STATES.CUMPLE : STATES.NO_CUMPLE;
            magState = state;
            reason = deltaNs <= 1.40
              ? 'Columna esbelta arriostrada: momento amplificado Mc = δns·M2 calculado y aplicado (δns = ' + deltaNs.toFixed(3) + ' ≤ 1.40).'
              : 'Factor de amplificación δns = ' + deltaNs.toFixed(3) + ' > 1.40 (ACI 318-25 §6.2.6): aumente la rigidez de la sección.';
          }
        }
      } else {
        // Pórtico no arriostrado con λ > 22
        state = STATES.PENDIENTE;
        magState = STATES.PENDIENTE;
        reason = 'Columna esbelta en pórtico no arriostrado (λ = ' + lambda.toFixed(2) + ' > 22): requiere propiedades globales del entrepiso (ΣPu, ΣPc o índice de estabilidad Q) para amplificación δs.';
      }
    }

    // Chequeo de columna corta sísmica cautiva (lu < 4*min(b,h))
    const isCaptiveShort = lu < 4 * Math.min(b, h);

    return {
      braced, k, lu, rGiro, rGiroWeak, lambda, lambdaWeak,
      m1m2, hasM1M2, lambdaLim, isShort,
      Ec, Ig, betaDns, EIeff, Pc,
      eMin, M2min, M2, Cm, deltaNs, Mc,
      state, magState, reason,
      isCaptiveShort,
      weakAxisWarning: b < h && lambdaWeak > lambdaLim
    };
  }

  // ==========================================================================
  // Diseño y Detallado del Refuerzo Transversal (NEC-SE-HM 2015 / ACI 318-25)
  // ==========================================================================
  function evalTransverseConfig(b, h, p, reinf, deTry, sConfTry, legsXTry, legsYTry) {
    const normLevel = p.normativaTransversal || 'sismico_nec'; // 'sismico_nec' | 'sismico_aci318_25' | 'ordinario'
    const Ag = b * h;
    const fyt = Number(p.fyt || p.fy || 420);
    const lu = Number(p.lu || p.H || 3000);
    const bcY = b - 2 * p.r; // Dimensión núcleo paralela a b (perpendicular a ramas en dirección h)
    const bcX = h - 2 * p.r; // Dimensión núcleo paralela a h (perpendicular a ramas en dirección b)
    const Ach = bcX * bcY;
    const AbEst = barArea(deTry);

    const highAxial = (p.pu * 1000) > (0.30 * Ag * p.fc);
    const isSeismic = normLevel !== 'ordinario';
    const hxLim = isSeismic ? (highAxial ? 200 : 350) : 300;

    // Ramas mínimas por apoyo lateral y separación máxima hx entre ramas soportadas
    const minLegsByHxB = Math.max(2, Math.ceil((b - 2 * (p.r + deTry)) / hxLim) + 1);
    const minLegsByHxH = Math.max(2, Math.ceil((h - 2 * (p.r + deTry)) / hxLim) + 1);
    // Si Pu > 0.3*Ag*f'c en pórtico especial sísmico, toda barra perimetral debe tener soporte lateral (ACI 18.7.5.2f)
    const minLegsSupportX = (isSeismic && highAxial) ? reinf.nBarsAlongB : Math.min(reinf.nBarsAlongB, Math.max(2, minLegsByHxB));
    const minLegsSupportY = (isSeismic && highAxial && reinf.caras === 4) ? reinf.nBarsAlongH : Math.min(reinf.nBarsAlongH, Math.max(2, minLegsByHxH));

    const legsX = legsXTry !== undefined && legsXTry !== null ? Number(legsXTry) : minLegsSupportX;
    const legsY = legsYTry !== undefined && legsYTry !== null ? Number(legsYTry) : minLegsSupportY;

    // hx efectivo con las ramas dispuestas
    const hxEffB = legsX > 1 ? (b - 2 * (p.r + deTry)) / (legsX - 1) : b;
    const hxEffH = legsY > 1 ? (h - 2 * (p.r + deTry)) / (legsY - 1) : h;
    const hxEff = reinf.caras === 4 ? Math.max(hxEffB, hxEffH) : hxEffB;

    const Lo = isSeismic ? Math.max(h, b, lu / 6, 450) : 0;
    const so = clamp(100 + (350 - hxEff) / 3, 100, 150);
    const hMin = Math.min(b, h);
    const sConfLim = isSeismic
      ? Math.min(hMin / 4, 6 * reinf.dbMin, so, 100)
      : Math.min(16 * reinf.dbMin, 48 * deTry, hMin);
    const sCentralLim = isSeismic
      ? Math.min(6 * reinf.dbMax, 150)
      : Math.min(16 * reinf.dbMin, 48 * deTry, hMin);

    const sConf = sConfTry !== undefined && sConfTry !== null
      ? Number(sConfTry)
      : Math.max(50, Math.floor(sConfLim / 5) * 5);
    const sCentral = p.sCentralManual
      ? Number(p.sCentralManual)
      : Math.max(50, Math.floor(sCentralLim / 10) * 10);

    // Cálculo de Ash en ambas direcciones
    let AshReqX = 0, AshReqY = 0, Ash1X = 0, Ash2X = 0, Ash3X = 0, Ash1Y = 0, Ash2Y = 0, Ash3Y = 0;
    let kf = 1.0, kn = 1.0;
    if (isSeismic && Ach > 0) {
      const agAch = Math.max(0, Ag / Ach - 1);
      Ash1X = 0.30 * sConf * bcY * (p.fc / fyt) * agAch;
      Ash2X = 0.09 * sConf * bcY * (p.fc / fyt);
      Ash1Y = 0.30 * sConf * bcX * (p.fc / fyt) * agAch;
      Ash2Y = 0.09 * sConf * bcX * (p.fc / fyt);

      if (normLevel === 'sismico_aci318_25' && (highAxial || p.fc > 70)) {
        const nl = Math.max(4, (legsX >= reinf.nBarsAlongB ? reinf.nTot : 4 + 2 * Math.max(0, legsX - 2) + 2 * Math.max(0, legsY - 2)));
        kf = Math.max(1.0, p.fc / 175 + 0.6);
        kn = nl > 4 ? nl / (nl - 2) : 2.0;
        Ash3X = 0.20 * kf * kn * ((p.pu * 1000) / (fyt * Ach)) * sConf * bcY;
        Ash3Y = 0.20 * kf * kn * ((p.pu * 1000) / (fyt * Ach)) * sConf * bcX;
      }
      AshReqX = Math.max(Ash1X, Ash2X, Ash3X);
      AshReqY = Math.max(Ash1Y, Ash2Y, Ash3Y);
    }

    const AshProvX = legsX * AbEst;
    const AshProvY = legsY * AbEst;

    const ashOk = !isSeismic || (AshProvX >= AshReqX - 1e-4 && AshProvY >= AshReqY - 1e-4);
    const sConfOk = sConf <= sConfLim + 1e-4 && sConf >= 40;
    const sCentOk = sCentral <= sCentralLim + 1e-4;
    const hxOk = hxEff <= hxLim + 1e-4 && legsX >= minLegsSupportX && legsY >= minLegsSupportY;
    const sLibreMin = Math.max(40, 1.5 * reinf.dbMax, (4 / 3) * (p.dagg || 19));
    const sLibreOk = reinf.sLibreReal >= sLibreMin - 1e-4;

    // Posiciones físicas reales de estribos en la altura libre lu (cero duplicación en transiciones)
    const yPositions = [];
    let nBot = 0, nMid = 0, nTop = 0, LconfReal = 0, LcentReal = lu;
    if (isSeismic) {
      const botPts = [50];
      while (botPts[botPts.length - 1] < Lo - 1e-4 && botPts[botPts.length - 1] + sConf <= lu / 2) {
        botPts.push(botPts[botPts.length - 1] + sConf);
      }
      LconfReal = botPts[botPts.length - 1];
      const topFirst = lu - LconfReal;
      const topPts = [];
      for (let i = botPts.length - 1; i >= 0; i--) {
        const yT = lu - botPts[i];
        if (yT > LconfReal + 1e-4) topPts.push(yT);
      }
      LcentReal = Math.max(0, topFirst - LconfReal);
      const midPts = [];
      if (LcentReal > sCentral) {
        const nSpaces = Math.ceil(LcentReal / sCentral);
        const stepMid = LcentReal / nSpaces;
        for (let k = 1; k < nSpaces; k++) {
          midPts.push(LconfReal + k * stepMid);
        }
      }
      nBot = botPts.length;
      nMid = midPts.length;
      nTop = topPts.length;
      yPositions.push(...botPts, ...midPts, ...topPts);
    } else {
      for (let y = sCentral / 2; y <= lu - sCentral / 2 + 1e-4; y += sCentral) {
        yPositions.push(y);
      }
      nMid = yPositions.length;
    }

    const dIntHook = 4 * deTry;
    const lExtHook = Math.max(6 * deTry, 75);
    const allOk = ashOk && sConfOk && sCentOk && hxOk;

    return {
      normLevel, isSeismic, de: deTry, AbEst, fyt,
      bcX, bcY, Ach, highAxial, hxLim, hxEffB, hxEffH, hxEff,
      minLegsSupportX, minLegsSupportY,
      legsX, legsY,
      crosstiesX: Math.max(0, legsX - 2),
      crosstiesY: Math.max(0, legsY - 2),
      Lo, so, sConfLim, sCentralLim, sConf, sCentral,
      Ash1X, Ash2X, Ash3X, Ash1Y, Ash2Y, Ash3Y, kf, kn,
      AshReqX, AshReqY, AshReqGov: Math.max(AshReqX, AshReqY),
      AshProvX, AshProvY,
      sLibreMin, sLibreOk,
      ashOk, sConfOk, sCentOk, hxOk, allOk,
      ashState: isSeismic ? (ashOk ? STATES.CUMPLE : STATES.NO_CUMPLE) : STATES.NO_APLICA,
      state: allOk ? STATES.CUMPLE : STATES.NO_CUMPLE,
      yPositions, totalStirrups: yPositions.length,
      nBot, nMid, nTop, LconfReal, LcentReal,
      dIntHook, lExtHook
    };
  }

  function designTransverseReinforcement(b, h, p, reinf) {
    const manualS = p.sConfManual ? Number(p.sConfManual) : null;
    const manualLegsX = p.legsXManual ? Number(p.legsXManual) : null;
    const manualLegsY = p.legsYManual ? Number(p.legsYManual) : null;

    // Si es modo automático (sin override manual de ramas/separación), buscar ramas/s que cumplan con de actual
    let base = evalTransverseConfig(b, h, p, reinf, p.de, manualS, manualLegsX, manualLegsY);
    if (!p.isManualMode && !base.allOk && base.isSeismic) {
      // Ajustar automáticamente ramas (hasta barras disponibles) o reducir sConf (hasta 60 mm) o subir Øe
      const tryDes = [p.de, 10, 12];
      const trySpacings = [base.sConf, 90, 80, 75, 70, 65, 60];
      let found = null;
      for (let dIdx = 0; dIdx < tryDes.length && !found; dIdx++) {
        const deC = tryDes[dIdx];
        if (deC < p.de) continue;
        for (let lx = base.minLegsSupportX; lx <= Math.max(base.minLegsSupportX, reinf.nBarsAlongB) && !found; lx++) {
          for (let ly = base.minLegsSupportY; ly <= Math.max(base.minLegsSupportY, reinf.nBarsAlongH) && !found; ly++) {
            for (let sIdx = 0; sIdx < trySpacings.length && !found; sIdx++) {
              const sC = Math.min(trySpacings[sIdx], Math.floor(base.sConfLim / 5) * 5);
              if (sC < 55) continue;
              const cand = evalTransverseConfig(b, h, p, reinf, deC, sC, lx, ly);
              if (cand.allOk) found = cand;
            }
          }
        }
      }
      if (found && found.de === p.de) base = found;
    }

    // Generar alternativas válidas cuando la configuración actual no cumple (Sección 10)
    const alternatives = [];
    if (!base.allOk) {
      [8, 10, 12].forEach(deAlt => {
        for (let lx = 2; lx <= Math.max(4, reinf.nBarsAlongB); lx++) {
          const ly = Math.min(Math.max(2, reinf.nBarsAlongH), Math.max(lx, 2));
          [100, 90, 80, 75, 65, 60].forEach(sAlt => {
            if (alternatives.length >= 5) return;
            const c = evalTransverseConfig(b, h, p, reinf, deAlt, sAlt, lx, ly);
            if (c.allOk && !alternatives.some(a => a.de === deAlt && a.sConf === c.sConf && a.legsX === lx && a.legsY === ly)) {
              alternatives.push(c);
            }
          });
        }
      });
    }
    base.alternatives = alternatives;
    return base;
  }

  // ==========================================================================
  // Búsqueda y Comparación de Armado Comercial (Sección 6)
  // ==========================================================================
  function searchCommercialRebar(b, h, p, abacusRef) {
    const Ag = b * h;
    const rhoMin = p.rhoMin !== undefined ? p.rhoMin : 0.01;
    const rhoMax = p.rhoMax !== undefined ? p.rhoMax : 0.03;
    const diams = Array.isArray(p.commercialDiams) && p.commercialDiams.length > 0
      ? p.commercialDiams
      : COMMERCIAL_DIAMS_DEFAULT;

    const slend = evalSlenderness(b, h, p);
    const muDesign = slend.Mc;
    const beta1 = calcBeta1(p.fc);
    const ey = p.fy / ES;
    const alpha = p.trans === 'espiral' ? 0.85 : 0.80;
    const phiComp = p.trans === 'espiral' ? 0.75 : 0.65;

    // Pares simétricos (nCara en b, nInterm en h) compatibles con secciones cuadradas y rectangulares
    const layouts = [
      { nCara: 2, nInterm: 0 }, // 4 barras
      { nCara: 2, nInterm: 1 }, // 6 barras
      { nCara: 3, nInterm: 0 }, // 6 barras
      { nCara: 3, nInterm: 1 }, // 8 barras
      { nCara: 3, nInterm: 2 }, // 10 barras
      { nCara: 4, nInterm: 1 }, // 10 barras
      { nCara: 4, nInterm: 2 }, // 12 barras
      { nCara: 4, nInterm: 3 }, // 14 barras
      { nCara: 5, nInterm: 2 }, // 14 barras
      { nCara: 5, nInterm: 3 }  // 16 barras
    ];

    const candidates = [];
    layouts.forEach(ly => {
      // En secciones cuadradas mantener simetría rotacional cuando sea posible, pero permitir 6/10/12/16
      if (b === h && ly.nCara - 2 !== ly.nInterm && Math.abs((ly.nCara - 2) - ly.nInterm) > 1) return;
      diams.forEach(d1 => {
        diams.forEach(d2 => {
          if (d2 > d1 || d1 - d2 > 6) return;
          if (ly.nCara === 2 && ly.nInterm === 0 && d1 !== d2) return;
          const reinf = buildReinforcementSection({
            b, h, r: p.r, de: p.de, caras: 4,
            ncara: ly.nCara, d1, ninterm: ly.nInterm, d2
          });
          const rhoReal = reinf.Ast / Ag;
          if (rhoReal < rhoMin * 0.80 || rhoReal > rhoMax * 1.25) return;

          const sLibreMin = Math.max(40, 1.5 * reinf.dbMax, (4 / 3) * (p.dagg || 19));
          const spacingOk = reinf.sLibreReal >= sLibreMin - 1e-4;
          const rhoOk = rhoReal >= rhoMin - 1e-6 && rhoReal <= rhoMax + 1e-6;

          const Po = (0.85 * p.fc * (Ag - reinf.Ast) + reinf.Ast * p.fy) / 1000;
          const phiPo = phiComp * Po;
          const Pmax = alpha * phiPo;
          const env = verifyDemandOnEnvelope(p.pu, muDesign, { ...p, b, h }, reinf, beta1, ey, Po, phiPo, Pmax);
          const trans = designTransverseReinforcement(b, h, { ...p, isManualMode: false }, reinf);

          const isValid = rhoOk && spacingOk && env.insideEnvelope && trans.allOk;
          // Índice de facilidad constructiva (menor N° barras, un solo diámetro, mayor separación libre)
          const constructibilityScore =
            (d1 === d2 ? 20 : 0) +
            Math.min(30, Math.max(0, reinf.sLibreReal - sLibreMin) * 0.3) -
            reinf.nTot * 1.5 -
            (trans.crosstiesX + trans.crosstiesY) * 4;

          const failReasons = [];
          if (rhoReal < rhoMin - 1e-6) failReasons.push('ρ < ρmín');
          if (rhoReal > rhoMax + 1e-6) failReasons.push('ρ > ρmáx');
          if (!spacingOk) failReasons.push('s_libre insuficiente');
          if (!env.insideEnvelope) failReasons.push('Capacidad insuficiente');
          if (!trans.allOk) failReasons.push('Confinamiento no factible');

          candidates.push({
            key: b + 'x' + h + '_' + ly.nCara + '_' + ly.nInterm + '_' + d1 + '_' + d2,
            b, h, Ag,
            nCara: ly.nCara, nInterm: ly.nInterm, d1, d2,
            label: reinf.label,
            nTot: reinf.nTot,
            Ast: reinf.Ast,
            rhoReal,
            sLibreReal: reinf.sLibreReal,
            sLibreMin,
            hxMax: reinf.hxMax,
            Po, Pmax,
            phiMnAtPu: env.phiMnAtPu,
            dcGov: env.dcGov,
            holguraAxialPct: p.pu > 0 ? ((Pmax - p.pu) / p.pu) * 100 : 0,
            isValid,
            state: isValid ? STATES.CUMPLE : STATES.NO_CUMPLE,
            statusLabel: isValid ? 'VÁLIDA' : failReasons.join(', '),
            constructibilityScore,
            reinf, env, trans
          });
        });
      });
    });

    return candidates;
  }

  function sortRebarAlternatives(list, criterion) {
    const arr = list.slice();
    arr.sort((a, b) => {
      if (a.isValid !== b.isValid) return a.isValid ? -1 : 1;
      if (criterion === 'menor_seccion') return (a.Ag - b.Ag) || (a.Ast - b.Ast) || (a.nTot - b.nTot);
      if (criterion === 'menor_barras') return (a.nTot - b.nTot) || (a.Ast - b.Ast);
      if (criterion === 'facilidad_constructiva') return (b.constructibilityScore - a.constructibilityScore) || (a.Ast - b.Ast);
      // Por defecto: menor área de acero Ast
      return (a.Ast - b.Ast) || (a.nTot - b.nTot);
    });
    return arr;
  }

  // ==========================================================================
  // Predimensionamiento Automático e Iteración de Secciones (Sección 5)
  // ==========================================================================
  function predimensionAndIterateSections(p) {
    const rhoMin = p.rhoMin !== undefined ? p.rhoMin : 0.01;
    const rhoMax = p.rhoMax !== undefined ? p.rhoMax : 0.03;
    const alpha = p.trans === 'espiral' ? 0.85 : 0.80;
    const phiComp = p.trans === 'espiral' ? 0.75 : 0.65;
    const phiAlpha = alpha * phiComp;

    const PnReq = p.pu / phiAlpha;
    const fpMax = (1 - rhoMax) * (0.85 * p.fc) + rhoMax * p.fy;
    const AgReqAxial = p.pu > 0 ? (PnReq * 1000) / fpMax : 90000;
    const bMinTeo = Math.sqrt(AgReqAxial);
    const AgSismo = (p.pu * 1000) / (0.44 * p.fc);
    const AgRap = (p.pu * 1000) / (0.50 * p.fc);

    const step = Math.max(10, Number(p.stepMm || 10));
    const dimMin = Math.max(250, Number(p.dimMin || 300));
    const dimMax = Math.max(dimMin + step, Number(p.dimMax || 1200));
    const shapeMode = p.shapeMode || 'cuadrada'; // 'cuadrada' | 'rectangular' | 'ambas'
    const aspectMax = Math.max(1.0, Number(p.aspectMax || 2.0));
    const fixedB = p.fixedB ? Number(p.fixedB) : null;

    const baseSide = clamp(Math.ceil(bMinTeo / step) * step, dimMin, dimMax);
    const candidatePairs = [];
    const addPair = (b, h) => {
      if (b < dimMin || h < dimMin || b > dimMax || h > dimMax) return;
      const ratio = Math.max(b, h) / Math.min(b, h);
      if (ratio > aspectMax + 1e-6) return;
      if (!candidatePairs.some(x => x.b === b && x.h === h)) candidatePairs.push({ b, h });
    };

    if (shapeMode === 'cuadrada' || shapeMode === 'ambas') {
      [-3, -2, -1, 0, 1, 2, 3].forEach(k => {
        const s = baseSide + k * step;
        addPair(s, s);
      });
    }
    if (shapeMode === 'rectangular' || shapeMode === 'ambas') {
      const bChoices = fixedB ? [fixedB] : [
        Math.max(dimMin, Math.floor((baseSide * 0.8) / step) * step),
        Math.max(dimMin, Math.floor((baseSide * 0.9) / step) * step),
        baseSide
      ];
      bChoices.forEach(bVal => {
        const hEst = Math.ceil((AgReqAxial / bVal) / step) * step;
        [-2, -1, 0, 1, 2, 3].forEach(k => {
          const hVal = hEst + k * step;
          if (hVal < bVal) return;
          if (shapeMode === 'rectangular' && bVal === hVal && !fixedB) return;
          addPair(bVal, hVal);
        });
      });
    }

    candidatePairs.sort((a, b) => (a.b * a.h - b.b * b.h) || (a.h - b.h));

    const iterations = candidatePairs.map(pair => {
      const slend = evalSlenderness(pair.b, pair.h, p);
      const ab = evalAbacusDesign(pair.b, pair.h, { ...p, muMagnified: slend.Mc, rhoMin });
      const rebarList = sortRebarAlternatives(searchCommercialRebar(pair.b, pair.h, p, ab), p.sortBy || 'menor_acero');
      const validCombos = rebarList.filter(c => c.isValid);

      let accepted = false;
      let reason = '';
      if (slend.state === STATES.NO_CUMPLE) {
        reason = 'Descartada por esbeltez / pandeo (' + slend.reason + ').';
      } else if (ab.rhoCalc > rhoMax + 0.003 && validCombos.length === 0) {
        reason = 'Descartada: cuantía requerida (' + (ab.rhoCalc * 100).toFixed(2) + '%) supera ρmáx (' + (rhoMax * 100).toFixed(2) + '%).';
      } else if (validCombos.length === 0) {
        reason = 'Descartada: ninguna combinación comercial cumple simultáneamente envolvente (M,P), ρmáx, s_libre y confinamiento.';
      } else {
        accepted = true;
        reason = ab.adoptedMin
          ? 'Aceptada (adopta cuantía mínima normativa ρmín = ' + (rhoMin * 100).toFixed(2) + '%; ' + validCombos.length + ' armados válidos).'
          : 'Aceptada: cumple flexocompresión, cuantía y detallado (' + validCombos.length + ' alternativas válidas).';
      }

      return {
        b: pair.b, h: pair.h, Ag: pair.b * pair.h,
        slend, ab,
        validCombos,
        allCombos: rebarList,
        bestCombo: validCombos[0] || rebarList[0] || null,
        accepted,
        state: accepted ? (slend.state === STATES.PENDIENTE ? STATES.PENDIENTE : STATES.CUMPLE) : STATES.NO_CUMPLE,
        reason
      };
    });

    const selectedIter = iterations.find(it => it.accepted) || iterations[iterations.length - 1];
    return {
      PnReq, fpMax, AgReqAxial, bMinTeo, AgSismo, AgRap,
      iterations, selectedIter
    };
  }

  // ==========================================================================
  // Análisis Integral de una Sección Definida (Examen, Completo o Manual)
  // ==========================================================================
  function analyzeDefinedColumn(p, opts) {
    const valCheck = validateBaseInputs(p);
    const Ag = p.b * p.h;
    const beta1 = calcBeta1(p.fc);
    const ey = p.fy / ES;
    const isSpiral = Boolean(p.trans === 'espiral' || p.isSpiral);
    const alpha = isSpiral ? 0.85 : 0.80;
    const phiComp = isSpiral ? 0.75 : 0.65;

    const reinf = buildReinforcementSection(p);
    const rhog = reinf.Ast / Ag;
    const rhoMin = p.rhoMin !== undefined ? p.rhoMin : 0.01;
    const rhoMax = p.rhoMax !== undefined ? p.rhoMax : 0.03;

    const Po = (0.85 * p.fc * (Ag - reinf.Ast) + reinf.Ast * p.fy) / 1000;
    const phiPo = phiComp * Po;
    const Pmax = alpha * phiPo;

    const cb = (reinf.dt || reinf.d) * ECU / (ECU + ey);
    const bal = evalSectionAtC(cb, p, reinf, beta1, ey, opts);
    const cPuro = findPureBendingC(p, reinf, beta1, ey, opts);
    const eqPuro = evalSectionAtC(cPuro, p, reinf, beta1, ey, opts);
    const AsTracc = reinf.layers[reinf.layers.length - 1].area;
    const MoAprox = (AsTracc * p.fy * reinf.d) / 1e6;
    const phiMoAprox = 0.90 * MoAprox;

    // Tabla de 20 puntos
    const pts = [];
    pts.push({
      pt: 1, zona: 'Comp. pura', isPureComp: true,
      c: Infinity, a: p.h, et: -ECU, epsPrime: ECU,
      fsTens: -p.fy, fsComp: p.fy,
      Ts: 0, Cs: (reinf.Ast * (p.fy - 0.85 * p.fc)) / 1000, Cc: (0.85 * p.fc * Ag) / 1000,
      Mn: 0, Pn: Po, phi: phiComp, phiMn: 0, phiPn: phiPo,
      layerRes: reinf.layers.map(L => ({
        index: L.index, sym: L.sym, y: L.y, desc: L.desc, area: L.area,
        eps: ECU, fs: p.fy, F: (L.area * (p.fy - 0.85 * p.fc)) / 1000, state: 'Compresión'
      }))
    });
    for (let k = 2; k <= 11; k++) {
      const cVal = reinf.d - ((k - 2) / 10) * (reinf.d - cb);
      pts.push({ pt: k, zona: 'Compresión', ...evalSectionAtC(cVal, p, reinf, beta1, ey, opts) });
    }
    pts.push({ pt: 12, zona: 'Balanceada', isBalanced: true, ...bal });
    const cEnd = Math.max(cPuro, reinf.dp + 5);
    for (let k = 13; k <= 19; k++) {
      const cVal = cb - ((k - 12) / 7) * (cb - cEnd);
      const r = evalSectionAtC(cVal, p, reinf, beta1, ey, opts);
      pts.push({ pt: k, zona: r.et >= ey + 0.003 ? 'Tracción' : 'Transición', ...r });
    }
    pts.push({
      pt: 20, zona: 'Flex. pura', isPureBend: true,
      ...eqPuro,
      Pn: 0, phiPn: 0,
      MoAprox, phiMoAprox
    });

    // Curva suave de interacción (sin discontinuidades artificiales en Pt 1 ni Pt 20)
    const curvePts = [{ Mn: 0, Pn: Po, phiMn: 0, phiPn: Math.min(phiPo, Pmax), rawPhiPn: phiPo }];
    for (let i = 0; i <= 32; i++) {
      const cv = p.h * 2.5 - (i / 32) * (p.h * 2.5 - cb);
      const r = evalSectionAtC(cv, p, reinf, beta1, ey, opts);
      if (r.Pn >= 0) curvePts.push({ Mn: r.Mn, Pn: r.Pn, phiMn: r.phiMn, phiPn: Math.min(r.phiPn, Pmax), rawPhiPn: r.phiPn });
    }
    for (let i = 1; i <= 28; i++) {
      const cv = cb - (i / 28) * (cb - cPuro);
      const r = evalSectionAtC(cv, p, reinf, beta1, ey, opts);
      if (r.Pn >= 0) curvePts.push({ Mn: r.Mn, Pn: r.Pn, phiMn: r.phiMn, phiPn: Math.min(r.phiPn, Pmax), rawPhiPn: r.phiPn });
    }
    curvePts.push({ Mn: eqPuro.Mn, Pn: 0, phiMn: eqPuro.phiMn, phiPn: 0, rawPhiPn: 0 });

    const slend = evalSlenderness(p.b, p.h, p);
    const eMin = 15 + 0.03 * p.h;
    const eReal = p.pu > 0 ? (p.mu * 1000) / p.pu : Infinity;
    const eDisBase = p.pu > 0 ? Math.max(eReal, eMin) : Infinity;
    const MuDisBase = p.pu > 0 ? (p.pu * eDisBase) / 1000 : p.mu;
    const MuEff = (slend.isShort || !Number.isFinite(slend.Mc)) ? MuDisBase : Math.max(MuDisBase, slend.Mc);
    const eDis = p.pu > 0 ? (MuEff * 1000) / p.pu : Infinity;

    const env = verifyDemandOnEnvelope(p.pu, MuEff, p, reinf, beta1, ey, Po, phiPo, Pmax, opts);
    const trans = designTransverseReinforcement(p.b, p.h, p, reinf);
    const abacus = evalAbacusDesign(p.b, p.h, { ...p, muMagnified: MuEff, rhoMin, d1Ref: reinf.d1 });

    // Anclaje y traslapo a compresión (ACI 318-25 §25.4.9 / §25.5.5)
    const ldc1 = (0.24 * p.fy / Math.sqrt(p.fc)) * reinf.dbMax;
    const ldc2 = 0.043 * p.fy * reinf.dbMax;
    const ldc = Math.max(ldc1, ldc2, 200);
    let lsc = Math.max(0.071 * p.fy * reinf.dbMax, 300);
    const lowFcSurcharge = p.fc < 21;
    if (lowFcSurcharge) lsc *= 4 / 3;

    // Diagnóstico detallado de incumplimientos para Modo Manual (Sección 4.2 y 13)
    const diagnostics = [];
    const rhoState = (rhog >= rhoMin - 1e-6 && rhog <= rhoMax + 1e-6) ? STATES.CUMPLE : STATES.NO_CUMPLE;
    if (rhoState === STATES.NO_CUMPLE) {
      diagnostics.push({
        check: 'Cuantía longitudinal ρg',
        obtained: (rhog * 100).toFixed(2) + '% (Ast = ' + reinf.Ast.toFixed(1) + ' mm²)',
        limit: '[' + (rhoMin * 100).toFixed(2) + '%, ' + (rhoMax * 100).toFixed(2) + '%]',
        fix: rhog < rhoMin
          ? 'Aumente el diámetro de varillas (ej. Ø' + (reinf.d1 + 2) + ') o agregue barras intermedias.'
          : 'Reduzca el diámetro/cantidad de varillas o incremente la sección b × h.'
      });
    }
    if (!env.insideEnvelope) {
      diagnostics.push({
        check: 'Resistencia a flexocompresión (M, P)',
        obtained: 'φPn,máx = ' + Pmax.toFixed(1) + ' kN; φMn(Pu) = ' + env.phiMnAtPu.toFixed(1) + ' kN·m',
        limit: 'Pu = ' + p.pu.toFixed(1) + ' kN; Mu,ef = ' + MuEff.toFixed(1) + ' kN·m',
        fix: p.pu > Pmax
          ? 'La carga axial supera la meseta φPn,máx: aumente la sección de hormigón b × h, f\'c o el área de acero Ast.'
          : 'El momento solicitante excede φMn(Pu): incremente el peralte h en dirección de flexión o el refuerzo en las caras extremas.'
      });
    }
    if (!trans.sLibreOk) {
      diagnostics.push({
        check: 'Separación libre entre barras longitudinales',
        obtained: 's_libre = ' + reinf.sLibreReal.toFixed(1) + ' mm',
        limit: 's_libre,mín = ' + trans.sLibreMin.toFixed(1) + ' mm',
        fix: 'Use menos barras de mayor diámetro o aumente el ancho/peralte de la sección.'
      });
    }
    if (!trans.allOk) {
      diagnostics.push({
        check: 'Refuerzo transversal y confinamiento sísmico',
        obtained: 'Ash,prov = (' + trans.AshProvX.toFixed(0) + ', ' + trans.AshProvY.toFixed(0) + ') mm²; s = ' + trans.sConf + ' mm; hx = ' + trans.hxEff.toFixed(0) + ' mm',
        limit: 'Ash,req = (' + trans.AshReqX.toFixed(0) + ', ' + trans.AshReqY.toFixed(0) + ') mm²; s_máx = ' + trans.sConfLim.toFixed(0) + ' mm; hx,máx = ' + trans.hxLim + ' mm',
        fix: 'Reduzca la separación s_conf, aumente el diámetro de estribo a Ø12 o añada ganchos suplementarios (vinchas).'
      });
    }
    if (slend.state !== STATES.CUMPLE) {
      diagnostics.push({
        check: 'Esbeltez y efectos de segundo orden',
        obtained: 'λ = ' + slend.lambda.toFixed(2) + (Number.isFinite(slend.deltaNs) && !slend.isShort ? ' (δns = ' + slend.deltaNs.toFixed(3) + ')' : ''),
        limit: 'λ_lím = ' + slend.lambdaLim.toFixed(2),
        fix: slend.state === STATES.PENDIENTE
          ? 'Ingrese la relación de momentos extremos M1/M2 o datos de entrepiso no arriostrado, o aumente el peralte h.'
          : 'Aumente el peralte h de la columna para reducir λ y incrementar la carga crítica de pandeo Pc.'
      });
    }

    // Estado global estricto (Sección 13: nunca declarar CUMPLE si hay NO_CUMPLE o PENDIENTE)
    const mandatoryStates = [
      valCheck.valid ? STATES.CUMPLE : STATES.NO_CUMPLE,
      rhoState,
      env.state,
      trans.sLibreOk ? STATES.CUMPLE : STATES.NO_CUMPLE,
      trans.state,
      slend.state
    ];
    let globalState = STATES.CUMPLE;
    if (mandatoryStates.includes(STATES.NO_CUMPLE)) globalState = STATES.NO_CUMPLE;
    else if (mandatoryStates.includes(STATES.PENDIENTE)) globalState = STATES.PENDIENTE;

    return {
      validation: valCheck,
      p, Ag, beta1, ey, isSpiral, alpha, phiComp,
      reinf, rhog, rhoMin, rhoMax, rhoState,
      Po, phiPo, Pmax, cb, bal, cPuro, eqPuro, AsTracc, MoAprox, phiMoAprox,
      pts, curvePts,
      slend, eMin, eReal, eDisBase, MuDisBase, MuEff, eDis,
      env, trans, abacus,
      ldc1, ldc2, ldc, lsc, lowFcSurcharge,
      diagnostics,
      globalState
    };
  }

  // Serialización estándar de transferencia entre herramientas (?transfer=1)
  function buildTransferQuery(data) {
    const qp = new URLSearchParams();
    qp.set('transfer', '1');
    const keys = [
      'h', 'b', 'fc', 'fy', 'lu', 'r', 'de', 'dagg', 'k', 'braced', 'm1m2',
      'caras', 'ncara', 'd1', 'ninterm', 'd2', 'pd', 'pl', 'pu', 'mu',
      'rhomin', 'rhomax', 'mode'
    ];
    keys.forEach(k => {
      if (data[k] !== undefined && data[k] !== null && data[k] !== '') {
        qp.set(k, String(data[k]));
      }
    });
    return qp.toString();
  }

  global.ColumnasMotor = {
    ES, ECU, COMMERCIAL_DIAMS_DEFAULT,
    STATES, stateLabel, stateTone,
    clamp, barArea, calcBeta1, calcPhi,
    validateBaseInputs,
    buildReinforcementSection,
    evalSectionAtC,
    findPureBendingC,
    verifyDemandOnEnvelope,
    evalAciDim,
    findAciZeroC,
    solveAciKnAtRhoAndEcc,
    solveAciRhoCurveOnly,
    getBracketingGammas,
    evalAbacusDesign,
    evalSlenderness,
    evalTransverseConfig,
    designTransverseReinforcement,
    searchCommercialRebar,
    sortRebarAlternatives,
    predimensionAndIterateSections,
    analyzeDefinedColumn,
    buildTransferQuery
  };
})(typeof window !== 'undefined' ? window : globalThis);
