'use strict'
const copy = {
  "zh": {
    "title": "缤元机械国际化网站正式上线",
    "body": "玉环缤元机械有限公司国际官网现已上线。目前，采购人员可使用简体中文、英语、拉美西班牙语或俄语浏览机油泵产品目录。\n在首页输入 OE 号或 BYWOP 型号，即可查看匹配的产品。例如，搜索 646041 可进入 BY-1030 的详情页，查看参考编号和适配车型。切换语言后，页面仍会显示同一型号。\n如需核对多个编号，可使用批量查询。遇到一个编号对应多款产品时，请先核对车型和发动机信息，再将所需型号加入询价单并填写采购数量。",
    "caption": "玉环缤元机械加工车间全景，中央通道两侧排列着机床和工件周转箱。"
  },
  "en": {
    "title": "Binyuan Machinery launches its international website",
    "body": "The BYWOP international website is now live. The oil pump catalog is currently available in Simplified Chinese, English, Latin American Spanish and Russian.\nEnter an OE number or BYWOP part number on the home page to find a pump. For example, searching for 646041 leads to BY-1030. The product page lists OE references and vehicle applications. Switching languages keeps you on the same part.\nFor a longer parts list, use batch lookup. If one reference matches several pumps, check the vehicle and engine details before adding a part to your quote request and entering the quantity you need.",
    "caption": "Machine tools and parts bins on both sides of the central aisle in the BYWOP machining workshop."
  },
  "es": {
    "title": "Binyuan Machinery estrena su sitio web internacional",
    "body": "Ya está disponible el sitio web internacional de BYWOP. Actualmente, el catálogo de bombas de aceite se puede consultar en chino simplificado, inglés, español latinoamericano y ruso.\nPara encontrar una bomba, ingrese el número OE o el modelo BYWOP en la página de inicio. Por ejemplo, al buscar 646041, podrá abrir la ficha del modelo BY-1030 y consultar sus referencias OE y los vehículos compatibles. Al cambiar de idioma, seguirá en la ficha del mismo modelo.\nSi tiene una lista de referencias, use la consulta en lote. Si un número corresponde a varias bombas, verifique los datos del vehículo y del motor antes de agregar el modelo a su solicitud de cotización e indicar la cantidad que necesita.",
    "caption": "Máquinas herramienta y contenedores de piezas a ambos lados del pasillo central del taller de mecanizado de BYWOP."
  },
  "ru": {
    "title": "Binyuan Machinery запускает международный сайт",
    "body": "Компания Yuhuan Binyuan Machinery Co., Ltd. запустила международный сайт BYWOP. Каталог масляных насосов сейчас доступен на китайском (упрощённое письмо), английском, испанском (Латинская Америка) и русском языках.\nВведите номер OE или артикул BYWOP на главной странице. Например, по номеру 646041 можно открыть карточку насоса BY-1030 и проверить каталожные номера и применяемость. При смене языка откроется та же модель.\nЧтобы проверить несколько номеров сразу, воспользуйтесь пакетным поиском. Если одному номеру соответствуют несколько насосов, сверьте модель автомобиля и данные двигателя. Затем добавьте нужный насос в запрос цены и укажите количество.",
    "caption": "Общий вид цеха механической обработки BYWOP. По обе стороны центрального прохода расположены станки и контейнеры для деталей."
  }
}
// Single editorial release shared by the existing news routes.
module.exports = function launchArticle(lang) {
  const {title, body, caption} = copy[lang] || copy.en
  const id = 20261218
  const created_at = '2026-12-18T11:18:21+08:00'
  return {
    id, title, body, caption, created_at, author: 'BYWOP', image_type: 'image/jpeg',
    blocks: [
      {type: 'image', src: '/news/img-' + id + '-0.jpg', caption, align: 'center', width: 100},
      ...body.split('\n').map(text => ({type: 'text', text, align: 'left'}))
    ],
    includeIn(rows) {
      if (rows.some(row => Number(row.id) === id)) return rows
      const index = rows.findIndex(row => Date.parse(row.created_at) < Date.parse(created_at))
      const result = rows.slice()
      result.splice(index < 0 ? rows.length : index, 0, this)
      return result.slice(0, 60)
    }
  }
}
