/* Ejecutable con Node y reutilizado por la página de regresión offline. */
(function (global) {
  'use strict';
  function runStageTwo(M, check) {
    const p = { b:480,h:480,fc:21,fy:420,lu:3500,r:40,de:10,dagg:19,
      caras:4,ncara:4,d1:20,ninterm:2,d2:18,pu:2800,mu:95,rhoMin:.01,rhoMax:.015,
      k:1,braced:'si',m1m2:.5,isManualMode:true };
    const analyze = overrides => M.analyzeDefinedColumn({...p,...overrides});
    const search = overrides => M.predimensionAndIterateSections({...p,m1m2Perp:.5,
      dimMin:300,dimMax:650,stepMm:10,sortBy:'menor_seccion',...overrides});
    const near = (x,y,eps=.0001) => Math.abs(x-y) <= eps;
    const test = (name,ok,detail) => check('Etapa 2',name,Boolean(ok),String(detail ?? ''));
    for (const [name,value] of [
      ['sCentralManual',-10],['sCentralManual',0],['sConfManual',0],['sConfManual',-1],
      ['legsXManual',4.5],['legsYManual',1],['ncara',3.5],['ninterm',Infinity],['ninterm',-1],
      ['k',0],['k',Infinity],['b',''],['h',0],['lu',NaN],['r',-1],['de',0],['dagg',0],
      ['d1',0],['d2',Infinity],['pu',''],['mu',NaN],['fc',Infinity],['fy','abc'],
      ['rhoMax',0],['rhoMax',.031],['rhoMin',.02],['m1m2',1.01],['m1m2Perp',NaN]
    ]) {
      const a = analyze({[name]:value});
      test(name+' = '+JSON.stringify(String(value))+' detiene el cálculo',!a.validation.valid && !a.reinf &&
        a.globalState === M.STATES.NO_CUMPLE,a.validation.errors.join(' '));
    }
    const A = analyze({}), B = analyze({ncara:5,ninterm:3,d1:16,d2:16});
    for (const [id,a,ast,pmax,mcap] of [['A',A,3292.3891,2827.0706,130.2673],['B',B,3216.9909,2811.3035,126.9896]]) {
      test(id+' área y capacidades frente a las tres referencias',
        near(a.reinf.Ast,ast) && near(a.Pmax,pmax) && near(a.env.phiMnAtPu,mcap),[a.reinf.Ast,a.Pmax,a.env.phiMnAtPu]);
    }
    // Equilibrio independiente con coordenadas explícitas de los dos armados de referencia.
    // Discretiza las barras directamente. La raíz se busca en el tramo de compresión.
    function independentCapacity(dCorner,dSide,nFace) {
      const bars=[], off=50+dCorner/2, inner=50+dSide/2;
      const area=d=>Math.PI*d*d/4;
      for (const y of [off,480-off]) bars.push([y,area(dCorner)],[y,area(dCorner)]);
      for (let i=1;i<nFace-1;i++) {
        const mid=off+i*(480-2*off)/(nFace-1);
        for (const y of [inner,480-inner,mid,mid]) bars.push([y,area(dSide)]);
      }
      function result(c) {
        const depth=Math.min(480,.85*c), C=.85*21*480*depth;
        let force=C,moment=C*(240-depth/2);
        for (const [y,a] of bars) {
          const stress=Math.max(-420,Math.min(420,600*(1-y/c)))-(y <= depth ? .85*21 : 0);
          force+=stress*a; moment+=stress*a*(240-y);
        }
        return {P:.65*force/1000,M:.65*moment/1e6};
      }
      let lo=300,hi=600;
      for (let i=0;i<60;i++) {
        const c=(lo+hi)/2;
        if (result(c).P>2800) hi=c; else lo=c;
      }
      return result((lo+hi)/2);
    }
    for (const [a,d,e,n] of [[A,20,18,4],[B,16,16,5]]) {
      const oracle=independentCapacity(d,e,n);
      test('Equilibrio independiente con '+n+' barras por cara',near(oracle.P,2800) && near(oracle.M,a.env.phiMnAtPu),oracle.M);
    }
    const opt = analyze({sCentralManual:' ',legsXManual:null,m1m2Perp:''});
    test('Omisión opcional conservada',opt.validation.valid && opt.trans.sCentral===100 && opt.globalState===M.STATES.PENDIENTE,opt.globalState);
    test('No hay equilibrio sobre un núcleo imposible',!analyze({b:150,r:80}).reinf);
    test('Barras que se superponen',!analyze({ncara:40}).env);
    for (const norm of ['sismico_nec','sismico_aci318_25']) {
      const a = analyze({normativaTransversal:norm,sCentralManual:110});
      test(norm+' rechaza los 110 mm del taller',a.trans.sCentralLim === 108 && !a.trans.sCentOk,a.trans.sCentralLim);
    }
    const aci = analyze({normativaTransversal:'sismico_aci318_25',fyt:420});
    test('ACI axial elevada, término c y número de barras apoyadas',
      near(aci.trans.kn,1.2) && near(aci.trans.Ash3X,.2*1.2*2800000*aci.trans.sConf*400/(420*160000)),aci.trans.Ash3X);
    const grade550=analyze({fy:550,normativaTransversal:'sismico_aci318_25'});
    test('Grado 550 y traslapo a compresión',grade550.trans.sCentralLim===90 && near(grade550.lsc,(.13*550-24)*20));
    const highFc=analyze({fc:75,pu:500,normativaTransversal:'sismico_aci318_25'});
    test('Confinamiento especial por resistencia alta aun con Pu bajo',!highFc.trans.highAxial && highFc.trans.hxLim===200 && highFc.trans.Ash3X>0);
    const ordinary=analyze({normativaTransversal:'ordinario',sCentralManual:120});
    test('Ordinario con estribos regulares y Ash no aplicable',ordinary.trans.Lo===0 &&
      ordinary.trans.ashState===M.STATES.NO_APLICA && near(ordinary.trans.sCentralReal,3500/30),ordinary.trans.sCentralReal);
    const small=analyze({b:280,pu:500});
    test('Lado sísmico menor de 300 y estribo Ø8',!small.trans.dimensionsOk && !analyze({de:8}).trans.diameterOk);
    const impossible=analyze({legsXManual:9});
    test('Nueve ramas para cuatro barras no multiplican Ash',!impossible.trans.geometryOk &&
      near(impossible.trans.AshProvX,4*Math.PI*25) && !impossible.trans.allOk,impossible.trans.AshProvX);
    const poor=analyze({legsXManual:2,legsYManual:2,sConfManual:100});
    test('Confinamiento deficiente y alternativa realizable',!poor.trans.ashOk && poor.trans.alternatives.some(t =>
      t.allOk && t.legsX<=4 && t.legsY<=4));
    for (const [name,t] of [['NEC',A.trans],['ACI',aci.trans]]) {
      const xs=t.xFace, hook=xs.hooks[0];
      const coords=name==='NEC' ? xs.coords : xs.supported;
      const gap=Math.max(...coords.slice(1).map((v,i)=>v-coords[i]));
      test(name+' hx sale del dibujo y cada gancho abraza dos barras',near(gap,t.hxEffB) &&
        A.reinf.allBars.some(a=>a.y===hook.a.y && a.z===hook.a.z) && hook.b.y>hook.a.y &&
        near(Math.hypot(hook.near.arcEnd.y-hook.near.tip.y,hook.near.arcEnd.z-hook.near.tip.z),75),gap);
    }
    const real = analyze({sCentralManual:120}).trans;
    test('120 mm adoptados dan 115,79 mm reales, fuera del límite mixto',
      real.sCentral===120 && near(real.sCentralReal,2200/19) && !real.sCentOk && real.yPositions.length===32,real.sCentralReal);
    for (const lu of [400,900,1000,1160,3500,4999]) {
      const t=analyze({lu,sCentralManual:108}).trans, ys=t.yPositions;
      const ok=ys.slice(1).every((y,i)=>y>ys[i] &&
        y-ys[i] <= (ys[i]<t.LconfReal-1e-8 || y>lu-t.LconfReal+1e-8 ? t.sConf : t.sCentral)+1e-8);
      test('Cobertura completa para lu = '+lu,ok && t.LconfReal>=Math.min(t.Lo,lu/2) &&
        ys.length===t.nBot+t.nMid+t.nTop && near(ys[0],lu-ys.at(-1)),ys.length+' estribos');
    }
    const narrow=analyze({lu:1101}).trans;
    test('Zonas casi contiguas se unen sin un hueco submilimétrico',narrow.LcentReal===0 && narrow.pitchOk,narrow.sConfReal);
    test('Hormigón por debajo del mínimo sísmico',!analyze({fc:18}).trans.concreteOk);
    const cornerOnly=analyze({b:500,h:500,r:85,ncara:2,ninterm:0,d1:32,pu:100});
    test('NEC exige amarre suplementario para dimensión de 500 mm',!cornerOnly.trans.geometryOk);
    const directInvalid = action => { try { action(); return false; } catch (error) { return error instanceof RangeError; } };
    test('Acceso directo a esbeltez con Pu no finita',directInvalid(()=>M.evalSlenderness(480,480,{...p,pu:NaN})));
    test('Acceso directo al detallado con Pu no finita',directInvalid(()=>M.evalTransverseConfig(480,480,{...p,pu:NaN},A.reinf,10,100,4,4)));
    test('Sin carga axial no se amplifica el momento por pandeo',M.evalSlenderness(300,300,{...p,pu:0,braced:'no',lu:5000}).state === M.STATES.CUMPLE);
    const rect=analyze({b:350,h:550,fc:28,lu:4400,pu:900,mu:50,rhoMax:.03,ncara:3,ninterm:3,legsXManual:3,legsYManual:5,sConfManual:75,sCentralManual:100});
    test('Esbeltez en dirección perpendicular',rect.slend.flexState===M.STATES.CUMPLE &&
      rect.slend.perpState===M.STATES.PENDIENTE && rect.globalState===M.STATES.PENDIENTE,[rect.slend.lambda,rect.slend.lambdaPerp]);
    const bend = ratio => M.evalSlenderness(300,300,{...p,pu:900,mu:60,fc:28,lu:4200,m1m2:ratio});
    test('Signos y amplificación coherentes',near(bend(-1).Cm,1) && near(bend(1).Cm,.2) &&
      bend(-1).lambdaLim===22 && bend(1).lambdaLim===40 && bend(-1).Mc>bend(1).Mc);
    test('La inestabilidad nunca se acepta',M.evalSlenderness(300,300,{...p,pu:9000,lu:5000}).state===M.STATES.NO_CUMPLE);
    const beyond=search({mu:400});
    test('Solución más allá de la ventana de 510 mm',beyond.selectedIter?.b===580 && beyond.selectedIter?.h===580,beyond.selectedIter?.b);
    const none=search({mu:400,dimMax:510});
    test('Sin solución y máximo inalterado',!none.selectedIter && !none.pendingIter && none.reason.includes('Sin solución') &&
      none.iterations.every(i=>i.h<=510),none.reason);
    const singleton=search({dimMin:470,dimMax:470,stepMm:10});
    test('Intervalo de una dimensión',!singleton.selectedIter && singleton.iterations.every(i=>i.h===470 && i.b===470),singleton.iterations.length);
    test('Límites invertidos y ancho fijo externo rechazados',!search({dimMax:290}).validation.valid &&
      !search({fixedB:700}).validation.valid);
    const pending=search({dimMin:480,dimMax:480,m1m2Perp:''});
    test('Solución pendiente diferenciada de solución verificada',!pending.selectedIter && pending.pendingIter?.state===M.STATES.PENDIENTE);
    for (const sortBy of ['menor_seccion','menor_acero','menor_barras','facilidad_constructiva']) {
      const found=search({sortBy,dimMin:480,dimMax:500});
      const combos=[480,490,500].flatMap(b=>M.searchCommercialRebar(b,b,{...p,m1m2Perp:.5}).filter(c=>c.isValid));
      const expected=M.sortRebarAlternatives(combos,sortBy)[0];
      test('Óptimo global frente a enumeración exhaustiva: '+sortBy,
        found.selectedIter?.bestCombo.key===expected.key,expected.key);
    }
    const qp=new URLSearchParams(M.buildTransferQuery({...p,sCentralManual:108,m1m2Perp:0,legsXManual:4}));
    test('URL conserva cero, paso y ramas',qp.get('m1m2Perp')==='0' && qp.get('sCentralManual')==='108' && qp.get('legsXManual')==='4');
  }
  global.runStageTwo = runStageTwo;
  if (typeof module !== 'undefined' && require.main === module) {
    require('../columnas_motor.js');
    let total=0, failed=0;
    runStageTwo(global.ColumnasMotor,(_,name,ok,detail) => {
      total++;
      if (!ok) { failed++; console.error('FALLO',name,detail); }
    });
    console.log((total-failed)+'/'+total+' comprobaciones de la etapa 2');
    process.exitCode=failed ? 1 : 0;
  }
})(globalThis);
