/* window.MechWords — the bundled word list for Mech Pilot Academy.

   Simple, kid-friendly words, lowercase a–z only. The game filters this at
   load to the words he can type with the keys he has unlocked, so early on
   (A S D F G H J K L) only a handful survive — dad, sad, ask, flag, glass —
   and the list opens up as each new key comes online. Order doesn't matter
   and duplicates are dropped, so add words anywhere. Keep them short (seven
   letters at most are used) and keep them nice: a word read aloud by Mission
   Control should never be one a parent winces at. */
window.MechWords = (
  /* home rows only */
  "a ad add ads all as ask asks dad dads fad fall falls flag flags flask gal gas glad glass " +
  "had half hall has jag lad lads lag lass salad sad shall flash dash ash lash slash " +
  "hash sash ha aha alas" +

  /* + e i */
  " see seed seek seal sea seas fee feel feet feed heel heels keel deal deals idea ideas " +
  "hide hides side sides slide glide like likes lake lakes fake shake sake " +
  "kid kids lid lids did hid aid said sail sails fail fails hail jail laid hike hikes " +
  "fish dish wish his is if fig figs dig digs big jig gig hill hills fill fills skill " +
  "skills still spill ill gill dill sill silk milk egg eggs leg legs beg peg keg he she " +
  "shed sled fled led fed kegs gel geese heal heals leaf life file files " +
  "fiddle giggle jiggle haggle shield field fields jelly ages age sage edge hedge ledge " +
  "fade faded jade glee flee fleas flea free agree sea seal sell shell shells less else " +
  "lie lies pie pies tie ties high sigh dial deli slid skid skied ski skis " +
  "she'll ideal easel lease ease eased" +

  /* everyday kid words */
  " cat cats dog dogs pig pigs cow cows hen hens fox duck ducks frog frogs fish bird " +
  "birds bug bugs bee bees ant ants owl owls bat bats rat rats cub cubs pup pups kit " +
  "lion tiger bear bears wolf deer goat goats sheep horse mouse mice snake whale shark " +
  "seal crab crabs snail slug worm worms moth fly flies zebra panda koala camel llama " +
  "otter beaver puppy kitten bunny pony parrot robin eagle hawk crow swan goose moose " +
  "red blue green pink gray black white brown gold silver orange purple yellow " +
  "one two three four five six seven eight nine ten zero many more most some none " +
  "sun moon star stars sky skies cloud rain snow wind storm ice fire rock rocks sand " +
  "tree trees leaf grass flower rose seed root bush hill lake river pond sea ocean wave " +
  "waves beach shore island cave cliff mud dirt dust stone stones planet comet orbit " +
  "space rocket robot robots mech mechs laser lasers alien aliens ship ships pilot " +
  "radar shield power boost jet jets thrust claw claws armor gear gears bolt bolts " +
  "wheel wheels engine motor wing wings radio signal beacon base core reactor " +
  "mom dad mum mama papa baby sister brother friend friends family home house room " +
  "bed bath door window roof wall floor yard garden park school class teacher book " +
  "books page pages pen pens pencil paper desk chair table cup cups mug plate bowl " +
  "spoon fork knife pan pot box boxes bag bags hat hats cap caps coat sock socks shoe " +
  "shoes boot boots shirt dress pants scarf glove mitten ring rings bell bells key keys " +
  "lock clock watch phone lamp light fan toy toys ball balls kite kites game games " +
  "doll drum drums horn flute song songs music dance party cake cakes pie candy treat " +
  "apple apples pear pears plum plums grape grapes lemon lime melon peach berry " +
  "banana orange corn bean beans pea peas rice bread toast jam honey milk juice " +
  "water tea soup egg cheese pizza taco salad nut nuts cookie muffin waffle pancake " +
  "car cars bus van truck train trains plane boat boats bike bikes road roads map " +
  "maps hand hands arm arms leg legs foot feet toe toes head ear ears eye eyes nose " +
  "mouth lip lips tooth teeth hair face neck back knee chin cheek thumb finger nail " +
  "run runs ran jump jumps hop hops skip skips walk walks swim swims fly flies dig " +
  "sit sits stand stop go goes went come came see saw look looks find found make " +
  "made take took give gave get got put let read reads write sing sings play plays " +
  "ride rides drive kick kicks hit throw catch toss roll rolls spin spins push pull " +
  "lift drop climb slide hide seek win wins fix fixes build builds draw paint cut " +
  "eat eats ate drink sleep nap wake wash brush help helps hug hugs kiss smile laugh " +
  "cry wave shout call tell talk ask asks think know like love want need try tries " +
  "big small tall short long fast slow hot cold warm cool wet dry new old good bad " +
  "happy sad mad glad kind nice fun funny silly brave calm quiet loud soft hard " +
  "fresh clean messy neat full empty high low deep near far left right up down " +
  "in out on off over under top yes no not and but or so the an to of at by for " +
  "with from into onto this that these those then than there here where when what " +
  "who why how all any each every some can cannot will would could should may " +
  "is am are was were be been has have had do does did it its we us our you your " +
  "they them their he him she her i me my mine his hers ours yours " +
  "day days night week year time today now soon later late early morning noon " +
  "spring summer fall winter rainy sunny windy snowy foggy " +
  "king queen prince castle knight dragon giant wizard magic spell troll fairy " +
  "pirate gold coin coins map treasure chest sword cape crown hero heroes " +
  "zoom beep boop bang boom zap pow wham crash dash flash splash swoosh whirl " +
  "blast blasts launch landing lander rover probe dome tower bridge gate path trail " +
  "camp tent fire log logs stick sticks rope hook net nets fish pole " +
  "dark light glow glows shine shines spark sparks flame flames smoke steam " +
  "jelly jam jet jog jug junk just jolly joke jokes juice judge jump jungle " +
  "quack quick quiz quilt queen quest quiet zip zap zig zag zoo zoom zone fizz buzz " +
  "fuzz jazz razz prize maze haze daze lazy hazy cozy dizzy fuzzy " +
  "box fox mix six wax tax fix ox axe next text taxi " +
  "yak yam yap yell yes yet yo yolk yum yummy yard yarn yawn yoyo " +
  "van vase vest vet vine visit vote voice void valve vivid " +
  "web wag wig win wish wet wolf wood word work world worm wave " +
  "nest nut net nod nap neck need nine nose note now nice name " +
  "map mat man men mix mop mud mug mint milk mess mask mail " +
  "tan tap ten tin tip top tub tug tent test tail tall tame " +
  "rag ram ran rap rat red rib rid rim rip rob rod rot rub rug run rust " +
  "bad bag ban bat bed beg bet bib bid big bin bit bog bop box bud bug bun bus but " +
  "cab can cap cat cob cod cog cot cub cup cut " +
  "pad pal pan pat peg pen pet pig pin pit pod pop pot pug pun pup " +
  "fan fat fed fig fin fit fog fun fur " +
  "gap gas gem get got gum gut " +
  "had ham has hat hem hen hid him hip his hit hog hop hot hug hum hut " +
  "lab lad lap leg let lid lip lit log lot " +
  "sad sag sap sat set sip sit six sob sod sub sum sun " +
  "dab den did dig dim dip dog dot dug " +
  "kid kin kit keg " +
  "ice iced lace face race pace place space grace slice spice rice dice mice nice twice " +
  "cake bake lake make rake take wake snake shake flake brake " +
  "game name same tame came flame frame " +
  "line fine mine nine pine vine shine spine whine " +
  "bike hike like mike pike spike strike " +
  "kite bite site white write " +
  "hole mole pole role stole whole " +
  "bone cone lone tone zone stone phone " +
  "cube tube tune june dune rule mule " +
  "rain gain main pain train brain chain plain stain " +
  "day hay may pay play ray say stay way gray tray spray " +
  "bee fee see tree free three knee " +
  "beak leak peak weak speak sneak " +
  "boat coat goat float throat " +
  "moon soon noon spoon zoom room broom boom " +
  "book cook hook look took nook brook " +
  "cow how now wow plow " +
  "car far jar star scar " +
  "for or more store snore shore " +
  "bird third girl swirl twirl " +
  "fur purr blur " +
  "hand band land sand stand grand " +
  "bump jump lump pump dump stump " +
  "bell fell sell tell well yell shell smell spell " +
  "best nest pest rest test vest west chest " +
  "fish dish wish swish " +
  "chip ship slip trip drip flip whip " +
  "duck luck tuck truck stuck " +
  "sock rock lock dock clock block knock " +
  "frog log fog dog hog jog " +
  "ten hen den pen men then when " +
  "drum hum gum yum plum " +
  "fast last past vast " +
  "bug hug mug rug tug dug jug plug " +
  "pink sink wink think drink blink " +
  "song long strong " +
  "king ring sing wing thing swing bring sting spring string"
).split(/\s+/);
