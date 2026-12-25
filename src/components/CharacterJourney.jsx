import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowUpRight, BookOpen, Check, ChevronDown, ChevronRight, Clapperboard, Compass, Film, Lock, Medal, Search, ShieldCheck, Sparkles, Star, Trophy, UserRound, X } from 'lucide-react';
import { apiUrl } from '../utils/apiBase';

const JOURNAL_KEY = 'incursion-personal-movie-journal-v1';
const safeReadJournal = () => {
  try { return JSON.parse(localStorage.getItem(JOURNAL_KEY) || '{}') || {}; } catch { return {}; }
};
const titleKey = item => item?.external ? `tmdb:${item.mediaType || (item.type === 'series' ? 'tv' : 'movie')}:${item.tmdbId}` : String(item?.id);
const yearOf = item => String(item?.releaseDate || item?.year || '').slice(0, 4);
const mediaTypeOf = item => item?.mediaType || (item?.type === 'series' ? 'tv' : 'movie');
const SUGGESTED_PERFORMERS = ['Robert Downey Jr.', 'Chris Evans', 'Scarlett Johansson', 'Tom Hiddleston', 'Chris Hemsworth', 'Mark Ruffalo', 'Samuel L. Jackson', 'Elizabeth Olsen'];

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

  const searchPeople = async (searchTerm = query) => {
    const clean=searchTerm.trim();
    if(clean.length<2)return;
    setLoading(true);setError('');setPerson(null);setCredits([]);setSearchDone(true);
    try{
      const response=await fetch(apiUrl(`/api/tmdb/character-journey?query=${encodeURIComponent(clean)}`), { method: 'GET', cache: 'no-store', headers: { Accept: 'application/json' } });
      const data=await response.json().catch(()=>null);
      if(!response.ok || !data?.success) throw new Error(apiErrorMessage(data?.error ?? data?.message, `Performer search failed (${response.status}).`));
      const matches=Array.isArray(data.people)?data.people:[];
      setPeople(matches);
      if(!matches.length)setError('No performers matched that name. Try the full name or a different spelling.');
    }catch(e){setError(e.message||'Could not search right now.');setPeople([]);}
    finally{setLoading(false);}
  };
  const choosePerson = async value => {
    setPerson(value);setPeople([]);setLoading(true);setError('');setCredits([]);
    try{
      const response=await fetch(apiUrl(`/api/tmdb/character-journey?personId=${encodeURIComponent(value.id)}`), { method: 'GET', cache: 'no-store', headers: { Accept: 'application/json' } });
      const data=await response.json().catch(()=>null);
      if(!response.ok || !data?.success) throw new Error(apiErrorMessage(data?.error ?? data?.message, `Could not load performer credits (${response.status}).`));
      setCredits(Array.isArray(data.credits)?data.credits:[]);
    }catch(e){setError(e.message||'Could not load appearances.');}
    finally{setLoading(false);}
  };
  const trackedFor = credit => items.find(item => Number(item.tmdbId)===Number(credit.id) && mediaTypeOf(item)===credit.mediaType)
    || items.find(item => item.title?.toLowerCase()===String(credit.title||'').toLowerCase() && mediaTypeOf(item)===credit.mediaType);
  const visibleCredits=useMemo(()=>credits.filter(c=>roleFilter==='all'||c.character?.toLowerCase()===roleFilter.toLowerCase()),[credits,roleFilter]);
  const roles=useMemo(()=>[...new Set(credits.map(c=>c.character).filter(Boolean))].sort((a,b)=>a.localeCompare(b)),[credits]);
  const watchedCount=credits.filter(c=>trackedFor(c)?.userStatus==='watched').length;
  const openCredit = credit => {
    const existing=trackedFor(credit);
    const item=existing||{id:`tmdb-${credit.mediaType}-${credit.id}`,external:true,tmdbId:credit.id,mediaType:credit.mediaType,type:credit.mediaType==='tv'?'series':'film',title:credit.title,year:yearOf(credit),releaseDate:credit.releaseDate,poster:credit.poster||'',backdrop:credit.backdrop||'',overview:credit.overview||'',desc:credit.overview||'',universe:'tmdb',category:'hollywood',accent:'#8d9bb2'};
    onSelectItem?.(item);
  };
  const markWatched = credit => {
    const existing=trackedFor(credit);
    const item=existing||{id:`tmdb-${credit.mediaType}-${credit.id}`,external:true,tmdbId:credit.id,mediaType:credit.mediaType,type:credit.mediaType==='tv'?'series':'film',title:credit.title,year:yearOf(credit),poster:credit.poster||'',universe:'tmdb'};
    onSetStatus?.(item,'watched');
  };
  return <section className="journey-character-view">
    <div className="journey-section-heading"><div><span className="journey-eyebrow">THE THREADS THAT CONNECT</span><h2>Character journey</h2><p>Trace a performer’s roles across films and series, in release order.</p></div><span className="journey-heading-icon"><Compass size={23}/></span></div>
    <form className="journey-search" onSubmit={e=>{e.preventDefault();searchPeople();}}>
      <Search size={19}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search an actor or performer…" aria-label="Search an actor or performer"/><button type="submit" disabled={loading||query.trim().length<2}>{loading?'…':'Explore'}</button>
    </form>
    {!person&&!loading&&!searchDone&&<div className="journey-suggestions"><div className="journey-suggestions-heading"><strong>Start with a familiar face</strong><span>Popular MCU performers</span></div><div className="journey-suggestion-list">{SUGGESTED_PERFORMERS.map(name=><button type="button" key={name} onClick={()=>{setQuery(name);searchPeople(name);}}>{name}<ChevronRight size={14}/></button>)}</div></div>}
    {people.length>0&&<div className="journey-people-results">{people.slice(0,6).map(p=><button key={p.id} onClick={()=>choosePerson(p)} className="journey-person-result"><span className="journey-person-avatar">{p.profile?<img src={p.profile} alt=""/>:<UserRound size={20}/>}</span><span><strong>{p.name}</strong><small>{(p.knownFor||[]).slice(0,2).join(' · ')||'Performer'}</small></span><ChevronRight size={17}/></button>)}</div>}
    {error&&<p className="journey-inline-error">{error}</p>}
    {person&&<div className="journey-person-hero">
      <button className="journey-change-person" onClick={()=>{setPerson(null);setCredits([]);setPeople([]);setSearchDone(false);}}><ArrowLeft size={15}/> Change performer</button>
      <div className="journey-person-identity"><div className="journey-person-portrait">{person.profile?<img src={person.profile} alt=""/>:<UserRound size={32}/>}</div><div><span>FOLLOWING THE PERFORMER</span><h3>{person.name}</h3><p>{watchedCount} of {credits.length} appearances marked watched</p></div></div>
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
