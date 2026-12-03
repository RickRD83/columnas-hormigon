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

  const blank = v => v == null || (typeof v === 'string' && v.trim() === '');
  const numeric = v => (typeof v === 'number' || typeof v === 'string') && !blank(v) && Number.isFinite(Number(v));
  const optionalNumber = v => blank(v) ? null : Number(v);
  const normOf = p => p.normativaTransversal ?? 'sismico_nec';
  const rhoCeiling = p => ({ sismico_nec: 0.03, sismico_aci318_25: 0.06, ordinario: 0.08 })[normOf(p)];

  function needsMaterialReview(p) {
    return p.fy > 550 || (normOf(p) === 'sismico_aci318_25' && ![420,550].includes(p.fy)) ||
      (normOf(p) === 'sismico_nec' && Math.max(p.fy,p.fyt ?? p.fy) > 420);
  }

  function validateBaseInputs(raw, mode) {
    const errors = [], warnings = [];
    const check = (key, min, max, integer = false, optional = false) => {
      const v = raw[key];
      if (optional && blank(v)) return;
      if (!numeric(v) || +v < min || +v > max || (integer && !Number.isSafeInteger(+v))) {
        errors.push(key + ' requiere un ' + (integer ? 'entero' : 'número finito') + ' entre ' + min + ' y ' + max + '.');
      }
    };
    for (const [key, min, max] of [
      ['fc',14,100], ['fy',240,600], ['lu',400,25000], ['pu',0,1e12], ['mu',0,1e12],
      ['r',15,120], ['de',6,20], ['dagg',1,100]
    ]) check(key, min, max);
    // Las claves omitidas admiten los valores históricos. Un campo obligatorio enviado vacío es un error.
    for (const [key, min, max] of [
      ['k',0.01,10], ['fyt',100,600], ['rhoMin',0.01,rhoCeiling(raw)], ['rhoMax',0.01,rhoCeiling(raw)]
    ]) if (key in raw) check(key,min,max);
    for (const key of ['m1m2','m1m2Perp']) check(key,-1,1,false,true);
    check('betaDns',0,1,false,true);
    if (!(rhoCeiling(raw) > 0)) errors.push('Criterio transversal desconocido.');
    if ('braced' in raw && !['si','no','arriostrado','no_arriostrado',true,false].includes(raw.braced)) errors.push('Condición de arriostramiento inválida.');
    if (+(raw.rhoMin ?? 0.01) > +(raw.rhoMax ?? 0.03)) errors.push('ρmín supera ρmáx.');
    if (mode === 'defined' || 'b' in raw || 'h' in raw) {
      for (const key of ['b','h']) check(key,150,25000);
      if (mode === 'defined' || 'caras' in raw) {
        check('ncara',2,100,true); check('d1',8,36);
        if (![2,4].includes(+raw.caras)) errors.push('Seleccione 2 o 4 caras.');
        if (+raw.caras === 4) { check('d2',8,36); check('ninterm',0,98,true); }
      }
      const db = Math.max(+raw.d1 || 0, +raw.caras === 4 ? +raw.d2 || 0 : 0);
      if (2 * (+raw.r + +raw.de + db) >= Math.min(+raw.b,+raw.h)) errors.push('Recubrimiento, estribos y barras dejan un núcleo insuficiente.');
    }
    for (const key of ['sCentralManual','sConfManual']) check(key,Math.max(1,+raw.de || 1),25000,false,true);
    for (const key of ['legsXManual','legsYManual']) check(key,2,100,true,true);
    if (mode === 'search') {
      for (const [key,min,max] of [['dimMin',150,25000],['dimMax',150,25000],['stepMm',10,25000],['aspectMax',1,100]]) {
        if (key in raw) check(key,min,max,key !== 'aspectMax');
      }
      check('fixedB',150,25000,false,true);
      if (+(raw.dimMin ?? 300) > +(raw.dimMax ?? 1200)) errors.push('La dimensión mínima supera la máxima.');
      if (!blank(raw.fixedB) && (+raw.fixedB < +(raw.dimMin ?? 300) || +raw.fixedB > +(raw.dimMax ?? 1200))) errors.push('El ancho fijo está fuera del intervalo permitido.');
      if ('shapeMode' in raw && !['cuadrada','rectangular','ambas'].includes(raw.shapeMode)) errors.push('Geometría de búsqueda desconocida.');
      if ('sortBy' in raw && !['menor_seccion','menor_barras','menor_acero','facilidad_constructiva'].includes(raw.sortBy)) errors.push('Criterio de selección desconocido.');
      if ('commercialDiams' in raw && (!Array.isArray(raw.commercialDiams) || !raw.commercialDiams.length ||
          !raw.commercialDiams.every(d => Number.isFinite(d) && d >= 8 && d <= 36))) errors.push('Catálogo de diámetros longitudinales inválido.');
    }
    return { valid: !errors.length, errors, warnings };
  }

  function normalizeInputs(p) {
    const out = { ...p };
    for (const key of ['pu','mu','fc','fy','lu','r','de','dagg','b','h','d1','d2','caras','ncara','ninterm','k','fyt','rhoMin','rhoMax','stepMm','dimMin','dimMax','aspectMax']) {
      if (key in p) out[key] = Number(p[key]);
    }
    return out;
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
    const r = Number(params.r ?? 40);
    const de = Number(params.de ?? 10);
    const is4 = Number(params.caras) === 4;
    const d1 = Number(params.d1 ?? 18);
    const d2 = is4 ? Number(params.d2 ?? d1) : d1;
    const nCara = Number(params.ncara ?? params.nCara ?? 2);
    const nInterm = is4 ? Number(params.ninterm ?? params.nInterm ?? 0) : 0;

    if (![b,h,r,de,d1,d2].every(v => Number.isFinite(v) && v > 0) ||
        !Number.isInteger(nCara) || nCara < 2 || nCara > 100 ||
        !Number.isInteger(nInterm) || nInterm < 0 || nInterm > 98 ||
        2 * (r + de + Math.max(d1,d2)) >= Math.min(b,h)) {
      throw new RangeError('Geometría o cantidad de barras inválida.');
    }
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

    const sLibreReal = Math.min(sClearB, sClearH);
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
    const k = Number(p.k ?? 1), lu = Number(p.lu ?? p.H);
    if (![p.pu,p.mu].every(v => Number.isFinite(v) && v >= 0) ||
        (!blank(p.betaDns) && (!numeric(p.betaDns) || +p.betaDns<0 || +p.betaDns>1)) ||
        ![b,h,k,lu,p.fc].every(v => Number.isFinite(v) && v > 0) ||
        [p.m1m2,p.m1m2Perp].some(v => !blank(v) && (!numeric(v) || Math.abs(Number(v))>1))) {
      throw new RangeError('Dimensiones, k, longitud o relación de momentos inválidos.');
    }
    const rGiro = 0.30 * h; // Análisis alrededor del eje perpendicular al peralte h
    const rGiroWeak = 0.30 * Math.min(b, h);
    const lambda = k * lu / rGiro;
    const lambdaWeak = k * lu / rGiroWeak;
    const lambdaPerp = k * lu / (0.30 * b);
    const hasM1M2 = !blank(p.m1m2);
    const m1m2 = optionalNumber(p.m1m2);
    // Si falta la relación, 22 es el mínimo de 34 + 12 M1/M2 para [-1,1].
    const limit = ratio => braced && !blank(ratio) ? Math.min(40, 34 + 12 * Number(ratio)) : 22;
    const lambdaLim = limit(m1m2);
    const perpLimit = limit(p.m1m2Perp);
    const isShort = lambda <= lambdaLim;

    const Ec = 4700 * Math.sqrt(p.fc);
    const Ig = (b * Math.pow(h, 3)) / 12;
    const betaDns = !blank(p.betaDns) && Number.isFinite(Number(p.betaDns)) ? clamp(Number(p.betaDns), 0, 1) : 0.60;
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

    if (p.pu === 0) reason = 'Sin compresión axial en esta combinación. Se conserva el momento de primer orden.';
    if (!isShort && p.pu > 0) {
      if (braced) {
        Cm = !hasM1M2 || M2min >= p.mu || p.transverseLoad ? 1 : 0.60 - 0.40 * m1m2;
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
            reason = 'Columna esbelta (λ > λ_lím): el cribado conservador no permite omitir la amplificación. Confirme los momentos extremos.';
          } else {
            state = deltaNs <= 1.40 ? STATES.CUMPLE : STATES.PENDIENTE;
            magState = state;
            reason = deltaNs <= 1.40
              ? 'Columna esbelta arriostrada: momento amplificado Mc = δns·M2 calculado y aplicado (δns = ' + deltaNs.toFixed(3) + ' ≤ 1.40).'
              : 'Factor de amplificación δns = ' + deltaNs.toFixed(3) + ' > 1.40. Se aplicó Mc a la envolvente. Verifique por análisis los momentos de extremo de primer y segundo orden (ACI §6.2.5.3).';
          }
        }
      } else {
        // Pórtico no arriostrado con λ > 22
        state = STATES.PENDIENTE;
        magState = STATES.PENDIENTE;
        reason = 'Columna esbelta en pórtico no arriostrado (λ = ' + lambda.toFixed(2) + ' > 22): requiere propiedades globales del entrepiso (ΣPu, ΣPc o índice de estabilidad Q) para amplificación δs.';
      }
    }

    const flexState = state;
    const pcPerp = Pc * (b/h)**2;
    let perpState = lambdaPerp <= perpLimit || p.pu === 0 ? STATES.CUMPLE : STATES.PENDIENTE;
    if (braced && lambdaPerp > (blank(p.m1m2Perp) ? 40 : perpLimit) && p.pu >= 0.75*pcPerp) {
      perpState = state = STATES.NO_CUMPLE;
      reason += ' Inestabilidad perpendicular: Pu alcanza 0.75 Pc en ese eje.';
    }
    if (perpState === STATES.PENDIENTE) {
      if (state === STATES.CUMPLE) state = STATES.PENDIENTE;
      reason += ' Dirección perpendicular pendiente: confirme la relación de momentos de ese eje o evalúe demanda y segundo orden fuera del plano.';
    }
    // Chequeo de columna corta sísmica cautiva (lu < 4*min(b,h))
    const isCaptiveShort = lu < 4 * Math.max(b, h);
    if (isCaptiveShort && normOf(p) === 'sismico_nec') {
      if (state === STATES.CUMPLE) state = STATES.PENDIENTE;
      reason += ' Verifique si los muros interrumpidos producen columna cautiva (NEC §4.3.5) y si se requiere confinamiento en toda la altura.';
    }

    return {
      braced, k, lu, rGiro, rGiroWeak, lambda, lambdaWeak,
      m1m2, hasM1M2, lambdaLim, isShort, lambdaPerp, perpLimit, perpState, flexState, pcPerp,
      Ec, Ig, betaDns, EIeff, Pc,
      eMin, M2min, M2, Cm, deltaNs, Mc,
      state, magState, reason,
      isCaptiveShort,
      weakAxisWarning: perpState !== STATES.CUMPLE
    };
  }

  // ==========================================================================
  // Diseño y Detallado del Refuerzo Transversal (NEC-SE-HM 2015 / ACI 318-25)
  // ==========================================================================
  // Índices sobre dos caras opuestas. Una vincha necesita una barra real en cada extremo.
  function makeCrosstie(a,b,axis,size,de) {
    const direction = a[axis] < size/2 ? -1 : 1;
    const along = axis === 'z' ? 'y' : 'z';
    const innerR = (de <= 16 ? 2 : 3)*de;
    const radius = innerR + de/2;
    const extension = Math.max(6*de,75);
    const point = (u,v) => ({ [along]:u, [axis]:v });
    // Dos ganchos de 135°. La superficie interior en la corona apoya sobre la barra.
    const bend = (bar,end) => {
      const u = bar[along] - end*(innerR-bar.dia/2);
      const v = bar[axis], diagonal = Math.SQRT1_2;
      const arcEnd = point(u+end*radius*diagonal,v-direction*radius*diagonal);
      const tip = point(arcEnd[along]-end*extension*diagonal,arcEnd[axis]-direction*extension*diagonal);
      return { center:point(u,v), tangent:point(u,v+direction*radius), arcEnd,tip,
        // El SVG de la sección usa y horizontal y z vertical.
        sweep:Number((along === 'y' ? 1 : -1)*end*direction < 0) };
    };
    const near = bend(a,-1), far = bend(b,1);
    return { a,b,axis,coord:near.tangent[axis],near,far,radius,extension,
      fits:near.tip[along] < far.tip[along] && innerR >= a.dia/2 };
  }

  function tieFace(near, far, axis, count, size, cover, de, allBarsRequired) {
    const n = near.length;
    const indices = Array.from({ length: Math.min(count,n) }, (_,i) =>
      Math.round(i * (n - 1) / (Math.min(count,n) - 1)));
    const hooks = [];
    const coords = [], supported = [];
    let maxBarGap = 0, maxLegGap = 0, supportOk = count <= n;
    for (const [i,index] of indices.entries()) {
      const a = near[index], b = far[index];
      const exterior = index === 0 || index === n - 1;
      const hook = exterior ? null : makeCrosstie(a,b,axis,size,de);
      const coord = hook ? hook.coord : (index === 0 ? cover + de/2 : size-cover-de/2);
      coords.push(coord);
      supported.push(a[axis]);
      if (hook) {
        hooks.push(hook);
        if (!hook.fits || [hook.near,hook.far].some(bend =>
          [bend.tip[axis],coord].some(v => v-de/2 < cover+de || v+de/2 > size-cover-de))) supportOk = false;
      }
      if (i) {
        const prev = indices[i-1];
        if (coord - coords[i-1] < de) supportOk = false;
        maxLegGap = Math.max(maxLegGap, coord - coords[i-1]);
        maxBarGap = Math.max(maxBarGap, a[axis] - near[prev][axis]);
        if (index - prev > (allBarsRequired ? 1 : 2)) supportOk = false;
        for (let j = prev + 1; j < index; j++) {
          const bar = near[j];
          if ([near[prev],a].some(end => Math.abs(bar[axis] - end[axis]) - (bar.dia + end.dia)/2 > 150)) supportOk = false;
        }
      }
    }
    return { coords, supported, hooks, maxBarGap, maxLegGap, supportOk };
  }

  function tiePositions(lu, lo, sConf, sCentral, seismic, minPitch) {
    if (![lu,sConf,sCentral].every(v => Number.isFinite(v) && v >= 1) || lu > 25000) {
      throw new RangeError('Longitud o separación inválida para el despiece.');
    }
    if (!seismic) {
      const count = Math.max(1,Math.ceil(lu / sCentral));
      const step = lu / count;
      return { yPositions: Array.from({length: count}, (_,i) => (i+0.5)*step), nBot: 0, nMid: count, nTop: 0,
        totalStirrups: count, LconfReal: 0, LcentReal: lu, sConfReal: null, sCentralReal: count > 1 ? step : null };
    }
    const first = Math.min(50,sConf/2);
    let n = Math.max(1,Math.ceil((Math.min(lo,lu/2) - first) / sConf));
    let end = Math.min(lu/2, first + n*sConf);
    if (lu-2*end < minPitch) {
      end = lu/2;
      n = Math.ceil((end-first)/sConf);
    }
    const endStep = (end-first)/n;
    const bottom = Array.from({length:n+1}, (_,i) => i === n ? end : first + i*endStep);
    const center = lu - 2*end;
    const gaps = Math.ceil(center / sCentral);
    const mid = Array.from({length: Math.max(0,gaps-1)}, (_,i) => end + (i+1)*center/gaps);
    const top = bottom.slice().reverse().filter(y => lu-y > end).map(y => lu-y);
    const yPositions = bottom.concat(mid,top);
    return { yPositions, totalStirrups: yPositions.length, nBot: bottom.length, nMid: mid.length, nTop: top.length,
      LconfReal: end, LcentReal: center, sConfReal: endStep, sCentralReal: gaps ? center/gaps : null };
  }

  function evalTransverseConfig(b, h, p, reinf, deTry, sConfTry, legsXTry, legsYTry) {
    if (!Number.isFinite(p.pu) || p.pu < 0 || !(rhoCeiling(p) > 0) ||
        ![p.fc,p.fyt ?? p.fy,p.dagg ?? 19].every(v => Number.isFinite(v) && v > 0) ||
        ![b,h,deTry,p.r].every(v => Number.isFinite(v) && v > 0) ||
        [sConfTry,p.sCentralManual].some(v => !blank(v) && (!numeric(v) || +v < deTry))) {
      throw new RangeError('La geometría y las separaciones deben ser finitas y físicamente positivas.');
    }
    const normLevel = p.normativaTransversal || 'sismico_nec'; // 'sismico_nec' | 'sismico_aci318_25' | 'ordinario'
    const Ag = b * h;
    const fyt = Number(p.fyt ?? p.fy);
    const lu = Number(p.lu ?? p.H);
    const bcY = b - 2 * p.r; // Dimensión núcleo paralela a b (perpendicular a ramas en dirección h)
    const bcX = h - 2 * p.r; // Dimensión núcleo paralela a h (perpendicular a ramas en dirección b)
    const Ach = bcX * bcY;
    const AbEst = barArea(deTry);

    const highAxial = (p.pu * 1000) > (0.30 * Ag * p.fc);
    const isSeismic = normLevel !== 'ordinario';
    const aci = normLevel === 'sismico_aci318_25';
    const enhanced = isSeismic && (highAxial || (aci && p.fc > 70));
    const hxLim = isSeismic ? (enhanced ? 200 : 350) : Infinity;
    const first = reinf.layers[0].bars, last = reinf.layers[reinf.layers.length-1].bars;
    const left = reinf.layers.map(l => l.bars[0]);
    const right = reinf.layers.map(l => l.bars[l.bars.length-1]);
    const choose = (near,far,axis,size,requested) => {
      const make = count => tieFace(near,far,axis,count,size,p.r,deTry,enhanced);
      const gap = face => aci ? face.maxBarGap : face.maxLegGap;
      const needsInteriorHook = normLevel === 'sismico_nec' && size >= 500;
      let min = enhanced ? near.length : Math.min(near.length,needsInteriorHook ? 3 : 2);
      let face = make(min);
      while (min < near.length && (!face.supportOk || gap(face) > hxLim)) face = make(++min);
      if (!blank(requested)) {
        if (!numeric(requested) || !Number.isSafeInteger(+requested) || +requested < 2) throw new RangeError('Cantidad de ramas inválida.');
        face = make(+requested);
      }
      return { ...face, supportOk:face.supportOk && (!needsInteriorHook || face.hooks.length > 0), min, gap: gap(face) };
    };
    const xFace = choose(first,last,'z',b,legsXTry);
    const yFace = choose(left,right,'y',h,legsYTry);
    const minLegsSupportX = xFace.min, minLegsSupportY = yFace.min;
    const legsX = optionalNumber(legsXTry) ?? xFace.min, legsY = optionalNumber(legsYTry) ?? yFace.min;
    const hxEffB = xFace.gap, hxEffH = yFace.gap, hxEff = Math.max(hxEffB,hxEffH);
    const geometryOk = xFace.supportOk && yFace.supportOk;
    const concreteOk = p.fc >= (isSeismic ? 21 : 17);
    const dimensionsOk = !isSeismic || (Math.min(b,h) >= 300 &&
      (aci ? Math.min(b,h)/Math.max(b,h) >= 0.4 :
       Math.min(b,h)/Math.max(b,h) > 0.4 || lu > 4*Math.max(b,h)));
    const diameterOk = deTry >= (reinf.dbMax > 32 && normLevel !== 'sismico_nec' ? 13 : 10) &&
      (normLevel !== 'sismico_nec' || deTry <= 16);
    const longitudinalFactor = aci && p.fy > 420 ? 5 : 6;
    const Lo = isSeismic ? Math.max(h, b, lu / 6, 450) : 0;
    const so = clamp(100 + (350 - hxEff) / 3, 100, 150);
    const hMin = Math.min(b, h);
    const sConfLim = isSeismic
      ? Math.min(hMin / 4, longitudinalFactor * reinf.dbMin, so, aci ? Infinity : 100)
      : Math.min(16 * reinf.dbMin, 48 * deTry, hMin);
    const sCentralLim = isSeismic
      ? Math.min(longitudinalFactor * reinf.dbMin, 150)
      : Math.min(16 * reinf.dbMin, 48 * deTry, hMin);

    const sConf = !blank(sConfTry)
      ? Number(sConfTry)
      : Math.max(50, Math.floor(sConfLim / 5) * 5);
    const sCentral = !blank(p.sCentralManual)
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
        const nl = 4 + 2*(xFace.hooks.length + yFace.hooks.length);
        kf = Math.max(1.0, p.fc / 175 + 0.6);
        kn = nl > 4 ? nl / (nl - 2) : 2.0;
        Ash3X = 0.20 * kf * kn * ((p.pu * 1000) / (fyt * Ach)) * sConf * bcY;
        Ash3Y = 0.20 * kf * kn * ((p.pu * 1000) / (fyt * Ach)) * sConf * bcX;
      }
      AshReqX = Math.max(Ash1X, Ash2X, Ash3X);
      AshReqY = Math.max(Ash1Y, Ash2Y, Ash3Y);
    }

    const AshProvX = xFace.coords.length * AbEst;
    const AshProvY = yFace.coords.length * AbEst;

    const ashOk = !isSeismic || (AshProvX >= AshReqX - 1e-4 && AshProvY >= AshReqY - 1e-4);
    const sConfOk = sConf <= sConfLim + 1e-8 && sConf >= 40;
    const sCentOk = sCentral <= sCentralLim + 1e-8;
    const hxOk = geometryOk && hxEff <= hxLim + 1e-4 && legsX >= minLegsSupportX && legsY >= minLegsSupportY;
    const sLibreMin = Math.max(40, 1.5 * reinf.dbMax, (4 / 3) * (p.dagg || 19));
    const sLibreOk = reinf.sLibreReal >= sLibreMin - 1e-4;

    const minPitch = deTry + 4*(p.dagg ?? 19)/3;
    const positions = tiePositions(lu,Lo,sConf,sCentral,isSeismic,minPitch);
    const dIntHook = (deTry <= 16 ? 4 : 6) * deTry;
    const lExtHook = Math.max(6 * deTry, 75);
    const pitchOk = [positions.sConfReal,positions.sCentralReal].every(v => v === null || v >= minPitch - 1e-8);
    const allOk = ashOk && (!isSeismic || sConfOk) && sCentOk && hxOk && dimensionsOk && diameterOk && pitchOk && concreteOk;

    return {
      normLevel, isSeismic, de: deTry, AbEst, fyt,
      bcX, bcY, Ach, highAxial, hxLim, hxEffB, hxEffH, hxEff,
      minLegsSupportX, minLegsSupportY,
      legsX, legsY, xFace, yFace, geometryOk, dimensionsOk, diameterOk, pitchOk, concreteOk,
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
      ...positions,
      dIntHook, lExtHook
    };
  }

  function designTransverseReinforcement(b, h, p, reinf) {
    const base = evalTransverseConfig(b,h,p,reinf,p.de,p.sConfManual,p.legsXManual,p.legsYManual);
    base.alternatives = [];
    if (base.allOk || !base.isSeismic) return base;
    if (!base.dimensionsOk || !base.concreteOk || (!p.isManualMode && !base.diameterOk)) return base;
    const manual = p.isManualMode;
    const spacings = [...new Set([base.sConf,100,90,80,75,70,65,60,55,50,45,40])];
    for (const de of manual ? [...new Set([p.de,10,12])] : [p.de]) {
      if (de < 10 || (!blank(p.sCentralManual) && +p.sCentralManual < de) || 2*(p.r+de+reinf.dbMax) >= Math.min(b,h)) continue;
      const section = de === p.de ? reinf : buildReinforcementSection({ ...p,b,h,de,caras:reinf.caras,
        ncara:reinf.nCara,ninterm:reinf.nInterm,d1:reinf.d1,d2:reinf.d2 });
      if (de === p.de && ((base.legsX === section.nBarsAlongB && base.hxEffB > base.hxLim) ||
          (base.legsY === section.nBarsAlongH && base.hxEffH > base.hxLim))) continue;
      for (let lx=base.minLegsSupportX; lx<=section.nBarsAlongB; lx++) {
        for (let ly=base.minLegsSupportY; ly<=section.nBarsAlongH; ly++) {
          for (const spacing of spacings) {
            if (spacing > base.sConfLim) continue;
            const cand = evalTransverseConfig(b,h,p,section,de,spacing,lx,ly);
            if (!cand.allOk || !cand.sLibreOk) continue;
            if (!manual) return { ...cand, alternatives: [] };
            base.alternatives.push(cand);
            if (base.alternatives.length === 5) return base;
          }
        }
      }
    }
    return base;
  }

  // ==========================================================================
  // Búsqueda y Comparación de Armado Comercial (Sección 6)
  // ==========================================================================
  function searchCommercialRebar(b, h, p, abacusRef, bestOnly = false) {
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
    let best = null;
    layouts.forEach(ly => {
      // En secciones cuadradas mantener simetría rotacional cuando sea posible, pero permitir 6/10/12/16
      if (b === h && ly.nCara - 2 !== ly.nInterm && Math.abs((ly.nCara - 2) - ly.nInterm) > 1) return;
      diams.forEach(d1 => {
        diams.forEach(d2 => {
          if (d2 > d1 || d1 - d2 > 6) return;
          if (ly.nCara === 2 && ly.nInterm === 0 && d1 !== d2) return;
          const n = 2*(ly.nCara + ly.nInterm);
          const Ast = 4*barArea(d1) + (n-4)*barArea(d2);
          const rho = Ast/Ag;
          if (2*(p.r+p.de+Math.max(d1,d2)) >= Math.min(b,h)) return;
          if (bestOnly) {
            if (rho < rhoMin || rho > rhoMax ||
                alpha*phiComp*(0.85*p.fc*(Ag-Ast)+Ast*p.fy)/1000 < p.pu) return;
            if (best && p.sortBy !== 'facilidad_constructiva' &&
                compareCombos({ Ag, Ast, nTot:n },best,p.sortBy) >= 0) return;
          }
          const reinf = buildReinforcementSection({
            b, h, r: p.r, de: p.de, caras: 4,
            ncara: ly.nCara, d1, ninterm: ly.nInterm, d2
          });
          const rhoReal = reinf.Ast / Ag;
          if (reinf.sLibreReal <= 0 || rhoReal < rhoMin * 0.80 || rhoReal > rhoMax * 1.25) return;

          const sLibreMin = Math.max(40, 1.5 * reinf.dbMax, (4 / 3) * (p.dagg || 19));
          const spacingOk = reinf.sLibreReal >= sLibreMin - 1e-4;
          const rhoOk = rhoReal >= rhoMin && rhoReal <= rhoMax;

          if (bestOnly && !spacingOk) return;
          const scoreBeforeTies = (d1 === d2 ? 20 : 0) +
            Math.min(30, Math.max(0,reinf.sLibreReal - sLibreMin)*0.3) - reinf.nTot*1.5;
          if (bestOnly && best && p.sortBy === 'facilidad_constructiva') {
            const enhanced = normOf(p) !== 'ordinario' && (p.pu*1000 > 0.30*Ag*p.fc || (normOf(p) === 'sismico_aci318_25' && p.fc > 70));
            const minHooks = n => enhanced ? n-2 : Math.ceil((n-1)/2)-1;
            const upperScore = scoreBeforeTies - 4*(minHooks(reinf.nBarsAlongB)+minHooks(reinf.nBarsAlongH));
            if (upperScore < best.constructibilityScore) return;
          }
          const Po = (0.85 * p.fc * (Ag - reinf.Ast) + reinf.Ast * p.fy) / 1000;
          const phiPo = phiComp * Po;
          const Pmax = alpha * phiPo;
          const trans = designTransverseReinforcement(b, h, { ...p, isManualMode: false }, reinf);

          if (bestOnly && !trans.allOk) return;
          // Índice de facilidad constructiva (menor N° barras, un solo diámetro, mayor separación libre)
          const constructibilityScore = scoreBeforeTies - (trans.crosstiesX + trans.crosstiesY)*4;
          if (bestOnly && best && compareCombos({Ag,Ast:reinf.Ast,nTot:reinf.nTot,constructibilityScore},best,p.sortBy) >= 0) return;
          const env = verifyDemandOnEnvelope(p.pu, muDesign, { ...p, b, h }, reinf, beta1, ey, Po, phiPo, Pmax);
          const isValid = rhoOk && spacingOk && env.insideEnvelope && trans.allOk && slend.state !== STATES.NO_CUMPLE;
          const failReasons = [];
          if (rhoReal < rhoMin - 1e-6) failReasons.push('ρ < ρmín');
          if (rhoReal > rhoMax + 1e-6) failReasons.push('ρ > ρmáx');
          if (!spacingOk) failReasons.push('s_libre insuficiente');
          if (slend.state === STATES.NO_CUMPLE) failReasons.push('Estabilidad insuficiente');
          if (!env.insideEnvelope) failReasons.push('Capacidad insuficiente');
          if (!trans.allOk) failReasons.push('Confinamiento no factible');

          const candidate = {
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
            state: isValid ? slend.state : STATES.NO_CUMPLE,
            statusLabel: isValid ? (slend.state === STATES.CUMPLE ? 'VÁLIDA' : 'Estabilidad pendiente') : failReasons.join(', '),
            constructibilityScore,
            reinf, env, trans
          };
          if (!bestOnly) candidates.push(candidate);
          else if (isValid && (!best || compareCombos(candidate,best,p.sortBy) < 0)) best = candidate;
        });
      });
    });

    return bestOnly ? (best ? [best] : []) : candidates;
  }

  function compareCombos(a,b,criterion) {
    if (criterion === 'menor_seccion' && a.Ag !== b.Ag) return a.Ag-b.Ag;
    if (criterion === 'menor_barras' && a.nTot !== b.nTot) return a.nTot-b.nTot;
    if (criterion === 'facilidad_constructiva' && a.constructibilityScore !== b.constructibilityScore)
      return b.constructibilityScore-a.constructibilityScore;
    return a.Ast-b.Ast || a.nTot-b.nTot || a.Ag-b.Ag;
  }

  function sortRebarAlternatives(list, criterion) {
    return list.slice().sort((a,b) => Number(b.isValid)-Number(a.isValid) || compareCombos(a,b,criterion));
  }

  // ==========================================================================
  // Predimensionamiento Automático e Iteración de Secciones (Sección 5)
  // ==========================================================================
  function predimensionAndIterateSections(p, referenceOnly = false) {
    const validation = validateBaseInputs(p,'search');
    if (!validation.valid) return { validation, iterations: [], selectedIter: null, reason: validation.errors.join(' ') };
    p = normalizeInputs(p);
    const rhoMin = p.rhoMin !== undefined ? p.rhoMin : 0.01;
    const rhoMax = p.rhoMax !== undefined ? p.rhoMax : 0.03;
    const alpha = p.trans === 'espiral' ? 0.85 : 0.80;
    const phiComp = p.trans === 'espiral' ? 0.75 : 0.65;
    const phiAlpha = alpha * phiComp;

    const PnReq = p.pu / phiAlpha;
    const fpMax = (1 - rhoMax) * (0.85 * p.fc) + rhoMax * p.fy;
    const AgReqAxial = (PnReq * 1000) / fpMax;
    const bMinTeo = Math.sqrt(AgReqAxial);
    const AgSismo = (p.pu * 1000) / (0.44 * p.fc);
    const AgRap = (p.pu * 1000) / (0.50 * p.fc);

    const summary = { validation, PnReq, fpMax, AgReqAxial, bMinTeo, AgSismo, AgRap };
    const iterations = [];
    if (referenceOnly) return { ...summary, iterations, selectedIter: null };
    const step = p.stepMm ?? 10, lo = p.dimMin ?? 300, hi = p.dimMax ?? 1200;
    const mode = p.shapeMode ?? 'cuadrada', ratio = p.aspectMax ?? 2;
    const fixed = optionalNumber(p.fixedB), criterion = p.sortBy ?? 'menor_acero';
    const diameters = p.commercialDiams ?? COMMERCIAL_DIAMS_DEFAULT;
    const maxArea = 16*barArea(Math.max(...diameters))/rhoMin;
    const widths = [];
    if (fixed !== null) widths.push(fixed);
    else for (let b=lo; b<=hi && b*b<=maxArea; b+=step) widths.push(b);
    const pairs = [];
    for (const b of widths) {
      if (mode !== 'rectangular' && b*b <= maxArea) pairs.push([b,b]);
      if (mode === 'cuadrada') continue;
      const start = lo + step*Math.max(0,Math.ceil((Math.max(b,AgReqAxial/b)-lo)/step));
      for (let h=start; h<=Math.min(hi,b*ratio,maxArea/b); h+=step) {
        if (h !== b || (mode === 'rectangular' && fixed !== null)) pairs.push([b,h]);
      }
    }
    pairs.sort(([a,b],[c,d]) => a*b-c*d || b-d);
    let selectedIter = null, pendingIter = null;
    for (const [b,h] of pairs) {
      const Ag = b*h;
      if ((p.pu > 0 && Ag < AgReqAxial) || Ag > maxArea || 2*(p.r+p.de+Math.min(...diameters)) >= b) continue;
      if (p.de < 10 || p.fc < (normOf(p) === 'ordinario' ? 17 : 21)) continue;
      if (normOf(p) !== 'ordinario' && b < 300) continue;
      if (selectedIter && criterion === 'menor_seccion' && Ag > selectedIter.Ag) break;
      if (selectedIter && criterion === 'menor_acero' && rhoMin*Ag > selectedIter.bestCombo.Ast) break;
      const slend = evalSlenderness(b,h,p);
      if (slend.state === STATES.NO_CUMPLE) continue;
      const best = searchCommercialRebar(b,h,p,null,true)[0];
      const provisional = slend.state === STATES.PENDIENTE || p.trans === 'espiral' || needsMaterialReview(p);
      const state = !best ? STATES.NO_CUMPLE : provisional ? STATES.PENDIENTE : STATES.CUMPLE;
      let abacus, combos;
      const it = { b,h,Ag,slend,state,bestCombo:best ?? null,accepted:state === STATES.CUMPLE,
        reason: !best ? 'Ningún armado del catálogo satisface resistencia, cuantía y detallado.' :
          provisional ? 'Sección provisional. ' + slend.reason : 'Cumple los controles evaluados.',
        get ab() { return abacus ??= evalAbacusDesign(b,h,{...p,muMagnified:slend.Mc}); },
        get allCombos() { return combos ??= sortRebarAlternatives(searchCommercialRebar(b,h,p),criterion); },
        get validCombos() { return this.allCombos.filter(c => c.isValid); }
      };
      iterations.push(it);
      if (it.accepted && (!selectedIter || compareCombos(best,selectedIter.bestCombo,criterion)<0)) selectedIter=it;
      if (state === STATES.PENDIENTE && (!pendingIter || compareCombos(best,pendingIter.bestCombo,criterion)<0)) pendingIter=it;
    }
    return { ...summary, iterations, selectedIter, pendingIter,
      reason: selectedIter ? selectedIter.reason : pendingIter ? 'Sin solución verificada en el rango. Existen secciones pendientes de evaluación.' :
        'Sin solución dentro del rango, la malla de dimensiones y el catálogo definidos.' };
  }

  // ==========================================================================
  // Análisis Integral de una Sección Definida (Examen, Completo o Manual)
  // ==========================================================================
  function analyzeDefinedColumn(p, opts) {
    const valCheck = validateBaseInputs(p, 'defined');
    if (!valCheck.valid) return { validation: valCheck, globalState: STATES.NO_CUMPLE, diagnostics: [] };
    p = normalizeInputs(p);
    const Ag = p.b * p.h;
    const beta1 = calcBeta1(p.fc);
    const ey = p.fy / ES;
    const isSpiral = Boolean(p.trans === 'espiral' || p.isSpiral);
    const alpha = isSpiral ? 0.85 : 0.80;
    const phiComp = isSpiral ? 0.75 : 0.65;

    const reinf = buildReinforcementSection(p);
    if (reinf.sLibreReal <= 0) return { validation: { valid:false, errors:['Las barras se tocan o se superponen.'], warnings:[] }, globalState:STATES.NO_CUMPLE, diagnostics:[] };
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
    const ldc1 = (0.24 * p.fy / Math.min(8.3,Math.sqrt(p.fc))) * reinf.dbMax;
    const ldc2 = 0.043 * p.fy * reinf.dbMax;
    const ldc = Math.max(ldc1, ldc2, 200);
    let lsc = Math.max((p.fy <= 420 ? 0.071*p.fy : 0.13*p.fy - 24)*reinf.dbMax, 300);
    const lowFcSurcharge = p.fc < 21;
    if (lowFcSurcharge) lsc *= 4 / 3;
    if (p.fy > 550) lsc = null; // También gobierna el traslapo a tracción (§25.5.5.1).

    // Diagnóstico detallado de incumplimientos para Modo Manual (Sección 4.2 y 13)
    const diagnostics = [];
    const rhoState = (rhog >= rhoMin && rhog <= rhoMax) ? STATES.CUMPLE : STATES.NO_CUMPLE;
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
      const causes = [
        [!trans.concreteOk,'Resistencia de hormigón inferior al mínimo del modo seleccionado'],
        [!trans.dimensionsOk,'Dimensiones sísmicas fuera de límites'],
        [!trans.diameterOk,'Diámetro del estribo fuera de límites'],
        [!trans.geometryOk,'Las ramas solicitadas carecen de barras de apoyo o dejan barras sin sujetar'],
        [!trans.sCentOk,'Separación central adoptada '+trans.sCentral+' mm superior a '+trans.sCentralLim+' mm'],
        [!trans.pitchOk,'Separación libre insuficiente para colocar los estribos']
      ].filter(([failed]) => failed).map(([,message]) => message);
      diagnostics.push({
        check: 'Refuerzo transversal y confinamiento sísmico',
        obtained: 'Ash,prov = (' + trans.AshProvX.toFixed(0) + ', ' + trans.AshProvY.toFixed(0) + ') mm²; s = ' + trans.sConf + ' mm; hx = ' + trans.hxEff.toFixed(0) + ' mm',
        limit: 'Ash,req = (' + trans.AshReqX.toFixed(0) + ', ' + trans.AshReqY.toFixed(0) + ') mm²; s_máx = ' + trans.sConfLim.toFixed(0) + ' mm; hx,máx = ' + trans.hxLim + ' mm',
        fix: causes.join('. ') || 'Revise Ash, las ramas apoyadas y la separación en los extremos.'
      });
    }
    if (slend.state !== STATES.CUMPLE) {
      diagnostics.push({
        check: slend.perpState !== STATES.CUMPLE ? 'Estabilidad en la dirección perpendicular' : 'Esbeltez y estabilidad del elemento',
        obtained: 'λ en flexión = '+slend.lambda.toFixed(2)+'; λ perpendicular = '+slend.lambdaPerp.toFixed(2),
        limit: 'Flexión '+slend.lambdaLim.toFixed(2)+'; perpendicular '+slend.perpLimit.toFixed(2)+
          (blank(p.m1m2Perp) ? ' (cribado conservador sin M1/M2 perpendicular)' : ''),
        fix: slend.reason
      });
    }

    // Estado global estricto (Sección 13: nunca declarar CUMPLE si hay NO_CUMPLE o PENDIENTE)
    if (isSpiral || needsMaterialReview(p)) {
      diagnostics.push({check:'Alcance del modelo', obtained:'Grado de acero o espiral fuera del detallado verificado.',
        limit:'Estribos rectilíneos y grados documentados.',fix:trans.normLevel === 'sismico_nec' && Math.max(p.fy,trans.fyt)>420 ? 'Identifique las posibles rótulas. En sus secciones NEC §9.2.5 limita la fluencia a 420 MPa.' : 'Verifique el detallado aplicable con la edición normativa del proyecto.'});
    }
    const mandatoryStates = [
      valCheck.valid ? STATES.CUMPLE : STATES.NO_CUMPLE,
      rhoState,
      env.state,
      trans.sLibreOk ? STATES.CUMPLE : STATES.NO_CUMPLE,
      trans.state,
      slend.state,
      (isSpiral || needsMaterialReview(p)) ? STATES.PENDIENTE : STATES.CUMPLE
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
      'rhomin', 'rhomax', 'mode', 'm1m2Perp', 'normativaTransversal', 'sConfManual', 'sCentralManual', 'legsXManual', 'legsYManual'
    ];
    keys.forEach(k => {
      if (data[k] !== undefined && data[k] !== null && data[k] !== '') {
        qp.set(k, String(data[k]));
      }
    });
    if ('m1m2' in data && blank(data.m1m2)) qp.set('m1m2','');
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
