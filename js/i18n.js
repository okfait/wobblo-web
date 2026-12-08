// LANGUAGE: english (the original) or romanian.
// The game code writes english everywhere; when romanian is on, every piece of text that shows up on the page
// gets swapped for its romanian version right before it's drawn (MutationObserver), so nothing else has to change.
// The page is also left open for Safari / Chrome's own "translate this page" (lang="en", real text, no translate="no").

const KEY = "wobblo_lang";
export let LANG = "en";
try { LANG = localStorage.getItem(KEY) || ((navigator.language || "").toLowerCase().startsWith("ro") ? "ro" : "en"); } catch (e) { /* no storage */ }
export const LANGS = { en: "english", ro: "română" };

// exact phrases
const RO = {
  "copied!": "copiat!", "copy this": "copiază asta", "stats": "statistici", "now paste it in the chat with claude": "acum lipește-l în chat la claude",
  "hold the text, select all, copy": "ține apăsat pe text, selectează tot, copiază",
  "spin": "roata", "1 try today": "1 încercare azi",
  "throw trails": "urme la aruncare", "throw trail": "urmă la aruncare", "no trail": "fără urmă", "streak": "dâră", "star dust": "praf de stele",
  "goo drip": "picături de gel", "rainbow": "curcubeu", "shooting star": "stea căzătoare", "comet": "cometă",
  "back": "înapoi", "levels": "niveluri", "endless": "infinit", "new game": "joc nou", "daily cup": "cupa zilei", "done": "gata",
  "shop": "magazin", "quests": "misiuni", "records": "recorduri", "how to play": "cum se joacă", "settings": "setări", "resume": "continuă",
  "start with blobs": "începe cu blob-uri", "start empty": "începe gol", "play today's cup": "joacă cupa de azi",
  "same cup for everyone today": "aceeași cupă pentru toți azi", "ONE try": "O SINGURĂ încercare", "no continues": "fără continuări",
  "blob colours": "culori blob", "skins": "skin-uri", "cup themes": "teme cupă", "merge effects": "efecte de unire",
  "coins come from points (1 coin per 100), quests + your daily streak. no real money anywhere": "monedele vin din puncte (1 monedă la 100), misiuni și seria zilnică. fără bani reali nicăieri",
  "sound": "sunet", "performance mode": "mod performanță", "cup shake": "tremur cupă", "show fps": "arată fps", "vibration": "vibrații", "boss level!": "nivel boss!", "daily cup": "cupa zilei", "on": "pornit", "off": "oprit",
  "language": "limbă", "english": "english", "română": "română",
  "performance mode = smoother on slow phones. auto = turns on by itself if the game lags": "mod performanță = mai fluid pe telefoane lente. auto = pornește singur dacă jocul are lag",
  "your progress is saved in this browser on this device": "progresul tău e salvat în browserul ăsta, pe dispozitivul ăsta",
  "drag anywhere to aim the blob in the top row, let go to throw it": "trage oriunde ca să ochești blob-ul din rândul de sus, dă drumul ca să-l arunci",
  "tap a blob in the row to pick that one (scroll wheel on pc)": "atinge un blob din rând ca să-l alegi (rotița mouse-ului pe pc)",
  "drag back to where you started = cancel": "tragi înapoi de unde ai pornit = anulezi",
  "two blobs with the same number merge into the next one": "două blob-uri cu același număr se unesc în următorul",
  "you can throw UP at the row to merge with a blob up there": "poți arunca ÎN SUS spre rând ca să unești cu un blob de acolo",
  "game over when the pile pushes BOTH side bumpers in": "ai pierdut când grămada apasă AMBII senzori din lateral",
  "1 coin per 100 points, spend them in the shop or on continues": "1 monedă la 100 de puncte, le cheltui în magazin sau pe continuări",
  "levels: hit the goal before you run out of throws or time. more to spare = more stars": "niveluri: atinge obiectivul înainte să rămâi fără aruncări sau timp. cu cât rămân mai multe = mai multe stele",
  "drag anywhere to aim, let go to throw": "trage oriunde ca să ochești, dă drumul ca să arunci",
  "welcome to wobblo! tap start game": "bun venit în wobblo! apasă ca să începi",
  "same numbers merge!  don't let the blobs push both side bumpers in": "numerele la fel se unesc! nu lăsa blob-urile să apese ambii senzori",
  "new best!": "record nou!", "again": "din nou", "map": "hartă", "retry": "mai încearcă", "next": "următorul", "play": "joacă",
  "boss beaten!": "boss învins!", "out of throws!": "fără aruncări!", "time's up!": "a expirat timpul!", "cup full!": "cupa e plină!",
  "perfect! all 3 stars": "perfect! toate 3 stelele", "finish faster for more stars": "termină mai repede pentru mai multe stele",
  "finish with more throws to spare for more stars": "termină cu mai multe aruncări rămase pentru mai multe stele",
  "first clear": "prima reușită", "so close?  (only 1 star if you buy)": "aproape? (doar 1 stea dacă cumperi)",
  "more to spare = more stars": "mai multe rămase = mai multe stele",
  "empty cup": "cupă goală", "starts with blobs": "începe cu blob-uri", "low gravity": "gravitație mică", "heavy gravity": "gravitație mare",
  "bigger blobs, no 1s": "blob-uri mai mari, fără 1",
  "bigger drops, no 1s": "blob-uri noi mai mari, fără 1", "huge drops, no 1s 2s or 4s": "blob-uri noi uriașe, fără 1, 2 sau 4",
  "squishy start": "primii pași", "pattern pile": "grămada cu model", "floaty town": "orașul plutitor", "heavy rain": "ploaie grea",
  "big league": "liga mare", "the gauntlet": "proba de foc",
  "floor puzzles": "puzzle-uri pe podea", "weird cups": "cupe ciudate", "shape shifters": "forme trăsnite", "wild weather": "vreme nebună", "rock bottom": "printre pietre",
  "learn the ropes": "învață jocul", "clear the blobs already in the cup": "scapă de blob-urile deja în cupă", "pegs, shelves and walls in the cup": "țăruși, rafturi și ziduri în cupă",
  "square, long and triangle blobs": "blob-uri pătrate, lungi și triunghiuri", "floaty, heavy, windy and icy": "plutitor, greu, cu vânt și gheață",
  "stones that crack when you merge next to them": "pietre care crapă când unești lângă ele",
  "clear": "curăță", "stones": "pietre", "blobs to clear": "blob-uri de curățat", "stone to break": "piatră de spart", "stones to break": "pietre de spart",
  "clear all starting blobs": "scapă de toate blob-urile de la început", "break every stone": "sparge toate pietrele",
  "merge every glowing blob": "unește fiecare blob care strălucește", "merge next to stones to crack them": "unește lângă pietre ca să le crapi",
  "square blobs": "blob-uri pătrate", "long blobs": "blob-uri lungi", "triangle blobs": "blob-uri triunghi", "every number its own shape": "fiecare număr are forma lui",
  "gusts of wind": "rafale de vânt", "slippery ice": "gheață alunecoasă",
  "pyramid": "piramidă", "twins": "gemeni", "fortress": "fortăreață", "sandwich": "sandviș", "zigzag": "zigzag",
  "big peg": "țăruș mare", "shelves": "rafturi", "wall in the middle": "zid la mijloc", "funnel": "pâlnie", "pins": "ace", "hump": "cocoașă",
  "tilted bar": "bară înclinată", "pockets": "buzunare", "zigzag shelves": "rafturi în zigzag",
  "the cup starts with a few blobs": "cupa începe cu câteva blob-uri", "the cup starts with a pattern": "cupa începe cu un model",
  "low gravity, things float around": "gravitație mică, totul plutește", "heavy gravity, everything slams down": "gravitație mare, totul cade greu",
  "no 1s, the row gives bigger blobs": "fără 1, rândul dă blob-uri mai mari", "everything mixed, tight limits": "de toate, limite strânse",
  "the end?": "final?", "more levels coming soon": "vin niveluri noi curând",
  "goal": "obiectiv", "make": "fă un", "points": "puncte", "merges": "uniri", "throws left": "aruncări rămase", "last merges…": "ultimele uniri…", "time left": "timp rămas",
  "throws": "aruncări", "time": "timp", "best": "record", "with blobs": "cu blob-uri", "today's daily cup": "cupa zilei de azi",
  "biggest blob": "cel mai mare blob", "games": "jocuri", "top row merges": "uniri în rândul de sus", "time played": "timp jucat",
  "daily cup = one life": "cupa zilei = o singură viață", "game was lagging": "jocul avea lag", "performance mode on (settings)": "mod performanță pornit (setări)",
  "not enough coins": "nu ai destule monede", "come back tomorrow": "revino mâine", "quests ready": "misiuni gata",
  "daily": "zilnice", "weekly": "săptămânale", "monthly": "lunare",
  "stairs": "scări", "mirror": "oglindă", "mountain": "munte", "valley": "vale", "checker": "tablă de șah", "walls": "ziduri", "big boss": "boss mare",
  "every other": "din două în două", "castle": "castel", "towers": "turnuri", "guards": "gărzi", "big blobs": "blob-uri mari", "tiny blobs": "blob-uri mici",
  "floaty": "plutitor", "heavy": "greu", "3 minute rush": "goana de 3 minute", "the row only gives 1s and 2s": "rândul dă doar 1 și 2",
  "low gravity, everything floats": "gravitație mică, totul plutește", "everything falls faster": "totul cade mai repede", "best score in 3 minutes": "cel mai mare scor în 3 minute",

  // story mode chapters 7+
  "tick tock": "tic tac", "deep freeze": "îngheț total", "moving parts": "mecanisme", "lights out": "pe întuneric", "warp zone": "zona portalurilor",
  "conveyor": "banda rulantă", "frozen fuses": "fitiluri înghețate", "night shift": "tura de noapte", "golden storm": "furtună de aur", "landslide": "alunecare de teren",
  "warp speed": "portaluri pe fugă", "haunted cup": "cupa bântuită", "the factory": "fabrica", "treasure vault": "seiful cu comori", "blizzard": "viscol",
  "demolition": "demolare", "party mix": "haos la petrecere", "blackout": "pană de curent", "rush hour": "ora de vârf", "nightmare": "coșmar",
  "the abyss": "abisul", "wobblo summit": "vârful lui wobblo",
  "bombs! merge next to them before the fuse runs out": "bombe! unește lângă ele până nu se termină fitilul", "frozen blobs: merge next to them to thaw them": "blob-uri înghețate: unește lângă ele ca să le dezgheți",
  "golden blobs show up in the row. merge them!": "apar blob-uri de aur în rând. unește-le!", "bars and pegs that spin and slide": "bare și țăruși care se rotesc și alunecă",
  "the cup is dark. light comes from your throws": "cupa e întunecată. lumina vine de la aruncările tale", "throw through a portal, come out the other one": "aruncă printr-un portal, ieși prin celălalt",
  "the floor moves and drags your blobs along": "podeaua se mișcă și îți trage blob-urile după ea", "bombs and ice, at the same time": "bombe și gheață, în același timp",
  "moving bars in the dark": "bare mișcătoare pe întuneric", "gold in wind, ice and wild gravity": "aur în vânt, gheață și gravitație nebună",
  "stones, shapes and floors all at once": "pietre, forme și modele, toate deodată", "portals, against the clock": "portaluri, contra cronometru",
  "dark, frozen, and full of portals": "întuneric, gheață și plin de portaluri", "conveyor floors and moving machines": "benzi rulante și mașinării în mișcare",
  "gold hidden behind stones and walls": "aur ascuns după pietre și ziduri", "ice blobs, icy floor and strong wind": "blob-uri înghețate, podea alunecoasă și vânt puternic",
  "bombs next to stones. stay calm": "bombe lângă pietre. stai calm", "shapes, moving bars and gold": "forme, bare mișcătoare și aur",
  "pitch black, with bombs": "beznă totală, cu bombe", "everything, and the clock is ticking": "de toate, și ceasul ticăie",
  "two twists every level": "două surprize la fiecare nivel", "three twists every level": "trei surprize la fiecare nivel",
  "dark, deep and full of everything": "întunecat, adânc și plin de toate", "the final climb. good luck": "ultima urcare. baftă",
  "bombs": "bombe", "frozen": "înghețate", "gold": "aur", "bomb to defuse": "bombă de dezamorsat", "bombs to defuse": "bombe de dezamorsat",
  "frozen to thaw": "înghețate de dezghețat", "golden merges": "uniri de aur", "kaboom!": "bum!",
  "defuse every bomb": "dezamorsează toate bombele", "thaw every frozen blob": "dezgheață toate blob-urile înghețate",
  "merge next to bombs before they blow": "unește lângă bombe până nu explodează", "merge next to ice to thaw it": "unește lângă gheață ca s-o topești",
  "merge golden blobs": "unește blob-urile de aur", "golden blobs": "blob-uri de aur", "bombs in the row": "bombe în rând",
  "conveyor floor": "bandă rulantă", "conveyor that flips": "bandă care schimbă direcția", "pitch black": "beznă totală",
  "spinner": "morișcă", "twin spinners": "moriști gemene", "sliding peg": "țăruș care alunecă", "elevator": "lift", "wipers": "ștergătoare",
  "windmill": "moară de vânt", "sweeper": "mătură",
  "side portals": "portaluri laterale", "drop portal": "portal de cădere", "cross portals": "portaluri în cruce", "corner portal": "portal din colț", "middle portal": "portal la mijloc",
  "teeth": "dinți", "narrow cup": "cupă îngustă", "plinko": "plinko", "bridge": "pod", "steps": "trepte", "crown": "coroană", "lineup": "șir", "jumble": "amestec", "pile": "grămadă", "heap": "morman",
  "the summit": "vârful",
  // shop item names + continues
  "classic": "clasic", "mint": "mentă", "pastel": "pastel", "ocean": "ocean", "mono": "mono", "sunset": "apus", "arcade": "arcade",
  "berry": "fructe de pădure", "autumn": "toamnă", "neon": "neon", "candy": "bomboane", "aurora": "auroră", "black hole": "gaură neagră",
  "prism": "prismă", "gold rush": "goana după aur", "frostbite": "ger", "marble": "marmură", "cute face": "față drăguță", "ink": "cerneală",
  "pearl": "perlă", "jelly": "jeleu", "spotty": "cu buline", "bubble": "bulă", "frosted": "brumat", "royal": "regal", "lava": "lavă",
  "ghost": "fantomă", "galaxy": "galaxie", "glass": "sticlă", "crystal": "cristal", "midnight": "miezul nopții", "forest": "pădure",
  "bubblegum": "gumă de mestecat", "deep space": "spațiu adânc", "event horizon": "orizontul evenimentelor", "gold cup": "cupa de aur",
  "ice": "gheață", "bubbles": "bule", "confetti": "confetti", "fireworks": "artificii", "hearts": "inimioare", "lightning": "fulger",
  "pop": "pocnet", "rings": "inele", "shooting stars": "stele căzătoare", "sparkle": "sclipici", "splash": "stropi",
  "glass shatter": "sticlă spartă", "glass shockwave": "undă de șoc",
  "pop small blobs": "sparge blob-urile mici", "shake + shrink": "scutură + micșorează", "pop top half": "sparge jumătatea de sus",
  "daily quests": "misiuni zilnice", "weekly quests": "misiuni săptămânale", "monthly quests": "misiuni lunare",
  "claim!": "colectează!", "claimed": "colectat", "not yet": "încă nu", "menu": "meniu", "new biggest blob": "cel mai mare blob nou",
  "game over": "ai pierdut", "game over!": "ai pierdut!", "tap to continue": "atinge ca să continui", "level": "nivel", "chapter": "capitol",
  "best · with blobs": "record · cu blob-uri", "best · start empty": "record · începe gol", "auto": "auto",
  // tutorial
  "skip tutorial": "sari peste tutorial", "now let go to throw!": "acum dă drumul ca să arunci!",
  "same numbers merge into a bigger blob!": "numerele la fel se unesc într-un blob mai mare!",
  "watch the side sensors: if the pile pushes BOTH of them in, it's game over": "fii atent la senzorii din lateral: dacă grămada îi apasă pe AMÂNDOI, ai pierdut",
  "got it": "am înțeles", "let's go!": "hai!", "you got it! have fun": "te-ai prins! distracție plăcută",
  "hit the goal before your throws run out. throws left over = more stars": "atinge obiectivul înainte să rămâi fără aruncări. aruncări rămase = mai multe stele",
  "tutorial skipped": "tutorial sărit", "replay it from how to play": "îl poți relua din cum se joacă", "play the tutorial": "joacă tutorialul",
  "welcome to wobblo! tap levels to start": "bun venit în wobblo! apasă pe niveluri ca să începi",
  "spin the daily wheel every day in a row for a bigger streak bonus. day 7 = golden wheel": "învârte roata zilnică în fiecare zi la rând pentru un bonus de serie mai mare. ziua 7 = roata de aur",
  "coins come from points (1 coin per 100), quests + the daily spin. no real money anywhere": "monedele vin din puncte (1 monedă la 100), misiuni și roata zilnică. fără bani reali nicăieri",
  // daily spin
  "daily spin": "roata zilnică", "golden spin!": "roata de aur!", "golden spin ready!": "roata de aur te așteaptă!", "ready!": "te așteaptă!",
  "you already spun today. come back tomorrow!": "ai învârtit deja azi. revino mâine!",
  "streak lost, back to day 1. spin every day to keep it going!": "ai pierdut seria, ești iar la ziua 1. învârte în fiecare zi ca s-o păstrezi!",
  "day 7: golden wheel, bigger prizes!": "ziua 7: roata de aur, premii mai mari!",
  "spin every day in a row: bigger streak bonus, day 7 = golden wheel": "învârte în fiecare zi la rând: bonus de serie mai mare, ziua 7 = roata de aur",
  "spin!": "învârte!", "good luck!": "baftă!", "collect!": "ia premiul!", "use it": "folosește-l", "jackpot!": "jackpot!",
  "use it after game over or when you're out of throws": "o folosești după ce pierzi sau când rămâi fără aruncări", "skin": "skin", "cup theme": "temă cupă", "merge effect": "efect de unire",
  "to spare": "rămase", "left": "rămase", "throw": "aruncare", "score": "scor", "free": "gratis", "owned": "ai deja", "equipped": "echipat", "tap again": "mai apasă", "use": "folosește", "the end": "final",
  // boosters + combos (js/boosters.js, js/combo.js)
  "tap a blob to pop it": "atinge un blob ca să-l spargi", "tap a blob to grow it one size": "atinge un blob ca să crească o mărime",
  "tap a blob: it merges with anything it touches": "atinge un blob: se unește cu orice atinge", "new: boosters! free ones below": "nou: boostere! ai câteva gratis jos", "chapter gift: free boosters!": "cadou de capitol: boostere gratis!",
  "pop": "sparge", "grow": "crește", "jiggle": "zgâlțâie", "rainbow": "curcubeu", "new row": "rând nou", "mega combo!": "mega combo!",
};
// phrases with numbers in them
const PAT = [
  [/^tap again to buy 1 (.+)$/, (m, a) => "mai apasă ca să cumperi 1 " + tr1(a)],
  [/^level (\d+)$/, "nivelul $1"], [/^floor: (.+)$/, (m, a) => "podea: " + tr1(a)], [/^cup: (.+)$/, (m, a) => "cupă: " + tr1(a)],
  [/^starts with (pyramid|twins|fortress|sandwich|zigzag|stairs|mirror|mountain|valley|checker|walls|castle|towers|guards|bridge|steps|crown|lineup|jumble|pile|heap)$/, (m, a) => "începe cu " + tr1(a)],
  [/^(\d+) stones?$/, (m, a) => a + (a === "1" ? " piatră" : " pietre")], [/^(\d+) bombs?$/, (m, a) => a + (a === "1" ? " bombă" : " bombe")],
  [/^\+(\d+) row bombs, 1 every (\d+) throws$/, "+$1 bombe în rând, 1 la $2 aruncări"], [/^1 in ~(\d+) new blobs is gold$/, "1 din ~$1 blob-uri noi e de aur"],
  [/^head start: ([\d +]+)$/, "avans: $1"],
  [/^(\d+) frozen$/, "$1 înghețate"], [/^merge (\d+) golden blobs$/, "unește $1 blob-uri de aur"], [/^beat all (\d+) levels$/, "termină toate cele $1 niveluri"], [/^make (\d+)$/, "fă $1"], [/^level (\d+) done!$/, "nivelul $1 gata!"], [/^boss$/, "boss"],
  [/^make an? ([\d,]+)$/, "fă un $1"], [/^make ([\d,]+) blobs of ([\d,]+)$/, "fă $1 blob-uri de $2"], [/^make (\d+)$/, "fă $1"],
  [/^get ([\d,]+) points$/, "fă $1 puncte"], [/^do (\d+) merges$/, "fă $1 uniri"],
  [/^in (\d+) throws$/, "în $1 aruncări"], [/^in (\d+:\d\d)$/, "în $1"],
  [/^1 throw left$/, "1 aruncare rămasă"], [/^(\d+) throws left$/, "$1 aruncări rămase"], [/^(\d+:\d\d) left$/, "mai ai $1"],
  [/^1 throw to spare$/, "1 aruncare în plus"], [/^(\d+) throws to spare$/, "$1 aruncări în plus"], [/^(\d+:\d\d) to spare$/, "$1 în plus"],
  [/^used extra throws$/, "ai folosit aruncări extra"], [/^used extra time$/, "ai folosit timp extra"],
  [/^chapter (\d+)$/, "capitolul $1"], [/^chapter (\d+) of (\d+)$/, "capitolul $1 din $2"],
  [/^beat level (\d+) first$/, "termină întâi nivelul $1"], [/^beat level (\d+)$/, "termină nivelul $1"],
  [/^resume level (\d+)$/, "continuă nivelul $1"], [/^play level (\d+)$/, "joacă nivelul $1"], [/^you passed ([\d,]+)$/, "ai trecut de $1"], [/^all (\d+) done$/, "toate $1 gata"], [/^best ([\d,]+)$/, "record $1"],
  [/^daily cup #(\d+)$/, "cupa zilei #$1"], [/^starts with (.+)$/, (m, a) => "începe cu " + tr1(a)],
  [/^today: (.+)$/, "azi: $1"], [/^new cup in (.+)$/, "cupă nouă în $1"], [/^new in (.+)$/, "noi în $1"],
  [/^([\d,]+) needed$/, "trebuie $1"], [/^\+(\d+) throws$/, "+$1 aruncări"], [/^\+(\d+) seconds$/, "+$1 secunde"],
  [/^best with blobs ([\d,]+)$/, "record cu blob-uri $1"], [/^best empty ([\d,]+)$/, "record gol $1"], [/^fastest ([\d,]+)$/, "cel mai rapid $1"],
  [/^keep going\?\s+\((\d+) left\)$/, "continui? (mai ai $1)"], [/^quest done!\s+(.+)$/, (m, a) => "misiune gata! " + tr1(a)],
  [/^day (\d+) streak!\s+\+(\d+) coins$/, "ziua $1 la rând! +$2 monede"], [/^got (.+)!$/, (m, a) => "ai luat " + tr1(a) + "!"],
  [/^make an? ([\d,]+) to unlock this$/, "fă un $1 ca să deblochezi asta"], [/^finish all (\w+) quests$/, (m, a) => "termină toate misiunile " + tr1(a)],
  [/^merge (\d+) times in the top row$/, "fă $1 uniri în rândul de sus"], [/^merge (\d+) times$/, "fă $1 uniri"],
  [/^play (\d+) games$/, "joacă $1 jocuri"], [/^get (.+) points in one game$/, "fă $1 puncte într-un joc"],
  [/^play for (\d+) hours$/, "joacă $1 ore"], [/^play for (\d+) min$/, "joacă $1 min"], [/^play on (\d+) different days$/, "joacă în $1 zile diferite"],
  [/^make an? ([\d,]+) in under (.+)$/, "fă un $1 în mai puțin de $2"], [/^make an? ([\d,]+), start empty$/, "fă un $1, începând gol"],
  [/^make (\d+) blobs of ([\d,]+) or bigger$/, "fă $1 blob-uri de $2 sau mai mari"],
  [/^nice! that made an? ([\d,]+)!$/, "super! ai făcut un $1!"], [/^next spin in (.+)$/, "următoarea rotire în $1"],
  [/^day (\d+) streak$/, "ziua $1 la rând"], [/^day (\d+) streak bonus$/, "bonus pentru ziua $1 la rând"], [/^free continue ×(\d+)$/, "continuare gratis ×$1"],
  [/^the cup starts with (.+)$/, "cupa începe cu $1"], [/^\+([\d,]+) coins?$/, "+$1 monede"], [/^(\d+) coins?$/, "$1 monede"],
  [/^sounds from freesound, (.+)\. all edited \(trimmed, faded, pitched\)\. other sounds CC0, list in sfx\/CREDITS\.txt$/, (m, a) => "sunete de pe freesound, " +
    a.replace(/" by /g, "\" de ").replace(/\(merge\)/g, "(unire)").replace(/\(stars\)/g, "(stele)").replace(/\(game over\)/g, "(final de joc)").replace(/\(win\)/g, "(victorie)").replace(/\(quests?\)/g, "(misiuni)").replace(/\(coins?\)/g, "(monede)") +
    ". toate editate (tăiate, cu fade, pitch schimbat). restul sunetelor sunt CC0, lista e în sfx/CREDITS.txt"], [/^(\d+)\/(\d+) left$/, "$1/$2 rămase"], [/^(.+) on top$/, "$1 deasupra"],
];
function tr1(t) {
  const k = t.trim();
  if (!k) return t;
  if (RO[k] != null) return t.replace(k, RO[k]);
  for (const [re, to] of PAT) if (re.test(k)) return t.replace(k, k.replace(re, to));
  return t;
}
// whole text: split on the " · " separators and translate each piece
export function tr(t) {
  if (LANG === "en" || !t || !/[a-z]/i.test(t)) return t;
  const whole = tr1(t);
  if (whole !== t) return whole;
  if (!t.includes("·")) return t;
  return t.split(/(\s*·\s*)/).map((p, i) => i % 2 ? p : tr1(p)).join("");
}

// ---- live swap of the page text
const orig = new WeakMap(); // text node -> { en, ro }
function fix(node) {
  const rec = orig.get(node);
  const now = node.data;
  if (rec && now === rec.ro) return;
  const en = now;
  const ro = tr(en);
  orig.set(node, { en, ro });
  if (ro !== en) node.data = ro;
}
function walk(root) {
  if (root.nodeType === 3) { if (!skip(root)) fix(root); return; }
  if (root.nodeType !== 1 || root.closest?.(".notranslate, script, style")) return;
  const it = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let n;
  while ((n = it.nextNode())) if (!skip(n)) fix(n);
}
const skip = (n) => !n.parentElement || n.parentElement.closest(".notranslate, script, style");
let obs = null;
function start() {
  if (obs) return;
  obs = new MutationObserver((list) => {
    for (const m of list) {
      if (m.type === "characterData") { if (!skip(m.target)) fix(m.target); }
      else m.addedNodes.forEach(walk);
    }
  });
  obs.observe(document.body, { subtree: true, childList: true, characterData: true });
}
function restore() {
  const it = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let n;
  while ((n = it.nextNode())) { const r = orig.get(n); if (r && n.data === r.ro) { n.data = r.en; orig.set(n, { en: r.en, ro: r.en }); } }
}
export function setLang(l) {
  LANG = l === "ro" ? "ro" : "en";
  try { localStorage.setItem(KEY, LANG); } catch (e) { /* no storage */ }
  // tell the browser what language the page is in now, so Safari / Chrome only offer to translate when it makes sense
  document.documentElement.lang = LANG;
  if (LANG === "ro") { start(); walk(document.body); } else { restore(); }
}
document.documentElement.lang = LANG;
if (LANG === "ro") { if (document.body) { start(); walk(document.body); } else document.addEventListener("DOMContentLoaded", () => { start(); walk(document.body); }); }
// other files can add their own romanian lines (chest.js, playtest.js ...): exact phrases + [regex, to] patterns
export function addRO(words, pats) { Object.assign(RO, words || {}); if (pats) PAT.push(...pats); }
