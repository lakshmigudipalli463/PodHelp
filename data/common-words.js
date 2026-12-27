(() => {
  const COMMON_LIST = (
    "about above across after again against almost alone along already also although always among another answer anyone anything anywhere around asked asking away back basically became because become becomes becoming been before began begin beginning behind being believe below beside best better between beyond both break bring bringing brings broke broken brought build building built business called calling calls came cannot cause certain certainly change changed changes changing check child children choice choose chose clear clearly close closed closer closest come comes coming common completely computer consider considered considering continue continued continues control could country couple course cover covered covering create created creates creating current currently daily deal decide decided decision deep deeply definitely describe described detail details develop developed different difficult directly discuss discussed discussion doing done double down during early easily easy either else enough entire entirely especially even evening ever every everybody everyone everything everywhere exact exactly example except expect expected experience explain explained fact factor fail failed family famous fast father feel feeling feels felt fewer field fight figure final finally find finding finds fine finish finished first follow followed following force forced forget forgot form former forward found four free friend friends from front full fully further future game gave general generally getting give given gives giving goes going gone good gotten great greater greatest group groups grow growing grown growth guess guys half hand hands happen happened happening happens happy hard hardly having head health hear heard hearing heart heavy held hello help helped helping helps here high higher highest himself history hold holding holds home hope hoped hopefully hour hours house however huge human hundred idea ideas identify imagine immediate immediately impact important impossible improve improved include included includes including increase increased indeed indicate individual industry inside instead interest interested interesting into involve involved issue issues itself join joined jump just keep keeping keeps kept kids kind kinds knew know knowing known knows large largely last late later latest laugh laughed lead leader leaders leading leads learn learned learning least leave leaving left less letter letters level levels life light like likely limit limited line lines list listen listened listening little live lived lives living local long longer look looked looking looks lose losing lost lots love loved lower made main mainly major make makes making manage managed many mark market matter maybe mean meaning means meant measure media medical meet meeting member members mention mentioned might million mind mine minute minutes miss missed missing model modern moment money month months more morning most mostly mother move moved movement moves moving much music must myself name named names nation national natural nature near nearly necessary need needed needs neither never nevertheless new newer newest news next nice night nine nobody none normal normally north note noted notes nothing notice noticed number numbers obviously occur occurred offer offered office often okay once only onto open opened opening operate opinion opportunity order ordered other others otherwise ought ours ourselves outside over overall own owned owner page pages paid pain pair paper parent parents part particular particularly party pass passed past path pattern pay paying peace people percent perfect perhaps period person personal phone pick picked picture piece place placed places plan planned planning play played playing please plenty point pointed points police policy political poor popular population position positive possible possibly post power powerful practice prepare prepared present pretty prevent previous previously price primary private probably problem problems process produce produced product production program project projects promise proper properly protect prove proved provide provided provides public pull pulled purpose push pushed put putting quality question questions quick quickly quiet quite quote race radio raise raised range rate rather reach reached read reading ready real reality realize realized really reason reasons receive received recent recently recognize record recorded reduce reduced refer reflect regard region regular related relation relationship relative relatively release released remain remained remember remembered remove removed repeat replace reply report reported represent require required research resource resources respond response rest result results return returned reveal review rich right rights rise rising risk road rock role room round rule rules run running safe safety said sake same save saved saying says scale scene school science scientist score screen search season seat second seconds section security see seeing seem seemed seems seen sees select self sell selling send sending sense sent separate series serious seriously serve served service services set setting settle seven several share shared shares sharing sharp she sheet short shortly should shoulder show showed showing shown shows side sides sign signal significant similar simple simply since single sister site sites situation size skill skills sleep slight slightly slow slowly small smaller smallest smile social society soft software solid solution solve some somebody somehow someone something sometimes somewhat somewhere soon sorry sort sound sounds source sources south space speak speaking special specific specifically speech speed spend spending spent spoke spoken sport spot spread spring staff stage stand standard standing stands star start started starting starts state stated statement states station status stay stayed staying stays step steps stick still stock stop stopped stopping store story straight strange strategy street strength stress strong strongly structure struggle stuck student students study stuff style subject submit success successful such sudden suddenly suffer suggest suggested suit summer sun super supply support supported suppose supposed sure surely surface surprise surprised surround survive sweet system systems table take taken takes taking talk talked talking tall tape target task taste teach teacher teaching team tear technical technology tell telling tells temperature ten tend term terms terrible test text than thank thanks that their theirs them themselves then theory there therefore these they thick thin thing things think thinking third this those though thought thoughts thousand three through throughout throw thrown thus ticket tight time times tiny tired title today together told tomorrow tone tonight too took tool tools top topic total totally touch touched tough toward towards town track trade tradition traditional traffic train training transfer transform transition travel treat treated tree trees trend trial trick tried tries trip trouble true truly trust truth try trying turn turned turning twice type types typical under understand understanding unit united units university unless unlike until upon upper urban urge used useful user users using usual usually value values various vast version very video videos view views village visit visited voice volume vote wait waited waiting walk walked walking wall walls want wanted wanting wants warm warn wash waste watch watched watching water wave waves way ways weak wealth wear weather week weeks weigh weight welcome well went were west western whatever wheel when whenever where whereas whether which while white whole whom whose wide widely wife wild will willing win wind window wine wing winter wire wise wish with within without woman women wonder wonderful wood word words work worked working works world worried worry worse worst worth would write writer writing written wrong wrote yeah year years yellow yesterday yet young younger youth zero zone"
  ).split(' ');

  const COMMON_SET = new Set(COMMON_LIST);

  // Also include ultra-short / common function words
  const EXTRA = [
    'able','also','area','army','away','baby','back','ball','band','bank','base',
    'bath','bear','beat','been','beer','bell','belt','best','bill','bird','bite',
    'blow','blue','boat','body','bone','book','boom','born','boss','both','bowl',
    'burn','bush','busy','cake','call','calm','came','camp','card','care','case',
    'cash','cast','cell','chat','chip','city','club','coal','coat','code','cold',
    'come','cook','cool','cope','copy','core','cost','crew','crop','dark','data',
    'date','dawn','days','dead','deal','dear','debt','deep','deer','desk','dial',
    'diet','dirt','disc','dish','disk','does','done','door','dose','down','draw',
    'drew','drop','drug','drum','dual','duke','dull','dust','duty','each','earn',
    'ease','east','easy','edge','else','even','ever','evil','exit','face','fact',
    'fade','fail','fair','fall','fame','farm','fast','fate','fear','feed','feel',
    'feet','fell','felt','file','fill','film','find','fine','fire','firm','fish',
    'five','flat','flew','flow','folk','food','foot','ford','form','fort','four',
    'free','from','fuel','full','fund','gain','game','gang','gate','gave','gear',
    'gene','gift','girl','give','glad','goal','goes','gold','golf','gone','good',
    'gray','grew','grey','grow','gulf','hair','half','hall','hand','hang','hard',
    'harm','hate','have','head','hear','heat','held','hell','help','here','hero',
    'high','hill','hire','hold','hole','holy','home','hope','host','hour','huge',
    'hung','hunt','hurt','idea','inch','into','iron','item','jack','jane','jazz',
    'jean','john','join','joke','jump','june','jury','just','keen','keep','kept',
    'kick','kill','kind','king','knee','knew','know','lack','lady','laid','lake',
    'land','lane','last','late','lead','left','less','life','lift','like','line',
    'link','list','live','load','loan','lock','logo','long','look','lord','lose',
    'loss','lost','lots','loud','love','luck','made','mail','main','make','male',
    'many','mark','mass','mate','meal','mean','meat','meet','menu','mere','mike',
    'mile','milk','mill','mind','mine','miss','mode','mood','moon','more','most',
    'move','much','must','name','navy','near','neck','need','news','next','nice',
    'nine','none','noon','norm','nose','note','okay','once','only','onto','open',
    'oral','over','pace','pack','page','paid','pain','pair','pale','palm','park',
    'part','pass','past','path','peak','pick','pile','pill','pine','pink','pipe',
    'plan','play','plot','plug','plus','poem','poet','pole','poll','pond','pool',
    'poor','pope','port','post','pour','pray','prep','prey','pure','push','quit',
    'race','rack','rage','rail','rain','rank','rare','rate','read','real','rear',
    'rely','rent','rest','rice','rich','ride','ring','rise','risk','road','rock',
    'role','roll','roof','room','root','rope','rose','rule','rush','ruth','safe',
    'said','sake','sale','salt','same','sand','save','seat','seed','seek','seem',
    'seen','self','sell','send','sent','sept','ship','shop','shot','show','shut',
    'sick','side','sign','silk','sing','sink','site','size','skin','slip','slow',
    'snow','soap','soft','soil','sold','sole','some','song','soon','sort','soul',
    'soup','sour','span','spin','spot','star','stay','stem','step','stop','such',
    'suit','sure','swim','tail','take','tale','talk','tall','tank','tape','task',
    'team','tear','tech','tell','tend','tent','term','test','text','than','that',
    'them','then','they','thin','this','thus','tide','till','time','tiny','told',
    'toll','tone','tony','took','tool','tops','tore','torn','tour','town','trap',
    'tree','trim','trio','trip','true','tube','tune','turn','twin','type','unit',
    'upon','used','user','vary','vast','very','vice','view','vote','wage','wait',
    'wake','walk','wall','want','ward','warm','warn','wash','wave','ways','weak',
    'wear','week','well','went','were','west','what','when','whom','wide','wife',
    'wild','will','wind','wine','wing','wire','wise','wish','with','wood','word',
    'wore','work','worm','worn','wrap','yard','yeah','year','your','zero','zone'
  ];
  for (const w of EXTRA) COMMON_SET.add(w);

  function hasCommonStem(word) {
    if (COMMON_SET.has(word)) return true;
    const suffixes = ['ing', 'ed', 'es', 'ly', 'er', 'est', 's', 'd'];
    for (const suf of suffixes) {
      if (word.endsWith(suf) && word.length - suf.length >= 3) {
        const stem = word.slice(0, -suf.length);
        if (COMMON_SET.has(stem) || COMMON_SET.has(stem + 'e')) return true;
      }
    }
    if (word.endsWith('ies') && word.length > 5) {
      if (COMMON_SET.has(word.slice(0, -3) + 'y')) return true;
    }
    if (word.endsWith('ied') && word.length > 5) {
      if (COMMON_SET.has(word.slice(0, -3) + 'y')) return true;
    }
    return false;
  }

  window.PODHELP_IS_TOUGH_WORD = function isToughWord(rawWord) {
    if (!rawWord) return false;
    const w = rawWord.toLowerCase().trim();
    if (!/^[a-z]{5,}$/.test(w)) return false;
    if (hasCommonStem(w)) return false;
    return true;
  };
})();
