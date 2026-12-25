import React, { useEffect, useState } from 'react';
import { ArrowLeft, Clapperboard, Film, Search, Tv, Play, Star } from 'lucide-react';
import { apiUrl } from '../utils/apiBase';

export default function OnlineStreaming({ onBack, onPlay }) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    const term = query.trim();
    if (term.length < 2) { setResults([]); setLoading(false); setError(''); return undefined; }
    let active = true;
    const timer = window.setTimeout(async () => {
      setLoading(true); setError('');
      try {
        const response = await fetch(apiUrl('/api/tmdb/search?q=' + encodeURIComponent(term)));
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || `TMDB search failed (HTTP ${response.status}).`);
        if (active) setResults(Array.isArray(data.results) ? data.results : []);
      } catch (reason) {
        if (active) { setResults([]); setError(reason.message || 'TMDB search is unavailable.'); }
      } finally { if (active) setLoading(false); }
    }, 450);
    return () => { active = false; window.clearTimeout(timer); };
  }, [query]);
  return <main className="online-catalogue online-search-only">
    <header className="online-catalogue-head"><button type="button" className="online-back" onClick={onBack} aria-label="Back"><ArrowLeft size={19}/></button><div><span>INCURSION · DISCOVER</span><h1>Find a title</h1><p>Search movies and series from TMDB, including titles not in your watchlist.</p></div></header>
    <label className="online-search"><Search size={18}/><input value={query} onChange={event=>setQuery(event.target.value)} placeholder="Search any movie or series…" autoComplete="off"/></label>
    <section className="online-catalogue-section">
      <div className="online-section-title"><div><span>TMDB SEARCH</span><h2>{query.trim().length >= 2 ? 'Search results' : 'Discover something to watch'}</h2></div><small>{loading?'Searching…':query.trim().length>=2?`${results.length} results`:''}</small></div>
      {loading && <div className="online-loading"><span/>Searching TMDB…</div>}
      {!loading && error && <div className="online-empty"><Clapperboard size={24}/><p>{error}</p></div>}
      {!loading && !error && query.trim().length < 2 && <div className="online-empty"><Search size={24}/><p>Type at least two characters to search the full movie and series database.</p></div>}
      {!loading && !error && query.trim().length >= 2 && results.length === 0 && <div className="online-empty"><Tv size={24}/><p>No titles found. Try another spelling or the original title.</p></div>}
      {!loading && results.length > 0 && <div className="online-grid">{results.map(item=><article className="online-title" key={`${item.type}-${item.id}`}><button type="button" className="online-poster" onClick={()=>onPlay(item)} aria-label={`Watch ${item.title}`}>{item.poster?<img src={item.poster} alt="" loading="lazy"/>:<span><Film size={24}/></span>}<i><Play size={17} fill="currentColor"/></i></button><div className="online-title-copy"><strong>{item.title}</strong><span>{item.year || 'Date TBA'} · {item.type==='tv'?'Series':'Movie'}</span><small>{item.rating?<><Star size={11} fill="currentColor"/> {item.rating}</>:'Rating unavailable'}</small></div></article>)}</div>}
    </section>
    <p className="online-attribution">Search metadata and artwork provided by TMDB. Incursion is not endorsed or certified by TMDB.</p>
  </main>;
}
