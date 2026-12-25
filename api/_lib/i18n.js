'use strict'

// 多语言词表（16 种语言）：配件名称 / 安装位置 / 品牌 / 车型描述
// zh 为原文；ar / hi / th 暂用英文（汽车配件术语在阿拉伯语/印地语/泰语中通常直接使用英文）

const LANGS = Object.keys(require('../../languages').markets)

// ---------- 配件名称 ----------
const PART_KEYS = ['机油泵', '机油泵总成', '泵体', '泵盖', '齿轮组件', '转子', '集滤器', '吸油管', '驱动齿轮', '链轮', '油封', '密封垫', '限压阀', '定位销', '总成']
const PART_T = {
  //                  机油泵      机油泵总成   泵体        泵盖         齿轮组件    转子        集滤器      吸油管      驱动齿轮    链轮        油封        密封垫      限压阀      定位销      总成
  en: ['Oil pump', 'Oil pump assembly', 'Pump body', 'Pump cover', 'Gear set', 'Rotor', 'Oil strainer', 'Pickup tube', 'Drive gear', 'Sprocket', 'Oil seal', 'Gasket', 'Relief valve', 'Dowel pin', 'assembly'],
  es: ['Bomba de aceite', 'Bomba de aceite completa', 'Cuerpo de bomba', 'Tapa de bomba', 'Juego de engranajes', 'Rotor', 'Colador de aceite', 'Tubo de aspiración', 'Engranaje motriz', 'Piñón de cadena', 'Retén de aceite', 'Junta', 'Válvula de descarga', 'Pasador de centrado', 'conjunto'],
  fr: ['Pompe à huile', 'Pompe à huile complète', 'Corps de pompe', 'Couvercle de pompe', 'Jeu de pignons', 'Rotor', 'Crépine d’huile', 'Tube d’aspiration', 'Pignon d’entraînement', 'Pignon de chaîne', 'Joint spi', 'Joint d’étanchéité', 'Soupape de décharge', 'Goupille de centrage', 'ensemble'],
  de: ['Ölpumpe', 'Ölpumpe komplett', 'Pumpengehäuse', 'Pumpendeckel', 'Zahnradsatz', 'Rotor', 'Ölsieb', 'Saugrohr', 'Antriebszahnrad', 'Kettenrad', 'Wellendichtring', 'Dichtung', 'Überdruckventil', 'Passstift', 'Baugruppe'],
  pt: ['Bomba de óleo', 'Bomba de óleo completa', 'Corpo da bomba', 'Tampa da bomba', 'Conjunto de engrenagens', 'Rotor', 'Crivo de óleo', 'Tubo de sucção', 'Engrenagem motora', 'Roda dentada', 'Retentor de óleo', 'Junta de vedação', 'Válvula de alívio', 'Pino de guia', 'conjunto'],
  ru: ['Масляный насос', 'Масляный насос в сборе', 'Корпус масляного насоса', 'Крышка масляного насоса', 'Комплект шестерён', 'Ротор', 'Маслоприёмник', 'Маслозаборная трубка', 'Ведущая шестерня', 'Звёздочка', 'Сальник', 'Прокладка', 'Предохранительный клапан', 'Установочный штифт', 'в сборе'],
  ja: ['オイルポンプ', 'オイルポンプASSY', 'ポンプボディ', 'ポンプカバー', 'ギヤセット', 'ロータ', 'オイルストレーナー', 'オイル吸込パイプ', 'ドライブギヤ', 'スプロケット', 'オイルシール', 'ガスケット', 'リリーフバルブ', 'ノックピン', 'ASSY'],
  ko: ['오일 펌프', '오일 펌프 어셈블리', '펌프 바디', '펌프 커버', '기어 세트', '로터', '오일 스트레이너', '오일 흡입 파이프', '구동 기어', '스프로킷', '오일 씰', '가스켓', '릴리프 밸브', '노크 핀', '어셈블리'],
  it: ['Pompa olio', 'Pompa olio completa', 'Corpo pompa', 'Coperchio pompa', 'Set di ingranaggi', 'Rotore', 'Filtro a retina', 'Tubo di aspirazione', 'Ingranaggio di comando', 'Pignone', 'Paraolio', 'Guarnizione', 'Valvola di scarico', 'Spina di centraggio', 'assieme'],
  tr: ['Yağ pompası', 'Yağ pompası takımı', 'Pompa gövdesi', 'Pompa kapağı', 'Dişli seti', 'Rotor', 'Yağ süzgeci', 'Emme borusu', 'Tahrik dişlisi', 'Zincir dişlisi', 'Yağ keçesi', 'Conta', 'Tahliye valfi', 'Kılavuz pim', 'takım'],
  vi: ['Bơm dầu', 'Bơm dầu hoàn chỉnh', 'Thân bơm', 'Nắp bơm', 'Bộ bánh răng', 'Rôto', 'Lưới lọc dầu', 'Ống hút dầu', 'Bánh răng dẫn động', 'Đĩa xích', 'Phớt dầu', 'Gioăng', 'Van xả áp', 'Chốt định vị', 'cụm'],
  id: ['Pompa oli', 'Pompa oli lengkap', 'Badan pompa', 'Tutup pompa', 'Set roda gigi', 'Rotor', 'Saringan oli', 'Pipa isap', 'Roda gigi penggerak', 'Sprocket', 'Seal oli', 'Paking', 'Katup relief', 'Pin dowel', 'rakitan'],
}
// ar / hi / th 使用英文
PART_T.ar = PART_T.en; PART_T.hi = PART_T.en; PART_T.th = PART_T.en

// ---------- 安装位置 ----------
const POS_KEYS = ['左前', '右前', '左后', '右后', '左侧', '右侧', '前部', '后部', '发动机前端', '发动机后端', '曲轴前端', '油底壳内', '变速箱侧', '发动机前端左右通用', '油底壳内左右通用', '曲轴前端左右通用', '泵体侧', '泵盖侧']
const POS_T = {
  //                左前         右前          左后         右后         左侧      右侧      前部      后部      发动机前端     发动机后端    曲轴前端       油底壳内         变速箱侧      发动机前端左右通用      油底壳内左右通用            曲轴前端左右通用            泵体侧                    泵盖侧
  en: ['Front left', 'Front right', 'Rear left', 'Rear right', 'Left side', 'Right side', 'Front section', 'Rear section', 'Engine front', 'Engine rear', 'Crankshaft front', 'Inside oil pan', 'Transmission side', 'Engine front (left/right)', 'Inside oil pan (left/right)', 'Crankshaft front (left/right)', 'Pump body side', 'Pump cover side'],
  es: ['Delantero izquierdo', 'Delantero derecho', 'Trasero izquierdo', 'Trasero derecho', 'Lado izquierdo', 'Lado derecho', 'Sección delantera', 'Sección trasera', 'Parte delantera del motor', 'Parte trasera del motor', 'Parte delantera del cigüeñal', 'Dentro del cárter de aceite', 'Lado de la transmisión', 'Parte delantera del motor (izq./der.)', 'Dentro del cárter (izq./der.)', 'Parte delantera del cigüeñal (izq./der.)', 'Lado del cuerpo de bomba', 'Lado de la tapa de bomba'],
  fr: ['Avant gauche', 'Avant droit', 'Arrière gauche', 'Arrière droit', 'Côté gauche', 'Côté droit', 'Partie avant', 'Partie arrière', 'Avant du moteur', 'Arrière du moteur', 'Avant du vilebrequin', 'Dans le carter d’huile', 'Côté transmission', 'Avant du moteur (G/D)', 'Dans le carter d’huile (G/D)', 'Avant du vilebrequin (G/D)', 'Côté corps de pompe', 'Côté couvercle de pompe'],
  de: ['Vorne links', 'Vorne rechts', 'Hinten links', 'Hinten rechts', 'Links', 'Rechts', 'Vorderer Bereich', 'Hinterer Bereich', 'Motor vorne', 'Motor hinten', 'Kurbelwelle vorne', 'In der Ölwanne', 'Getriebeseite', 'Motor vorne (li./re.)', 'In der Ölwanne (li./re.)', 'Kurbelwelle vorne (li./re.)', 'Pumpengehäuseseite', 'Pumpendeckelseite'],
  pt: ['Dianteiro esquerdo', 'Dianteiro direito', 'Traseiro esquerdo', 'Traseiro direito', 'Lado esquerdo', 'Lado direito', 'Secção dianteira', 'Secção traseira', 'Frente do motor', 'Traseira do motor', 'Frente da cambota', 'Dentro do cárter de óleo', 'Lado da transmissão', 'Frente do motor (esq./dir.)', 'Dentro do cárter (esq./dir.)', 'Frente da cambota (esq./dir.)', 'Lado do corpo da bomba', 'Lado da tampa da bomba'],
  ru: ['Передний левый', 'Передний правый', 'Задний левый', 'Задний правый', 'Левая сторона', 'Правая сторона', 'Передняя часть', 'Задняя часть', 'Передняя часть двигателя', 'Задняя часть двигателя', 'Передняя часть коленвала', 'Внутри масляного поддона', 'Сторона коробки передач', 'Передняя часть двигателя (лев./прав.)', 'Внутри масляного поддона (лев./прав.)', 'Передняя часть коленвала (лев./прав.)', 'Сторона корпуса насоса', 'Сторона крышки насоса'],
  ja: ['フロント左', 'フロント右', 'リヤ左', 'リヤ右', '左側', '右側', '前部', '後部', 'エンジン前側', 'エンジン後側', 'クランクシャフト前側', 'オイルパン内', 'トランスミッション側', 'エンジン前側（左右共通）', 'オイルパン内（左右共通）', 'クランクシャフト前側（左右共通）', 'ポンプボディ側', 'ポンプカバー側'],
  ko: ['앞 왼쪽', '앞 오른쪽', '뒤 왼쪽', '뒤 오른쪽', '왼쪽', '오른쪽', '전방', '후방', '엔진 전방', '엔진 후방', '크랭크축 전방', '오일 팬 내부', '변속기 측', '엔진 전방 (좌우 공용)', '오일 팬 내부 (좌우 공용)', '크랭크축 전방 (좌우 공용)', '펌프 바디 측', '펌프 커버 측'],
  it: ['Anteriore sinistro', 'Anteriore destro', 'Posteriore sinistro', 'Posteriore destro', 'Lato sinistro', 'Lato destro', 'Parte anteriore', 'Parte posteriore', 'Lato anteriore motore', 'Lato posteriore motore', 'Lato anteriore albero motore', 'All’interno della coppa olio', 'Lato trasmissione', 'Lato anteriore motore (sx/dx)', 'All’interno coppa olio (sx/dx)', 'Lato anteriore albero motore (sx/dx)', 'Lato corpo pompa', 'Lato coperchio pompa'],
  tr: ['Ön sol', 'Ön sağ', 'Arka sol', 'Arka sağ', 'Sol taraf', 'Sağ taraf', 'Ön bölüm', 'Arka bölüm', 'Motor önü', 'Motor arkası', 'Krank önü', 'Karter içi', 'Şanzıman tarafı', 'Motor önü (sol/sağ)', 'Karter içi (sol/sağ)', 'Krank önü (sol/sağ)', 'Pompa gövdesi tarafı', 'Pompa kapağı tarafı'],
  vi: ['Trước trái', 'Trước phải', 'Sau trái', 'Sau phải', 'Bên trái', 'Bên phải', 'Phần trước', 'Phần sau', 'Phía trước động cơ', 'Phía sau động cơ', 'Phía trước trục khuỷu', 'Bên trong cácte dầu', 'Phía hộp số', 'Phía trước động cơ (trái/phải)', 'Trong cácte dầu (trái/phải)', 'Phía trước trục khuỷu (trái/phải)', 'Phía thân bơm', 'Phía nắp bơm'],
  id: ['Depan kiri', 'Depan kanan', 'Belakang kiri', 'Belakang kanan', 'Sisi kiri', 'Sisi kanan', 'Bagian depan', 'Bagian belakang', 'Depan mesin', 'Belakang mesin', 'Depan poros engkol', 'Di dalam bak oli', 'Sisi transmisi', 'Depan mesin (kiri/kanan)', 'Di dalam bak oli (kiri/kanan)', 'Depan poros engkol (kiri/kanan)', 'Sisi badan pompa', 'Sisi tutup pompa'],
}
POS_T.ar = POS_T.en; POS_T.hi = POS_T.en; POS_T.th = POS_T.en

// ---------- 车型描述 ----------
const MODEL_KEYS = ['手动挡', '自动挡', '四驱', '两驱', '前驱', '新能源', '柴油', '汽油', '系列', '起', '款', '年款']
const MODEL_T = {
  en: [' MT', ' AT', ' 4WD', ' 2WD', ' FWD', ' NEV', ' diesel', ' petrol', ' series', ' onwards', '', ''],
  es: [' MT', ' AT', ' 4x4', ' 4x2', ' delantera', ' NEV', ' diésel', ' gasolina', ' serie', ' en adelante', '', ''],
  fr: [' BVM', ' BVA', ' 4x4', ' 4x2', ' traction avant', ' NEV', ' diesel', ' essence', ' série', ' et après', '', ''],
  de: [' Schaltgetriebe', ' Automatik', ' 4WD', ' 2WD', ' Frontantrieb', ' NEV', ' Diesel', ' Benzin', ' Serie', ' ab', '', ''],
  pt: [' MT', ' AT', ' 4x4', ' 4x2', ' tração dianteira', ' NEV', ' diesel', ' gasolina', ' série', ' em diante', '', ''],
  ru: [' МКПП', ' АКПП', ' 4WD', ' 2WD', ' передний привод', ' NEV', ' дизель', ' бензин', ' серия', ' с', '', ''],
  ja: [' MT', ' AT', ' 4WD', ' 2WD', ' FF', ' NEV', ' ディーゼル', ' ガソリン', ' シリーズ', '以降', '', ''],
  ko: [' 수동', ' 자동', ' 4WD', ' 2WD', ' 전륜', ' NEV', ' 디젤', ' 가솔린', ' 시리즈', ' 이후', '', ''],
  it: [' MT', ' AT', ' 4WD', ' 2WD', ' trazione anteriore', ' NEV', ' diesel', ' benzina', ' serie', ' in poi', '', ''],
  tr: [' MT', ' AT', ' 4WD', ' 2WD', ' önden çekiş', ' NEV', ' dizel', ' benzinli', ' seri', ' ve sonrası', '', ''],
  vi: [' số sàn', ' số tự động', ' 4WD', ' 2WD', ' cầu trước', ' NEV', ' diesel', ' xăng', ' dòng', ' trở đi', '', ''],
  id: [' MT', ' AT', ' 4WD', ' 2WD', ' penggerak depan', ' NEV', ' diesel', ' bensin', ' seri', ' ke atas', '', ''],
}
MODEL_T.ar = MODEL_T.en; MODEL_T.hi = MODEL_T.en; MODEL_T.th = MODEL_T.en

// ---------- 品牌（非中文语言统一用拉丁名，ru/ja/ko 另给本地写法） ----------
const BRAND_LATIN = {
  福特: 'Ford', 林肯: 'Lincoln', 水星: 'Mercury', 比亚迪: 'BYD', 腾势: 'Denza', 仰望: 'Yangwang',
  方程豹: 'Fangchengbao', 马自达: 'Mazda', 奇瑞: 'Chery', 捷途: 'Jetour', 开瑞: 'Karry',
  路虎: 'Land Rover', 捷豹: 'Jaguar', 上汽大通: 'Maxus', 江铃: 'JMC', 海马: 'Haima', 力帆: 'Lifan',
  理想: 'Li Auto', 极氪: 'Zeekr', 岚图: 'Voyah', 小米: 'Xiaomi', 宝沃: 'Borgward',
  三菱: 'Mitsubishi', 日产: 'Nissan', 丰田: 'Toyota', 本田: 'Honda', 铃木: 'Suzuki',
  五十铃: 'Isuzu', 大发: 'Daihatsu', 现代: 'Hyundai', 起亚: 'Kia', 大众: 'Volkswagen',
  奥迪: 'Audi', 宝马: 'BMW', 奔驰: 'Mercedes-Benz', 保时捷: 'Porsche', 沃尔沃: 'Volvo',
  标致: 'Peugeot', 雪铁龙: 'Citroën', 克莱斯勒: 'Chrysler', 道奇: 'Dodge', 吉普: 'Jeep',
  吉利: 'Geely', 长城: 'Great Wall', 长安: 'Changan', 东风: 'Dongfeng', 东风风行: 'Dongfeng Forthing',
  广汽: 'GAC', 北汽: 'BAIC', 众泰: 'Zotye', 东南: 'Soueast', 五菱: 'Wuling', 宝骏: 'Baojun',
  启辰: 'Venucia', 猎豹: 'Leopaard', 林海: 'Linhai', 特斯拉: 'Tesla', 创维: 'Skyworth', 斯巴鲁: 'Subaru',
  大运: 'Dayun', 陕汽: 'Shacman', 哈弗: 'Haval', 魏牌: 'WEY', 领克: 'Lynk & Co', 荣威: 'Roewe', 名爵: 'MG',
  别克: 'Buick', 雪佛兰: 'Chevrolet', 欧宝: 'Opel', 沃克斯豪尔: 'Vauxhall', 大宇: 'Daewoo',
  凯迪拉克: 'Cadillac', 萨博: 'Saab', 吉姆西: 'GMC', 通用: 'GM', 雷克萨斯: 'Lexus',
  英菲尼迪: 'Infiniti', 讴歌: 'Acura', 雷诺: 'Renault', 菲亚特: 'Fiat', 斯柯达: 'Skoda',
  西雅特: 'SEAT', 达契亚: 'Dacia', 拉达: 'Lada', 霍顿: 'Holden', 宝腾: 'Proton',
  日野: 'Hino', 三菱扶桑: 'Fuso', 阿尔法罗密欧: 'Alfa Romeo',
}
const BRAND_RU = { 福特: 'Форд', 比亚迪: 'BYD', 马自达: 'Мазда', 路虎: 'Ленд Ровер', 捷豹: 'Ягуар', 奇瑞: 'Чери', 三菱: 'Мицубиси', 丰田: 'Тойота', 日产: 'Ниссан', 大众: 'Фольксваген', 沃尔沃: 'Вольво', 奔驰: 'Мерседес-Бенц', 宝马: 'БМВ', 保时捷: 'Порше', 现代: 'Хендэ', 起亚: 'Киа', 铃木: 'Сузуки', 林肯: 'Линкольн', 水星: 'Меркури', 吉利: 'Джили', 长安: 'Чанган', 东风: 'Дунфэн', 本田: 'Хонда', 五十铃: 'Исудзу', 大发: 'Дайхацу', 奥迪: 'Ауди', 标致: 'Пежо', 雪铁龙: 'Ситроен', 克莱斯勒: 'Крайслер', 道奇: 'Додж', 吉普: 'Джип', 斯巴鲁: 'Субару', 别克: 'Бьюик', 雪佛兰: 'Шевроле', 欧宝: 'Опель', 大宇: 'Дэу', 凯迪拉克: 'Кадиллак', 萨博: 'Сааб', 雷克萨斯: 'Лексус', 雷诺: 'Рено', 菲亚特: 'Фиат', 斯柯达: 'Шкода', 日野: 'Хино' }
const BRAND_JA = { 福特: 'フォード', 比亚迪: 'BYD', 马自达: 'マツダ', 路虎: 'ランドローバー', 捷豹: 'ジャガー', 奇瑞: 'チェリー', 三菱: '三菱', 丰田: 'トヨタ', 日产: '日産', 大众: 'フォルクスワーゲン', 沃尔沃: 'ボルボ', 奔驰: 'メルセデス・ベンツ', 宝马: 'BMW', 保时捷: 'ポルシェ', 现代: 'ヒュンダイ', 起亚: '起亜', 铃木: 'スズキ', 林肯: 'リンカーン', 水星: 'マーキュリー', 吉利: 'ジーリー', 长安: '長安', 东风: '東風', 本田: 'ホンダ', 五十铃: 'いすゞ', 大发: 'ダイハツ', 奥迪: 'アウディ', 标致: 'プジョー', 雪铁龙: 'シトロエン', 克莱斯勒: 'クライスラー', 道奇: 'ダッジ', 吉普: 'ジープ', 斯巴鲁: 'スバル', 别克: 'ビュイック', 雪佛兰: 'シボレー', 欧宝: 'オペル', 大宇: 'デーウ', 凯迪拉克: 'キャデラック', 萨博: 'サーブ', 雷克萨斯: 'レクサス', 雷诺: 'ルノー', 菲亚特: 'フィアット', 斯柯达: 'シュコダ', 日野: '日野' }
const BRAND_KO = { 福特: '포드', 比亚迪: 'BYD', 马自达: '마쓰다', 路虎: '랜드로버', 捷豹: '재규어', 奇瑞: '체리', 三菱: '미쓰비시', 丰田: '토요타', 日产: '닛산', 大众: '폭스바겐', 沃尔沃: '볼보', 奔驰: '메르세데스-벤츠', 宝马: 'BMW', 保时捷: '포르쉐', 现代: '현대', 起亚: '기아', 铃木: '스즈키', 林肯: '링컨', 水星: '머큐리', 吉利: '지리', 长安: '창안', 东风: '둥펑', 本田: '혼다', 五十铃: '이스즈', 大发: '다이하쓰', 奥迪: '아우디', 标致: '푸조', 雪铁龙: '시트로엥', 克莱斯勒: '크라이슬러', 道奇: '닷지', 吉普: '지프', 斯巴鲁: '스바루', 别克: '뷰익', 雪佛兰: '쉐보레', 欧宝: '오펠', 大宇: '대우', 凯迪拉克: '캐딜락', 萨博: '사브', 雷克萨斯: '렉서스', 雷诺: '르노', 菲亚特: '피아트', 斯柯达: '스코다', 日野: '히노' }

// 目录数据里的车型是英文品牌名；这里把英文品牌名按目标语言本地化（zh/ru/ja/ko），
// 供车型显示与多语言搜索使用。其他语言品牌名本身就用拉丁名，保持不变。
function escapeRegExp(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}
const BRAND_LATIN_KEYS = Object.keys(BRAND_LATIN).sort((a, b) => BRAND_LATIN[b].length - BRAND_LATIN[a].length)
function latinBrandIn(text, lang) {
  const l = String(lang || '').toLowerCase().split('-')[0]
  let out = String(text || '')
  if (!out) return out
  for (const zh of BRAND_LATIN_KEYS) {
    const latin = BRAND_LATIN[zh]
    if (!latin) continue
    let target = latin
    if (l === 'zh') target = zh
    else if (l === 'ru') target = BRAND_RU[zh] || latin
    else if (l === 'ja') target = BRAND_JA[zh] || latin
    else if (l === 'ko') target = BRAND_KO[zh] || latin
    const re = new RegExp('\\b' + escapeRegExp(latin) + '\\b', 'gi')
    out = out.replace(re, target)
  }
  return out
}

// 单独出现的方向词（用于“后泵盖”这类组合）
const SIDE = {
  en: { 前: 'Front ', 后: 'Rear ', 左: 'Left ', 右: 'Right ' },
  es: { 前: 'Delantero ', 后: 'Trasero ', 左: 'Izquierdo ', 右: 'Derecho ' },
  fr: { 前: 'Avant ', 后: 'Arrière ', 左: 'Gauche ', 右: 'Droit ' },
  de: { 前: 'Vorne ', 后: 'Hinten ', 左: 'Links ', 右: 'Rechts ' },
  pt: { 前: 'Dianteiro ', 后: 'Traseiro ', 左: 'Esquerdo ', 右: 'Direito ' },
  ru: { 前: 'Передний ', 后: 'Задний ', 左: 'Левый ', 右: 'Правый ' },
  ja: { 前: 'フロント', 后: 'リヤ', 左: '左', 右: '右' },
  ko: { 前: '전 ', 后: '후 ', 左: '좌 ', 右: '우 ' },
  it: { 前: 'Anteriore ', 后: 'Posteriore ', 左: 'Sinistro ', 右: 'Destro ' },
  tr: { 前: 'Ön ', 后: 'Arka ', 左: 'Sol ', 右: 'Sağ ' },
  vi: { 前: 'Trước ', 后: 'Sau ', 左: 'Trái ', 右: 'Phải ' },
  id: { 前: 'Depan ', 后: 'Belakang ', 左: 'Kiri ', 右: 'Kanan ' },
  ar: { 前: 'أمامي ', 后: 'خلفي ', 左: 'يسار ', 右: 'يمين ' },
  hi: { 前: 'आगे ', 后: 'पीछे ', 左: 'बायाँ ', 右: 'दायाँ ' },
  th: { 前: 'หน้า ', 后: 'หลัง ', 左: 'ซ้าย ', 右: 'ขวา ' },
}


// ---------- 词组表（大模型批量翻译生成，覆盖括号内容与长尾词） ----------
let PHRASES = {}
let PHRASE_KEYS = []
try {
  PHRASES = require('./phrases.json')
  PHRASE_KEYS = Object.keys(PHRASES).sort((a, b) => b.length - a.length)
} catch (e) {
  PHRASES = {}
  PHRASE_KEYS = []
}

function phraseOf(zh, lang) {
  const row = PHRASES[zh]
  if (!row) return ''
  const v = row[lang]
  if (v && String(v).trim()) return String(v).trim()
  if (lang === 'ar' || lang === 'hi' || lang === 'th') {
    const en = row.en
    if (en && String(en).trim()) return String(en).trim()
  }
  return ''
}

function applyPhrases(text, lang) {
  let out = String(text || '')
  if (!out || !PHRASE_KEYS.length) return out
  for (const k of PHRASE_KEYS) {
    if (out.includes(k)) {
      const v = phraseOf(k, lang)
      if (v && v !== k) out = out.split(k).join(v)
    }
  }
  return out
}

// 括号内容翻译：（带集滤器）-> (with oil strainer)
function translateParens(text, lang) {
  const src = String(text || '')
  return src.replace(/[（(]([^（()）]*)[）)]/g, (m, inner) => {
    const key = String(inner || '').trim()
    if (!key) return ' '
    const direct = phraseOf(key, lang)
    if (direct && direct !== key) return ' (' + direct.replace(/^[\s(]+|[\s)]+$/g, '') + ')'
    const viaParts = applyPhrases(key, lang)
    if (viaParts && viaParts !== key) return ' (' + viaParts.replace(/\s{2,}/g, ' ').trim() + ')'
    return ' (' + key + ')'
  })
}


// 常见残留中文（车型中文名 / 配置说明），统一给拉丁写法，避免各语言里夹中文
const RESIDUAL = {
  欧宝: 'Opel', 摆动: 'swing ', 宝: 'Bao',
  与: ' and ', 接头: 'joint', 星骋: 'Xingcheng',
  后: 'Rear ', 前右: 'front right', 左: 'Left ', 轴: 'shaft', 右: 'Right ',
  风行: 'Forthing', 刹车: 'brake', 待: 'pending ',
  掀背: 'hatchback', 前: 'Front ', 三厢: 'sedan', 汽车: 'vehicle', 待核: 'to verify',
  通用: 'GM', 一汽奔腾: 'FAW Besturn', 劲翔: 'Jingxiang', 域虎: 'Vigus', 速: ' ',
  外: 'outer ', 平台: 'platform', 扶桑: 'Fuso', 另: 'also ', 轮: 'gear ',
  奔腾: 'Besturn', 一汽: 'FAW', 智驾: 'ADAS', 实为: 'is actually ', 件: 'part',
  左舵: 'LHD', 大陆: 'Continental', 连接器: 'connector', 改: 'modified ',
  级: 'Class ', 瑞麒: 'Riich', 罗孚: 'Rover', 系: ' series', 旗舰: ' flagship', 版: ' edition', 款车: '', 
  带: 'with ',
  秦: 'Qin', 唐: 'Tang', 宋: 'Song', 元: 'Yuan', 汉: 'Han',
  海鸥: 'Seagull', 海豚: 'Dolphin', 海豹: 'Seal', 海狮: 'Sealion', 驱逐舰: 'Destroyer', 护卫舰: 'Frigate',
  齿圈: 'ring gear', 含: 'with ', 机械增压: 'supercharged', 涡轮增压: 'turbocharged', 另适配部分: 'also fits some',
  速双离合: ' speed DCT', 双离合: 'DCT', 手动: 'MT', 自动: 'AT', 开始: 'from', 部分: 'some',
  前桥: 'front ', 后桥: 'rear ', 端: 'side', 侧: 'side',
  待确认: 'TBD', 特定配置: 'specific config', 配置: 'config', 确认: 'confirm', 非: 'non-',
  风神: 'Aeolus', 凯锐: 'Kairui', 东方之子: 'Eastar', 嘉年华: 'Fiesta', 蒙迪欧: 'Mondeo',
  福克斯: 'Focus', 锐界: 'Edge', 探险者: 'Explorer', 领界: 'Territory', 全顺: 'Transit',
  撼路者: 'Everest', 烈马: 'Bronco', 野马: 'Mustang', 翼虎: 'Kuga', 翼搏: 'EcoSport',
  金牛座: 'Taurus', 蒙迪欧致胜: 'Mondeo', 福睿斯: 'Escort', 途睿欧: 'Tourneo', 探险者者: 'Explorer',
}

// 中文标点统一成西文，避免各国语言里出现全角符号
function normalizeCjk(text) {
  return String(text || '')
    .replace(/；/g, '; ')
    .replace(/、/g, ', ')
    .replace(/，/g, ', ')
    .replace(/。/g, '. ')
    .replace(/：/g, ': ')
    .replace(/！/g, '! ')
    .replace(/？/g, '? ')
    .replace(/【/g, '[')
    .replace(/／/g, '/')
    .replace(/－/g, '-')
    .replace(/】/g, ']')
    .replace(/\s{2,}/g, ' ')
    .trim()
}

function applyResidual(text, lang) {
  let out = String(text || '')
  const keys = Object.keys(RESIDUAL).sort((a, b) => b.length - a.length)
  for (const k of keys) {
    if (!out.includes(k)) continue
    const native = lang && lang !== 'zh' ? phraseOf(k, lang) : ''
    const rep = native || RESIDUAL[k]
    const re = new RegExp(k, 'g')
    out = out.replace(re, (m, offset) => {
      const before = out[offset - 1] || ''
      const after = out[offset + m.length] || ''
      const pre = /[A-Za-z0-9]$/.test(before) ? ' ' : ''
      const post = /^[A-Za-z0-9]/.test(after) ? ' ' : ''
      return pre + rep + post
    })
  }
  return out
}


function hasChinese(s) {
  return /[\u4e00-\u9fa5]/.test(String(s || ''))
}

// ar/hi/th 若仍含中文，退回英文版本（保证不出现中文）
function enFallback(kind, arg, l, out) {
  if ((l === 'ar' || l === 'hi' || l === 'th') && hasChinese(out)) {
    let en = ''
    if (kind === 'part') en = translatePart(arg, 'en')
    else if (kind === 'pos') en = translatePos(arg, 'en')
    else en = translateModel(arg, 'en')
    if (en && !hasChinese(en)) return en
  }
  return out
}

// ---------- 构建映射 ----------
function buildMap(keys, table, lang) {
  const m = {}
  const arr = table[lang] || table.en
  keys.forEach((k, i) => { m[k] = arr[i] !== undefined ? arr[i] : k })
  return m
}

const PART_MAP = {}; const POS_MAP = {}; const MODEL_MAP = {}
for (const l of LANGS) {
  PART_MAP[l] = buildMap(PART_KEYS, PART_T, l)
  POS_MAP[l] = buildMap(POS_KEYS, POS_T, l)
  MODEL_MAP[l] = buildMap(MODEL_KEYS, MODEL_T, l)
}

// ar/hi/th：先按中文源处理，再由词组表译成本族文字（避免输出英文）
for (const _l of ['ar', 'hi', 'th']) {
  PART_MAP[_l] = {}
  POS_MAP[_l] = {}
  MODEL_MAP[_l] = {}
}

function norm(lang) { return require('../../languages').key(lang) }

function brandIn(text, lang) {
  let out = String(text || '')
  if (lang === 'zh') return out
  const dict = lang === 'ru' ? BRAND_RU : lang === 'ja' ? BRAND_JA : lang === 'ko' ? BRAND_KO : BRAND_LATIN
  const keys = Object.keys(BRAND_LATIN).sort((a, b) => b.length - a.length)
  for (const k of keys) {
    if (out.includes(k)) {
      const v = dict[k] || BRAND_LATIN[k]
      out = out.split(k).join(v)
    }
  }
  return out
}

function translatePart(name, lang) {
  const l = norm(lang)
  const s = String(name || '').trim()
  if (l === 'zh' || !s) return s
  const m = PART_MAP[l]
  if (m[s]) return m[s]
  let out = s
  const keys = Object.keys(m).sort((a, b) => b.length - a.length)
  for (const k of keys) if (out.includes(k)) out = out.split(k).join(m[k])
  out = brandIn(out, l)
  out = applyPhrases(out, l)
  out = applyResidual(out, l)
  // 残留的方向词（后泵盖 -> Rear pump cover）
  const side = SIDE[l]
  if (side && /[前后左右]/.test(out)) {
    out = out.replace(/前/g, side['前']).replace(/后/g, side['后'])
      .replace(/左/g, side['左']).replace(/右/g, side['右'])
  }
  return enFallback('part', name, l, normalizeCjk(out.replace(/\s{2,}/g, ' ').trim()))
}

function translatePos(pos, lang) {
  const l = norm(lang)
  const s = String(pos || '').trim()
  if (l === 'zh' || !s) return s
  const m = POS_MAP[l]
  if (m[s]) return m[s]
  let out = s
  // 组合词
  const combos = [
    ['左右通用', ' (L/R)'], ['泵端', ' pump side'], ['变速箱侧', ' transmission side'],
    ['司机侧', ' driver side'], ['乘客侧', ' passenger side'], ['驱动侧', ' drive side'],
    ['开放式差速器', ' open differential'], ['带差速锁', ' with diff lock'], ['单速分动箱', ' single-speed transfer case'],
    ['（', ' ('], ['）', ')'], ['，', ', '], ['、', ', '], ['；', '; '], ['/', '/'],
  ]
  for (const [a, b] of combos) if (out.includes(a)) out = out.split(a).join(b)
  const keys = Object.keys(m).sort((a, b) => b.length - a.length)
  for (const k of keys) if (out.includes(k)) out = out.split(k).join(m[k])
  out = applyPhrases(out, l)
  if (l !== 'zh') {
    out = out.replace(/集滤器/g, l === 'ja' ? 'オイルストレーナー' : l === 'ko' ? '오일 스트레이너' : 'oil strainer')
      .replace(/限压阀/g, l === 'ja' ? 'リリーフバルブ' : l === 'ko' ? '릴리프 밸브' : 'relief valve')
  }
  out = applyResidual(out, l)
  const side = SIDE[l]
  if (side && /[前后左右]/.test(out)) {
    out = out.replace(/前/g, side['前']).replace(/后/g, side['后'])
      .replace(/左/g, side['左']).replace(/右/g, side['右'])
  }
  return enFallback('pos', pos, l, normalizeCjk(out))
}


const OE_EN = {
  '印尼市场':'Indonesia', '其他':'Other', '别克GM':'Buick / GM',
  '新君威':'New Regal', '老款科帕奇':'Earlier Captiva', '安德拉':'Antara', '赛欧':'Sail',
  '朗逸':'Lavida', '齿':' teeth', '迈腾':'Magotan', '新桑塔纳新捷达':'New Santana / New Jetta',
  '波罗':'Polo', '神行者':'Freelander', '老款伊兰特':'Earlier Elantra', '索纳塔':'Sonata',
  '雅阁':'Accord', '思域':'Civic', '帕杰罗Pajero':'Pajero', '威驰':'Vios', '花冠':'Corolla',
  '威志':'Weizhi', '转子比1315厚50丝':'rotor thickness differs from 1315, confirm dimensions before ordering',
  '货车':' truck', '帕金斯':'Perkins', '切诺基':'Cherokee'
}
function translateModel(model, lang) {
  const l = norm(lang)
  let out = String(model || '').trim().replace(/\/{2,}/g, '/').replace(/\/$/, '')
  if (l === 'en' && /[一-龥]/.test(out)) {
    for (const [source, replacement] of Object.entries(OE_EN)) {
      if (out.includes(source)) out = out.split(source).join(replacement)
    }
  }
  if (!out) return out
  if (l === 'ru') {
    const reviewed = require('./fitment').reviewedLabel(model, l)
    if (reviewed) return reviewed
    if (!/[一-龥]/.test(out)) return out
  }
  out = latinBrandIn(out, l)
  if (l === 'zh') return out
  out = translateParens(out, l)
  out = brandIn(out, l)
  out = latinBrandIn(out, l)
  out = applyPhrases(out, l)
  const m = MODEL_MAP[l]
  for (const k of ['手动挡', '自动挡', '四驱', '两驱', '前驱', '新能源', '柴油', '汽油', '系列', '起', '款', '年款']) {
    if (out.includes(k)) out = out.split(k).join(m[k] !== undefined ? m[k] : k)
  }
  out = applyResidual(out, l)
  out = normalizeCjk(out)
  return enFallback('model', model, l, out.replace(/\s{2,}/g, ' ').trim())
}

function translateRecords(items, lang) {
  const l = norm(lang)
  if (l === 'zh') return items
  return items.map((d) => ({
    ...d,
    n: translatePart(d.n, l),
    p: translatePos(d.p, l),
    m: (d.m || []).map((x) => translateModel(x, l)),
  }))
}

module.exports = { norm, translatePart, translatePos, translateModel, translateRecords, LANGS }
