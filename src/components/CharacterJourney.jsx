import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowUpRight, BookOpen, Check, ChevronDown, ChevronRight, Clapperboard, Compass, Film, Lock, Medal, Search, ShieldCheck, Sparkles, Star, Trophy, UserRound, X } from 'lucide-react';

const JOURNAL_KEY = 'incursion-personal-movie-journal-v1';
const safeReadJournal = () => {
  try { return JSON.parse(localStorage.getItem(JOURNAL_KEY) || '{}') || {}; } catch { return {}; }
};
const titleKey = item => item?.external ? `tmdb:${item.mediaType || (item.type === 'series' ? 'tv' : 'movie')}:${item.tmdbId}` : String(item?.id);
const yearOf = item => String(item?.releaseDate || item?.year || '').slice(0, 4);
const mediaTypeOf = item => item?.mediaType || (item?.type === 'series' ? 'tv' : 'movie');
const SUGGESTED_PERFORMERS = ['Robert Downey Jr.', 'Chris Evans', 'Scarlett Johansson', 'Tom Hiddleston', 'Chris Hemsworth', 'Mark Ruffalo', 'Samuel L. Jackson', 'Elizabeth Olsen'];

const LOCAL_PERFORMERS = [
  { name:'Robert Downey Jr.', roles:[['Iron Man','Tony Stark / Iron Man'],['Iron Man 2','Tony Stark / Iron Man'],['The Avengers','Tony Stark / Iron Man'],['Iron Man 3','Tony Stark / Iron Man'],['Avengers: Age of Ultron','Tony Stark / Iron Man'],['Captain America: Civil War','Tony Stark / Iron Man'],['Spider-Man: Homecoming','Tony Stark / Iron Man'],['Avengers: Infinity War','Tony Stark / Iron Man'],['Avengers: Endgame','Tony Stark / Iron Man']] },
  { name:'Chris Evans', roles:[['Captain America: The First Avenger','Steve Rogers / Captain America'],['The Avengers','Steve Rogers / Captain America'],['Captain America: The Winter Soldier','Steve Rogers / Captain America'],['Avengers: Age of Ultron','Steve Rogers / Captain America'],['Captain America: Civil War','Steve Rogers / Captain America'],['Avengers: Infinity War','Steve Rogers / Captain America'],['Avengers: Endgame','Steve Rogers / Captain America']] },
  { name:'Chris Hemsworth', roles:[['Thor','Thor'],['The Avengers','Thor'],['Thor: The Dark World','Thor'],['Avengers: Age of Ultron','Thor'],['Thor: Ragnarok','Thor'],['Avengers: Infinity War','Thor'],['Avengers: Endgame','Thor'],['Thor: Love and Thunder','Thor']] },
  { name:'Mark Ruffalo', roles:[['The Incredible Hulk','Bruce Banner / Hulk'],['The Avengers','Bruce Banner / Hulk'],['Avengers: Age of Ultron','Bruce Banner / Hulk'],['Thor: Ragnarok','Bruce Banner / Hulk'],['Avengers: Infinity War','Bruce Banner / Hulk'],['Avengers: Endgame','Bruce Banner / Hulk'],['She-Hulk: Attorney at Law S1','Bruce Banner / Smart Hulk']] },
  { name:'Scarlett Johansson', roles:[['Iron Man 2','Natasha Romanoff / Black Widow'],['The Avengers','Natasha Romanoff / Black Widow'],['Captain America: The Winter Soldier','Natasha Romanoff / Black Widow'],['Avengers: Age of Ultron','Natasha Romanoff / Black Widow'],['Captain America: Civil War','Natasha Romanoff / Black Widow'],['Black Widow','Natasha Romanoff / Black Widow'],['Avengers: Infinity War','Natasha Romanoff / Black Widow'],['Avengers: Endgame','Natasha Romanoff / Black Widow']] },
  { name:'Tom Hiddleston', roles:[['Thor','Loki'],['The Avengers','Loki'],['Thor: The Dark World','Loki'],['Thor: Ragnarok','Loki'],['Avengers: Infinity War','Loki'],['Avengers: Endgame','Loki'],['Loki S1','Loki'],['Loki S2','Loki']] },
  { name:'Samuel L. Jackson', roles:[['Iron Man','Nick Fury'],['Iron Man 2','Nick Fury'],['Thor','Nick Fury'],['The Avengers','Nick Fury'],['Captain America: The Winter Soldier','Nick Fury'],['Avengers: Age of Ultron','Nick Fury'],['Avengers: Infinity War','Nick Fury'],['Captain Marvel','Nick Fury'],['Avengers: Endgame','Nick Fury'],['Secret Invasion S1','Nick Fury']] },
  { name:'Elizabeth Olsen', roles:[['Avengers: Age of Ultron','Wanda Maximoff / Scarlet Witch'],['Captain America: Civil War','Wanda Maximoff'],['Avengers: Infinity War','Wanda Maximoff'],['Avengers: Endgame','Wanda Maximoff'],['WandaVision','Wanda Maximoff / Scarlet Witch'],['Doctor Strange in the Multiverse of Madness','Wanda Maximoff / Scarlet Witch']] },
  { name:'Benedict Cumberbatch', roles:[['Doctor Strange','Stephen Strange / Doctor Strange'],['Thor: Ragnarok','Stephen Strange'],['Avengers: Infinity War','Stephen Strange'],['Avengers: Endgame','Stephen Strange'],['Spider-Man: No Way Home','Stephen Strange'],['Doctor Strange in the Multiverse of Madness','Stephen Strange']] },
  { name:'Tom Holland', roles:[['Captain America: Civil War','Peter Parker / Spider-Man'],['Spider-Man: Homecoming','Peter Parker / Spider-Man'],['Avengers: Infinity War','Peter Parker / Spider-Man'],['Avengers: Endgame','Peter Parker / Spider-Man'],['Spider-Man: Far From Home','Peter Parker / Spider-Man'],['Spider-Man: No Way Home','Peter Parker / Spider-Man']] },
  { name:'Jeremy Renner', roles:[['Thor','Clint Barton / Hawkeye'],['The Avengers','Clint Barton / Hawkeye'],['Avengers: Age of Ultron','Clint Barton / Hawkeye'],['Captain America: Civil War','Clint Barton / Hawkeye'],['Avengers: Endgame','Clint Barton / Ronin'],['Hawkeye','Clint Barton / Hawkeye']] },
  { name:'Anthony Mackie', roles:[['Captain America: The Winter Soldier','Sam Wilson / Falcon'],['Avengers: Age of Ultron','Sam Wilson / Falcon'],['Ant-Man','Sam Wilson / Falcon'],['Captain America: Civil War','Sam Wilson / Falcon'],['Avengers: Infinity War','Sam Wilson / Falcon'],['Avengers: Endgame','Sam Wilson / Falcon'],['The Falcon and the Winter Soldier','Sam Wilson / Captain America']] },
  { name:'Sebastian Stan', roles:[['Captain America: The First Avenger','Bucky Barnes'],['Captain America: The Winter Soldier','Bucky Barnes / Winter Soldier'],['Captain America: Civil War','Bucky Barnes / Winter Soldier'],['Black Panther','Bucky Barnes / White Wolf'],['Avengers: Infinity War','Bucky Barnes / White Wolf'],['Avengers: Endgame','Bucky Barnes'],['The Falcon and the Winter Soldier','Bucky Barnes / Winter Soldier'],['Thunderbolts*','Bucky Barnes']] },
  { name:'Brie Larson', roles:[['Captain Marvel','Carol Danvers / Captain Marvel'],['Avengers: Endgame','Carol Danvers / Captain Marvel'],['The Marvels','Carol Danvers / Captain Marvel']] },
  { name:'Chris Pratt', roles:[['Guardians of the Galaxy','Peter Quill / Star-Lord'],['Guardians of the Galaxy Vol. 2','Peter Quill / Star-Lord'],['Avengers: Infinity War','Peter Quill / Star-Lord'],['Avengers: Endgame','Peter Quill / Star-Lord'],['Guardians of the Galaxy Vol. 3','Peter Quill / Star-Lord']] },
  { name:'Paul Rudd', roles:[['Ant-Man','Scott Lang / Ant-Man'],['Captain America: Civil War','Scott Lang / Ant-Man'],['Ant-Man and the Wasp','Scott Lang / Ant-Man'],['Avengers: Endgame','Scott Lang / Ant-Man'],['Ant-Man and the Wasp: Quantumania','Scott Lang / Ant-Man']] },
  { name:'Florence Pugh', roles:[['Black Widow','Yelena Belova'],['Hawkeye','Yelena Belova'],['Thunderbolts*','Yelena Belova']] },
  { name:'Ryan Reynolds', roles:[['Deadpool','Wade Wilson / Deadpool'],['Deadpool 2','Wade Wilson / Deadpool'],['Deadpool & Wolverine','Wade Wilson / Deadpool']] },
  { name:'Hugh Jackman', roles:[['X-Men','Logan / Wolverine'],['X2: X-Men United','Logan / Wolverine'],['X-Men: The Last Stand','Logan / Wolverine'],['X-Men Origins: Wolverine','Logan / Wolverine'],['The Wolverine','Logan / Wolverine'],['X-Men: Days of Future Past','Logan / Wolverine'],['Logan','Logan / Wolverine'],['Deadpool & Wolverine','Logan / Wolverine']] },
  { name:'Patrick Stewart', roles:[['X-Men','Charles Xavier / Professor X'],['X2: X-Men United','Charles Xavier / Professor X'],['X-Men: The Last Stand','Charles Xavier / Professor X'],['X-Men: Days of Future Past','Charles Xavier / Professor X'],['Logan','Charles Xavier'],['Doctor Strange in the Multiverse of Madness','Charles Xavier / Professor X']] },
  { name:'Ian McKellen', roles:[['X-Men','Erik Lehnsherr / Magneto'],['X2: X-Men United','Erik Lehnsherr / Magneto'],['X-Men: The Last Stand','Erik Lehnsherr / Magneto'],['X-Men: Days of Future Past','Erik Lehnsherr / Magneto']] },
  { name:'Tobey Maguire', roles:[['Spider-Man','Peter Parker / Spider-Man'],['Spider-Man 2','Peter Parker / Spider-Man'],['Spider-Man 3','Peter Parker / Spider-Man'],['Spider-Man: No Way Home','Peter Parker / Spider-Man']] },
  { name:'Andrew Garfield', roles:[['The Amazing Spider-Man','Peter Parker / Spider-Man'],['The Amazing Spider-Man 2','Peter Parker / Spider-Man'],['Spider-Man: No Way Home','Peter Parker / Spider-Man']] },
  { name:'Christian Bale', roles:[['Batman Begins','Bruce Wayne / Batman'],['The Dark Knight','Bruce Wayne / Batman'],['The Dark Knight Rises','Bruce Wayne / Batman'],['Thor: Love and Thunder','Gorr the God Butcher']] },
  { name:'Gal Gadot', roles:[['Wonder Woman','Diana Prince / Wonder Woman'],['Wonder Woman 1984','Diana Prince / Wonder Woman'],['Batman v Superman: Dawn of Justice','Diana Prince / Wonder Woman'],['Justice League','Diana Prince / Wonder Woman'],['Zack Snyder’s Justice League','Diana Prince / Wonder Woman']] },
  { name:'Jason Momoa', roles:[['Justice League','Arthur Curry / Aquaman'],['Aquaman','Arthur Curry / Aquaman'],['Aquaman and the Lost Kingdom','Arthur Curry / Aquaman']] },
  { name:'Margot Robbie', roles:[['Suicide Squad','Harley Quinn'],['Birds of Prey','Harley Quinn'],['The Suicide Squad','Harley Quinn']] },
];
const normalizeJourneyName = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();


function apiErrorMessage(value, fallback) {
  if (typeof value === 'string' && value.trim()) return value.trim();
  if (value && typeof value === 'object') {
    const message = value.message || value.error_description || value.detail || value.error;
    if (typeof message === 'string' && message.trim()) return message.trim();
    if (message && typeof message === 'object') return apiErrorMessage(message, fallback);
  }
  return fallback;
}

function JourneyHeader({ watchedCount, journalCount }) {
  return <header className="journey-page-header">
    <div className="journey-page-heading">
      <span className="journey-eyebrow">YOUR COLLECTION, BEYOND THE WATCHLIST</span>
      <h1>Story journey</h1>
      <p>Follow the people behind the stories, save the moments that matter, and mark the milestones along the way.</p>
    </div>
    <div className="journey-header-metrics">
      <span><strong>{watchedCount}</strong><small>Watched</small></span>
      <i/>
      <span><strong>{journalCount}</strong><small>Journal entries</small></span>
    </div>
  </header>;
}

function CharacterTab({ items, onSelectItem, onSetStatus }) {
  const [query,setQuery] = useState('');
  const [people,setPeople] = useState([]);
  const [person,setPerson] = useState(null);
  const [credits,setCredits] = useState([]);
  const [loading,setLoading] = useState(false);
  const [error,setError] = useState('');
  const [roleFilter,setRoleFilter] = useState('all');
  const [expanded,setExpanded] = useState({});
  const [searchDone,setSearchDone] = useState(false);

  const resolveLocalCredit = (title, character) => {
    const target = normalizeJourneyName(title);
    const item = items.find(candidate => normalizeJourneyName(candidate.title) === target);
    if (!item) return null;
    return { key: `${item.id}-${character}`, id: item.id, title: item.title, character, mediaType: item.type === 'series' ? 'tv' : 'movie', releaseDate: item.releaseDate, year: item.year, poster: item.poster || '', backdrop: item.backdrop || '', overview: item.desc || item.overview || '', item };
  };
  const searchPeople = (searchTerm = query) => {
    const clean = normalizeJourneyName(searchTerm);
    if (clean.length < 2) return;
    setLoading(false); setError(''); setPerson(null); setCredits([]); setSearchDone(true);
    const matches = LOCAL_PERFORMERS.filter(performer => normalizeJourneyName(performer.name).includes(clean) || performer.roles.some(([,character]) => normalizeJourneyName(character).includes(clean)));
    setPeople(matches);
    if (!matches.length) setError('No match in the local cast index. Try an actor or character from the supported collection.');
  };
  const choosePerson = performer => {
    const found = performer.roles.map(([title,character]) => resolveLocalCredit(title,character)).filter(Boolean);
    const unique = [...new Map(found.map(credit => [credit.item.id,credit])).values()].sort((a,b) => Number(a.year || 0)-Number(b.year || 0) || a.title.localeCompare(b.title));
    setPerson(performer); setPeople([]); setLoading(false); setError(''); setCredits(unique); setRoleFilter('all'); setExpanded({});
    if (!unique.length) setError('This performer is indexed locally, but their titles are not in the current catalogue.');
  };
  const trackedFor = credit => items.find(item => item.id === credit.id) || credit.item;
  const visibleCredits=useMemo(()=>credits.filter(c=>roleFilter==='all'||c.character?.toLowerCase()===roleFilter.toLowerCase()),[credits,roleFilter]);
  const roles=useMemo(()=>[...new Set(credits.map(c=>c.character).filter(Boolean))].sort((a,b)=>a.localeCompare(b)),[credits]);
  const watchedCount=credits.filter(c=>trackedFor(c)?.userStatus==='watched').length;
  const openCredit = credit => onSelectItem?.(trackedFor(credit));
  const markWatched = credit => onSetStatus?.(trackedFor(credit),'watched');
  return <section className="journey-character-view">
    <div className="journey-section-heading"><div><span className="journey-eyebrow">THE THREADS THAT CONNECT</span><h2>Character journey</h2><p>Explore the performers and roles curated into this website. Search runs entirely from the local cast index.</p></div><span className="journey-heading-icon"><Compass size={23}/></span></div>
    <form className="journey-search" onSubmit={e=>{e.preventDefault();searchPeople();}}>
      <Search size={19}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search an actor or character…" aria-label="Search an actor or performer"/><button type="submit" disabled={loading||query.trim().length<2}>{loading?'…':'Explore'}</button>
    </form>
    {!person&&!loading&&!searchDone&&<div className="journey-suggestions"><div className="journey-suggestions-heading"><strong>Start with a familiar face</strong><span>Local cast index · no API</span></div><div className="journey-suggestion-list">{SUGGESTED_PERFORMERS.map(name=><button type="button" key={name} onClick={()=>{setQuery(name);searchPeople(name);}}>{name}<ChevronRight size={14}/></button>)}</div></div>}
    {people.length>0&&<div className="journey-people-results">{people.slice(0,6).map(p=><button key={p.id} onClick={()=>choosePerson(p)} className="journey-person-result"><span className="journey-person-avatar">{<UserRound size={20}/>}</span><span><strong>{p.name}</strong><small>{(p.knownFor||[]).slice(0,2).join(' · ')||'Performer'}</small></span><ChevronRight size={17}/></button>)}</div>}
    {error&&<p className="journey-inline-error">{error}</p>}
    {person&&<div className="journey-person-hero">
      <button className="journey-change-person" onClick={()=>{setPerson(null);setCredits([]);setPeople([]);setSearchDone(false);}}><ArrowLeft size={15}/> Change performer</button>
      <div className="journey-person-identity"><div className="journey-person-portrait">{<UserRound size={32}/>}</div><div><span>LOCAL PERFORMER INDEX</span><h3>{person.name}</h3><p>{watchedCount} of {credits.length} appearances marked watched</p></div></div>
      {credits.length>0&&<div className="journey-progress"><i style={{width:`${Math.round(watchedCount/credits.length*100)}%`}}/></div>}
    </div>}
    {person&&roles.length>1&&<div className="journey-role-filters"><button className={roleFilter==='all'?'active':''} onClick={()=>setRoleFilter('all')}>All characters</button>{roles.map(role=><button key={role} className={roleFilter===role?'active':''} onClick={()=>setRoleFilter(role)}>{role}</button>)}</div>}
    {person&&<div className="journey-timeline">
      {visibleCredits.map((credit,index)=>{
        const tracked=trackedFor(credit);const watched=tracked?.userStatus==='watched';const expandedCard=Boolean(expanded[credit.key]);
        return <article className={`journey-appearance ${watched?'is-watched':'is-locked'}`} key={credit.key}>
          <div className="journey-timeline-rail"><span>{watched?<Check size={12}/>:<Lock size={11}/>}</span>{index!==visibleCredits.length-1&&<i/>}</div>
          <div className="journey-appearance-card">
            <button className="journey-appearance-main" onClick={()=>openCredit(credit)}>
              <span className="journey-appearance-poster">{credit.poster?<img src={credit.poster} alt="" loading="lazy"/>:<Film size={22}/>}</span>
              <span className="journey-appearance-copy"><small>{yearOf(credit)||'DATE UNKNOWN'} <i>·</i> {credit.mediaType==='tv'?'SERIES':'FILM'}</small><strong>{credit.title}</strong><em>{watched?credit.character||'Character not listed':'Character appearance concealed'}</em></span>
              <ChevronRight size={17}/>
            </button>
            {!watched&&<div className="journey-locked-note"><ShieldCheck size={14}/><span>Mark this title as watched to reveal the character and story details.</span><button onClick={()=>markWatched(credit)}>Mark watched</button></div>}
            {watched&&credit.overview&&<div className="journey-appearance-extra"><button onClick={()=>setExpanded(current=>({...current,[credit.key]:!current[credit.key]}))}>{expandedCard?'Hide synopsis':'Show synopsis'} <ChevronDown size={14}/></button>{expandedCard&&<p>{credit.overview}</p>}</div>}
          </div>
        </article>;
      })}
      {!visibleCredits.length&&!loading&&<div className="journey-empty"><Clapperboard size={25}/><strong>No appearances found</strong><span>Try another character filter.</span></div>}
    </div>}

    {loading&&<div className="journey-loading"><span/><span/><span/>Finding the next chapter…</div>}
  </section>;
}

function JournalTab({ items, journal, setJournal }) {
  const watched=useMemo(()=>items.filter(item=>item.userStatus==='watched').sort((a,b)=>String(b.year||'').localeCompare(String(a.year||''))),[items]);
  const [selectedKey,setSelectedKey]=useState('');
  const [pickerOpen,setPickerOpen]=useState(false);
  const current=watched.find(item=>titleKey(item)===selectedKey)||watched[0]||null;
  const entry=current?(journal[titleKey(current)]||{}):{};
  const update=patch=>setJournal(old=>({...old,[titleKey(current)]:{...(old[titleKey(current)]||{}),...patch,updatedAt:new Date().toISOString()}}));
  useEffect(()=>{if(current&&!selectedKey)setSelectedKey(titleKey(current));},[current,selectedKey]);
  return <section className="journey-journal-view">
    <div className="journey-section-heading"><div><span className="journey-eyebrow">KEEP WHAT STAYED WITH YOU</span><h2>Personal movie journal</h2><p>A quiet place for the scenes, lines and feelings you want to remember.</p></div><span className="journey-heading-icon"><BookOpen size={23}/></span></div>
    {watched.length?<><div className="journey-journal-picker"><label>WRITING ABOUT</label><div className={`journey-title-picker ${pickerOpen?'is-open':''}`}><button type="button" className="journey-title-picker-trigger" aria-haspopup="listbox" aria-expanded={pickerOpen} onClick={()=>setPickerOpen(open=>!open)}><span className="journey-title-picker-poster">{current?.poster?<img src={current.poster} alt=""/>:<Film size={17}/>}</span><span className="journey-title-picker-copy"><strong>{current?.title}</strong><small>{current?.year||'Year unknown'} · {current?.type==='series'?'Series':'Film'}</small></span><ChevronDown size={17}/></button>{pickerOpen&&<div className="journey-title-picker-menu" role="listbox" aria-label="Choose a journal title">{watched.map(item=><button type="button" role="option" aria-selected={current&&titleKey(current)===titleKey(item)} key={titleKey(item)} className={current&&titleKey(current)===titleKey(item)?'selected':''} onClick={()=>{setSelectedKey(titleKey(item));setPickerOpen(false);}}><span className="journey-title-picker-poster">{item.poster?<img src={item.poster} alt=""/>:<Film size={16}/>}</span><span className="journey-title-picker-copy"><strong>{item.title}</strong><small>{item.year||'Year unknown'} · {item.type==='series'?'Series':'Film'}</small></span>{current&&titleKey(current)===titleKey(item)&&<Check size={16}/>}</button>)}</div>}</div></div>
      <div className="journey-journal-paper">
        <div className="journey-journal-paper-head"><span>{current?.poster&&<img src={current.poster} alt=""/>}</span><div><small>{current?.type==='series'?'SERIES':'FILM'} · {current?.year||'—'}</small><h3>{current?.title}</h3></div><span className="journey-paper-mark">✦</span></div>
        <label className="journey-field-label">YOUR REACTION</label><textarea value={entry.reaction||''} onChange={e=>update({reaction:e.target.value})} placeholder="What did this story make you feel? What stayed with you?" rows={4}/>
        <label className="journey-field-label">FAVOURITE SCENE</label><textarea value={entry.scene||''} onChange={e=>update({scene:e.target.value})} placeholder="The moment you keep replaying…" rows={3}/>
        <label className="journey-field-label">A LINE TO REMEMBER</label><textarea value={entry.quote||''} onChange={e=>update({quote:e.target.value})} placeholder="Write a memorable quote…" rows={2}/>
        <div className="journey-rating-row"><span className="journey-field-label">YOUR RATING</span><div>{[1,2,3,4,5].map(n=><button key={n} aria-label={`${n} out of 5 stars`} className={Number(entry.rating||0)>=n?'active':''} onClick={()=>update({rating:n})}><Star size={20} fill={Number(entry.rating||0)>=n?'currentColor':'none'}/></button>)}</div></div>
        <div className="journey-journal-foot"><span><Check size={14}/> Saved on this device</span><button onClick={()=>setJournal(old=>{const next={...old};delete next[titleKey(current)];return next;})} disabled={!journal[titleKey(current)]}>Clear entry</button></div>
      </div>
    </>:<div className="journey-empty"><BookOpen size={26}/><strong>Your journal begins after the credits.</strong><span>Mark a film or series as watched to write your first entry.</span></div>}
  </section>;
}

function AchievementsTab({ items }) {
  const watched=items.filter(item=>item.userStatus==='watched');
  const films=watched.filter(item=>item.type!=='series');
  const universes=new Set(watched.map(item=>item.universe).filter(Boolean));
  const marvelSaga=items.filter(item=>item.universe==='marvel'&&Number(item.phase)>0&&Number(item.phase)<=3&&item.type!=='series');
  const sagaDone=marvelSaga.length>0&&marvelSaga.every(item=>item.userStatus==='watched');
  const xmenCount=watched.filter(item=>item.universe==='xmen').length;
  const milestones=[
    {id:'first',name:'First Frame',desc:'Watch your first movie or series.',icon:Film,progress:Math.min(watched.length,1),goal:1,unlocked:watched.length>=1},
    {id:'ten',name:'First 10 Movies',desc:'Complete ten films in your collection.',icon:Clapperboard,progress:Math.min(films.length,10),goal:10,unlocked:films.length>=10},
    {id:'infinity',name:'Infinity Saga Completed',desc:'Watch every title in the first three MCU phases.',icon:Sparkles,progress:marvelSaga.filter(i=>i.userStatus==='watched').length,goal:marvelSaga.length||1,unlocked:sagaDone},
    {id:'xmen',name:'X-Men Marathon',desc:'Watch five or more X-Men universe titles.',icon:ShieldCheck,progress:Math.min(xmenCount,5),goal:5,unlocked:xmenCount>=5},
    {id:'multiverse',name:'Multiverse Explorer',desc:'Watch titles from at least three universes.',icon:Compass,progress:Math.min(universes.size,3),goal:3,unlocked:universes.size>=3},
  ];
  const unlocked=milestones.filter(m=>m.unlocked).length;
  return <section className="journey-achievements-view">
    <div className="journey-section-heading"><div><span className="journey-eyebrow">EVERY WATCH COUNTS</span><h2>Collector’s achievements</h2><p>Little milestones for a very big love of stories.</p></div><span className="journey-heading-icon"><Trophy size={23}/></span></div>
    <div className="journey-achievement-score"><div className="journey-trophy-glow"><Trophy size={30}/></div><div><strong>{unlocked}<small> / {milestones.length}</small></strong><span>milestones collected</span></div><div className="journey-achievement-track"><i style={{width:`${unlocked/milestones.length*100}%`}}/></div></div>
    <div className="journey-achievement-grid">{milestones.map(m=>{const Icon=m.icon;return <article key={m.id} className={`journey-achievement ${m.unlocked?'unlocked':'locked'}`}><div className="journey-achievement-icon"><Icon size={22}/>{m.unlocked&&<span><Check size={10}/></span>}</div><div className="journey-achievement-copy"><small>{m.unlocked?'UNLOCKED':'MILESTONE'}</small><h3>{m.name}</h3><p>{m.desc}</p><div className="journey-achievement-progress"><i style={{width:`${m.progress/m.goal*100}%`}}/></div><span>{m.progress} / {m.goal}</span></div></article>})}</div>
  </section>;
}

export default function CharacterJourney({ items=[], onSelectItem, onSetStatus }) {
  const [tab,setTab]=useState('characters');
  const [journal,setJournal]=useState(safeReadJournal);
  const watchedCount=items.filter(item=>item.userStatus==='watched').length;
  const journalCount=Object.values(journal).filter(entry=>entry&&Boolean((entry.reaction||'').trim()||(entry.scene||'').trim()||(entry.quote||'').trim()||entry.rating)).length;
  useEffect(()=>{try{localStorage.setItem(JOURNAL_KEY,JSON.stringify(journal));}catch{}},[journal]);
  const tabOptions=[['characters','Character journey',Compass],['journal','Movie journal',BookOpen],['achievements','Achievements',Trophy]];
  return <main className="journey-page">
    <JourneyHeader watchedCount={watchedCount} journalCount={journalCount}/>
    <nav className="journey-tabs" aria-label="Journey sections">{tabOptions.map(([id,label,Icon])=><button key={id} className={tab===id?'active':''} onClick={()=>setTab(id)}><Icon size={17}/><span>{label}</span></button>)}</nav>
    <div className="journey-content" key={tab}>
      {tab==='characters'&&<CharacterTab items={items} onSelectItem={onSelectItem} onSetStatus={onSetStatus}/>}
      {tab==='journal'&&<JournalTab items={items} journal={journal} setJournal={setJournal}/>}
      {tab==='achievements'&&<AchievementsTab items={items}/>}
    </div>
  </main>;
}
