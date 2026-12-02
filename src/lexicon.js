import { lemma } from './text.js';

// What words mean in a scene. Each line: kind | group | words | options
//
// Words are base forms (see text.js lemma); hyphenated compounds and two- or three-word
// phrases are allowed. Options:
//   vote=setting:weight,...   the kind of place the word suggests
//   parent=kind               a broader kind (an oak is a tree)
//   needs=dinosaurs|magic     only real if the reader said the book has them
//   talk=1                    a character that walks and talks if animals talk in this book
//   habitat=ground|water|air|tree|indoor|floor|wall|held|sky
//   size=lo-hi                height in metres
//   many=n                    how many to show for a plural with no number
//   guard=article             only counts after a/an/the/this/that/some or an adjective
//   era=modern                belongs to the 1890s onwards (motor-cars, electric lamps)
//   indoor=1                  only found indoors

const TABLE = `
# places, with no object of their own
jungle      | setting | jungle,rainforest,rain-forest,tropical forest,tropic | vote=jungle:3
forest      | setting | forest,woodland,wild wood,thicket,copse | vote=forest:2.2
woods       | setting | !wood | vote=forest:2.2
clearing    | setting | glade,clearing,open space,open spot,open glade | vote=clearing:3
meadow      | setting | meadow,pasture,sward | vote=meadow:2 also=grass
lawn        | setting | lawn | vote=garden:1.2,meadow:0.6 also=grass
campfire    | setting | campfire,camp-fire,bonfire,camp fire | vote=camp:1.6 also=fire
field       | setting | field,farmland,cornfield,corn-field,ploughland | vote=field:2
plain       | setting | plain,prairie,savanna,steppe,open plain,open country | vote=plain:2.4
riverbank   | setting | bank,river-bank,river bank,riverbank,towpath,tow-path | vote=riverbank:1.6
swamp       | setting | swamp,marsh,bog,morass,fen,mire,quagmire,marshland | vote=swamp:2.4
desert      | setting | desert,wasteland | vote=desert:2.6
cave        | setting | cave,cavern,grotto | vote=cave:2.4
hills       | setting | slope,hillside,valley,vale,ridge,upland | vote=hills:1.4
dell        | setting | dell,hollow,dingle | vote=forest:0.6,hills:0.6,clearing:0.4
beach       | setting | beach,shore,seashore,sea-shore,strand,coast | vote=beach:2
garden      | setting | garden,orchard,flower-bed | vote=garden:2.2
street      | setting | street,pavement,alley,terrace | vote=street:2.2
avenue      | setting | avenue | vote=street:1,road:0.4
village     | setting | village,town,hamlet,city | vote=village:2
camp        | setting | camp,encampment,zareba,bivouac | vote=camp:2.6
room        | setting | room,chamber,bedroom,!study,parlour,parlor,library,office,drawing-room,sitting-room,dining-room,snuggery,nursery,attic,bed-room | vote=room:2.6
kitchen     | setting | kitchen,scullery | vote=room:2.6,burrow:0.5
hall        | setting | hall,corridor,gallery,lobby,staircase | vote=hall:1.6,room:0.6
passage     | setting | passage,passage-way | vote=hall:0.8
burrow      | setting | burrow,underground,den | vote=burrow:2.6
tunnel      | setting | tunnel | vote=burrow:1.2,cave:0.4

# trees and plants
tree        | plant | tree,sapling,foliage,branch,bough | vote=forest:0.6,jungle:0.2 size=7-15 many=8 habitat=ground
oak         | plant | oak,oak-tree | parent=tree vote=forest:0.8 size=9-15 many=5
elm         | plant | elm,beech,chestnut,sycamore,maple,lime-tree,ash-tree,cotton-wood,cottonwood,cotton wood | parent=tree vote=forest:0.8 size=10-18 many=5
birch       | plant | birch,silver birch,poplar,aspen,alder,alder-tree | parent=tree vote=forest:0.6 size=8-14 many=5
willow      | plant | willow,willow-tree,osier | parent=tree vote=riverbank:0.8 size=6-11 many=4
pine        | plant | pine,fir,spruce,larch,conifer,yew,cedar | parent=tree vote=forest:0.8 size=9-18 many=8
palm        | plant | palm,palm-tree,coco palm,assai palm,phoenix palm,coconut | parent=tree vote=jungle:1.4 size=7-14 many=6
tree-fern   | plant | tree-fern,tree fern | parent=tree vote=jungle:1.2 size=3-6 many=8
bamboo      | plant | bamboo,cane-brake,bamboo brake | vote=jungle:1 size=4-8 many=20
fern        | plant | fern,bracken | vote=forest:0.4,jungle:0.4 size=0.5-1.2 many=14
bush        | plant | bush,shrub,brushwood,brush-wood,undergrowth,scrub,bramble,briar,thorn-bush,shrubbery | vote=forest:0.3 size=1-2.4 many=10
hedge       | plant | hedge,hedgerow | vote=field:0.7,meadow:0.4,road:0.3 size=1.4-2 many=3
reeds       | plant | reed,!rushes,bulrush,bullrush,sedge,cattail | vote=swamp:0.8,riverbank:0.4 size=1-2.2 many=24
grass       | plant | grass,turf,green sward | vote=meadow:0.6 size=0.2-0.6 many=1
flowers     | plant | flower,blossom,bloom,daisy,lily,primrose,cowslip,bluebell,poppy,buttercup,pimpernel,heather,lilac,tulip,orchid,lotus,wild flower,wildflower,rose-tree,rose-bush,rose-leaf,!roses,forget-me-not,foxglove | vote=meadow:0.4,garden:0.6 size=0.2-0.8 many=20
vine        | plant | ivy,vine,creeper,liana,clematis,tendril | vote=jungle:0.4 size=1-4 many=6
moss        | plant | moss,lichen | size=0.05-0.1 many=1
mushroom    | plant | mushroom,toadstool,fungus | size=0.1-0.4 many=6
log         | plant | log,fallen tree,tree-trunk,stump,trunk of a fallen tree | size=0.6-1 many=2

# land and water
rock        | feature | rock,boulder,stone,crag,pebble,rocky | size=0.6-2.6 many=6
cliff       | feature | cliff,precipice,rock face,escarpment,bluff,wall of rock,crags | vote=cliff:2.2 size=30-80 many=1
hill        | feature | hill,hillock,knoll,mound | vote=hills:1.2 size=10-30 many=2
mountain    | feature | mountain,peak,summit,mountain-side | vote=mountain:2.4 size=200-600 many=2
pool        | feature | pool,pond,puddle | vote=swamp:0.5 size=0.1-0.2 many=3 habitat=water
lake        | feature | lake,lagoon,loch,tarn | vote=lake:2.6 size=0-0 many=1 habitat=water
stream      | feature | stream,brook,rivulet,creek,rill,runnel,streamlet,watercourse | vote=riverbank:0.8,forest:0.2 size=0-0 many=1 habitat=water
river       | feature | river,thames,amazon | vote=riverbank:1.6,river:0.8 size=0-0 many=1 habitat=water
waterfall   | feature | waterfall,cataract,cascade,weir | vote=river:0.4 size=4-20 many=1
sea         | feature | sea,ocean,surf,breakers,tide | vote=sea:2.6 size=0-0 many=1 habitat=water
sand        | feature | sand,dune,sand-hill | vote=desert:1.4,beach:0.6 size=0-0 many=1
snow        | feature | snow,snow-bank,snowdrift,snow-drift,snowfall,snowflake | size=0-0 many=1
island      | feature | island,islet,isle | vote=river:0.4,lake:0.4,sea:0.4 size=2-6 many=1
path        | feature | path,footpath,foot-path,pathway | vote=forest:0.2,road:0.4 size=0-0 many=1
road        | feature | road,high-road,highroad,lane,highway | vote=road:2.4 size=0-0 many=1
bridge      | structure | bridge,foot-bridge | vote=river:0.4,riverbank:0.4 size=2-4 many=1
fence       | structure | fence,railing,palisade,paling,stockade | size=1-1.5 many=1
wall        | structure | wall | size=2-3 many=1
gate        | structure | gate,gateway,stile,wicket | vote=field:0.3 size=1.2-2 many=1
ditch       | feature | ditch,trench,gully | size=0-0 many=1

# buildings
cottage     | structure | cottage,hut,cabin,hovel,lodge,shack | vote=village:0.4 size=4-6 many=3
house       | structure | house,mansion,villa,farmhouse,farm-house,inn | vote=village:0.6,street:0.4 size=7-11 many=4
castle      | structure | castle,fortress,stronghold | size=16-28 many=1
palace      | structure | palace | size=18-30 many=1
tower       | structure | tower,turret,spire,steeple | size=14-28 many=1
church      | structure | church,chapel,cathedral,abbey | vote=village:0.4 size=12-20 many=1
barn        | structure | barn,stable,shed,coach-house,boat-house,boathouse,outhouse,stable-yard | size=5-8 many=1
tent        | structure | tent,pavilion,awning | vote=camp:1.6 size=2-3 many=3
statue      | structure | statue,monument | size=2-3 many=1
fountain    | structure | fountain | vote=garden:0.6 size=1.5-3 many=1
well        | structure | well | guard=article size=1-1.4 many=1
ruins       | structure | ruin,ruins | size=3-6 many=1

# indoors
table       | object | table,desk,dressing-table,writing-table,tea-table,trestle | vote=room:1 indoor=1 size=0.75-0.8 many=1
chair       | object | chair,arm-chair,armchair,stool,sofa,couch,easy-chair | vote=room:0.8 indoor=1 size=0.9-1.1 many=3
bench       | object | bench,!settle,pew | vote=room:0.4 size=0.5-1.2 many=2
bed         | object | bed,cot,bunk,cradle,bedside | vote=room:1.2 indoor=1 size=0.6-1.2 many=1
shelf       | object | shelf,bookcase,book-shelf,dresser,cupboard,sideboard,wardrobe,cabinet,secretary,bureau | vote=room:0.8 indoor=1 size=1.6-2.2 many=2
fireplace   | object | hearth,fireplace,fire-place,chimney-corner,chimney-piece,mantelpiece,grate | vote=room:1 indoor=1 size=1.2-1.6 many=1
fire        | object | fire,blaze,embers,log fire,flame,firelight,fire-light | size=0.5-1 many=1
lamp        | object | lamp,lantern,candle,candlestick,torch,electric lamp,lamp-post | size=0.4-0.6 many=2
window      | object | window,casement,lattice,window-pane | vote=room:0.5 size=1.2-1.6 many=2
door        | object | door,doorway | vote=room:0.3 size=2-2.2 many=1
rug         | object | carpet,rug,mat | vote=room:0.8 indoor=1 size=0-0 many=1
picture     | object | picture,painting,portrait,print,sketch,engraving | vote=room:0.6 indoor=1 size=0.6-1 many=4 habitat=wall
mirror      | object | mirror,looking-glass | indoor=1 size=0.8-1.6 many=1 habitat=wall
book        | object | book,volume,monograph,tome | size=0.05-0.1 many=3
basin       | object | basin,sink,washstand,wash-stand | indoor=1 size=0.8-1 many=1
plate       | object | plate,dish,platter | size=0.02-0.03 many=6
bowl        | object | bowl,porringer | size=0.06-0.1 many=3
cup         | object | cup,mug,tumbler,goblet,tankard | size=0.1-0.12 many=3
bottle      | object | bottle,flask,decanter,spirit-stand,jug,siphon | size=0.25-0.35 many=2
basket      | object | basket,hamper,luncheon-basket | size=0.3-0.4 many=1
clock       | object | clock,grandfather-clock | indoor=1 size=1.8-2.1 many=1 habitat=floor
curtain     | object | curtain,drapery | indoor=1 size=2-2.4 many=2

# getting about
boat        | vehicle | boat,rowing-boat,row-boat,dinghy,punt,skiff,wager-boat,sloop,raft | vote=river:1.6 habitat=water size=0.6-0.9 many=1
canoe       | vehicle | canoe,dug-out,dugout | vote=river:2 habitat=water size=0.6-0.8 many=2
ship        | vehicle | ship,steamer,liner,vessel,schooner,steam launch | vote=sea:1 habitat=water size=6-14 many=1
cart        | vehicle | cart,wagon,waggon,caravan,barrow,dog-cart,dogcart | vote=road:0.8 size=2-3 many=1
carriage    | vehicle | carriage,coach,cab,hansom,gig | guard=article vote=road:0.8 size=2-3 many=1
car         | vehicle | car,motor-car,motorcar,automobile | era=modern vote=road:1 size=1.4-1.8 many=1

# held, worn, lying about
rifle       | object | rifle,gun,shot-gun,shotgun,elephant-gun,musket,pistol,revolver,carbine | habitat=held size=1-1.2 many=1
sword       | object | sword,sabre,saber,axe,spear,lance,cudgel,mace,morning star,battle-axe | habitat=held size=1-1.2 many=1
rope        | object | rope,cord,cable,lasso | size=0-0 many=1
ladder      | object | ladder | size=3-5 many=1
egg         | object | egg | size=0.2-0.4 many=8
gold        | object | jewel,treasure,gem,coin,handful of gold,handfuls of gold | size=0.1-0.2 many=6
smoke       | object | smoke,smoke-cloud | size=0-0 many=1
bones       | object | bone,skeleton,skull,carcass,carcase | size=0.4-1 many=3

# people
man         | person | man,gentleman,lad,boy,lord,sir | parent=person size=1.75-1.85 many=4
woman       | person | woman,lady,girl,maiden,maid,dame | parent=person size=1.6-1.7 many=4
child       | person | child,infant,toddler,urchin | parent=person size=0.9-1.3 many=3
person      | person | person,stranger,traveller,traveler,hunter,sailor,indian,servant,policeman,soldier,porter,peasant,villager,figure,companion,comrade,shepherd,farmer,inmate,crew | size=1.7-1.8 many=4
knight      | person | knight,horseman,rider,warrior,squire,armour,armor | parent=person size=1.8-1.9 many=1
ape-man     | creature | ape-man,apeman,ape man | parent=person size=1.5-1.7 many=6

# animals
dog         | creature | dog,hound,puppy,terrier,cur | size=0.5-0.8 many=3
cat         | creature | cat,kitten | size=0.25-0.35 many=2
horse       | creature | horse,pony,steed,mare,colt,stallion | size=1.5-1.7 many=2
cow         | creature | cow,cattle,ox,bull,heifer,calf | size=1.3-1.5 many=6
sheep       | creature | sheep,lamb,ewe | size=0.7-0.9 many=10
goat        | creature | goat | size=0.7-0.8 many=4
pig         | creature | pig,hog,boar,swine,sow | size=0.7-0.9 many=3
deer        | creature | deer,stag,fawn,antelope | size=1.1-1.4 many=4
rabbit      | creature | rabbit,hare,bunny,coney | talk=1 size=0.3-0.4 many=4
fox         | creature | fox,vixen | talk=1 size=0.45-0.55 many=1
wolf        | creature | wolf | size=0.75-0.85 many=4
bear        | creature | bear | guard=article size=1-1.4 many=1
mole        | creature | mole | talk=1 size=0.18-0.22 many=1
rat         | creature | rat,water-rat,ratty | talk=1 size=0.2-0.25 many=2
mouse       | creature | mouse,field-mouse,fieldmouse,dormouse | talk=1 size=0.1-0.12 many=6
toad        | creature | toad | talk=1 size=0.15-0.2 many=1
frog        | creature | frog | size=0.08-0.1 many=4
badger      | creature | badger | talk=1 size=0.35-0.45 many=1
otter       | creature | otter | talk=1 size=0.3-0.4 many=1
weasel      | creature | weasel,stoat,ferret,polecat | talk=1 size=0.15-0.2 many=6
hedgehog    | creature | hedgehog | talk=1 size=0.15-0.2 many=2
squirrel    | creature | squirrel | talk=1 size=0.2-0.25 many=2
bird        | creature | bird,songbird,sparrow,robin,wren,willow-wren,thrush,blackbird,lark,finch,starling,magpie,pigeon,dove,parrot,macaw,toucan,cockatoo,crow,raven,jay | habitat=air size=0.12-0.3 many=8
owl         | creature | owl | parent=bird habitat=tree size=0.3-0.4 many=1
duck        | creature | duck,goose,moorhen,coot,mallard,drake,teal | parent=bird habitat=water size=0.35-0.6 many=5
swan        | creature | swan,cygnet | parent=bird habitat=water size=0.9-1.2 many=2
wader       | creature | heron,stork,ibis,flamingo,egret,bittern,crane | parent=bird size=1-1.4 many=5
eagle       | creature | eagle,hawk,vulture,condor,falcon,buzzard | parent=bird habitat=air size=0.8-1 many=1
fish        | creature | fish,trout,salmon,eel,minnow,carp,perch,roach | habitat=water size=0.2-0.5 many=10
snake       | creature | snake,serpent,viper,adder,python,boa,anaconda | size=0.15-0.2 many=2
lizard      | creature | lizard,iguana,newt,gecko | size=0.1-0.2 many=3
crocodile   | creature | crocodile,cayman,caiman,alligator | habitat=water size=0.6-0.8 many=2
turtle      | creature | turtle,tortoise,terrapin | size=0.3-0.5 many=2
monkey      | creature | monkey,ape,marmoset,baboon,chimpanzee,gorilla | habitat=tree size=0.5-0.8 many=6
tapir       | creature | tapir,peccary | size=0.9-1.1 many=1
puma        | creature | puma,jaguar,panther,leopard,tiger,lion,cougar,ocelot | size=0.8-1 many=1
elephant    | creature | elephant | size=2.8-3.4 many=3
kangaroo    | creature | kangaroo,wallaby | size=1.4-1.8 many=3
insect      | creature | insect,bee,wasp,butterfly,moth,dragon-fly,dragonfly,mosquito,gnat,beetle,ant,firefly,fire-fly | habitat=air size=0.02-0.05 many=20
bat         | creature | bat,vampire-bat | guard=article habitat=air size=0.2-0.4 many=6

# dinosaurs and other old reptiles
dinosaur    | dino | dinosaur,megalosaurus,allosaurus,tyrannosaurus,carnivore,flesh-eater,saurian | size=4-7 many=2
iguanodon   | dino | iguanodon | parent=dinosaur size=5-8 many=5
pterodactyl | dino | pterodactyl,dimorphodon,pterosaur,pterodactylus | parent=dinosaur habitat=air size=1.5-2.5 many=12
stegosaurus | dino | stegosaurus,stegosaur | parent=dinosaur size=4-6 many=1
sauropod    | dino | brontosaurus,diplodocus,brachiosaurus,sauropod,apatosaurus | parent=dinosaur size=10-16 many=2
plesiosaur  | dino | plesiosaurus,plesiosaur,ichthyosaurus,ichthyosaur | parent=dinosaur habitat=water size=3-5 many=2

# beings of fairy tale
fairy       | magic | fairy,sprite,pixie,faerie,flower-fairy,rose-fairy,little people,little folk | needs=magic habitat=air size=0.15-0.3 many=12
elf         | magic | elf,elfin | needs=magic size=1.2-1.6 many=4
goblin      | magic | goblin,imp,gnome,kobold,hobgoblin,goblin-fairy,brownie | needs=magic size=0.7-1 many=6
ogre        | magic | ogre,troll | needs=magic size=3.5-5 many=1
dragon      | magic | dragon,wyvern | needs=magic size=5-8 many=1
unicorn     | magic | unicorn | needs=magic size=1.6-1.8 many=1
ghost       | magic | ghost,phantom,spectre,specter,wraith,apparition | needs=magic size=1.7-1.9 many=1

# in the sky
moon        | sky | moon,moonlight,moonshine,moonbeam,moonlit,full moon,half-moon,crescent | size=0-0 many=1
stars       | sky | star,starlight,starry,stars | size=0-0 many=1
sun         | sky | sun,sunlight,sunshine,sunbeam | size=0-0 many=1
`;

// Words that stand for "some animal" without saying which. What they turn into depends on the
// answers to the opening questions (see profile.js).
export const GENERIC_BEASTS = new Set(['monster', 'beast', 'brute', 'creature', 'reptile', 'animal', 'thing', 'form', 'shape']);

export const SIZE_WORDS = {
  huge: 1.4, enormous: 1.5, gigantic: 1.6, giant: 1.5, great: 1.25, immense: 1.5, vast: 1.4, monstrous: 1.5,
  colossal: 1.6, mighty: 1.3, large: 1.2, big: 1.2, tall: 1.2, high: 1.15, massive: 1.4, towering: 1.5,
  little: 0.7, small: 0.75, tiny: 0.45, wee: 0.5, minute: 0.4, dwarf: 0.6, low: 0.85, short: 0.85, young: 0.6,
  baby: 0.45,
};

export const COLOUR_WORDS = {
  red: '#b23a2e', scarlet: '#c8261e', crimson: '#9e1b2a', green: '#3f7a3a', blue: '#2f5d9e', yellow: '#e0b92c',
  'canary-yellow': '#f3d64a', white: '#ece9e0', black: '#22211f', grey: '#8a8a86', gray: '#8a8a86', brown: '#6b4a2c',
  golden: '#d4a23a', silver: '#c9ccd2', purple: '#6a3d8a', pink: '#e59ab0', orange: '#d9772a', tawny: '#a8743a',
  'slate-colored': '#55606a', 'slate-coloured': '#55606a', dark: '#3a3630', pale: '#d8d2c4', 'dark-green': '#2c4f2a',
  'light-green': '#86b45a', 'dark-blue': '#23345e', yellowish: '#c9b35a', ruddy: '#a5452e', rusty: '#8a4a26',
};

// Words that, inside a hyphenated compound, mean the compound only describes something:
// toad-like, deer-shaped, slate-colored.
export const DESCRIBING_ENDINGS = new Set(['like', 'shaped', 'colored', 'coloured', 'faced', 'headed', 'legged', 'eyed', 'haired', 'skinned', 'winged', 'footed', 'toed', 'tailed', 'eater', 'trap', 'gun', 'beat', 'land', 'country', 'colour', 'color', 'light']);

function parseOptions(text) {
  const opts = {};
  for (const part of text.trim().split(/\s+/).filter(Boolean)) {
    const [k, v] = part.split('=');
    if (k === 'vote') {
      opts.vote = {};
      for (const pair of v.split(',')) {
        const [s, w] = pair.split(':');
        opts.vote[s] = Number(w);
      }
    } else if (k === 'size') {
      const [lo, hi] = v.split('-').map(Number);
      opts.size = [lo, hi];
    } else if (k === 'many') opts.many = Number(v);
    else if (k === 'talk' || k === 'indoor') opts[k] = v === '1';
    else if (k === 'also') opts.also = v;
    else opts[k] = v;
  }
  return opts;
}

export const KINDS = {};
export const PHRASES = new Map(); // "tree fern" / "tree-fern" / "oak" -> kind
export const GUARDED = new Set(); // words that only count after a/the/this or an adjective
let longest = 1;
// Phrases are stored by the base form of each word, as the reader sees them.
const keyOf = w => w.split(' ').map(lemma).join(' ');

for (const line of TABLE.split('\n')) {
  const t = line.trim();
  if (!t || t.startsWith('#')) continue;
  const [kind, group, words, options = ''] = t.split('|').map(s => s.trim());
  const entry = { kind, group, words: words.split(','), ...parseOptions(options) };
  KINDS[kind] = entry;
  entry.words = entry.words.map(w => w.trim().toLowerCase());
  for (let w of entry.words) {
    if (w.startsWith('!') || entry.guard) {
      w = w.replace(/^!/, '');
      GUARDED.add(keyOf(w));
    }
    const key = keyOf(w);
    PHRASES.set(key, kind);
    if (key.includes('-')) PHRASES.set(key.replace(/-/g, ' '), kind);
    longest = Math.max(longest, key.split(/[\s-]+/).length);
  }
}
export const LONGEST_PHRASE = longest;

// kind -> list of its broader kinds, nearest first: iguanodon -> [dinosaur]
export function ancestors(kind) {
  const out = [];
  let k = KINDS[kind]?.parent;
  while (k) {
    out.push(k);
    k = KINDS[k]?.parent;
  }
  return out;
}

// Is `kind` the same as, or a narrower kind of, `general`?
export function isA(kind, general) {
  return kind === general || ancestors(kind).includes(general);
}

export const SETTINGS = ['jungle', 'forest', 'clearing', 'meadow', 'field', 'plain', 'riverbank', 'river', 'lake', 'swamp',
  'desert', 'cliff', 'cave', 'hills', 'mountain', 'sea', 'beach', 'garden', 'road', 'street', 'village', 'camp',
  'room', 'hall', 'burrow'];

export const INDOOR_SETTINGS = new Set(['room', 'hall', 'burrow']);
