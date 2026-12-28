/* Jefinity 1.7.2 — reference grammar. No model calls, transcript rewriting,
 * invented verses, or corrections based on a preferred Bible passage.
 * Marked numbers can be dictated digit-by-digit; informal pairs stay pairs.
 */
(function (root) {
  'use strict';
  const UNITS='one|two|three|four|five|six|seven|eight|nine';
  const TEENS='ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen';
  const TENS='twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety';
  const ORDINALS='first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth';
  const SMALL=`(?:(?:${TENS})(?:[ -]+(?:${UNITS}))?|${TEENS}|${UNITS})`;
  const NUMBER=`(?:\\d{1,3}|(?:one[ -]+)?hundred(?:[ -]+(?:and[ -]+)?${SMALL})?|${SMALL}|${ORDINALS})`;
  const VALUE={zero:0,oh:0,one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10,eleven:11,twelve:12,thirteen:13,fourteen:14,fifteen:15,sixteen:16,seventeen:17,eighteen:18,nineteen:19,twenty:20,thirty:30,forty:40,fifty:50,sixty:60,seventy:70,eighty:80,ninety:90,first:1,second:2,third:3,fourth:4,fifth:5,sixth:6,seventh:7,eighth:8,ninth:9,tenth:10};
  const DIGIT=`(?:[0-9]|zero|oh|${UNITS})`;
  const digitsRE=new RegExp(`^(${DIGIT}(?:[ -]+${DIGIT}){1,})(?![a-z0-9])`,'i');
  const numberRE=new RegExp(`^(${NUMBER})(?![a-z0-9])`,'i');
  const escapeRE=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  function wordsToNumber(s){
    const v=String(s||'').toLowerCase().trim();
    if(/^\d{1,3}$/.test(v))return +v;
    if(!(new RegExp(`^(?:${NUMBER})$`,'i')).test(v))return null;
    let n=0;for(const w of v.split(/[ -]+/)){if(w==='and')continue;if(w==='hundred')n=(n||1)*100;else if(w in VALUE)n+=VALUE[w];else return null;}return n||null;
  }
  function readNumber(text,offset=0){
    const start=offset+/^\s*/.exec(text.slice(offset))[0].length,m=numberRE.exec(text.slice(start));
    return m?{value:wordsToNumber(m[1]),start,end:start+m[1].length,raw:m[1]}:null;
  }
  function readMarkedNumber(text,offset=0,dropOh=false){
    const start=offset+/^\s*/.exec(text.slice(offset))[0].length,m=digitsRE.exec(text.slice(start));
    // "chapter 3, oh no..." is an exclamation, not chapter 30.
    if(m&&/oh$/i.test(m[1])&&(dropOh||text.slice(start+m[1].length).trim())){
      m[1]=m[1].replace(/(?:[ -]+oh)+$/i,'');if(!/[ -]/.test(m[1]))return readNumber(text,offset);
    }
    if(m && !/\d-\d/.test(m[1])){const ds=m[1].toLowerCase().split(/[ -]+/).map(w=>/^\d$/.test(w)?w:String(VALUE[w]));
      return {value:ds.length<=3?Number(ds.join('')):null,start,end:start+m[1].length,raw:m[1],digits:true,invalid:ds.length>3};}
    return readNumber(text,offset);
  }
  const measurement=/^\s+(?:people|persons|children|members|years?|months?|days?|hours?|minutes?|seconds?|dollars?|percent|times|cars?|items?)\b/i;
  function listAfter(text,first,offset,marked=false){
    const values=[first];let end=offset,incomplete=false;
    for(let count=0;count<30;count++){
      const m=/^[\s.]*([,]|and\b|to\b|through\b|[-–—])\s*(?:(?:verses?|v)\.?\s+)?/i.exec(text.slice(end));
      if(!m)break;
      const num=(marked?readMarkedNumber:readNumber)(text,end+m[0].length);
      if(!num){if(!text.slice(end+m[0].length).trim() && m[1]!==',')incomplete=true;break;}
      if(num.invalid||num.value<1||measurement.test(text.slice(num.end)))break;
      const from=values.at(-1),to=num.value;
      if(/^(?:to|through|[-–—])$/i.test(m[1])){if(to<from)break;if(to-from>50){incomplete=true;break;}for(let v=from+1;v<=to;v++)values.push(v);}
      else if(!values.includes(to))values.push(to);
      end=num.end;
    }
    return {verses:values,end,incomplete};
  }
  // Spoken changes of mind: "no, maybe chapter 6", "wait, verse 4". These words are
  // common in preaching, so they only count when "chapter"/"verse" follows.
  const CHANGE_LEAD='(?:no|nope|my bad|my mistake|correction|wait|hold on|actually|sorry|pardon me|excuse me|maybe|perhaps|rather|or|i mean|make (?:it|that))';
  const CHANGE_MORE="(?:no|wait|sorry|actually|maybe|perhaps|rather|probably|i mean|i think|i meant|it'?s|it is|that'?s|should be|go to|turn to|open|read|make (?:it|that)|let'?s(?: (?:do|try|use|go to|turn to|read|open|take))?)";
  const changeRE=new RegExp(`^[\\s,.;:!?–—-]*(?:(?:oh|um|uh|ah|er)[\\s,.]+)*${CHANGE_LEAD}\\b(?:[\\s,.;!?–—-]+${CHANGE_MORE}\\b)*[\\s,.;–—-]+()(chapter|chap|ch|verses|verse)\\b\\.?\\s*(?:number\\s+)?`,'i');
  function correctionAt(text,end,hasVerse=true){
    const change=changeRE.exec(text.slice(end));
    // "Genesis chapter 5 ... wait, verse 3" adds a verse; it corrects nothing.
    if(change&&(hasVerse||!/^verse/i.test(change[2])))return change;
    if(change)return null;
    // "verse 18, no, 28": a bare number counts only when nothing else follows it.
    const bare=/^[\s,.;:!?–—-]*(?:(?:oh|um|uh|ah|no|nope|wait|sorry|actually)[\s,.;!?–—-]+)+()()/i.exec(text.slice(end));
    if(bare){const n=readMarkedNumber(text,end+bare[0].length,true);
      const pair=n&&hasVerse?readNumber(text,n.end):null,after=pair?.end??n?.end;   // "8:1, no, 8 28"
      if(n&&n.value&&/^\s*(?:$|[,.;:!?]|verses?\b)/i.test(text.slice(after)))return bare;}
    return /^[\s,.;]*(?:i mean|sorry(?:\s+i mean)?|rather|or(?:\s+or)?)\s*[,;:]?\s*(?:(from\s+)?(chapter|chap|ch|verse|verses)\.?\s*)?/i.exec(text.slice(end));}
  function correctedList(text,verse,end,marked=true){
    let list=listAfter(text,verse,end,marked),corrected=false;
    for(let i=0;i<3;i++){
      const c=correctionAt(text,list.end);if(!c||c[2]?.startsWith('ch'))break;
      const n=readMarkedNumber(text,list.end+c[0].length);if(!n||!n.value||n.invalid)break;
      list=listAfter(text,n.value,n.end,true);corrected=true;
    }
    return {...list,corrected};
  }
  function create(db){
    const aliases=new Map();
    for(const book of db.ALL_BOOKS||[]){aliases.set(book.toLowerCase(),book);const m=/^([123]) (.+)$/.exec(book);if(m){aliases.set(['','first','second','third'][+m[1]]+' '+m[2].toLowerCase(),book);aliases.set(m[1]+['','st','nd','rd'][+m[1]]+' '+m[2].toLowerCase(),book);aliases.set(m[1]+m[2].toLowerCase(),book);}}
    aliases.set('psalm','Psalms');aliases.set('hebrew','Hebrews');aliases.set('song of songs','Song of Solomon');
    for(const [alias,idx]of Object.entries(db.referenceAliases||{})){const b=db.indexToBookName(idx);if(b)aliases.set(alias.toLowerCase(),b);}
    const pattern=[...aliases.keys()].sort((a,b)=>b.length-a.length).map(x=>escapeRE(x).replace(/ /g,'\\s+')).join('|');
    const bookRE=new RegExp(`\\b(${pattern})(?![a-z])`,'gi');
    const notBook=`(?:it'?s |it is |i(?:'m| am) )?not (?:the book of )?(?:${pattern})`;
    const changeWords=new RegExp(`^(?:[\\s,.;:!?–—-]+|(?:${notBook}|oh|um|uh|ah|no|nope|wait|hold on|actually|sorry|i mean|i meant|i said|rather|make it|make that|it'?s|it is|that'?s|should be|in|the book of|but)\\b)*$`,'i');
    const bookChange=between=>changeWords.test(between)&&/\b(?:no|nope|wait|actually|sorry|mean|meant|rather|make|not)\b/i.test(between)&&!/\bnot[\s,]*$/i.test(between);
    // "Thessalonians chapter 3" without first/second: the letter named last, else the first.
    const plainRE=/\b(corinthians|thessalonians|timothy|peter|samuel|kings|chronicles)(?=[\s,]+chapter\b)/gi;
    function withPlainNames(text,found){
      const plain=[...text.matchAll(plainRE)].filter(m=>!found.some(b=>m.index>=b.index&&m.index<b.index+b[0].length));
      const all=[...found,...plain].sort((a,b)=>a.index-b.index);let named={};
      for(const m of all){
        const known=aliases.get(m[1].toLowerCase().replace(/\s+/g,' ')),n=/^([123]) (.+)$/.exec(known||'');
        if(n)named[n[2].toLowerCase()]=known;
        else if(plain.includes(m))m.book=named[m[1].toLowerCase()]||aliases.get('first '+m[1].toLowerCase());
      }
      return all.filter(m=>m.book||aliases.has(m[1].toLowerCase().replace(/\s+/g,' ')));
    }
    function scan(text){
      text=String(text||'');const books=withPlainNames(text,[...text.matchAll(new RegExp(bookRE.source,'gi'))]),out=[];
      for(let i=0;i<books.length;i++){
        const m=books[i];let book=m.book||aliases.get(m[1].toLowerCase().replace(/\s+/g,' '));const limit=books[i+1]?.index??text.length;
        const base=m.index+m[0].length,segment=text.slice(base,limit);
        const reverse=new RegExp(`\\bchapter\\s+(${NUMBER})[\\s.,]*(?:of|in)\\s+(?:the\\s+)?(?:book\\s+of\\s+)?$`,'i').exec(text.slice(0,m.index));
        const prefix=/^[\s.,;:–—-]*(?:(?:um|uh|er)[\s,.]+)*(?:(chapters|chapter|chap|ch)\b\.?\s*(?:number\s+)?(?:[\s,.;–—-]*\b(?:um|uh|er|ah|chapter)\b[\s,.;–—-]*)*)?/i.exec(segment);
        let first=reverse?{value:wordsToNumber(reverse[1]),end:0,raw:reverse[1]}:readNumber(segment,prefix[0].length);
        const start=reverse?reverse.index:m.index;
        // "John 3:16... no, I mean Luke": same chapter and verse, another book.
        const last=out.at(-1);
        if(!first&&!prefix[1]&&(last?.verses.length||last?.chapterOnly)&&bookChange(text.slice(last.end,m.index))){
          out.push({...last,book,start,end:base,corrected:true,source:text.slice(start,base)});continue;}
        if(!first){if(prefix[1])out.push({book,chapter:null,verses:[],start,end:base+prefix[0].length,incomplete:true,pendingReason:'chapter-number'});continue;}
        // Join digit spelling ONLY when chapter/verse grammar disambiguates it.
        const marked=reverse?first:readMarkedNumber(segment,prefix[0].length,true);
        if(marked?.digits && (prefix[1]||/^[\s.,;]*(?:verses?\b|:)/i.test(segment.slice(marked.end))))first=marked;
        let ch=first.value,verse=null,end=first.end,restoreContext=false,corrected=false;
        let incomplete=!!first.invalid,pendingReason=incomplete?'ambiguous-number':null;
        // An explicitly stuttered chapter: "chapter five five verse seven".
        if(first.digits&&/^([a-z0-9]+)\s+\1$/i.test(first.raw)&&/^\s+verse\b/i.test(segment.slice(end))){ch=readNumber(first.raw).value;}
        const plural=prefix[1]==='chapters';
        const marker=/^[\s.,;]*(?:(?:and\s+)?(?:verses?|v)\.?\s*(?:number\s+)?)|^\s*[:.]\s*(?=\d)/i.exec(segment.slice(end));
        if(marker&&marker[0]){
          const vn=readMarkedNumber(segment,end+marker[0].length);
          if(vn){verse=vn.value;end=vn.end;incomplete ||=!!vn.invalid;
            if(vn.digits&&/\b(?:zero|oh|0)$/i.test(vn.raw)&&!segment.slice(vn.end).trim()){incomplete=true;pendingReason='unfinished-digit-sequence';}}
          else{end+=marker[0].length;incomplete=true;pendingReason='verse-number';}
        }else if(!plural&&!reverse){
          const vn=/^\s+/.test(segment.slice(end))?readNumber(segment,end):null;
          if(vn){verse=vn.value;end=vn.end;
            const extra=readNumber(segment,end);if(extra){incomplete=true;pendingReason='ambiguous-number';end=extra.end;}}
        }
        let list=verse?listAfter(segment,verse,end,!!marker):{verses:[],end};end=list.end;incomplete ||=!!list.incomplete;
        for(let n=0;n<3;n++){
          const c=correctionAt(segment,end,!!verse);if(!c)break;
          const one=readMarkedNumber(segment,end+c[0].length);if(!one||one.invalid)break;
          // "2 Corinthians 5:17, no, first": the other letter, same chapter and verse.
          const sibling=!c[2]&&/^(?:first|second|third)$/i.test(one.raw)&&/^[123] /.test(book)&&aliases.get(one.raw.toLowerCase()+book.slice(1).toLowerCase());
          if(sibling){book=sibling;end=one.end;corrected=true;continue;}
          // "no, verse 2 of chapter 12"
          const of=c[2]?.startsWith('verse')&&/^\s*(?:of|in|from)\s+chapter\s+/i.exec(segment.slice(one.end));
          const ofChapter=of&&readMarkedNumber(segment,one.end+of[0].length);
          if(ofChapter?.value&&!ofChapter.invalid){ch=ofChapter.value;verse=one.value;end=ofChapter.end;restoreContext=false;corrected=true;list={verses:[verse],end};continue;}
          const spaced=!c[2]&&verse&&readNumber(segment,one.end);
          const pair=/^\s*(?::|verse\s+)\s*/i.exec(segment.slice(one.end))||(spaced?['']:null);
          const two=pair?readMarkedNumber(segment,one.end+pair[0].length):null;
          if(two){ch=one.value;verse=two.value;end=two.end;restoreContext=false;}
          else if(c[2]?.startsWith('verse')){if(!verse)restoreContext=true;verse=one.value;end=one.end;}
          else if(c[2]?.startsWith('ch')){ch=one.value;verse=null;end=one.end;restoreContext=false;}
          else{if(verse)verse=one.value;else ch=one.value;end=one.end;}
          corrected=true;incomplete=false;pendingReason=null;
          list=verse?listAfter(segment,verse,end,true):{verses:[],end};end=list.end;incomplete ||=!!list.incomplete;
        }
        out.push({book,chapter:restoreContext?null:ch,verses:incomplete?[]:list.verses,start,end:base+end,
          chapterOnly:!verse&&!incomplete,explicitChapter:!!prefix[1]||!!reverse,incomplete,pendingReason,
          restoreContext,corrected,source:text.slice(start,base+end)});
      }
      return out;
    }
    // A book named without a number yet ("open the book of Genesis"). Everyday
    // names (Mark, John, Job...) need a cue so ordinary talk does not set the book.
    const EVERYDAY=/^(?:mark|john|james|job|ruth|acts|numbers|kings|judges|joel|amos|daniel|joshua|samuel|peter|luke|matthew|timothy|titus|esther|micah|hosea|jonah|ezra|jude|proverbs|romans|hebrews?)$/i;
    const CUE=/(?:\b(?:book|gospel|epistle|letter)\s+(?:of|to)\s+(?:the\s+|saint\s+|st\.?\s+)?|\b(?:open|turn|go|going|look|read|reading)(?:\s+(?:up|with me|your bibles?|our bibles?|now|back|me|us))*\s+(?:to|at|in|from|into)?\s*(?:the\s+)?)$/i;
    function books(text){
      text=String(text||'');const out=[];
      for(const m of text.matchAll(new RegExp(bookRE.source,'gi'))){
        const book=aliases.get(m[1].toLowerCase().replace(/\s+/g,' '));
        if(m[1].length<4&&!/^job$/i.test(m[1]))continue;
        if(EVERYDAY.test(m[1])&&!CUE.test(text.slice(0,m.index)))continue;
        out.push({book,start:m.index,end:m.index+m[0].length});
      }
      return out;
    }
    // Speech engines often mishear small words in some accents. These repairs apply
    // only inside a reference, where the misheard word cannot mean anything else.
    const HEARD={ture:'three',tree:'three',tre:'three',free:'three',true:'three',tee:'three',threw:'three',through:'three',
      to:'two',too:'two',tow:'two',for:'four',fore:'four',foe:'four',won:'one',wan:'one',fife:'five',sex:'six',sics:'six',ate:'eight',aid:'eight',tin:'ten',nigh:'nine'};
    const HEARD_WORDS=Object.keys(HEARD).join('|');
    const badChapter=new RegExp(`\\b(${pattern})([\\s,.]+)(?:(?:sh|ch|sch|j)[a-z]{2,8}|captain|capture|captor|tractor|character|chapter's)[\\s,.]+(?=(?:${NUMBER}|${HEARD_WORDS})(?![a-z0-9]))`,'gi');
    const chapterNumber=new RegExp(`\\b(chapter\\s+)(${HEARD_WORDS})(?=[\\s,.]+verses?\\b|[\\s,.]*:)`,'gi');
    const chapterThree=/\b(chapter\s+)(?:ture|tree|tre|free|true)\b/gi;
    const verseThree=/\b(verses?\s+)(?:ture|tree|tre)\b/gi;
    const looseThree=/\b(?:ture|tree|tre)(?=\s+verses?\s+(?:\d|[a-z]+))/gi;
    const badVerse=new RegExp(`\\b(chapter\\s+(?:${NUMBER})[\\s,.]+)(?:vase|vers|fast|worse|verse's|bus|boss)(?=\\s+(?:${NUMBER})(?![a-z0-9]))`,'gi');
    const fillerChapter=new RegExp(`\\b(${pattern})\\s+(?:a|the|uh|um|and|in)\\s+chapter\\b`,'gi');
    const ohNo=new RegExp(`\\b((?:chapter|${pattern})\\s+[1-9])0(?=\\s+(?:no|sorry|wait)\\b)`,'gi');
    const verseEnd=new RegExp(`\\b(chapter\\s+(?:${NUMBER})[\\s,.]+verse\\s+)(${HEARD_WORDS})(?=\\s*(?:$|[.,;!?]))`,'gi');
    // Heard with several voices: "no" comes out as know/new/now/Nahum, "sorry" as
    // story/Zari, "two" as to/do you/a Jude. The words around them must be a reference.
    const TWO='(?:do you|to you|a jude|jude|due|dew|do|to|too)',FOUR='(?:for|fore|four)';
    const CHANGED='(?:no|know|new|now|nahum|sorry|story|zari|sari|wait|oh|actually|i mean)';
    const possessive=new RegExp(`\\b(${pattern})['’]s?(?=\\s+(?:a\\s+)?chapter\\b)`,'gi');
    const NEXT=`(?=[\\s,.]+(?:verses?\\b|${CHANGED}\\b)|[\\s,.]*(?::|$))`;
    const chapterTwo=new RegExp(`\\b(chapter\\s+)${TWO}${NEXT}`,'gi'),chapterFour=new RegExp(`\\b(chapter\\s+)${FOUR}${NEXT}`,'gi');
    const VERSE_NEXT=`(?=[\\s,.]+${CHANGED}\\b|\\s*(?:$|[.,;!?]))`;
    const LEAD=`(?:chapter\\s+(?:${NUMBER})|${CHANGED})[\\s,.]+verse\\s+`;
    const verseTwo=new RegExp(`\\b(${LEAD})${TWO}${VERSE_NEXT}`,'gi'),verseFour=new RegExp(`\\b(${LEAD})${FOUR}${VERSE_NEXT}`,'gi');
    const PLACE=`(?:chapter|verses?)\\s+(?:${NUMBER})`,GOES_ON=`(?=(?:chapter|verses?)\\s+(?:${NUMBER}|to\\b|for\\b)|(?:${pattern})(?![a-z]))`;
    const heardNo=new RegExp(`\\b(${PLACE}|${pattern})([\\s,.]+)(?:(?:know|new|now|nor|nahum)[\\s,.]+)+(?:(?:no|the|a)[\\s,.]+)*${GOES_ON}`,'gi');
    const heardSorry=new RegExp(`\\b(${PLACE})([\\s,.]+(?:(?:oh|no)[\\s,.]+)*)(?:story|stories|zari|sari|sorrow|sorely|surrey)[\\s,.]+${GOES_ON}`,'gi');
    const sorryVerse=new RegExp(`\\b(verses?\\s+(?:${NUMBER})[\\s,.]+(?:sorry|no)[\\s,.]+)(?:for|first|vers|vase)\\s+(?=(?:${NUMBER})\\s*(?:$|[.,;!?]))`,'gi');
    const verseOh=/\b(verses?\s+[1-9])0(?=\s+(?:no|sorry|wait|story|zari|sari)\b)/gi;
    function repair(text){
      return String(text||'')
        .replace(/\b(first|second|1st|2nd|1|2)\s+(?:the\s+)?(?:t?h?ess?[ae]l+[oa]n\w*|saloni(?:a|an|ans|ca)?)\b/gi,'$1 Thessalonians')
        .replace(/\b(?:david|tight|tie|type) us(?=\s+chapter\b)/gi,'Titus')
        .replace(possessive,'$1')
        .replace(verseOh,'$1, oh')
        // Filler sounds come out as "a": "Exodus a chapter 3".
        .replace(fillerChapter,'$1 chapter')
        // "chapter 3, oh no, it's not..." comes out as "chapter 30 no it's not...".
        .replace(ohNo,'$1, oh')
        .replace(badChapter,(w,b,gap)=>/^(?:john|james|joel|job|jude|judges|joshua|jonah|jeremiah)$/i.test(w.slice(b.length).trim())?w:`${b} chapter `)
        .replace(chapterNumber,(w,a,n)=>a+HEARD[n.toLowerCase()])
        .replace(verseEnd,(w,a,n)=>a+HEARD[n.toLowerCase()])
        .replace(chapterThree,'$1three').replace(verseThree,'$1three').replace(looseThree,'three')
        .replace(badVerse,'$1verse')
        .replace(chapterTwo,'$1two').replace(chapterFour,'$1four')
        .replace(verseTwo,'$1two').replace(verseFour,'$1four')
        .replace(heardSorry,'$1$2sorry ').replace(heardNo,'$1$2no ').replace(sorryVerse,'$1verse ');
    }
    return {scan,books,repair};
  }
  // "chapter 6" / "chapter 6 verse 3" with no book: the caller supplies the book.
  function orphanChapters(text){
    const out=[],re=/\b(?:chapter|chap)\b\.?\s*(?:number\s+)?/gi;let m;
    while((m=re.exec(text))){
      const num=readMarkedNumber(text,re.lastIndex);
      if(!num||!num.value||num.invalid)continue;
      if(/^\s+(?:of|in|from)\b/i.test(text.slice(num.end))||measurement.test(text.slice(num.end)))continue;
      let chapter=num.value,end=num.end,verses=[],incomplete=false;
      for(let n=0;n<4;n++){
        const marker=/^[\s.,;–—-]*(?:(?:and|from)\s+)?(?:verses?|v)\b\.?\s*(?:number\s+)?|^\s*:\s*(?=\d)/i.exec(text.slice(end));
        if(marker){
          const vn=readMarkedNumber(text,end+marker[0].length);
          if(!vn){end+=marker[0].length;incomplete=true;break;}
          const list=correctedList(text,vn.value,vn.end);
          verses=vn.invalid?[]:list.verses;end=list.end;incomplete=!!vn.invalid||!!list.incomplete;
        }
        const c=correctionAt(text,end,verses.length>0);
        if(!c||!/^ch/i.test(c[2]||''))break;
        const again=readMarkedNumber(text,end+c[0].length);if(!again||again.invalid)break;
        chapter=again.value;end=again.end;verses=[];incomplete=false;
      }
      out.push({chapter,verses:incomplete?[]:verses,start:m.index,end,incomplete,chapterOnly:!verses.length&&!incomplete,source:text.slice(m.index,end)});
      re.lastIndex=end;
    }return out;
  }
  function orphanVerses(text){
    const out=[],re=/\b(?:verses?|v)\b\.?\s*(?:number\s+)?/gi;let m;
    while((m=re.exec(text))){
      // Avoid matching the v in an ordinary word.
      if(m[0].toLowerCase()==='v' && /[a-z]/i.test(text[re.lastIndex]||''))continue;
      const num=readMarkedNumber(text,re.lastIndex);
      if(!num){out.push({verses:[],start:m.index,end:re.lastIndex,incomplete:true,source:text.slice(m.index,re.lastIndex)});continue;}
      const list=correctedList(text,num.value,num.end);
      out.push({...list,verses:num.invalid?[]:list.verses,start:m.index,incomplete:num.invalid||list.incomplete,source:text.slice(m.index,list.end)});re.lastIndex=list.end;
    }return out;
  }
  function continuation(text,lastVerse){
    const m=/^\s*(and|to|through|[-–—])\s+(?:(?:verses?|v)\.?\s+)?/i.exec(text);if(!m)return null;
    const num=readMarkedNumber(text,m[0].length);if(!num||num.invalid)return null;
    const list=listAfter(text,num.value,num.end,true);
    if(!/^[\s.,!;?]*(?:amen[\s.,!;?]*)?$/i.test(text.slice(list.end)))return null;
    if(/^(?:to|through|[-–—])$/i.test(m[1])){if(num.value<=lastVerse||num.value-lastVerse>50)return null;list.verses=[...Array(num.value-lastVerse)].map((_,i)=>lastVerse+i+1).concat(list.verses.slice(1));}
    return {...list,start:m.index,source:text.slice(m.index,list.end)};
  }
  function normalizeSpokenReferences(text){
    // Leave split-digit references intact for the citation parser. Partial global
    // replacements used to turn "Psalm one one nine" into "Psalm 1 one nine".
    return String(text||'')
      .replace(new RegExp(`\\bchapter\\s+(${NUMBER})(?![a-z0-9])\\s*[,.;]?\\s+verse\\s+(${NUMBER})(?![a-z0-9])`,'gi'),(_,ch,v)=>`${wordsToNumber(ch)}:${wordsToNumber(v)}`)
      .replace(new RegExp(`\\bpsalms?\\s+(${NUMBER})(?![a-z0-9])`,'gi'),(whole,ch,offset,all)=>{
        const after=all.slice(offset+whole.length);return readNumber(after)||/^\s+(?:zero|oh)\b/i.test(after)?whole:`Psalm ${wordsToNumber(ch)}`;
      });
  }
  const api={create,wordsToNumber,readNumber,readMarkedNumber,orphanVerses,orphanChapters,continuation,normalizeSpokenReferences,NUMBER};
  root.ScriptureReferences=api;if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
