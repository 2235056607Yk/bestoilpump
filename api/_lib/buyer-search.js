'use strict'

// Only highlight applications reviewed against the BYWOP catalog. Retire a
// highlight automatically if its source record changes. Never infer years
// or combine engine codes from different application rows.
const reviewed = new Map([
  // model, primary OE, brand group, exact source text, buyer-facing application
  ['BY-1030', '646041', '别克GM', 'CHEVROLET ASTRA - 1.4', 'Chevrolet Astra 1.4'],
  ['BY-1159', '068115105BN', '大众', 'GOLF II (19E, 1G1) 1.6 TD', 'Volkswagen Golf II 1.6 TD'],
  ['BY-1052', '2131022010', '现代/起亚', 'HYUNDAI ACCENT G4AE', 'Hyundai Accent G4AE'],
  ['BY-1581', '16100-82010', '铃木', 'SUZUKI SAMURAI G13BA', 'Suzuki Samurai G13BA'],
  ['BY-1903', '1001.30', '雷诺/标致', 'PEUGEOT 504 SX - 1.8', 'Peugeot 504 SX 1.8'],
  ['BY-1931', '53021622AD', '其他', 'CHRYSLER 300 V8-5.7L', 'Chrysler 300 V8 5.7L'],
  ['BY-1005', '1510037030', '丰田', 'COROLLA 1ZRFE', 'Toyota Corolla 1ZRFE'],
  ['BY-1090', '25182605', '别克GM', 'DAEWOO LACETTI(J200)', 'Daewoo Lacetti J200'],
  ['BY-1314', '15100-97401', '大发', 'XENIA K3VE', 'Daihatsu Xenia K3VE'],
  ['BY-1055', '8970697381', '五十铃', 'KB28-4JB1 GEAR:28MM', 'Isuzu KB28 4JB1']
].map(([model, oe, brand, source, vehicle]) => [model, { oe, brand, source, vehicle }]))

function application(d, item, lang) {
  const entry = reviewed.get(d.model)
  if (!entry || d.s !== d.model.toLowerCase() || d.brand !== entry.brand ||
      d.n !== '机油泵' || d.p || d.oe !== entry.oe || !item.oes.includes(d.oe) ||
      !d.m?.some(row => row === entry.source ||
        (d.model === 'BY-1159' && row.startsWith(entry.source + ' ')))) return null

  const { vehicle } = entry
  const name = item.name
  const phrase = lang === 'zh' ? vehicle + ' ' + name
    : name + (lang === 'en' ? ' for ' : ' para ') + vehicle
  const size = d.model === 'BY-1055'
    ? { zh: ' · 齿轮 28 mm', en: ' · 28 mm gear', es: ' · Engranaje de 28 mm', pt: ' · Engrenagem de 28 mm' }[lang]
    : ''
  const ref = 'OE ' + d.oe + size
  const title = ref + ' | ' + phrase + ' | ' + d.model
  const h1 = phrase + ' · ' + ref + ' · ' + d.model
  const summary = {
    zh: '缤元 ' + d.model + ' ' + name + '适用于 ' + vehicle + '，主 OE 号为 ' + d.oe + '。',
    en: 'The ' + d.model + ' oil pump for the ' + vehicle + ' is listed under OE number ' + d.oe + '.',
    es: 'La bomba de aceite ' + d.model + ' para ' + vehicle + ' figura en el catálogo con el número OE ' + d.oe + '.',
    pt: 'A bomba de óleo ' + d.model + ' para ' + vehicle + ' consta no catálogo com o código OE ' + d.oe + '.'
  }[lang]
  // Present a second identifier for comparison only when it is actually
  // listed on this part. Do not promote a catalog reference to an interchange.
  const second = item.oes.find(code => code !== d.oe)
  const hint = second && !size ? {
    zh: '目录中同一型号的另一参考号为 ' + second + '。',
    en: 'Another catalog reference for this pump is ' + second + '.',
    es: 'Otra referencia de esta bomba en el catálogo es ' + second + '.',
    pt: 'Outra referência desta bomba no catálogo é ' + second + '.'
  }[lang] : ''
  return { title, h1, phrase, summary: summary + (hint ? (lang === 'zh' ? '' : ' ') + hint : '') }
}

// A shared number is not evidence of interchangeability or shared fitment.
function sharedGear(d, matches, lang) {
  if (d.model !== 'BY-1055' || matches.length !== 2) return null
  const other = matches.find(x => x.s === 'by-1020' && x.model === 'BY-1020' &&
    x.oe === d.oe && x.m?.includes('GEAR:31MM'))
  if (!other) return null
  return {
    slug: other.s,
    linkLabel: other.model + (lang === 'zh' ? '（31 mm）' : ' (31 mm)'),
    end: lang === 'zh' ? '。' : '.',
    text: {
      zh: '同一 OE 号有两种齿轮尺寸，请区分 BY-1055（28 mm）与',
      en: 'Compare gear sizes for this OE number. BY-1055 (28 mm) differs from',
      es: 'Verifique la medida del engranaje para este número OE. Compare BY-1055 (28 mm) con',
      pt: 'Confira a medida da engrenagem para este código OE. Compare BY-1055 (28 mm) com'
    }[lang]
  }
}

module.exports = { application, sharedGear }
