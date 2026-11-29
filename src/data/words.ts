/**
 * Common English words (lowercase, letters only): a hand-compiled core list
 * (most frequent words first, used for warm-ups) merged with SCOWL levels 10+20
 * (~10.6k words, src/data/words-common.json; licence in src/data/CORPUS_LICENSES.md).
 */
import COMMON_WORDS from './words-common.json';
const RAW = `
the of and to in is it you that he was for on are with as his they be at one have this from
or had by word but what some we can out other were all there when up use your how said an each
she which do their time if will way about many then them write would like so these her long make
thing see him two has look more day could go come did number sound no most people my over know
water than call first who may down side been now find any new work part take get place made live
where after back little only round man year came show every good me give our under name very
through just form sentence great think say help low line differ turn cause much mean before move
right boy old too same tell does set three want air well also play small end put home read hand
port large spell add even land here must big high such follow act why ask men change went light
kind off need house picture try us again animal point mother world near build self earth father
head stand own page should country found answer school grow study still learn plant cover food sun
four between state keep eye never last let thought city tree cross farm hard start might story saw
far sea draw left late run while press close night real life few north open seem together next
white children begin got walk example ease paper group always music those both mark often letter
until mile river car feet care second book carry took science eat room friend began idea fish
mountain stop once base hear horse cut sure watch color face wood main enough plain girl usual
young ready above ever red list though feel talk bird soon body dog family direct pose leave song
measure door product black short numeral class wind question happen complete ship area half rock
order fire south problem piece told knew pass since top whole king space heard best hour better
true during hundred five remember step early hold west ground interest reach fast verb sing listen
six table travel less morning ten simple several vowel toward war lay against pattern slow center
love person money serve appear road map rain rule govern pull cold notice voice unit power town
fine certain fly fall lead cry dark machine note wait plan figure star box noun field rest correct
able pound done beauty drive stood contain front teach week final gave green oh quick develop
ocean warm free minute strong special mind behind clear tail produce fact street inch multiply
nothing course stay wheel full force blue object decide surface deep moon island foot system busy
test record boat common gold possible plane stead dry wonder laugh thousand ago ran check game
shape equate hot miss brought heat snow tire bring yes distant fill east paint language among
grand ball yet wave drop heart am present heavy dance engine position arm wide sail material size
vary settle speak weight general ice matter circle pair include divide syllable felt perhaps pick
sudden count square reason length represent art subject region energy hunt probable bed brother
egg ride cell believe fraction forest sit race window store summer train sleep prove lone leg
exercise wall catch mount wish sky board joy winter sat written wild instrument kept glass grass
cow job edge sign visit past soft fun bright gas weather month million bear finish happy hope
flower clothe strange gone jump baby eight village meet root buy raise solve metal whether push
seven paragraph third shall held hair describe cook floor either result burn hill safe cat century
consider type law bit coast copy phrase silent tall sand soil roll temperature finger industry
value fight lie beat excite natural view sense ear else quite broke case middle kill son lake
moment scale loud spring observe child straight consonant nation dictionary milk speed method organ
pay age section dress cloud surprise quiet stone tiny climb cool design poor lot experiment bottom
key iron single stick flat twenty skin smile crease hole trade melody trip office receive row
mouth exact symbol die least trouble shout except wrote seed tone join suggest clean break lady
yard rise bad blow oil blood touch grew cent mix team wire cost lost brown wear garden equal sent
choose fell fit flow fair bank collect save control decimal gentle woman captain practice separate
difficult doctor please protect noon whose locate ring character insect caught period indicate
radio spoke atom human history effect electric expect crop modern element hit student corner party
supply bone rail imagine provide agree thus capital chair danger fruit rich thick soldier process
operate guess necessary sharp wing create neighbor wash bat rather crowd corn compare poem string
bell depend meat rub tube famous dollar stream fear sight thin triangle planet hurry chief colony
clock mine tie enter major fresh search send yellow gun allow print dead spot desert suit current
lift rose continue block chart hat sell success company subtract event particular deal swim term
opposite wife shoe shoulder spread arrange camp invent cotton born determine quart nine truck noise
level chance gather shop stretch throw shine property column molecule select wrong gray repeat
require broad prepare salt nose plural anger claim continent oxygen sugar death pretty skill women
season solution magnet silver thank branch match suffix especially fig afraid huge sister steel
discuss forward similar guide experience score apple bought led pitch coat mass card band rope slip
win dream evening condition feed tool total basic smell valley nor double seat arrive master track
parent shore division sheet substance favor connect post spend chord fat glad original share
station dad bread charge proper bar offer segment slave duck instant market degree populate chick
dear enemy reply drink occur support speech nature range steam motion path liquid log meant
quotient teeth shell neck
quiz quilt quote quest queen quack quarter quality quantity quiet equip equal squad squeeze square
liquor unique antique aqua require request sequence frequent
zero zone zoo zip zinc zeal zebra lazy crazy dozen frozen prize size blaze breeze freeze maze puzzle
dizzy fizz jazz pizza buzz amaze organize realize citizen horizon zigzag
box fox mix six fix tax wax next text taxi exit exam extra expert explain explore express index
complex relax oxen sixty anxious toxic
jam jar jaw jet job jog joke jolly journey judge juice jumpy jungle junior just jewel object
subject enjoy major reject adjust pajama
keyboard pinky practice proper apply happy paper pepper puppy supper upper opposite pop pipe ripe
people purple simple sample example plump plop pulp prop poppy apple
peace police polite polish pocket poet point poison pole pool popular port pose powder praise
`;

const set = new Set<string>();
for (const w of RAW.split(/\s+/)) {
  if (/^[a-z]+$/.test(w)) set.add(w);
}

/** Hand-compiled core words, most frequent first. */
export const CORE_WORDS: readonly string[] = [...set];
for (const word of COMMON_WORDS as string[]) set.add(word);
/** All practice words (core list first, then SCOWL). */
export const WORDS: readonly string[] = [...set];

/** Words containing an apostrophe (for pinky ' practice). */
export const CONTRACTIONS: readonly string[] = [
  "don't", "can't", "won't", "it's", "i'm", "you're", "we're", "they're", "isn't", "aren't",
  "didn't", "doesn't", "wasn't", "couldn't", "wouldn't", "shouldn't", "let's", "that's", "there's",
  "i'll", "you'll", "we'll", "she's", "he's", "what's", "here's", "haven't", "hasn't",
];

/** Hyphenated compounds (for pinky - practice). */
export const HYPHENATED: readonly string[] = [
  "well-known", "long-term", "self-made", "part-time", "full-time", "up-to-date", "old-fashioned",
  "high-speed", "low-key", "x-ray", "check-in", "follow-up", "one-way", "two-thirds", "re-enter",
  "co-op", "mid-day", "half-price", "quick-witted", "zig-zag", "jet-black", "top-down",
];

/** Slash pairs (for pinky / practice). */
export const SLASHED: readonly string[] = [
  "and/or", "either/or", "yes/no", "on/off", "in/out", "true/false", "input/output", "his/her",
  "read/write", "day/night", "pass/fail", "up/down",
];

/** Words with capitals that occur naturally (proper nouns, starts with any letter). */
export const PROPER: readonly string[] = [
  "Paris", "London", "Tokyo", "Quebec", "Zurich", "Oslo", "Lima", "Prague", "Jakarta", "Vienna",
  "Kyoto", "Boston", "Denver", "Houston", "Austin", "Chicago", "Monday", "Tuesday", "Friday",
  "January", "March", "April", "June", "July", "August", "October", "November", "December",
  "Peter", "Paul", "Quinn", "Zoe", "Xavier", "Yusuf", "Wendy", "Victor", "Uma", "Tom", "Sam",
  "Rita", "Olga", "Nina", "Mark", "Leo", "Kate", "Jack", "Ivan", "Hugo", "Grace", "Fred", "Emma",
  "Dan", "Carl", "Ben", "Alice", "English", "Pacific", "Atlantic", "Europe", "Asia", "Africa",
];

/** Pangram-style sentences (real English, every letter or close to it). */
export const PANGRAMS: readonly string[] = [
  "The quick brown fox jumps over the lazy dog.",
  "Pack my box with five dozen liquor jugs.",
  "How vexingly quick daft zebras jump!",
  "Sphinx of black quartz, judge my vow.",
  "The five boxing wizards jump quickly.",
  "Jackdaws love my big sphinx of quartz.",
  "Waltz, bad nymph, for quick jigs vex.",
  "Quick zephyrs blow, vexing daft Jim.",
  "Two driven jocks help fax my big quiz.",
  "Five quacking zephyrs jolt my wax bed.",
  "The jay, pig, fox, zebra and my wolves quack!",
  "Amazingly few discotheques provide jukeboxes.",
  "Crazy Fredrick bought many very exquisite opal jewels.",
  "We promptly judged antique ivory buckles for the next prize.",
  "Jinxed wizards pluck ivy from the big quilt.",
  "A quick movement of the enemy will jeopardize six gunboats.",
  "Puzzled women bequeath jerks very exotic gifts.",
  "Back in June we delivered oxygen equipment of the same size.",
  "Six big devils from Japan quickly forgot how to waltz.",
  "Big July earthquakes confound zany experimental vow.",
];
