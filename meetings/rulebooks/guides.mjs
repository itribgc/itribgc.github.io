import {publishers} from './publishers.mjs?v=cn12';
import {supplement} from './supplement.mjs?v=cn12';
import {taiwanGuides} from './taiwan.mjs?v=tw2';
import {webGuides} from './web-guides.mjs?v=cn12';

// Show Chinese PDFs first. All rulebooks stay with their respective hosts.
export const guides=[
  {
    "id": "lost-ruins-of-arnak",
    "name": "阿納克遺跡",
    "edition": "2020 年基本版",
    "players": "1–4 人",
    "time": "每人約 30 分鐘",
    "intro": "你帶著兩名考古學家登上無人島，在五輪內探索遺跡、擊敗守衛，並沿著研究軌前進。每張牌都能提供交通符號或牌面效果。要把船票用來搶先登島，還是把牌留著換研究資源，往往就是這一輪最難的決定。",
    "tips": [
      "先挑好這輪想拿的研究獎勵，再往回算缺哪些資源，讓兩名考古學家各有任務。",
      "出牌前，把到達目的地要用的交通牌留在手上。尤其只剩一張船或車時，先別急著換資源。",
      "兩個地點都能去時，先搶只剩一格、又沒有替代來源的那個。",
      "開新地點前先留一手。若本輪無法擊敗守衛，收回考古學家時就得拿恐懼卡。",
      "物品買來會放到牌庫底，越早買越有機會用到。最後一輪買之前，先確認還能不能抽到。",
      "買入神器就能用一次效果。只差一個資源就能推進研究時，先看牌列有沒有適合的神器。",
      "放大鏡先探路，筆記本才能跟上。想早點招募助手，就別讓兩個研究標記離得太遠。",
      "用神像救急前，先看會少拿幾分。只為了換一點用不到的資源，留下空格通常更划算。"
    ],
    "books": [
      {
        "language": "zh-Hant",
        "pages": 24,
        "bytes": 20075141,
        "url": "https://filemanager.czechgames.com/storage/files/lost-ruins-of-arnak/rules/lost-ruins-of-arnak-rules-zh-t.pdf"
      }
    ],
    "aids": [
      {
        "language": "zh-Hant",
        "pages": 2,
        "bytes": 738064,
        "url": "https://filemanager.czechgames.com/storage/files/lost-ruins-of-arnak/other-downloads/player-aid/lost-ruins-of-arnak-player-aid-zh-t.pdf"
      }
    ]
  },
  {
    "id": "codenames",
    "name": "機密代號",
    "edition": "2015 年基本版",
    "players": "2 人以上",
    "time": "約 15 分鐘",
    "intro": "紅藍兩隊要從桌上的 25 個代號中找出己方特務。每隊的間諜領袖看得到答案，卻只能用一個詞和一個數字引導隊友。隊員可以一路猜下去，也可以見好就收。先找到己方所有特務就獲勝，翻到刺客則立刻落敗。",
    "tips": [
      "當領袖時，先記住刺客的位置。想好線索後，從刺客的角度再聯想一次，容易誤中就換詞。",
      "先找兩張有明確關聯的牌。為了湊第三張而讓線索變模糊，隊友反而可能連第一張都猜錯。",
      "給線索前，試著替對方最接近的那張牌找理由。要是它比自己的答案更直覺，就縮小提示範圍。",
      "同一個詞可能有兩種意思。隊友若想到不同方向，先讓大家說完，再決定最有把握的第一張。",
      "還在討論時只說出代號，確定要猜了再碰牌，免得把試探變成正式答案。",
      "上一輪有沒解完的線索就記下來。這一輪猜對後，還有額外機會時再回頭補猜。",
      "猜中第一張後，若候選牌分歧很大，可以主動停手，把難題留給下一個線索。",
      "對方只差一張時，再考慮把風險提高。若己方已領先，先把最穩的得分收下來。"
    ],
    "books": [
      {
        "language": "zh-Hant-TW",
        "pages": 12,
        "bytes": 10334522,
        "url": "https://filemanager.czechgames.com/storage/files/codenames-2015/rules/codenames-rules-zh-t2.pdf"
      },
      {
        "language": "zh-Hant",
        "pages": 8,
        "bytes": 10071614,
        "url": "https://filemanager.czechgames.com/storage/files/codenames-2015/rules/codenames-rules-zh-t1.pdf"
      }
    ],
    "aids": []
  },
  {
    "id": "seti-search-for-extraterrestrial-intelligence",
    "name": "SETI",
    "edition": "2024 年基本版",
    "players": "1–4 人",
    "time": "每人約 40 分鐘",
    "intro": "你負責一座研究機構，透過發射探測器、掃描恆星與分析數據，在五輪內尋找地外生命。太陽系會隨遊戲推進而轉動，抵達行星的路線也會改變。每局登場的兩種外星生物，還會帶來不同的得分機會。",
    "tips": [
      "規劃探測器的航線時，先看下一次會轉動哪一層。現在多走的一步，有時轉盤就能替你省下。",
      "飛往行星前，先留好繞行或著陸的能量。探測器到了卻付不出費用，可能讓別人先拿走獎勵。",
      "掃描前看扇區還差幾格完成，再比較雙方標記數。最後一格填完，不一定是你拿到最大好處。",
      "把數據放進電腦時，先看哪些格子會給獎勵。若能補齊這回合的費用，就能少等一輪。",
      "推廣點數快湊到六點時，先比較新科技和買牌的價值，別為抽一張牌錯過急需的升級。",
      "決定研究科技前，先估接下來會用到幾次。只剩一輪時，一次性獎勵也可能比長期效果有用。",
      "選收入時，想想上一輪是哪種資源讓你提早停手。補上這個缺口，往往比再多拿同類資源有用。",
      "外星生物揭曉後，先看新增的得分條件。能接上目前路線的就順手完成，不必每條路都重走。"
    ],
    "books": [
      {
        "language": "zh-Hant",
        "pages": 28,
        "bytes": 22403594,
        "url": "https://filemanager.czechgames.com/storage/files/seti-search-for-extraterrestrial-intelligence/rules/SE%20rulebook%20ZH-T%2003.pdf"
      }
    ],
    "aids": [
      {
        "language": "zh-Hant",
        "pages": 4,
        "bytes": 6992480,
        "url": "https://filemanager.czechgames.com/storage/files/seti-search-for-extraterrestrial-intelligence/other-downloads/player-aid/SE%20player%20aid%20ZH-T%2002.pdf"
      }
    ]
  },
  {
    "id": "galaxy-trucker",
    "name": "銀河卡車",
    "edition": "2021 年第二版",
    "players": "2–4 人",
    "time": "約 30 分鐘",
    "intro": "所有人同時翻找零件，在時間內拼出一艘貨船，接著一起飛過隕石雨、海盜與各種意外。貨物送達能賺錢，掉落的零件卻會帶來損失。你得在搶先出發、載更多貨與平安抵達之間做取捨。",
    "tips": [
      "先從中央往兩側延伸，讓重要船艙有兩條接回船身的路，挨一發也比較不會整片掉落。",
      "引擎後方要保持淨空。盡量把引擎留在船尾，船身中段才有位置放電池和船艙。",
      "砲口前方也要留空，尤其別把貨艙擋在砲口前。船頭擠滿時可考慮在側翼安排火力。",
      "朝外的接頭越少越好。挑外圍零件時多看一眼平滑邊，能減少小隕石造成的損傷。",
      "雙引擎和雙砲都吃電。再裝一個耗電零件前，先數手上的電池夠應付幾次事件。",
      "護盾只能顧到兩個方向。裝第二個前先看第一個朝哪裡，別讓兩個都護著同一側。",
      "紅色危險貨物需要專用貨艙。若想靠高價貨賺錢，造船時就要先預留空間。",
      "看過航程牌後再決定最後幾塊零件。若前方多是空曠太空，補引擎可能比多裝一座砲划算。"
    ],
    "books": [
      {
        "language": "zh-Hans",
        "pages": 24,
        "bytes": 9645193,
        "url": "https://filemanager.czechgames.com/storage/files/galaxy-trucker/rules/galaxy-trucker-rules-zh-s.pdf"
      }
    ],
    "aids": [
      {
        "language": "zh-Hans",
        "pages": 4,
        "bytes": 1039943,
        "url": "https://filemanager.czechgames.com/storage/files/galaxy-trucker/other-downloads/summary-sheet/galaxy-trucker-summary-zh-s.pdf"
      }
    ]
  },
  ...publishers,
  ...supplement.filter(g=>!g.text),
  ...taiwanGuides.filter(g=>g.books.length),
  ...webGuides,
  ...supplement.filter(g=>g.text),
  ...taiwanGuides.filter(g=>g.text)
];
