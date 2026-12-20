import {boxes} from './photos.mjs?v=rank2';
import {rankedGames,rankingDate} from './bgg-games.mjs?v=rank2';
import {additions} from './community-games.mjs?v=stock3';
import {taiwanGames} from './taiwan-games.mjs?v=tw2';
import {fronts} from './community-art.mjs?v=stock3';

// Short original table introductions. Aliases identify a game, never grant
// permission to add it to a meeting. That list comes from the closed survey.
const games=[
 ['avalon','阿瓦隆|抵抗組織：阿瓦隆|抵抗組織 阿瓦隆|Avalon|The Resistance: Avalon','隱藏身分','輪流提名任務隊伍，全桌投票決定能否出發。善方得完成三次任務，還要保護梅林。','分開記錄每輪組隊、投票和任務結果。提出推論時留下其他可能，避免暴露知道太多的隊友。'],
 ['azul','花磚物語|花磚物語一代|Azul|花磚密語','拼磚計分','從工坊或中央拿走同色磚，填滿圖樣列後移到牆面，依連成一線的磚塊計分。','先湊相鄰格，讓一塊磚同時接上橫列和直行。每次拿磚前先看剩下的顏色會不會溢出。'],
 ['mars','殖民火星|火星殖民|Terraforming Mars','資源引擎','經營企業、打出計畫牌，升高溫度與含氧量並放置海洋。三項環境指標達標後結算。','前幾代提高產量，後期先算還能生產幾次。比較發展引擎和直接取得分數的回報。'],
 ['spy','風聲|风声|The Message|風聲：黑名單|風聲-黑名單|風聲－黑名單繁體中文版|風聲 黑名單|風聲黑名單|风声：黑名单|The Message: The Blacklist','陣營推理','在座位間傳遞真假情報，判斷身分、干預情報去向，讓己方先完成蒐集目標。','留意誰願意接下風險情報。保留一張能改變傳遞結果的牌，關鍵回合再出手。'],
 ['werewolf','狼人殺|狼人杀|Werewolf|米勒山谷狼人|米勒山谷狼人殺|The Werewolves of Millers Hollow','隱藏身分','夜晚由角色依序行動，白天分享資訊並投票放逐嫌疑人，找出藏在村民之中的狼人。','先記錄各人聲稱掌握的情報，再用前後投票交叉檢查。開局前確認本桌角色和勝利條件。'],
 ['mansions','瘋狂詭宅|瘋狂詭宅二版|Mansions of Madness|Mansions of Madness: Second Edition|瘋狂詭宅第二版|瘋狂詭宅 第二版','合作探案','搜查房間、破解謎題並處理突發危機。調查員共同找出當前劇本要達成的目標。','每輪先交換線索，再分配探索和支援的人手。別讓能解謎的角色困在地圖另一端。'],
 ['betrayal','山中小屋|山丘小屋|Betrayal at House on the Hill','劇情探索','邊走邊揭開新房間，遭遇事件與預兆。作祟開始時，依劇本切換勝利目標。','探索時記下跨樓層的捷徑和能改善能力的房間。作祟後先讀清任務再決定要不要交戰。'],
 ['architects','西國建築師|西國建築師們|Architects of the West Kingdom','工人擺放','派工人收集材料、招募學徒，靠建築和大教堂累積分數，還要留意美德。','同地點多人能提高效率，也容易被捕。累積一批資源後，趁工人被抓前轉成建築。'],
 ['mascarade','化裝舞會|化妝舞會|Mascarade','身分詐唬','暗中交換身分、查看角色或宣稱能力，靠判斷對手是否虛張聲勢來累積金幣。','追蹤最近兩次交換，別急著每回合查看身分。挑戰之前先看誰最可能從這次爭議獲利。'],
 ['chalice','星杯傳說|Asteriated Grail','團隊對戰','運用手牌、角色技能與隊友配合，在維持己方士氣的同時給對手壓力。','先和隊友分工，檢查手牌上限再規劃一輪的攻防，讓支援跟得上主攻角色。'],
 ['chalice-dawn','星杯傳說：破曉|星杯傳說破曉|星杯傳說-破曉|星杯傳說 破曉','團隊對戰','選擇角色，透過手牌與技能配合隊友，設法削減對方的士氣。','留意隊友需要的牌和手牌上限，先商量誰負責進攻、誰保留支援。'],
 ['catan','卡坦|卡坦島|Catan|The Settlers of Catan','交易建設','擲骰取得地形資源，和其他玩家交易，擴展道路、村莊及城市，先達目標分數獲勝。','起始村莊兼顧高機率數字與不同資源。開局先找好第二個能落腳的路口。'],
 ['carcassonne','卡卡頌|卡卡頌新版本|Carcassonne','版圖拼放','每回合接上一塊地形，派米寶占領道路、城堡、修道院或草地，完工後計分。','保留一個能隨時派出的米寶。大城若太難封口，先完成一條短路收回人手。'],
 ['splendor','璀璨寶石|璀璨寶石一代|Splendor','資源引擎','蒐集寶石換發展牌，讓永久折扣逐步降低購牌成本，也能吸引貴族來訪。','從高分牌反推需要的顏色，對手快湊齊時再考慮保留。別為了集滿所有折扣拖慢得分。'],
 ['ticket','鐵道任務|車票之旅|Ticket to Ride','路線規劃','蒐集車票色卡、鋪設鐵路，連通目的地卡上的城市，沒完成的路線會扣分。','先圈出多張目的地卡共用的路段，優先搶只有一條路可走的瓶頸。'],
 ['wingspan','展翅翱翔|Wingspan','生態引擎','在三種棲地放置鳥牌，藉由取食、產卵和抽牌行動啟動鳥類能力。','先讓經常使用的棲地能順手產出另一種資源。末輪比較新鳥、蛋和棲地目標的實際分數。'],
 ['ark','方舟動物園|Ark Nova','卡牌引擎','輪流用不同強度的行動卡蓋園區、引進動物並參與保育，設法讓兩條分數軌交會。','先看公共保育計畫再選起手牌，別讓動物卡卡在缺少圍欄或圖示的狀態。'],
 ['dixit','妙語說書人|說書人|Dixit','圖像聯想','說書人用一句話描述手牌，其他人放入相近圖卡，再投票猜出原圖。','線索留一點歧義，讓部分人猜對即可。出煙霧彈時，挑能呼應線索裡次要細節的圖。'],
 ['citadels','富饒之城|Citadels|榮耀之城|榮耀之城 修訂版','角色選擇','每輪秘密選擇角色，依號碼行動並建造城區，靠建築價值、種類與獎勵得分。','結合對手手上的金幣和牌量推估角色。想搶先蓋完時，留意較早行動的角色。'],
 ['wonders','七大奇蹟|7 Wonders|七大奇蹟新版','輪抽文明','每次留下一張牌並將其餘手牌傳出，建立資源、軍事和科技，跨三個時期發展文明。','先看看鄰居能賣哪些資源。拿走自己需要的牌之前，也衡量下一位最想收到什麼。'],
 ['agricola','農家樂|Agricola','農莊經營','派家庭成員到不同地點耕作、擴建和飼養牲畜，收穫時還得供應全家食物。','先準備穩定的食物來源，再規劃擴大家庭。結算前補齊缺少的農場種類。'],
 ['loveletter','情書|Love Letter','手牌推理','一回合抽一張、出一張，執行角色效果。留到最後或在牌庫耗盡時持有較高牌就贏得該局。','把棄牌當作公開線索，先排除已用完的角色，再決定守衛要猜誰。'],
 ['saboteur','矮人礦坑|矮人礦工|Saboteur','隱藏陣營','礦工接通隧道尋找金礦，破壞者暗中改道或損壞工具，雙方在手牌用盡前爭奪勝負。','別把唯一的轉彎牌太早用掉。比起一次失誤，連續阻塞同一路線更值得觀察。'],
 ['camel','駱駝大賽|駱駝賽跑|Camel Up|駱駝大賽第二版','競速預測','駱駝疊在一起奔跑，玩家選擇讓駱駝移動或預測領先者，靠判斷賽果累積財富。','先看還沒擲出的骰子。底層駱駝一次移動可能同時改變好幾隻駱駝的位置。'],
 ['unlock','大搜查！|大搜查|Unlock!|Unlock|Unlock1|Unlock! Escape Adventures|Unlock! Escape Adventures 1','合作解謎','一起觀察卡片上的場景、尋找線索，運用道具組合和配套 App 破解謎題，在時限內完成冒險。','把仍可用的道具攤開，分工查看場景和操作裝置。卡住時先互相說明已發現的細節，再決定要不要用提示。'],
 ['rummikub','拉密|拉密數字牌|Rummikub','數字組合','將數字磚組成同色連號或同號異色的牌組，符合起手門檻後可重排桌面，先出清者獲勝。','動手拆牌前先在心裡確認每組都能合法收尾，並留一張能銜接多組的中間數字。'],
 ['nimmt','牛頭王|誰是牛頭王|6 nimmt!|6 nimmt|Take 5','同步出牌','大家同時出數字牌，由小到大接到最接近且較小的牌列，放上第六張的人得收回前五張。','估算手牌和牌尾之間還有幾個數字。若難免收牌，先用小牌挑牛頭最少的一列。'],
 ['uno','UNO|優諾','手牌管理','依顏色、數字或符號接牌，利用功能牌改變局勢，剩最後一張記得喊 UNO。','先出缺少同色支援的牌，把換色牌留給真正卡住或需要阻止對手的時機。'],
 ['codenames','機密代號|行動代號|Codenames','團隊聯想','兩隊隊長用一個詞和一個數字提示，隊友翻出己方代號，避開對方特務和刺客。','給提示前先看刺客和對方的詞，想想隊友會不會把線索解讀成別的意思。'],
 ['codenames-duet','機密代號雙人版|機密代號：二重奏|機密代號：雙人版|Codenames Duet','雙人合作','兩邊看見不同的答案，交替給提示與猜詞，在時間耗盡前共同找出全部特務。','把猜錯但有把握的詞先記下。下一次輪到自己時，可補猜先前留下的線索。'],
 ['codenames-pictures','機密代號圖片版|機密代號：圖片版|Codenames Pictures','圖像聯想','隊長用一個詞串連桌面上的圖卡，隊友按提示找出自己隊伍的特務。','先看圖案的共同動作或形狀，再檢查刺客圖片是否也能套用同一段提示。'],
 ['lost-ruins-of-arnak','阿納克遺跡|阿納克失落的遺跡|阿納克失落遺跡|Lost Ruins of Arnak','探險構築','支付交通圖示派考古學家探索遺跡，購買物品與文物，沿研究軌追查失落文明。','先決定這輪想拿哪個研究獎勵，再倒推要去哪裡收集資源。記得留手段處理守護者。'],
 ['galaxy-trucker','銀河卡車|銀河卡車司機|銀河貨運|Galaxy Trucker','即時拼裝','限時把零件拼成飛船，再一起翻開航程事件，運送貨物並盡量保住船體。','把關鍵零件接在多個連接點上，避免一次碰撞讓半艘船脫落。'],
 ['through-the-ages-a-new-story-of-civilization','歷史巨輪：人類文明新篇章|歷史巨輪新版|歷史巨輪|Through the Ages: A New Story of Civilization','文明發展','從公共牌列拿取科技、領袖與奇觀，分配人口和資源，讓自己的文明累積文化。','擴張前同步檢查糧食與笑臉，也別長期忽略軍力。拿高成本新科技前先確定能建出來。'],
 ['seti-search-for-extraterrestrial-intelligence','SETI|SETI：搜尋外星文明|SETI：搜尋地外文明|SETI: Search for Extraterrestrial Intelligence','太空探索','發射探測器、掃描星域並分析資料，在不斷轉動的太陽系中尋找外星生命證據。','先看太陽系下次轉動對航線的影響，再花能量移動。掃描時也要預留分析資料的成本。'],
 ['puerto-rico','波多黎各|Puerto Rico','角色選擇','每位玩家輪流選角色，所有人依序執行相應行動。安排生產、販售和出貨來獲得分數。','選角色之前看對手能否從這個行動獲益更多。留意船上的空間是否足夠收下你的貨。'],
 ['puerto-rico-1897','波多黎各 1897|波多黎各1897|波多黎各：1897|Puerto Rico 1897|Puerto Rico: 1897','角色選擇','輪流選擇角色，經營農場、建造設施並安排貨物出港。每次選角，其他玩家也可以執行對應行動。','生產前先看可用的貨船和倉儲空間，避免收成後被迫丟棄貨物。'],
 ['stone','石器時代|Stone Age','工人擺放','派族人採集物資、發展部落和興建建築，擲骰決定部分行動的收穫。','先找到能穩定養活族人的方式，工具留給差一點就能多得到一份資源的骰點。'],
 ['tokyo','東京之王|東京之王怪獸大對決|King of Tokyo','擲骰對戰','扮演怪獸擲骰攻擊、回血或獲取能量。搶占東京累積分數，也要撐過其他怪獸的圍攻。','進城前先算自己下一回合前要扛幾次攻擊。血量不足時及早退讓。'],
 ['hanabi','花火|Hanabi','合作推理','看得見別人的手牌卻看不到自己的牌，靠顏色與數字提示，共同按順序施放煙火。','先救最後一張關鍵牌。棄牌回收提示時，先檢查該數字還剩幾張。'],
 ['burgundy','勃根地城堡|勃艮第城堡|The Castles of Burgundy|Castles of Burgundy','骰子規劃','用骰子取得與建造各色板塊，在領地內發展城鎮、牧場和商業。','早期先完成小區域領取獎勵。存幾名工人調整骰點，讓關鍵板塊能及時落地。'],
 ['root','茂林源記|茂林源紀|Root','非對稱對戰','不同陣營以各自的行動規則爭奪林地，利用移動、建設、戰鬥與製造來得分。','每輪看各陣營下一次能得到幾分，優先干擾即將爆發的對手，別只看目前名次。'],
 ['crew','星際探險隊|星際探險隊：第九行星|The Crew: The Quest for Planet Nine|The Crew','合作吃墩','分配任務牌並在有限溝通下合作出牌，讓指定玩家贏得包含目標牌的牌墩。','先處理難以掌握的花色。把有限的通訊機會留給能明確指示誰該領出的牌。'],
 ['heat','熱力狂飆|Heat: Pedal to the Metal|Heat','競速手牌','換檔後決定出牌張數，控制速度過彎，利用熱能承受超速代價，搶先衝線。','直線路段可借前車的尾流。進入連續彎道前，先把引擎裡的熱能補回來。'],
 ['patchwork','拼布藝術|拼布對決|Patchwork','雙人拼圖','用鈕扣購買布片拼入自己的方板，時間軌上落後的人持續行動，最後要扣除空格分。','別只挑面積大的布片。比較花掉的時間、之後能收的鈕扣和留給對方的下一塊。'],
 ['quacks','郎中闖江湖|妙藥妙方|The Quacks of Quedlinburg','袋中構築','從袋中摸取藥材，盡量把藥鍋往前推進，又要控制白色藥材的爆鍋風險。','摸下一枚以前，先數剩下哪些白色藥材會讓你爆鍋，再決定值不值得冒險。'],
 ['dominion','皇輿爭霸|領土|Dominion','牌庫構築','每輪用行動牌和金錢牌購買新牌，逐步改善自己的牌庫，結算時比較領地分數。','觀察抽牌與額外行動的比例。拿太多只能單獨使用的行動牌，反而容易卡在手上。'],
 ['mysterium','詭祕莊園|詭秘莊園|Mysterium','合作推理','幽靈以夢境圖提示，靈媒討論可能的人物、地點和物件，共同找出事件真相。','先約定如何描述顏色、形狀和情境。收到下一組提示時，把前一次猜錯的線索也納入。'],
 ['pandemic','瘟疫危機|Pandemic','合作救援','各國角色一起移動、治病和交換資訊，設法在疫情失控前研發所有解藥。','先保護連鎖爆發風險高的城市。及早分配各色城市卡，避免為交換而浪費移動。'],
 ['duel','七大奇蹟對決|七大奇蹟：對決|7 Wonders Duel|7 Wonders: Duel','雙人輪抽','輪流從牌陣挑可取的牌，建立文明。軍事或科技能提早取勝，否則結算分數。','每次拿牌先看會翻出哪些新牌，使用奇蹟提供的連續行動搶回選牌權。'],
 ['mind','心靈同步|心靈感應|The Mind','合作默契','沒有固定出牌順序，也不能透露手牌數字。大家用默契讓數字牌從小排到大。','出牌之前觀察全桌節奏。當大家都猶豫時，考慮用團隊手裡的飛鏢一起排除小牌。'],
 ['bohnanza','種豆得豆|Bohnanza','交易談判','按照手牌順序種下豆子，透過交易調整田地和未來的手牌，收成時換成金幣。','談判時別忘了下一張被迫種下的豆子。送走一張不合適的牌，有時能保住整片高價豆田。'],
 ['cascade','卡斯卡迪亞|卡斯卡迪亞之旅|Cascadia','棲地拼放','每輪選一組地形與動物，擴張連續棲地，依動物的目標排列取得分數。','開局先看動物計分卡。留能容納兩種動物的位置，讓之後的組合更有彈性。'],
 ['justone','相知相惜|Just One|獨家暗語','合作猜詞','其他玩家各寫一條提示，相同提示會相互抵消，猜題者再用剩下的提示找出答案。','試著從用途、聲音或特別的場合發想，避開大家一定會寫下的第一個聯想。'],
 ['dune','沙丘帝國|沙丘：帝國|Dune: Imperium','工人與牌庫','用手牌派遣特使到版圖，爭取勢力影響和資源，再展示剩餘的牌購買新牌或投入戰鬥。','回合開始就先分配哪些牌拿來派人，哪些要留到展示階段。把兵力留給值得贏的衝突。'],
 ['everdell','仙境幽谷|Everdell','森林建設','派動物工人收集資源、打出建築與動物牌，在季節推進中建立自己的森林小鎮。','留意已蓋建築能免費引來哪種動物，並預留城鎮空間給能互相搭配的組合。'],
 ['brass','工業革命：伯明罕|工業革命伯明罕|Brass: Birmingham|工業革命 伯明罕','產業網路','出牌發展工業、連接運輸路線，透過銷售和消耗資源翻面產業，經過運河與鐵路時期結算。','施工前先確定煤炭路線和啤酒來源。算清楚對手能否在你出貨前先用掉市場上的資源。']
];

export const normalizeTitle=s=>String(s).normalize('NFKC').trim()
  .replace(/^(?:《(.*)》|「(.*)」)$/u,'$1$2').replace(/\s+/gu,' ').toLowerCase();
// Keep the pre-catalogue spelling for legacy upload keys. A rating entered
// after the title is never part of a game's identity.
export const submittedTitle=name=>normalizeTitle(normalizeTitle(name).replace(/\s*[\(（]?bgg\s*:?\s*\d(?:\.\d+)?[\)）]?\s*$/i,''));
const compact=s=>s.replace(/[\s:!.,'’·‐‑–—-]+/gu,'');
const rankedById=new Map(rankedGames.map(g=>[g.id,g]));
// Names in the ranking that refer to games already in the original set.
// Retain the old hash of each previously unknown spelling for uploaded art.
const addedAliases={
  quacks:['Quacks'],
  agricola:['農家樂修訂版','Agricola (Revised Edition)'],
  'through-the-ages-a-new-story-of-civilization':['Through the Ages: A Story of Civilization'],
  dominion:['Dominion: Second Edition','皇輿爭霸第二版'],
  wonders:['7 Wonders (Second Edition)','七大奇蹟第二版'],
  camel:['Camel Up (Second Edition)','駱駝大賽第二版'],
  'codenames-duet':['Codenames: Duet'],
  'codenames-pictures':['Codenames: Pictures'],
  tokyo:['King of Tokyo: Dark Edition','東京之王暗黑版'],
  'galaxy-trucker':['Galaxy Trucker (Second Edition)','銀河卡車第二版'],
  loveletter:['Love Letter: Premium Edition','情書豪華版'],
  'bgg-233078':['Twilight Imperium: Third Edition','帝國曙光第三版'],
  'bgg-115746':['War of the Ring'],
  'bgg-183394':['Viticulture'],
  'bgg-284378':["Kanban: Driver's Edition"],
  'bgg-2651':['Power Grid Deluxe: Europe/North America','電力公司豪華版'],
  'bgg-421':['1830：鐵路與資本大鱷','鐵路與資本大鱷','1830：铁路与资本大鳄','铁路与资本大鳄']
};
const previousUnknown=new Set(Object.values(addedAliases).flat().map(normalizeTitle));
for(const game of games){
  const aliases=addedAliases[game[0]];
  if(aliases)game[1]+='|'+aliases.join('|');
}
for(const game of rankedGames){
  const {id,name,aliases,english,genre,how,tip}=game;
  games.push([id,[name,english,...aliases,...(addedAliases[id]||[])].join('|'),genre,how,tip]);
}
export const gameTitles=games.map(([id,names])=>({id,names:names.split('|')}));
export const gameNames=gameTitles.map(({names})=>names[0]);
const keyed=new Map(),equivalents=new Map(),keywords=new Map();
for(const [id,names,genre,how,tip] of games){
  const record={id,genre,how,tip};
  const ranked=rankedById.get(id);
  if(ranked){
    const {name,english,bgg,rank,year}=ranked;
    Object.assign(record,{title:name,english,bgg,rank,year,rankingDate});
  }
  if(Object.hasOwn(boxes,id)){
    const [author,url,edition]=boxes[id];
    const label=ranked?.catalogue?'外盒圖錄':'官方盒圖';
    record.kind=edition?label+' · '+edition:label;
    record.cover='/meetings/covers/'+id+'.webp?v='+(ranked?'rank1':'front1');
    record.credit={author,url};
  }
  const keys=names.split('|').map(normalizeTitle);
  keywords.set(id,{names:keys.map(compact),bgg:ranked?.bgg});
  for(const key of keys){
    keyed.set(key,previousUnknown.has(key)?{...record,addedAlias:true}:record);
    // Only curated full names and aliases match. Keep numbers and expansion
    // words, and do not turn a substring search into a registration match.
    if(ranked)equivalents.set(compact(key),record);
  }
}
// Keep the original box-art inventory and rankings intact. Supplementary
// records retain their former custom keys so uploads remain attached.
export const listedTitles=gameTitles.slice();
for(const [title,english,bgg,genre,how,tip] of additions){
  const id='?'+submittedTitle(title);
  const names=[...new Set([title,english].filter(Boolean))];
  const record={id,title,english,bgg,genre,how,tip};
  if(Object.hasOwn(fronts,title)){
    const [slug,author,url]=fronts[title];
    record.cover='/meetings/box-fronts/'+slug+'.webp?v=box1';
    record.kind='外盒圖錄';
    record.credit={author,url};
  }
  const keys=names.map(normalizeTitle);
  for(const key of keys)if(!keyed.has(key)&&!equivalents.has(compact(key)))keyed.set(key,record);
  keywords.set(id,{names:keys.map(compact),bgg});
  listedTitles.push({id,names});
}
// These are catalogue entries, not club inventory. A Chinese title keeps its
// original upload key even when an English alias or a BGG number is added.
for(const {slug,title,aliases,bgg,genre,how,tip,credit} of taiwanGames){
  const id='?'+submittedTitle(title),names=[title,...aliases];
  const record={id,title,english:aliases[0]||title,bgg:bgg||undefined,genre,how,tip,credit,
    kind:'外盒圖錄',cover:'/meetings/box-fronts/'+slug+'.webp?v=tw1',taiwanGuide:true};
  const keys=names.map(normalizeTitle);
  for(const key of keys){
    const short=compact(key);
    if(keyed.has(key)||equivalents.has(short))continue;
    keyed.set(key,record);
    equivalents.set(short,record);
  }
  keywords.set(id,{names:keys.map(compact),bgg});
  listedTitles.push({id,names});
}
export const listedNames=listedTitles.map(({names})=>names[0]);
const match=value=>keyed.get(value)||equivalents.get(compact(value));
export function identify(name){
  const value=submittedTitle(name);
  const exact=match(value);
  if(exact)return exact;
  const base=value.split(/\s*\+\s*(?:擴充|擴展|延伸包|資料片|dlc\b|expansion\b)/i)[0];
  const parent=base!==value&&match(base);
  if(parent){
    const {genre,how,tip}=parent;
    return {id:parent.bgg||parent.addedAlias?'?'+value:value,genre,how,tip,baseOnly:true};
  }
  return {id:'?'+value};
}
// A local filter for the officer's cover selector only. Never expand this
// week's submitted list with catalogue entries.
export function filterTitles(titles,query){
  const normalized=normalizeTitle(query),term=compact(normalized);
  if(!term)return titles;
  const number=normalized.match(/^(?:bgg\s*)?#?\s*(\d+)$/)?.[1];
  return titles.filter(name=>{
    const entry=keywords.get(identify(name).id);
    return (number&&entry?.bgg===Number(number))||
      (entry?entry.names.some(key=>key.includes(term)):compact(normalizeTitle(name)).includes(term));
  });
}
export function choices(titles){
  const seen=new Set();
  return titles.filter(title=>{
    if(!title||typeof title!=='string')return false;
    const key=identify(title).id;
    if(seen.has(key))return false;
    seen.add(key);return true;
  }).sort((a,b)=>a.localeCompare(b,'zh-Hant'));
}

// A meeting may have saved an old automatic photo alongside an edited guide.
// Keep the guide and explicit officer uploads, but never revive a lookup photo.
export function guideFields(row){
  if(!row)return;
  const result={name:row.name};
  for(const key of ['how','tip','article']){
    if(typeof row[key]==='string'&&row[key])result[key]=row[key];
  }
  if(row.kind==='幹部提供封面'&&row.cover){
    result.cover=row.cover;
    result.kind=row.kind;
  }
  return result;
}
export function card(name,updates=[]){
  const base=identify(name),custom=guideFields(updates.find(row=>row.name===name));
  return {...base,...custom,name,credit:custom?.cover?undefined:base.credit};
}
export function licenseUrl(license){
  if(license==='CC0')return 'https://creativecommons.org/publicdomain/zero/1.0/';
  if(license==='Public domain')return 'https://creativecommons.org/publicdomain/mark/1.0/';
  const m=/^CC (BY(?:-SA)?) ([1-4]\.0|2\.5)$/.exec(license);
  return m?'https://creativecommons.org/licenses/'+m[1].toLowerCase()+'/'+m[2]+'/':'';
}
