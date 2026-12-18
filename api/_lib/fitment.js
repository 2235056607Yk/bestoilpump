'use strict'

// Match complete source entries, never substrings of part numbers or engine codes.
// These are presentation labels only. A translation adds no new vehicle application.
const names = new Map()
function entry(source,en,es=en,pt=en) {
  names.set(source,{en,es,pt})
}
entry('CHEVROLET MALIBU 2004-2014 新君威',
  'CHEVROLET MALIBU 2004-2014 / Regal (newer version)',
  'CHEVROLET MALIBU 2004-2014 / Regal (nueva versión)',
  'CHEVROLET MALIBU 2004-2014 / Regal (nova versão)')
entry('老款科帕奇2.4/欧宝安德拉',
  'Captiva 2.4 (earlier version) / Opel Antara',
  'Captiva 2.4 (versión anterior) / Opel Antara',
  'Captiva 2.4 (versão anterior) / Opel Antara')
entry('赛欧1.2 CHEVROLET lNEW SAIL 1.2 L','Sail 1.2 · CHEVROLET lNEW SAIL 1.2 L')
for (const [engine,teeth] of [['1.4',30],['1.6',29]]) {
  // Technical descriptions sometimes came in English or Portuguese.
// Match only reviewed complete descriptions. Leave all other strings intact.
function spec(source,zh,en,es,pt) {
  names.set(source,{zh,en,es,pt})
}
for (const [source,n] of [['24 Dentes 24teeth',24],['19Teeth',19],['24 TEETH',24]]) {
  spec(source,n+' 齿',n+' teeth',n+' dientes',n+' dentes')
}
spec('K4M 22TEETH','K4M · 22 齿','K4M · 22 teeth','K4M · 22 dientes','K4M · 22 dentes')
spec('22 TEETH RENAULT CLIO/KANGO 2001','RENAULT CLIO/KANGO 2001 · 22 齿','RENAULT CLIO/KANGO 2001 · 22 teeth','RENAULT CLIO/KANGO 2001 · 22 dientes','RENAULT CLIO/KANGO 2001 · 22 dentes')
spec('(22 TEETH DRIVE GEAR) RENAULT 1.5DCI K9K',
  'RENAULT 1.5DCI K9K · 22 齿主动齿轮','RENAULT 1.5DCI K9K · 22-tooth drive gear',
  'RENAULT 1.5DCI K9K · Engranaje motriz de 22 dientes','RENAULT 1.5DCI K9K · Engrenagem motora de 22 dentes')
for (const n of ['30.55','28.55','28','31']) {
  const metric=n.replace('.',',')+' mm'
  spec('GEAR:'+n+'MM','齿轮 '+n+' mm','Gear '+n+' mm','Engranaje '+n+' mm','Engrenagem '+metric)
}
spec('KB28-4JB1 GEAR:28MM','KB28-4JB1 · 齿轮 28 mm','KB28-4JB1 · Gear 28 mm','KB28-4JB1 · Engranaje 28 mm','KB28-4JB1 · Engrenagem 28 mm')
spec('GEAR','齿轮','Gear','Engranaje','Engrenagem')
spec('WITH HOLE','带孔','With hole','Con orificio','Com furo')
spec('WITH SENSOR HOLE','带传感器孔','With sensor opening','Con orificio para el sensor','Com furo para o sensor')
spec('(W/O WATER PUMP)','不含水泵','Without water pump','Sin bomba de agua','Sem bomba de água')
spec('INJECTION','喷射','Injection','Inyección','Injeção')
spec('OHV Supercharged','OHV 机械增压','OHV supercharged','OHV con compresor mecánico','OHV com compressor mecânico')
spec('OHV Naturally Aspirated','OHV 自然吸气','OHV naturally aspirated','OHV de aspiración natural','OHV de aspiração natural')
spec('KBD28,4JA1(EARLY)','KBD28,4JA1（早期款）','KBD28,4JA1 (early version)','KBD28,4JA1 (versión inicial)','KBD28,4JA1 (versão inicial)')
spec('MONTERO PICKUP 12 VALVE','MONTERO PICKUP · 12 气门','MONTERO PICKUP · 12 valves','MONTERO PICKUP · 12 válvulas','MONTERO PICKUP · 12 válvulas')
spec('XENIA TAHUN 2018','XENIA 2018','XENIA 2018','XENIA 2018','XENIA 2018')
for(const prefix of ['TOYOTA 2RZFE ','Toyota VAN 2RZ ','']){
  spec(prefix+'TIMING COVER',prefix+'正时罩盖',prefix+'timing cover',prefix+'tapa de distribución',prefix+'tampa da distribuição')
}
for(const n of ['1500','2500','3500']){
  const ram='DODGE RAM '+n
  spec(ram+' TRUCK',ram+' 货车',ram+' truck','Camión '+ram,'Caminhão '+ram)
}
const superEFI='SUPER 1.0 EFI/ GL 1.4 EFI'
spec(superEFI+'//',superEFI,superEFI,superEFI,superEFI)

const label='Lavida '+engine+' · '+teeth
  entry('朗逸'+engine+' '+teeth+'齿',label+' teeth',label+' dientes',label+' dentes')
}
entry('MAGOTAN 1.8T 迈腾1.8T','MAGOTAN 1.8T')
entry('新桑塔纳新捷达','Santana (newer version) / Jetta (newer version)','Santana (nueva versión) / Jetta (nueva versión)','Santana (nova versão) / Jetta (nova versão)')
entry('波罗','Polo')
entry('荣威550 LAND ROVER FREELANDER（路虎神行者）','Roewe 550 / LAND ROVER FREELANDER')
entry('荣威350','Roewe 350')
entry('荣威1.8T','Roewe 1.8T')
entry('KIA SPECTRA L4 2.0L 老款伊兰特 索纳塔',
  'KIA SPECTRA L4 2.0L / Elantra (earlier version) / Sonata',
  'KIA SPECTRA L4 2.0L / Elantra (versión anterior) / Sonata',
  'KIA SPECTRA L4 2.0L / Elantra (versão anterior) / Sonata')
entry('ACCORD CRV 2001-UP 200CC R20A1/R20A3 雅阁08 思域07','ACCORD CRV 2001-UP 200CC R20A1/R20A3 / Accord 08 / Civic 07')
entry('帕杰罗PajeroV31 N34 4G63 4G63K 4G64FR 4G64 CHRYSLER EAGLE PLYMOUTH 2000CC 2400CC 1993-1998',
  'Pajero V31 N34 4G63 4G63K 4G64FR 4G64 CHRYSLER EAGLE PLYMOUTH 2000CC 2400CC 1993-1998')
entry('corolla 7AFE vios 5afe 8afe 4AFE 威驰','Corolla 7AFE Vios 5afe 8afe 4AFE')
entry('ALTIS 1ZZFE/3ZZFE MR2 花冠','ALTIS 1ZZFE/3ZZFE / MR2 / Corolla')
entry('威志V2/V5(转子比1315厚50丝）',
  'Weizhi V2/V5 · Rotor thicker than on 1315 (“50 si” in transliteration, unit unconfirmed)',
  'Weizhi V2/V5 · Rotor más grueso que el del 1315 (transcripción «50 si», unidad por confirmar)',
  'Weizhi V2/V5 · Rotor mais espesso que o do 1315 (transliteração “50 si”, unidade a confirmar)')
entry('18齿','18 teeth','18 dientes','18 dentes')
entry('五十铃货车','Isuzu truck','Camión Isuzu','Caminhão Isuzu')
entry('五十铃皮卡','Isuzu pickup','Pickup Isuzu','Picape Isuzu')
entry('帕金斯','Perkins')
entry('切诺基 JEEP4.2(258)ENG-6CYL-3 3/4 BORE','Cherokee JEEP4.2(258)ENG-6CYL-3 3/4 BORE')

const label=(value,lang)=>names.get(value)?.[lang]||value
const displayModel=(d,lang)=>d.model==='五十铃货车'?label(d.model,lang):d.model||''
function applications(d,lang) {
  // A full set of manually entered local applications takes precedence.
  const raw=d.m||[]
  const tr=lang!=='zh'&&d.tr?.[lang]?.m
  return Array.isArray(tr) && tr.length===raw.length && tr.every(x=>typeof x==='string' && x.trim())
    ? tr : raw.map(x=>label(x,lang))
}

const stepped='15100-78051高边台阶'
const compound='LF02-14-100\u200a1119219'
// Keep both originals in the source. Do not infer an additional fit for 1119219.
function references(d){
  const raw=[d.oe,...(Array.isArray(d.oes)?d.oes:[])]
  return [...new Set(raw.filter(c=>c&&!(d.model==='BY-1563'&&c===compound))
    .map(c=>d.model==='BY-1317-B'&&c===stepped?'15100-78051':c))]
}

const missingFit={
  zh:'暂无适配资料，请提供 VIN 和发动机代码以便核对。',
  en:'Vehicle applications are not listed. Please provide the VIN and engine code to confirm fitment.',
  es:'No hay aplicaciones registradas. Indique el VIN y el código del motor para confirmar la compatibilidad.',
  pt:'Não há aplicações cadastradas. Informe o VIN e o código do motor para confirmar a aplicação.'
}
const missingOE={
  zh:'暂无 OE 号，请提供原件编号或照片以便核对。',
  en:'No OE number is listed. Please send the part number or a photo of the original part.',
  es:'No hay un número OE registrado. Envíe el número de pieza o una foto de la pieza original.',
  pt:'Não há número OE cadastrado. Envie o código da peça ou uma foto da peça original.'
}
const ambiguousYear={
  zh:'请按 VIN 核对具体年款和发动机。',
  en:'Confirm the model year and engine using the VIN.',
  es:'Confirme el año modelo y el motor con el VIN.',
  pt:'Confirme o ano-modelo e o motor pelo VIN.'
}
function checkNote(d,lang){
  const codes=d.oes||[], fit=d.m||[]
  if(d.model==='BY-1317-B'&&codes.includes(stepped))return {
    zh:'15100-78051 仅指高边台阶款，请对照原件确认台阶形状。',
    en:'15100-78051 refers to the raised-step version. Check the step profile against the original part.',
    es:'15100-78051 corresponde a la versión con escalón elevado. Compare el perfil del escalón con la pieza original.',
    pt:'15100-78051 corresponde à versão com ressalto elevado. Compare o perfil do ressalto com a peça original.'
  }[lang]
  if(d.model==='BY-1563'&&codes.includes(compound))return {
    zh:'原始记录“'+compound+'”的编号分隔待核实，请勿据此判断互换性。请同时核对发动机排量。',
    en:'The entry “'+compound+'” needs verification. Do not use it to infer interchangeability. Confirm engine displacement as well.',
    es:'El registro «'+compound+'» está pendiente de verificación. No lo use para determinar si las piezas son intercambiables. Confirme también la cilindrada.',
    pt:'O registro “'+compound+'” precisa de confirmação. Não o use para determinar se as peças são intercambiáveis. Confirme também a cilindrada.'
  }[lang]
  if(d.model==='BY-1011'&&(codes.includes('15100-RIP-UO1')||fit.some(s=>s.includes('200CC'))))return {
    zh:'排量、年款和 OE 编号待核实，请提供 VIN 和原件编号。',
    en:'Displacement, model year and OE numbers need verification. Please provide the VIN and original part number.',
    es:'La cilindrada, el año modelo y los números OE requieren verificación. Indique el VIN y el número de la pieza original.',
    pt:'A cilindrada, o ano-modelo e os números OE precisam de confirmação. Informe o VIN e o código da peça original.'
  }[lang]
  if(d.model==='BY-1314-B'&&fit.some(s=>s.includes('厚50丝')))return {
    zh:'请提供原件转子的实测厚度和单位，核对后再选型。',
    en:'Please confirm the measured rotor thickness and unit on the original part.',
    es:'Indique el espesor medido del rotor original y la unidad de medida.',
    pt:'Informe a espessura medida do rotor original e a unidade de medida.'
  }[lang]
  if(fit.some(s=>s.includes('老款')||s.includes('新君威')||s.includes('新桑塔纳')||s.includes('lNEW SAIL')))return ambiguousYear[lang]
  return ''
}
module.exports={applications,displayModel,references,missingFit,missingOE,checkNote}

