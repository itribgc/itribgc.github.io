/* Administrator preview catalogue. Prices are examples, never a production price list. */
(function (root) {
  "use strict";
  const items = [
    { id: "owl", type: "avatar", name: "守夜貓頭鷹", description: "今晚也一起守著這盞燈。", price: 0, art: "owl", tone: "teal", tag: "初始夥伴" },
    { id: "ranger", type: "avatar", name: "森林旅人", description: "帶著一顆骰子，走進下一場冒險。", price: 0, art: "ranger", tone: "green", tag: "免費造型" },
    { id: "cat", type: "avatar", name: "月光黑貓", description: "牠說，這次一定不是牠推倒的。", price: 0, art: "cat", tone: "purple", tag: "免費造型" },
    { id: "fox", type: "avatar", name: "暮色小狐", description: "笑容藏著一點點計謀。", price: 45, art: "fox", tone: "orange", tag: "人氣推薦" },
    { id: "mage", type: "avatar", name: "星辰法師", description: "為你的每一次擲骰加點星光。", price: 60, art: "mage", tone: "purple", tag: "星夜系列" },
    { id: "slime", type: "avatar", name: "薄荷史萊姆", description: "軟軟的，但絕不放水。", price: 35, art: "slime", tone: "teal", tag: "新夥伴" },
    { id: "frame-basic", type: "frame", name: "旅途起點", description: "簡單，也很好看。", price: 0, art: "frame-basic", tone: "teal", tag: "初始造型" },
    { id: "frame-gold", type: "frame", name: "月桂之環", description: "給每一個值得記住的好回合。", price: 40, art: "frame-gold", tone: "gold", tag: "經典收藏" },
    { id: "frame-star", type: "frame", name: "星軌邊框", description: "把整個夜空圈在身邊。", price: 55, art: "frame-star", tone: "purple", tag: "星夜系列" },
    { id: "cover-forest", type: "cover", name: "守夜森林", description: "營火旁，永遠為你留一個位子。", price: 0, art: "forest", tone: "teal", tag: "初始背景" },
    { id: "cover-aurora", type: "cover", name: "極光之夜", description: "想把這片天空分享給你。", price: 70, art: "aurora", tone: "purple", tag: "星夜系列" },
    { id: "cover-dawn", type: "cover", name: "晨曦山谷", description: "最後一局，再一起迎接日出。", price: 50, art: "dawn", tone: "orange", tag: "溫暖日常" },
    { id: "title-new", type: "title", name: "夜遊初心者", description: "每一段故事，都從第一次加入開始。", price: 0, art: "title", tone: "teal", tag: "初始稱號" },
    { id: "title-dice", type: "title", name: "骰運掌舵者", description: "相信你的選擇，也相信下一顆骰子。", price: 30, art: "title", tone: "gold", tag: "社團日常" },
    { id: "title-star", type: "title", name: "星夜收藏家", description: "收藏造型，也收藏一起玩的時光。", price: 45, art: "title", tone: "purple", tag: "星夜系列" }
  ];
  const types = { all: "全部造型", avatar: "角色頭像", frame: "頭像框", cover: "小屋背景", title: "專屬稱號" };
  const api = Object.freeze({ items: Object.freeze(items.map(Object.freeze)), types: Object.freeze(types), get: id => items.find(item => item.id === id) });
  root.BGCMemberCatalog = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
