var PLANS = {
  takahashi: {
    ppm: 64,
    concept: "南道路に向けてLDKを置き、水まわりを北へまとめました。キッチンの北側から洗面までが近く、料理と洗濯が折り返しになります。小屋裏へは2階ホールから入ります。子ども室はいま一部屋としても使え、あとから分けられる下地にします。",
    match: [
      { wish: "南向きのリビング", how: "南面いっぱいにLDKを置き、掃き出しを二間とります。", featureId: "sash" },
      { wish: "家事動線を短く", how: "キッチンの北脇からホールを介して洗面へつなぎます。", featureId: "kitchen" },
      { wish: "小屋裏収納", how: "2階ホール、階段の近くにハッチを置きます。", featureId: "insulation" },
      { wish: "子ども室は将来間仕切り", how: "2階に二室。いまは広く、後から分けられます。", featureId: "si" }
    ],
    floors: {
      "1": {
        title: "1階 概念平面図",
        shell: { x: 64, y: 48, w: 640, h: 480 },
        site: { x: 28, y: 20, w: 720, h: 540, label: "敷地（約48坪）" },
        south: "南道路 約6m",
        rooms: [
          { x: 64, y: 48, w: 186, h: 160, name: "浴室", size: "1.25坪", kind: "wet", mark: "bath", windows: [{ side: "n", at: 0.5, len: 70 }] },
          { x: 250, y: 48, w: 170, h: 110, name: "洗面脱衣", size: "2.5帖", kind: "wet", doors: [{ side: "s", at: 0.5 }] },
          { x: 420, y: 48, w: 284, h: 210, name: "和室", size: "6.0帖", kind: "room", mark: "tatami", zone: "", windows: [{ side: "n", at: 0.45, len: 110 }], doors: [{ side: "s", at: 0.3 }] },
          { x: 250, y: 158, w: 170, h: 120, name: "階段", size: "上がり", kind: "stair", mark: "stair" },
          { x: 64, y: 208, w: 186, h: 90, name: "トイレ", size: "1.0帖", kind: "wet", doors: [{ side: "e", at: 0.5 }] },
          { x: 64, y: 298, w: 186, h: 90, name: "土間収納", size: "2.0帖", kind: "room" },
          { x: 64, y: 388, w: 186, h: 140, name: "玄関", size: "3.0帖", kind: "room", mark: "entrance", doors: [{ side: "s", at: 0.55 }] },
          { x: 250, y: 278, w: 170, h: 250, name: "ホール", size: "", kind: "room", note: "家事動線" },
          { x: 420, y: 258, w: 284, h: 270, name: "LDK", size: "18.0帖", kind: "ldk", mark: "kitchen", windows: [{ side: "s", at: 0.32, len: 90 }, { side: "s", at: 0.72, len: 90 }] }
        ]
      },
      "2": {
        title: "2階 概念平面図",
        shell: { x: 64, y: 48, w: 640, h: 480 },
        site: { x: 28, y: 20, w: 720, h: 540, label: "2階外形" },
        south: "南",
        rooms: [
          { x: 64, y: 48, w: 186, h: 230, name: "洋室", size: "6.0帖", kind: "room", windows: [{ side: "w", at: 0.4, len: 80 }] },
          { x: 64, y: 278, w: 186, h: 160, name: "洋室", size: "5.2帖", kind: "room", windows: [{ side: "w", at: 0.5, len: 70 }] },
          { x: 64, y: 438, w: 186, h: 90, name: "トイレ", size: "1.0帖", kind: "wet", doors: [{ side: "e", at: 0.5 }] },
          { x: 250, y: 48, w: 170, h: 110, name: "ホール", size: "", kind: "room" },
          { x: 250, y: 158, w: 170, h: 120, name: "階段", size: "", kind: "stair", mark: "stair" },
          { x: 250, y: 278, w: 170, h: 250, name: "ホール", size: "", kind: "room", mark: "hatch", note: "小屋裏へ" },
          { x: 420, y: 48, w: 284, h: 300, name: "主寝室", size: "8.0帖", kind: "room", mark: "bed", windows: [{ side: "s", at: 0.5, len: 100 }] },
          { x: 420, y: 348, w: 284, h: 180, name: "WIC", size: "3.5帖", kind: "room" }
        ]
      }
    }
  },
  nakamura: {
    ppm: 66,
    concept: "平屋で、中庭を囲むように部屋を置いています。LDKから寝室まで段差を作らない想定です。中庭で明るさを取り、外からの視線は壁で受けます。水まわりには、後から手すりを付けられる下地を見込んでいます。",
    match: [
      { wish: "平屋", how: "生活をワンフロアにまとめ、廊下を短くしています。", featureId: "insulation" },
      { wish: "中庭", how: "中央に中庭を置き、LDKと廊下が面します。", featureId: "sash" },
      { wish: "バリアフリー", how: "段差を作らず、水まわりに手すりの下地を見込みます。", featureId: "carpenter" }
    ],
    floors: {
      "1": {
        title: "平屋 概念平面図",
        shell: { x: 64, y: 36, w: 660, h: 520 },
        site: { x: 28, y: 12, w: 740, h: 572, label: "敷地は未取得" },
        south: "南（敷地確定前の仮説）",
        rooms: [
          { x: 64, y: 36, w: 250, h: 164, name: "寝室", size: "8.0帖", kind: "room", mark: "bed", windows: [{ side: "n", at: 0.5, len: 90 }] },
          { x: 314, y: 36, w: 200, h: 164, name: "水まわり", size: "浴室・洗面", kind: "wet", mark: "bath" },
          { x: 514, y: 36, w: 210, h: 164, name: "納戸", size: "3.0帖", kind: "room" },
          { x: 64, y: 200, w: 186, h: 160, name: "廊下", size: "段差なし", kind: "room" },
          { x: 250, y: 200, w: 180, h: 160, name: "中庭", size: "オープン", kind: "court" },
          { x: 430, y: 200, w: 294, h: 160, name: "和室", size: "6.0帖", kind: "room", mark: "tatami", windows: [{ side: "e", at: 0.5, len: 70 }] },
          { x: 64, y: 360, w: 186, h: 196, name: "玄関", size: "3.0帖", kind: "room", mark: "entrance", doors: [{ side: "s", at: 0.5 }] },
          { x: 250, y: 360, w: 474, h: 196, name: "LDK", size: "16.0帖", kind: "ldk", mark: "kitchen", windows: [{ side: "s", at: 0.35, len: 120 }, { side: "s", at: 0.72, len: 100 }] }
        ]
      }
    }
  },
  ito: {
    ppm: 70,
    concept: "1階を親世帯、2階を子世帯に分け、玄関を二つ置きました。親世帯の水まわりは寝室の近くです。耐震等級3と外張断熱は、世帯で分けずに棟で共通にしています。",
    match: [
      { wish: "二世帯", how: "1階を親世帯、2階を子世帯の生活の中心にしています。", featureId: "seismic" },
      { wish: "玄関を分ける", how: "南面に玄関を二つ置き、ホールを共有しすぎない形です。", featureId: "carpenter" },
      { wish: "親世帯は1階", how: "親の寝室と水まわりを1階の北側にまとめています。", featureId: "sash" }
    ],
    floors: {
      "1": {
        title: "1階 概念平面図",
        shell: { x: 48, y: 40, w: 700, h: 500 },
        site: { x: 24, y: 16, w: 760, h: 548, label: "敷地（約62坪）" },
        south: "南",
        rooms: [
          { x: 48, y: 40, w: 130, h: 200, name: "親寝室", size: "6.0帖", kind: "room", zone: "parent", mark: "bed", windows: [{ side: "n", at: 0.5, len: 60 }] },
          { x: 178, y: 40, w: 220, h: 100, name: "親浴室", size: "1.0坪", kind: "wet", zone: "parent", mark: "bath", windows: [{ side: "n", at: 0.5, len: 50 }] },
          { x: 178, y: 140, w: 220, h: 110, name: "親洗面", size: "", kind: "wet", zone: "parent" },
          { x: 48, y: 240, w: 130, h: 190, name: "親収納", size: "2.0帖", kind: "room", zone: "parent" },
          { x: 48, y: 430, w: 130, h: 110, name: "親玄関", size: "", kind: "room", zone: "parent", mark: "entrance", doors: [{ side: "s", at: 0.55 }] },
          { x: 178, y: 250, w: 220, h: 290, name: "親LDK", size: "14.0帖", kind: "ldk", zone: "parent", mark: "kitchen", windows: [{ side: "s", at: 0.55, len: 110 }] },
          { x: 398, y: 40, w: 350, h: 90, name: "共用収納", size: "", kind: "room", zone: "child" },
          { x: 398, y: 130, w: 160, h: 150, name: "階段", size: "", kind: "stair", zone: "child", mark: "stair" },
          { x: 558, y: 130, w: 190, h: 150, name: "子ホール", size: "", kind: "room", zone: "child" },
          { x: 398, y: 280, w: 350, h: 160, name: "和室", size: "6.0帖", kind: "room", zone: "child", mark: "tatami" },
          { x: 398, y: 440, w: 175, h: 100, name: "子玄関", size: "", kind: "room", zone: "child", mark: "entrance", doors: [{ side: "s", at: 0.5 }] },
          { x: 573, y: 440, w: 175, h: 100, name: "靴収納", size: "", kind: "room", zone: "child" }
        ]
      },
      "2": {
        title: "2階 概念平面図",
        shell: { x: 48, y: 40, w: 700, h: 500 },
        site: { x: 24, y: 16, w: 760, h: 548, label: "2階外形" },
        south: "南",
        rooms: [
          { x: 48, y: 40, w: 175, h: 240, name: "子ども室", size: "6.0帖", kind: "room", zone: "child", windows: [{ side: "n", at: 0.45, len: 60 }] },
          { x: 223, y: 40, w: 175, h: 240, name: "子ども室", size: "5.5帖", kind: "room", zone: "child", windows: [{ side: "n", at: 0.5, len: 60 }] },
          { x: 398, y: 40, w: 160, h: 90, name: "ホール", size: "", kind: "room", zone: "child" },
          { x: 398, y: 130, w: 160, h: 150, name: "階段", size: "", kind: "stair", zone: "child", mark: "stair" },
          { x: 398, y: 280, w: 160, h: 260, name: "廊下", size: "", kind: "room", zone: "child" },
          { x: 48, y: 280, w: 350, h: 260, name: "子LDK", size: "16.0帖", kind: "ldk", zone: "child", mark: "kitchen", windows: [{ side: "s", at: 0.4, len: 120 }] },
          { x: 558, y: 40, w: 190, h: 250, name: "主寝室", size: "8.0帖", kind: "room", zone: "child", mark: "bed", windows: [{ side: "e", at: 0.4, len: 70 }] },
          { x: 558, y: 290, w: 190, h: 120, name: "洗面", size: "", kind: "wet", zone: "child" },
          { x: 558, y: 410, w: 190, h: 130, name: "トイレ", size: "", kind: "wet", zone: "child", doors: [{ side: "w", at: 0.5 }] }
        ]
      }
    }
  },
  kobayashi: {
    ppm: 70,
    concept: "延床を抑え、1階の北に仕事部屋、南にLDKを置きました。吹き抜けはLDKの上だけにして、仕事部屋と寝室にはかけていません。断熱は外張りを前提に、暖かい空気が逃げすぎない形にしています。",
    match: [
      { wish: "コンパクト", how: "廊下を短くし、1階で来客と仕事が完結する形です。", featureId: "si" },
      { wish: "在宅ワーク", how: "1階の北側に、個室のワークスペースを置きます。", featureId: "insulation" },
      { wish: "吹き抜け", how: "吹抜はLDKの上だけ。仕事部屋にはかけません。", featureId: "sash" }
    ],
    floors: {
      "1": {
        title: "1階 概念平面図",
        shell: { x: 80, y: 48, w: 560, h: 480 },
        site: { x: 40, y: 18, w: 660, h: 540, label: "敷地は未取得" },
        south: "南（敷地確定前の仮説）",
        rooms: [
          { x: 80, y: 48, w: 140, h: 130, name: "浴室", size: "1坪", kind: "wet", mark: "bath" },
          { x: 220, y: 48, w: 150, h: 130, name: "洗面", size: "", kind: "wet" },
          { x: 370, y: 48, w: 270, h: 152, name: "ワーク", size: "3.0帖", kind: "room", note: "在宅", windows: [{ side: "n", at: 0.5, len: 90 }] },
          { x: 80, y: 178, w: 140, h: 80, name: "トイレ", size: "", kind: "wet", doors: [{ side: "e", at: 0.5 }] },
          { x: 220, y: 178, w: 150, h: 120, name: "階段", size: "", kind: "stair", mark: "stair" },
          { x: 80, y: 258, w: 140, h: 130, name: "玄関", size: "", kind: "room", mark: "entrance", doors: [{ side: "w", at: 0.5 }] },
          { x: 80, y: 388, w: 140, h: 140, name: "土間収納", size: "", kind: "room" },
          { x: 220, y: 298, w: 150, h: 230, name: "ホール", size: "", kind: "room" },
          { x: 370, y: 200, w: 270, h: 328, name: "LDK", size: "16.0帖", kind: "ldk", mark: "kitchen", windows: [{ side: "s", at: 0.5, len: 120 }] }
        ]
      },
      "2": {
        title: "2階 概念平面図",
        shell: { x: 80, y: 48, w: 560, h: 480 },
        site: { x: 40, y: 18, w: 660, h: 540, label: "2階外形" },
        south: "南",
        rooms: [
          { x: 80, y: 48, w: 140, h: 250, name: "将来の子ども室", size: "6.0帖", kind: "room", windows: [{ side: "w", at: 0.4, len: 70 }] },
          { x: 80, y: 298, w: 140, h: 230, name: "収納", size: "2.0帖", kind: "room" },
          { x: 220, y: 48, w: 150, h: 130, name: "トイレ", size: "", kind: "wet" },
          { x: 220, y: 178, w: 150, h: 120, name: "階段", size: "", kind: "stair", mark: "stair" },
          { x: 220, y: 298, w: 150, h: 230, name: "ホール", size: "", kind: "room" },
          { x: 370, y: 48, w: 270, h: 152, name: "寝室", size: "7.0帖", kind: "room", mark: "bed", windows: [{ side: "n", at: 0.5, len: 80 }] },
          { x: 370, y: 200, w: 270, h: 200, name: "吹抜", size: "下階LDK", kind: "void" },
          { x: 370, y: 400, w: 270, h: 128, name: "WIC", size: "", kind: "room" }
        ]
      }
    }
  },
  watanabe: {
    ppm: 64,
    concept: "建て替えです。1階に納戸とパントリーを取り、2階の収納を厚くしました。南屋根は単純な形にして、太陽光を載せる前提にしています。耐震等級3は、標準仕様のまま変えていません。",
    match: [
      { wish: "耐震", how: "許容応力度計算、耐震等級3を標準のまま計上します。", featureId: "seismic" },
      { wish: "太陽光", how: "南屋根を単純な勾配にし、載せる位置を先に確保します。", featureId: "insulation" },
      { wish: "収納を多く", how: "1階に納戸とパントリー、2階に広いWICを置きます。", featureId: "carpenter" }
    ],
    floors: {
      "1": {
        title: "1階 概念平面図",
        shell: { x: 64, y: 48, w: 640, h: 480 },
        site: { x: 28, y: 20, w: 720, h: 540, label: "既存宅地（建て替え）" },
        south: "南",
        rooms: [
          { x: 64, y: 48, w: 186, h: 160, name: "浴室", size: "1.25坪", kind: "wet", mark: "bath", windows: [{ side: "n", at: 0.5, len: 60 }] },
          { x: 250, y: 48, w: 170, h: 110, name: "洗面脱衣", size: "", kind: "wet", doors: [{ side: "s", at: 0.5 }] },
          { x: 420, y: 48, w: 120, h: 210, name: "パントリー", size: "2.0帖", kind: "room" },
          { x: 540, y: 48, w: 164, h: 210, name: "納戸", size: "5.0帖", kind: "room", windows: [{ side: "n", at: 0.5, len: 60 }] },
          { x: 250, y: 158, w: 170, h: 120, name: "階段", size: "", kind: "stair", mark: "stair" },
          { x: 64, y: 208, w: 186, h: 90, name: "トイレ", size: "", kind: "wet", doors: [{ side: "e", at: 0.5 }] },
          { x: 64, y: 298, w: 186, h: 90, name: "土間収納", size: "", kind: "room" },
          { x: 64, y: 388, w: 186, h: 140, name: "玄関", size: "", kind: "room", mark: "entrance", doors: [{ side: "s", at: 0.55 }] },
          { x: 250, y: 278, w: 170, h: 250, name: "ホール", size: "", kind: "room" },
          { x: 420, y: 258, w: 284, h: 270, name: "LDK", size: "16.0帖", kind: "ldk", mark: "kitchen", windows: [{ side: "s", at: 0.35, len: 90 }, { side: "s", at: 0.72, len: 80 }] }
        ]
      },
      "2": {
        title: "2階 概念平面図",
        shell: { x: 64, y: 48, w: 640, h: 480 },
        site: { x: 28, y: 20, w: 720, h: 540, label: "2階外形" },
        south: "南",
        rooms: [
          { x: 64, y: 48, w: 186, h: 230, name: "洋室", size: "6.0帖", kind: "room", windows: [{ side: "w", at: 0.4, len: 70 }] },
          { x: 64, y: 278, w: 186, h: 160, name: "洋室", size: "5.0帖", kind: "room" },
          { x: 64, y: 438, w: 186, h: 90, name: "トイレ", size: "", kind: "wet" },
          { x: 250, y: 48, w: 170, h: 110, name: "ホール", size: "", kind: "room" },
          { x: 250, y: 158, w: 170, h: 120, name: "階段", size: "", kind: "stair", mark: "stair" },
          { x: 250, y: 278, w: 170, h: 250, name: "ホール", size: "", kind: "room", note: "収納動線" },
          { x: 420, y: 48, w: 284, h: 240, name: "主寝室", size: "7.5帖", kind: "room", mark: "bed", windows: [{ side: "e", at: 0.45, len: 70 }] },
          { x: 420, y: 288, w: 284, h: 240, name: "WIC", size: "6.0帖", kind: "room" }
        ]
      }
    }
  }
};

var STYLES = {
  "wa-modern": { name: "和モダン", wall: "そとん壁", roof: "ガルバリウム横葺き", accent: "木格子", wallFill: "#fbfcfd", roofFill: "#e6ebf2" },
  simple: { name: "シンプルモダン", wall: "ガルバリウム", roof: "ガルバリウム", accent: "軒は浅く", wallFill: "#ffffff", roofFill: "#e4e8ee" },
  natural: { name: "ナチュラル", wall: "そとん壁", roof: "いぶし瓦", accent: "木の軒裏", wallFill: "#f8fafc", roofFill: "#dde3ea" }
};
