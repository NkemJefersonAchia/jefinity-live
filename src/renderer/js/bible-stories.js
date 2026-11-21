/* Bible story recognition. Runs offline on the live words, no model calls.
 * A story is suggested when its well-known name is spoken ("the prodigal son"),
 * or when enough of its own details are heard close together. Suggestions are
 * never sent to the screen automatically: the operator approves them.
 *
 * Row: [title, book, chapter, verse, range, name pattern, details, details needed]
 * Every detail counts once. Keep details specific to the story.
 */
(function (root) {
  'use strict';
  const ROWS = [
    ['The Creation','Genesis',1,1,'1:1–31','creation story|story of creation|six days of creation',['let there be light','without form','firmament','created the heavens?','rested (?:on )?the seventh'],3],
    ['Adam and Eve and the Fall','Genesis',3,1,'3:1–24','adam and eve|forbidden fruit|garden of eden',['serpent|snake','the woman|eve\\b','(?:eat|ate|eaten).{0,30}(?:tree|fruit)','fig leaves','naked','adam'],3],
    ['Cain and Abel','Genesis',4,1,'4:1–16','cain and abel',['\\bcain\\b','\\babel\\b','my brother.?s keeper','offering','blood.{0,20}ground'],3],
    ["Noah's Ark",'Genesis',6,13,'6:13–8:22','noah.?s ark|noah and the (?:ark|flood)',['\\bnoah\\b','\\bark\\b','\\bflood','two by two|two of every','forty days and forty nights','rainbow','\\bdove\\b|\\braven\\b'],3],
    ['The Tower of Babel','Genesis',11,1,'11:1–9','tower of babel',['tower','one language','confus\\w+.{0,20}language','scattered','bricks?\\b'],3],
    ['The Call of Abram','Genesis',12,1,'12:1–9','call of abra(?:ha)?m',['\\babra(?:ha)?m\\b','(?:leave|left|get out of).{0,25}(?:country|father.?s house)','great nation','canaan','haran'],3],
    ['Sodom and Gomorrah','Genesis',19,1,'19:1–29','sodom and gomorrah',['\\bsodom\\b','pillar of salt','lot.?s wife|\\blot\\b','brimstone|fire from heaven','looked back'],3],
    ['Abraham Offers Isaac','Genesis',22,1,'22:1–19','sacrifice of isaac|abraham.{0,25}(?:sacrific|offer)\\w*.{0,15}isaac',['abraham','isaac','moriah','\\bram\\b.{0,30}(?:thicket|caught)','the (?:fire and the )?wood','god will provide|jehovah jireh','\\bknife\\b'],3],
    ["Jacob's Ladder",'Genesis',28,10,'28:10–22','jacob.?s ladder',['jacob','ladder','bethel','angels.{0,30}(?:ascending|descending|going up)','stone.{0,20}pillow'],3],
    ['Jacob Wrestles with God','Genesis',32,24,'32:22–32','jacob wrestl\\w+',['jacob','wrestl\\w+','(?:will not|won.?t) let (?:you|thee) go','\\bhip\\b|thigh','peniel','name.{0,30}israel'],3],
    ["Joseph's Coat and Dreams",'Genesis',37,3,'37:1–36','coat of many colou?rs|joseph the dreamer',['joseph','\\bcoat\\b','brothers?','\\bpit\\b','dream','sold.{0,30}(?:slave|ishmaelites|egypt)','twenty pieces'],4],
    ["Joseph and Potiphar's Wife",'Genesis',39,7,'39:1–23','potiphar.?s wife',['joseph','potiphar','garment|cloak','fled|ran (?:away|out)','lie with me','prison'],3],
    ["Joseph Interprets Pharaoh's Dreams",'Genesis',41,1,'41:1–57','seven years of (?:plenty|famine)',['joseph','pharaoh','dream','seven (?:fat|lean|thin)? ?(?:cows|kine|years|ears)','famine'],3],
    ['Baby Moses in the Basket','Exodus',2,1,'2:1–10','(?:baby )?moses in the (?:basket|bulrushes)',['moses','basket|bulrushes','river|nile','pharaoh.?s daughter','\\bbaby\\b|\\bchild\\b'],4],
    ['The Burning Bush','Exodus',3,1,'3:1–15','burning bush',['moses','\\bbush\\b','not (?:consumed|burnt?)','(?:take|put) off (?:your|thy) (?:shoes|sandals)','holy ground','i am that i am|i am who i am'],3],
    ['The Plagues and the Passover','Exodus',12,1,'12:1–30','(?:the )?ten plagues|first passover',['pharaoh','plague','blood.{0,30}(?:door|lintel)','firstborn','pass ?over','let my people go'],3],
    ['Crossing the Red Sea','Exodus',14,21,'14:1–31','(?:crossing|parting|parted|crossed|dividing|divided) (?:of )?the red sea',['moses','red sea','pharaoh','dry (?:ground|land)','chariots','\\brod\\b|\\bstaff\\b|stretched out'],3],
    ['Manna from Heaven','Exodus',16,4,'16:1–36','manna from heaven',['\\bmanna\\b','wilderness|desert','\\bquails?\\b','bread from heaven','gather\\w*.{0,25}(?:every )?(?:morning|day)'],3],
    ['The Ten Commandments','Exodus',20,1,'20:1–17','ten commandments',['sinai','(?:thou shalt|you shall) not','tablets?|tables of stone','moses','honou?r (?:thy|your) father'],3],
    ['The Golden Calf','Exodus',32,1,'32:1–35','golden calf',['\\bcalf\\b','aaron','\\bgold\\b|earrings','moses','mount(?:ain)?\\b'],4],
    ['The Twelve Spies','Numbers',13,1,'13:1–33','twelve spies',['\\bspies\\b|\\bspy\\b','caleb','joshua','grasshoppers','giants','grapes','milk and honey'],3],
    ['The Bronze Serpent','Numbers',21,4,'21:4–9','(?:bronze|brazen) serpent',['serpents?|snakes?','moses','\\bpole\\b','(?:looked|look).{0,20}(?:live|lived)','bitten'],3],
    ["Balaam's Donkey",'Numbers',22,21,'22:21–35','balaam.?s (?:donkey|ass)',['balaam','donkey|\\bass\\b','angel','balak','\\bsword\\b'],3],
    ['Rahab and the Spies','Joshua',2,1,'2:1–24','rahab',['harlot|prostitute','\\bspies\\b','scarlet (?:cord|thread)','jericho','\\broof\\b'],3],
    ['The Walls of Jericho','Joshua',6,1,'6:1–27','walls? of jericho',['jericho','\\bwalls?\\b','trumpets?','seven (?:times|days|priests)','\\bshout','joshua','march'],3],
    ["Gideon's Three Hundred",'Judges',7,1,'7:1–25','gideon.?s (?:army|three hundred|300)',['gideon','three hundred|\\b300\\b','midian\\w*','pitchers?|jars','trumpets?','lap\\w*'],3],
    ['Samson and Delilah','Judges',16,4,'16:4–31','samson and delilah',['samson','delilah','(?:cut|shav)\\w*.{0,25}(?:hair|head|locks)','philistines','\\bstrength\\b','razor'],3],
    ['Ruth and Naomi','Ruth',1,16,'1:1–22','ruth and (?:naomi|boaz)',['\\bruth\\b','naomi','boaz','(?:where|whither) (?:you|thou) go','(?:your|thy) people (?:shall|will) be my people','moab'],3],
    ["Hannah's Prayer",'1 Samuel',1,10,'1:1–28','hannah.?s prayer',['hannah','samuel','barren|no children|womb','\\beli\\b','drunk\\w*','peninnah'],3],
    ['God Calls Samuel','1 Samuel',3,1,'3:1–21','(?:call of|god calls|god called) samuel',['samuel','\\beli\\b','speak,? lord|speak,? for (?:your|thy) servant','here (?:am i|i am)','called.{0,20}(?:again|third time)'],3],
    ['David Anointed King','1 Samuel',16,1,'16:1–13','david (?:was |is )?anointed',['samuel','jesse','(?:man|god|he|lord) look\\w*.{0,40}(?:heart|outward)','anoint','\\bdavid\\b','horn.{0,10}oil','eliab'],3],
    ['David and Goliath','1 Samuel',17,1,'17:1–58','david and goliath|goliath',['\\bdavid\\b','\\bgiant\\b','philistines?','(?:five|smooth) (?:smooth )?stones?','\\bsling','uncircumcised','saul.?s armou?r','forehead'],3],
    ['David and Bathsheba','2 Samuel',11,1,'11:1–27','bathsheba',['\\bdavid\\b','uriah','(?:roof|bathing|washing)','front ?line|forefront.{0,20}battle'],3],
    ['Mephibosheth at the King\'s Table','2 Samuel',9,1,'9:1–13','mephibosheth',['\\bdavid\\b','jonathan','lame|crippled','(?:king.?s|my) table','lo ?debar'],3],
    ["Solomon Asks for Wisdom",'1 Kings',3,5,'3:5–15','solomon.{0,25}(?:asks?|asked) (?:god )?for wisdom',['solomon','wisdom|understanding heart','(?:ask|asked).{0,25}(?:what|give)','gibeon','riches'],3],
    ["Solomon and the Two Mothers",'1 Kings',3,16,'3:16–28','(?:cut|divide|split) the (?:baby|child|living child)',['solomon','two (?:women|mothers|harlots)','\\bsword\\b','\\bbaby\\b|\\bchild\\b','real mother|in half|in two'],3],
    ['Elijah Fed by Ravens and the Widow','1 Kings',17,1,'17:1–24','widow of zarephath|elijah.{0,20}ravens',['elijah','ravens?','\\bwidow\\b','flour|meal|\\bbarrel\\b','\\boil\\b','no rain|drought|brook'],3],
    ['Elijah on Mount Carmel','1 Kings',18,20,'18:20–40','mount carmel|prophets of baal',['elijah','\\bbaal\\b','fire (?:fell|came|of the lord|from heaven)','\\bbull\\w*','\\baltar\\b','two opinions','ahab'],3],
    ['The Still Small Voice','1 Kings',19,9,'19:1–18','still small voice',['elijah','jezebel','juniper|broom tree','earthquake','\\bcave\\b','whisper'],3],
    ["Elijah Taken to Heaven",'2 Kings',2,1,'2:1–14','chariots? of fire',['elijah','elisha','double portion','whirlwind','mantle|cloak'],3],
    ["The Widow's Oil",'2 Kings',4,1,'4:1–7','widow.?s oil',['elisha','\\bwidow\\b','(?:jar|pot) of oil','empty (?:vessels|jars)','creditors?|\\bdebt'],3],
    ['The Shunammite Woman','2 Kings',4,8,'4:8–37','shunammite',['elisha','it (?:is|shall be) well','gehazi','\\bson\\b.{0,20}(?:died|dead)','staff'],3],
    ['Naaman Healed of Leprosy','2 Kings',5,1,'5:1–27','naaman',['lep(?:er|rosy|rous)','elisha','seven times','jordan','gehazi','syria'],3],
    ['Nehemiah Rebuilds the Wall','Nehemiah',2,17,'2:1–6:16','nehemiah.{0,30}(?:wall|rebuil)',['nehemiah','(?:re)?buil\\w+.{0,20}wall','jerusalem','sanballat','tobiah','cupbearer'],3],
    ['Esther Before the King','Esther',4,14,'4:1–5:8','for such a time as this|queen esther',['esther','mordecai','haman','if i perish','golden sc(?:ep|e)?t(?:er|re)','\\bjews\\b'],3],
    ["Job's Suffering",'Job',1,1,'1:1–2:13','(?:suffering|patience|trials?) of job',['\\bjob\\b','satan','\\buz\\b','the lord gave.{0,30}(?:taken|took)','\\bboils?\\b|\\bsores\\b','curse god'],3],
    ["Isaiah's Vision of the Lord",'Isaiah',6,1,'6:1–13','king uzziah died',['isaiah','high and lifted up','seraphim','holy,? holy,? holy','(?:live )?coal','here am i,? send me','unclean lips'],3],
    ['The Valley of Dry Bones','Ezekiel',37,1,'37:1–14','(?:valley of )?dry bones',['ezekiel','\\bbones\\b','\\bvalley\\b','can these bones live','prophesy','sinews'],3],
    ['The Fiery Furnace','Daniel',3,1,'3:1–30','fiery furnace|shadrach|meshach|abednego',['nebuchadnezzar','furnace','three (?:hebrew|men|boys)','fourth man','golden image','bow down'],3],
    ['The Writing on the Wall','Daniel',5,1,'5:1–31','(?:hand)?writing on the wall|belshazzar',['daniel','mene','\\bfeast\\b','fingers?','\\bwall\\b'],3],
    ["Daniel in the Lions' Den",'Daniel',6,1,'6:1–28','lions?.? den|den of lions',['daniel','\\blions?\\b','darius','three times a day','(?:shut|closed).{0,15}mouths?','pray'],3],
    ['Jonah and the Great Fish','Jonah',1,1,'1:1–2:10','jonah and the (?:whale|(?:great |big )?fish)|belly of the (?:whale|fish)',['jonah','\\bwhale\\b|(?:great|big|huge|giant) fish','nineveh','three days(?: and three nights)?','swallow\\w*','(?:ran|run|running|fled) (?:away )?(?:from|on)','tarshish','\\bstorm\\b|tempest','overboard|cast.{0,15}sea'],3],
    ['The Birth of Jesus','Luke',2,1,'2:1–20','birth of (?:jesus|christ)|nativity|no room (?:for them )?in the inn',['bethlehem','manger','swaddling','shepherds','\\bmary\\b','joseph','caesar augustus'],3],
    ['The Wise Men','Matthew',2,1,'2:1–12','three wise men|wise men from the east|\\bmagi\\b',['wise men','\\bstar\\b','herod','frankincense','myrrh','\\bgold\\b','from the east'],3],
    ['The Angel Visits Mary','Luke',1,26,'1:26–38','annunciation',['gabriel','\\bmary\\b','\\bvirgin\\b','highly favou?red','overshadow','be it unto me'],3],
    ['The Baptism of Jesus','Matthew',3,13,'3:13–17','baptism of jesus|jesus (?:was|is|being) baptized',['john the baptist','jordan','\\bdove\\b','beloved son','baptiz'],3],
    ['The Temptation of Jesus','Matthew',4,1,'4:1–11','temptation of (?:jesus|christ)|jesus (?:was |is )?tempted',['wilderness','devil|satan','forty days','stones?.{0,20}bread','pinnacle','man shall not live by bread'],3],
    ['Water into Wine at Cana','John',2,1,'2:1–11','water (?:in)?to wine|wedding (?:at|in) cana',['\\bcana\\b','wedding|marriage','\\bwine\\b','(?:six )?(?:waterpots|water jars|stone jars)','whatever he (?:says|tells)','his mother'],3],
    ['Jesus and Nicodemus','John',3,1,'3:1–21','nicodemus',['by night|at night','born again','pharisee','second time.{0,20}womb','born of (?:water|the spirit)'],3],
    ['The Woman at the Well','John',4,1,'4:1–42','(?:samaritan )?woman at the well',['samaria|samaritan','\\bwell\\b','(?:give me|asked).{0,15}(?:to )?drink','living water','five husbands','woman'],3],
    ['The Miraculous Catch of Fish','Luke',5,1,'5:1–11','miraculous catch|launch out into the deep',['simon|peter','\\bnets?\\b','\\bfish','all night','fishers of men','\\bboats?\\b'],4],
    ['The Paralysed Man Through the Roof','Mark',2,1,'2:1–12','(?:lowered|let) (?:him )?(?:down )?through the roof',['\\broof\\b','paraly\\w+|palsy','four (?:friends|men)','sins (?:are|be) forgiven','take up (?:your|thy) (?:bed|mat)','capernaum'],3],
    ['The Pool of Bethesda','John',5,1,'5:1–15','pool of bethesda|bethesda',['thirty[- ]eight years|38 years','\\bpool\\b','stir\\w*|troubl\\w+ the water','(?:want|wilt|wish).{0,15}(?:be )?(?:healed|made whole|get well)','\\bangel\\b'],3],
    ["The Centurion's Servant",'Matthew',8,5,'8:5–13','centurion.?s servant',['centurion','servant','speak the word only|say the word','not worthy','such (?:great )?faith|so great faith'],3],
    ['Jesus Calms the Storm','Mark',4,35,'4:35–41','calm\\w* the storm|peace,? be still',['\\bstorm\\b','\\bboat\\b|\\bship\\b','(?:asleep|sleeping).{0,30}(?:pillow|cushion|boat|stern)','wind and the (?:waves|sea)|winds?.{0,10}obey','(?:we )?perish|drown'],3],
    ['The Man with Legion','Mark',5,1,'5:1–20','(?:my name is |called )legion',['\\blegion\\b','\\btombs?\\b','\\b(?:pigs|swine|herd)\\b','\\bchains\\b','demons?|unclean spirit','gadarenes|gerasenes'],3],
    ['The Woman with the Issue of Blood','Mark',5,25,'5:25–34','(?:woman )?with (?:the|an) issue of blood',['twelve years','touch\\w*.{0,30}(?:garment|clothes|hem|robe)','hem of his garment','who touched me','\\bblood\\b|bleeding','physicians|doctors'],3],
    ["Jairus' Daughter",'Mark',5,22,'5:22–43','jairus',['\\bdaughter\\b','not dead but (?:sleeping|asleep|sleepeth)','talitha','twelve years old','synagogue'],3],
    ['Feeding the Five Thousand','John',6,1,'6:1–14','feed\\w* (?:of )?(?:the )?(?:five thousand|5,?000)|(?:five|5) loaves',['(?:two|2) (?:small )?fish(?:es)?','five thousand|5,?000','(?:little|young)? ?(?:boy|lad)','twelve baskets','\\bloaves\\b','philip|andrew'],3],
    ['Peter Walks on Water','Matthew',14,22,'14:22–33','walk\\w*.{0,10} on (?:the )?water',['\\bpeter\\b','\\bboat\\b|\\bship\\b','(?:begin|began|beginning).{0,10}(?:to )?sink','lord,? save me','(?:little faith)','\\bghost\\b|spirit'],3],
    ['The Transfiguration','Matthew',17,1,'17:1–9','transfigur\\w+',['moses and elijah|elijah and moses','high mountain','face.{0,15}sh(?:one|ine)','three (?:tabernacles|tents|shelters)','peter,? james,? and john'],3],
    ['The Good Samaritan','Luke',10,25,'10:25–37','good samaritan',['samaritan','jericho','(?:robbers|thieves)','priest','levite','\\binn\\b|innkeeper','who is my neighbou?r','oil and wine'],3],
    ['Mary and Martha','Luke',10,38,'10:38–42','mary and martha',['martha','\\bmary\\b','(?:at|sat).{0,15}feet','(?:the )?(?:good|better) (?:part|portion)','serving|cumbered|distracted'],3],
    ['The Rich Fool','Luke',12,13,'12:13–21','(?:parable of )?the rich fool',['\\bbarns?\\b','(?:bigger|greater|larger)','eat,? drink','this night|this very night','\\bsoul\\b'],3],
    ['The Lost Sheep','Luke',15,1,'15:1–7','lost sheep|leaves? the ninety[- ]nine',['ninety[- ]nine|\\b99\\b','hundred sheep','\\bshepherd\\b','shoulders','(?:one|goes after).{0,15}lost'],3],
    ['The Prodigal Son','Luke',15,11,'15:11–32','prodigal(?: son)?',['(?:younger|older|elder) (?:son|brother|one)','(?:man|father) .{0,12}had two sons|\\btwo sons\\b','\\binheritance\\b|share of|portion of','(?:wasted|squandered|spent) (?:it |his |all |every)','(?:back|return\\w*) .{0,8}(?:to his father|home)','(?:pigs|swine|husks|pods)','fatted calf','far country','(?:riotous|wild) living','came to himself|came to his senses','\\brobe\\b','was lost and is found'],3],
    ['The Rich Man and Lazarus','Luke',16,19,'16:19–31','rich man and lazarus',['lazarus','rich man','abraham.?s bosom','\\bsores\\b','\\bcrumbs\\b','great gulf|great chasm','torment'],3],
    ['The Ten Lepers','Luke',17,11,'17:11–19','ten lepers',['\\blepers?\\b','where are the nine','(?:one|came|turned).{0,15}back.{0,30}(?:thank|glorif|prais)','\\bten\\b','samaritan','cleansed'],3],
    ['The Persistent Widow','Luke',18,1,'18:1–8','(?:persistent|importunate) widow|unjust judge',['\\bwidow\\b','\\bjudge\\b','(?:feared?|fear) not god|did not fear god','avenge|justice','pray.{0,20}(?:not (?:to )?(?:faint|give up)|always)'],3],
    ['The Rich Young Ruler','Mark',10,17,'10:17–31','rich young ruler',['eye of (?:a|the) needle','\\bcamel\\b','sell (?:all|everything|whatever)','inherit eternal life','sorrowful|sad'],3],
    ['Blind Bartimaeus','Mark',10,46,'10:46–52','bartim(?:ae|e)us',['\\bblind\\b','son of david','jericho','have mercy on me','receive my sight|want to see','\\bbegg'],3],
    ['Zacchaeus','Luke',19,1,'19:1–10','zacch(?:ae|e)us',['sycam\\w+','\\btree\\b','tax collector|publican','(?:short|little of stature|small man)','come down','half of my goods|four ?(?:fold|times)'],3],
    ['The Sower','Matthew',13,1,'13:1–23','parable of the sower|sower',['\\bseeds?\\b','good (?:ground|soil)','\\bthorns\\b','(?:stony|rocky)','way ?side|the path','hundredfold'],3],
    ['The Parable of the Talents','Matthew',25,14,'25:14–30','parable of the talents',['\\btalents\\b','five talents|one talent','well done','good and faithful','(?:buried|hid|dug).{0,25}(?:ground|earth)'],3],
    ['The Ten Virgins','Matthew',25,1,'25:1–13','ten virgins|(?:wise|foolish) virgins',['virgins?','\\blamps?\\b','\\boil\\b','bridegroom','midnight','\\bfoolish\\b'],3],
    ['The House on the Rock','Matthew',7,24,'7:24–27','(?:house|built|build\\w*) (?:up)?on (?:the|a) rock',['\\bsand\\b','\\brock\\b','(?:rains?|floods?).{0,20}(?:came|descended|fell)','wise (?:man|builder)','foolish (?:man|builder)'],3],
    ['The Woman Caught in Adultery','John',8,1,'8:1–11','(?:caught|taken) in (?:the act of )?adultery',['adultery','first stone','without sin','wrote.{0,20}(?:ground|sand|dirt)','go.{0,10}and sin no more','neither do i condemn'],3],
    ['The Man Born Blind','John',9,1,'9:1–41','(?:man )?born blind',['\\bblind\\b','\\b(?:mud|clay)\\b|spat|spit','siloam','who sinned','now i see'],3],
    ['The Raising of Lazarus','John',11,1,'11:1–44','rais\\w+ (?:of )?lazarus|lazarus,? come (?:forth|out)',['lazarus','bethany','four days','jesus wept','martha','roll\\w* away the stone|take away the stone','(?:resurrection and the life)','grave ?clothes|\\btomb\\b'],3],
    ['The Triumphal Entry','Matthew',21,1,'21:1–11','triumphal entry|palm sunday',['hosanna','\\b(?:donkey|colt|ass)\\b','(?:palm )?branches','jerusalem','(?:in|cometh in) the name of the lord'],3],
    ['Jesus Cleanses the Temple','Matthew',21,12,'21:12–17','(?:cleans\\w+|clear\\w+) (?:of )?the temple',['money ?changers','overturn\\w*|overthrew|turned over','den of (?:thieves|robbers)','house of prayer','\\bdoves\\b'],3],
    ['The Last Supper','Matthew',26,17,'26:17–30','last supper',['this is my body','this is my blood|new (?:covenant|testament)','upper room','broke (?:it|bread)|brake it','\\bbetray','\\bcup\\b'],3],
    ["Jesus Washes the Disciples' Feet",'John',13,1,'13:1–17','wash\\w* (?:the|his) disciples.? feet',['\\btowel\\b','\\bbasin\\b','wash\\w*.{0,20}feet','\\bpeter\\b','example'],3],
    ['Gethsemane','Matthew',26,36,'26:36–46','gethsemane',['(?:let this cup|this cup) pass','not (?:as i will|my will)','watch.{0,20}(?:one hour|and pray)','(?:spirit|flesh).{0,20}(?:willing|weak)','sweat.{0,20}blood','sleeping|asleep'],3],
    ["Peter Denies Jesus",'Luke',22,54,'22:54–62','peter(?:.?s)? (?:denied|denies|denial)',['\\bpeter\\b','(?:rooster|cock).{0,15}crow','three times|thrice','(?:do not|don.?t) know (?:him|the man)','wept bitterly','denied|deny'],3],
    ['The Crucifixion','Luke',23,33,'23:26–49','crucifixion',['crucif\\w+','golgotha|calvary','crown of thorns','\\bthieves\\b|malefactors|two criminals','it is finished','father,? forgive them','(?:veil|curtain).{0,20}(?:torn|rent)'],3],
    ['The Resurrection','Matthew',28,1,'28:1–10','resurrection (?:morning|story|of (?:jesus|christ))|empty tomb|stone was rolled away',['mary magdalene','\\btomb\\b|sepulchre','third day','(?:he is )?(?:not here|risen)','\\bstone\\b','\\bangel\\b'],3],
    ['The Road to Emmaus','Luke',24,13,'24:13–35','(?:road to )?emmaus',['two (?:of them|disciples)','hearts? burn','eyes were opened','cleopas','break\\w* (?:of )?bread|broke bread'],3],
    ['Doubting Thomas','John',20,24,'20:24–29','doubting thomas',['\\bthomas\\b','(?:nail|print).{0,20}(?:hands|nails)','\\bside\\b','my lord and my god','(?:not|have not) seen.{0,20}believe'],3],
    ['The Day of Pentecost','Acts',2,1,'2:1–41','day of pentecost',['one accord','upper room','rushing (?:mighty )?wind','tongues','cloven|of fire','peter (?:stood|preached)','three thousand'],3],
    ['The Lame Man at the Beautiful Gate','Acts',3,1,'3:1–10','(?:gate (?:called )?beautiful|beautiful gate)',['silver and gold','\\blame\\b|crippled','peter and john','such as i have|what i have','rise up and walk|walking and leaping'],3],
    ['Ananias and Sapphira','Acts',5,1,'5:1–11','ananias and sapphira',['ananias','sapphira','lied? to the holy (?:spirit|ghost)','(?:sold|price of).{0,20}(?:land|property|field)','fell down|dropped dead'],3],
    ['The Stoning of Stephen','Acts',7,54,'7:54–60','ston\\w+ (?:of )?stephen',['stephen','\\bston(?:ed|ing|es)\\b','heavens? open','right hand of god','lay not this sin|do not hold this sin','\\bsaul\\b'],3],
    ['Philip and the Ethiopian','Acts',8,26,'8:26–40','ethiopian eunuch',['\\bphilip\\b','eunuch|ethiopian','\\bchariot\\b','(?:here is|see,? here).{0,10}water','understand\\w*.{0,20}read'],3],
    ["Saul on the Road to Damascus",'Acts',9,1,'9:1–19','(?:road to damascus|damascus road)|conversion of (?:saul|paul)',['\\bsaul\\b','damascus','(?:great |bright )?light','why.{0,20}persecut\\w+','\\bblind','ananias','scales'],3],
    ['Peter Freed from Prison','Acts',12,1,'12:1–19','peter.{0,30}(?:freed|released|escape\\w*) from prison',['\\bpeter\\b','\\bprison\\b','\\bangel\\b','\\bchains\\b','herod','rhoda','church (?:was )?pray'],4],
    ['Paul and Silas in Prison','Acts',16,16,'16:16–40','paul and silas',['\\bsilas\\b','midnight','\\bprison\\b|\\bjail','earthquake','what must i do to be saved','(?:sang|singing).{0,20}(?:hymns|praises|songs)?','\\bchains\\b|\\bbands\\b'],3],
    ["Paul's Shipwreck",'Acts',27,13,'27:1–44','paul.?s shipwreck',['\\bpaul\\b','shipwreck\\w*|ship.{0,20}(?:broke|aground)','\\bstorm\\b|euroclydon','\\bmalta\\b|melita','no loss of','\\bviper\\b|\\bsnake\\b'],3],
    ['The Armour of God','Ephesians',6,10,'6:10–18','(?:whole |full )?armou?r of god',['breastplate','shield of faith','helmet of salvation','sword of the spirit','belt of truth|loins','fiery darts'],2],
    ['The Hall of Faith','Hebrews',11,1,'11:1–40','(?:hall|heroes) of faith',['by faith (?:abel|enoch|noah|abraham|moses|sarah)','substance of things hoped','cloud of witnesses','without faith it is impossible'],2],
    ['The New Heaven and New Earth','Revelation',21,1,'21:1–27','new heaven and (?:a )?new earth|new jerusalem',['wipe away.{0,15}tears','no more (?:death|pain|sorrow|crying)','streets? (?:of|was|were) (?:pure )?gold','pearly gates|gates? .{0,12}pearl'],2],
  ];
  const wrap = source => new RegExp(`(?:^|[^a-z0-9])(?:${source})`, 'gi');
  const STORIES = ROWS.map(([title,book,chapter,verse,range,name,details,need]) => ({
    id:`${book}-${chapter}-${verse}`, title, book, chapter, verse, range:`${book} ${range}`,
    name:wrap(name), details:details.map(wrap), need,
  }));
  function match(input) {
    const text = String(input || '').replace(/[\u2018\u2019]/g, "'"), hits = [];
    for (const story of STORIES) {
      story.name.lastIndex = 0;
      const named = story.name.exec(text);
      let start = Infinity, end = 0, count = 0;
      for (const detail of story.details) {
        let last = null;
        for (const m of text.matchAll(detail)) last = m;
        if (last) { count++; start = Math.min(start,last.index); end = Math.max(end,last.index+last[0].length); }
      }
      if (!named && count < story.need) continue;
      if (named) { start = Math.min(start,named.index); end = Math.max(end,named.index+named[0].length); }
      hits.push({ id:story.id, title:story.title, book:story.book, chapter:story.chapter, verse:story.verse, range:story.range,
        confidence:Math.min(.95,(named?.88:.8)+.02*count), score:count+(named?3:0), named:!!named, start, end });
    }
    // Similar stories share details; only offer the best two.
    return hits.sort((a,b) => b.score-a.score || b.end-a.end).slice(0,2).filter((h,i,all) => !i || h.named || h.score===all[0].score);
  }
  const api = { match, STORIES };
  root.BibleStories = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
