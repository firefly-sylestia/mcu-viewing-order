import React, { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Search, SlidersHorizontal, House, Users, Bookmark, Play, UserRound, X, ArrowLeft, Star, BarChart3, Check, Clock, ListFilter, RotateCcw, ChevronLeft, ChevronRight, ChevronDown, ChevronUp, Calendar, Timer, Sparkles, LogOut, Cloud, Download, Camera, Info, ShieldAlert, Clapperboard, ArrowUpDown, ExternalLink, Compass } from 'lucide-react';
import { RAW, PHASES } from './data/mcuData';
import { DC_RAW, DC_PHASES } from './data/dcData';
import { XMEN_RAW, XMEN_PHASES } from './data/xmenData';
import { SONY_RAW, SONY_PHASES } from './data/sonyData';
import { getTrailerByTitle, trailerEmbedUrl } from './data/trailerData';
import { STORY_BRIDGES, CONNECTED_STORY_ARCS, DOOMSDAY_STORY_ARCS } from './data/connections';
import { STORY_ORDER_OVERRIDES, DOOMSDAY_COUNTDOWN_TITLES, DOOMSDAY_COUNTDOWN_XMEN_TITLES, DOOMSDAY_COUNTDOWN_ORDER, DOOMSDAY_COUNTDOWN_XMEN_ORDER, SECRET_WARS_PREP_TITLES, SECRET_WARS_PREP_ORDER, getTitleGuidance } from './data/timelineModes';
import ProfilePage, { ProfileHeader, WatchTogetherStats, getGuestIdentity } from './components/ProfilePage';
import AuthModal from './components/AuthModal';
import SeoHead from './components/SeoHead';
import NotFoundPage from './components/NotFoundPage';
import WatchTogether from './components/WatchTogether';
import OnlineStreaming from './components/OnlineStreaming';
const CharacterJourney = lazy(() => import('./components/CharacterJourney'));
import { useAuth } from './hooks/useAuth';
import { supabasePublicRequest } from './supabase';
import { getOrCreateTemporaryVisitor } from './utils/visitorIdentity';
import { useCloudSync } from './hooks/useCloudSync';
import { getFromCache, setCache, clearExpiredCache } from './utils/mediaCache';
import { buildDownloadUrl, buildPlayerUrl, getProvider, getProviderFallbacks } from './utils/mediaProviders';
import { apiUrl, assetUrl, isOffline, IS_NATIVE_APP } from './utils/apiBase';
import { hapticTap, hapticSelect, hapticSuccess, hapticWarning, hapticScrollEdge } from './utils/haptics';
import { UNIVERSE_LOGOS } from './constants/logos';
import './styles/fresh.css';
import './styles/dark-header-fix.css';

const STORAGE_KEY = 'cinematic-viewing-ui-state-v2';
const VALID_HASHES = ['home', 'list', 'analytics', 'watch', 'journey', 'watch-together', 'online-streaming', 'upcoming', 'profile', 'detail'];
const parseHash = () => {
  const raw = window.location.hash.replace(/^#/, '');
  // Keep detail hashes CSS-selector-safe: the v0 preview runtime observes the
  // fragment as a selector, and an unescaped slash makes #detail/slug invalid.
  if (raw.startsWith('detail--')) {
    return { section: 'detail', slug: raw.slice('detail--'.length).split('?')[0] || null };
  }
  // Continue accepting legacy deep links already shared with #detail/slug.
  const slash = raw.indexOf('/');
  const section = slash > -1 ? raw.slice(0, slash) : raw;
  const cleanSection = section.split('?')[0];
  const rawSlug = slash > -1 ? raw.slice(slash + 1) : null;
  const slug = rawSlug ? rawSlug.split('?')[0] : null;
  return { section: VALID_HASHES.includes(cleanSection) ? cleanSection : null, slug };
};

const STATUS_LABELS = { unwatched: 'Unwatched', watching: 'Watching', watched: 'Watched', dropped: 'Dropped' };
const STATUS = Object.keys(STATUS_LABELS);
const marvelPalette = ['#40533a', '#526b47', '#668354', '#78945f', '#8aa66d', '#a0b87d'];
const dcPalette = ['#061226', '#08204a', '#0b3a78', '#0d4f9c', '#1367c8', '#2f80ed'];
const xmenPalette = ['#6a6a7a', '#828294', '#9a9aa8', '#b0b0ba', '#c4c4cc', '#d8d8de'];
const sonyPalette = ['#16305c', '#1b3f7a', '#1f4f96', '#245fb4', '#2c72cf', '#3b8ae6'];

const NAV_ORDER = ['home', 'list', 'analytics', 'watch', 'profile'];
// The dedicated watch experience is enabled.
const WATCH_ENABLED = true;
const NAV_TAB_META = {
  home: { label: 'Home', Icon: House },
  list: { label: 'List', Icon: ListFilter },
  analytics: { label: 'Stats', Icon: BarChart3 },
  watch: { label: 'Watch', Icon: Play },
  profile: { label: 'Profile', Icon: UserRound },
};
const NAV_VISIBLE = NAV_ORDER.filter((id) => WATCH_ENABLED || id !== 'watch');
const SORT_LABELS = { order: 'Narrative Order', phase: 'Phase', chronological: 'Story Chronological', release: 'Release Order', 'doomsday-countdown': 'Doomsday', 'secret-wars-prep': 'Secret Wars', rating: 'Rating', imdb: 'IMDb', tomato: 'Tomato', meta: 'Meta', popularity: 'Popular', year: 'Year', title: 'Title', essential: 'Essential' };
const universeFullName = (value) => value === 'marvel' ? 'Marvel Cinematic Universe' : value === 'xmen' ? 'X-Men Universe' : value === 'sony' ? 'Sony Spider-Man Universe' : 'DC Universe';
const universeShortName = (value) => value === 'marvel' ? 'MCU' : value === 'xmen' ? 'X-Men' : value === 'sony' ? 'Sony' : 'DC';
const runtimeLabel = (minutes = 0, type = 'film') => {
  if (!minutes) return type === 'series' ? 'Series' : 'TBA';
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h ? `${h}h ${m ? `${m}m` : ''}`.trim() : `${m}m`;
};

const HeaderBackdrop = React.memo(function HeaderBackdrop({ src }) {
  if (!src) return null;
  return <div className="header-image-backdrop" aria-hidden="true"><img src={src} alt="" width="1280" height="720" loading="eager" fetchPriority="high" decoding="async" /></div>;
});

const HeaderQuickAction = React.memo(
  function HeaderQuickAction({ item, watching, onSelect }) {
    if (!item) return null;
    return <button className={`header-status-pill ${watching ? 'watching' : 'next'}`} onClick={() => onSelect(item)} title={`Open ${watching ? 'current' : 'next'}: ${item.title}`}>
      <span className="header-pill-poster">{item.poster ? <img src={item.poster} alt="" width="300" height="450" loading="eager" fetchPriority="high" decoding="async" referrerPolicy="no-referrer" /> : <Play size={14} fill="currentColor" />}</span>
      <span className="header-pill-label"><small>{watching ? 'Watching now' : 'Up next'}</small><b>{item.title}</b><em>{watching ? `${elapsedPctLabel(item)} complete` : `${item.year} · ${runtimeLabel(item.runtime, item.type)}`}</em></span>
    </button>;
  },
  (previous, next) => (
    previous.item?.id === next.item?.id &&
    previous.item?.title === next.item?.title &&
    previous.item?.poster === next.item?.poster &&
    previous.item?.year === next.item?.year &&
    previous.item?.runtime === next.item?.runtime &&
    previous.item?.type === next.item?.type &&
    previous.item?.watchedDuration === next.item?.watchedDuration &&
    previous.watching === next.watching &&
    previous.onSelect === next.onSelect
  )
);

const watchTimeLabel = (item) => {
  const ms = item.watchedDuration || 0;
  if (ms < 30000) return 'Just started';
  const mins = Math.round(ms / 60000);
  if (mins < 60) return `${mins}m watched`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${h}h ${m ? `${m}m` : ''} watched`;
};

const elapsedPctLabel = (item) => {
  const ms = item.watchedDuration || 0;
  if (ms < 30000) return 'Started';
  const mins = Math.floor(ms / 60000);
  const total = item.runtime || 120;
  const pct = Math.min(Math.round((mins / total) * 100), 99);
  return `${pct}%`;
};

const slugifyPosterName = (value) => String(value || '')
  .toLowerCase()
  .replace(/&/g, 'and')
  .replace(/[^a-z0-9]+/g, '-')
  .replace(/^-+|-+$/g, '');

const lightenHex = (hex, ratio) => {
  const c = hex.replace('#', '');
  const r = parseInt(c.slice(0, 2), 16), g = parseInt(c.slice(2, 4), 16), b = parseInt(c.slice(4, 6), 16);
  const mix = (v) => Math.round(v * ratio + 255 * (1 - ratio));
  return `#${[mix(r), mix(g), mix(b)].map(v => v.toString(16).padStart(2, '0')).join('')}`;
};

const metadataCacheKey = (item) => item?.tmdbId ? `${item.tmdbId}:${item.season || 0}` : null;

const mediaKey = (item) => item?.external
  ? `tmdb:${item.mediaType || (item.type === 'series' ? 'tv' : 'movie')}:${item.tmdbId}`
  : String(item?.id);

const posterFromManifest = (item, manifest) => {
  // These two legacy-series posters are deliberately pinned to their bundled
  // files so stale remote metadata/cache entries cannot hide the local artwork.
  const pinned = {
    134: '134-cloak-and-dagger-s1.jpg',
    143: '143-cloak-and-dagger-s2.jpg',
    // Superman (2025): always use the verified bundled DC one-sheet, never
    // a stale TMDB/OMDb poster URL retained in local metadata.
    5022: '5022-superman-v2.jpg',
    65: '065-avengers-doomsday-original.jpg',
    65: '065-avengers-doomsday-original.jpg',
  }[Number(item?.id)];
  const value = pinned || manifest?.byId?.[String(item.id)] || manifest?.byTitle?.[item.title] || manifest?.[String(item.id)];
  if (!value) return '';
  return value.startsWith('http') ? value : assetUrl(`/posters/${value}`);
};

const getRoadmap = (item, items) => {
  if (!item || !items?.length) return null;
  const siblings = items
    .filter(candidate => item.seriesGroup
      ? candidate.seriesGroup === item.seriesGroup
      : item.tmdbId && item.type === 'series' && candidate.tmdbId === item.tmdbId && candidate.type === 'series')
    .sort((a, b) => a.order - b.order);
  if (siblings.length < 2) return null;
  const segments = [];
  const sequence = [];
  siblings.forEach((part, index) => {
    segments.push({ type: 'part', item: part, isActive: part.id === item.id });
    sequence.push(part);
    const next = siblings[index + 1];
    if (!next) return;
    const bridgeDef = STORY_BRIDGES.find(
      b => b.sourceId === part.id && b.targetId === next.id
    );
    const validBridgeIds = new Set(bridgeDef?.bridges?.map(b => b.id) || []);
    const interstitials = items
      .filter(candidate => validBridgeIds.has(candidate.id))
      .filter(candidate => {
        // Don't show bridge items that are already in the natural timeline between
        // source and target — the user already watches them in chronological order.
        return !(candidate.order > part.order && candidate.order < next.order);
      })
      .map(candidate => ({
        ...candidate,
        connectionNote: bridgeDef.bridges.find(b => b.id === candidate.id)?.note || null
      }))
      .sort((a, b) => a.order - b.order);
    if (interstitials.length) {
      segments.push({ type: 'interstitials', items: interstitials });
      sequence.push(...interstitials);
    }
  });
  const currentIndex = sequence.findIndex(candidate => candidate.id === item.id);
  return {
    segments,
    siblings,
    complete: siblings.filter(part => part.userStatus === 'watched').length,
    nextInSequence: sequence.slice(Math.max(currentIndex + 1, 0)).filter(candidate => candidate.userStatus !== 'watched' && candidate.userStatus !== 'dropped'),
  };
};

const readSavedState = () => {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
  } catch {
    return {};
  }
};

const enhance = (item, universe) => ({
  ...item,
  universe,
  runtime: item.runtime || (item.type === 'series' ? (item.episodes || 6) * 42 : item.type === 'special' ? 0 : 125 + (item.id % 42)),
  rating: item.rating || null,
  genres: item.type === 'series' ? ['Series', 'Action', 'Drama'] : item.type === 'special' ? ['Specials', 'Action', 'Adventure'] : ['Action', item.phase >= 4 ? 'Adventure' : 'Sci-fi', item.essential ? 'Essential' : 'Canon'],
  poster: item.poster || '',
  accent: universe === 'dc' ? dcPalette[(item.phase - 1) % dcPalette.length] : universe === 'xmen' ? xmenPalette[(item.phase - 1) % xmenPalette.length] : universe === 'sony' ? sonyPalette[(item.phase - 1) % sonyPalette.length] : marvelPalette[(item.phase - 1) % marvelPalette.length],
});

class JourneyChunkBoundary extends React.Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (this.state.failed) {
      return <section role="alert" className="journey-empty">
        <strong>Story Journey could not load.</strong>
        <span>The app shell is still available. Reload once to fetch the latest module.</span>
        <button type="button" onClick={() => window.location.reload()}>Reload Incursion</button>
      </section>;
    }
    return this.props.children;
  }
}

export default function App() {
  const saved = useMemo(readSavedState, []);
  const initialListParams = useMemo(() => new URLSearchParams(window.location.hash.includes('?') ? window.location.hash.slice(window.location.hash.indexOf('?') + 1) : ''), []);
  const [universe, setUniverse] = useState(() => initialListParams.get('universe') || saved.universe || 'marvel');
  const [query, setQuery] = useState('');
  const [focusListSearch, setFocusListSearch] = useState(false);
  const listSearchInputRef = useRef(null);
  const [externalSearchResults, setExternalSearchResults] = useState([]);
  const [externalSearchLoading, setExternalSearchLoading] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [sortOpen, setSortOpen] = useState(false);
  const [profileTab, setProfileTab] = useState('insights');
  const [statsUniverses, setStatsUniverses] = useState(['marvel', 'sony', 'xmen', 'dc']);
  const [statsUniverseMenuOpen, setStatsUniverseMenuOpen] = useState(false);
  // Show the native-to-web invitation once per installation, not once per session.
  // Mark it as seen immediately so navigating/remounting cannot show it again.
  const [websitePromptOpen, setWebsitePromptOpen] = useState(() => {
    if (!IS_NATIVE_APP) return false;
    try {
      if (localStorage.getItem('incursion-website-prompt-seen-v2') === '1') return false;
      localStorage.setItem('incursion-website-prompt-seen-v2', '1');
      return true;
    } catch { return false; }
  });
  const [quietBrowsingOn, setQuietBrowsingOn] = useState(() => {
    try { return localStorage.getItem('quiet-browsing') === '1'; } catch { return false; }
  });
  const [borderlessHeaderOn] = useState(true);
  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-header-surface', 'borderless');
    root.setAttribute('data-top-atmosphere', 'on');
    try { localStorage.setItem('borderless-header-style-v2', '1'); localStorage.setItem('top-atmosphere', '1'); } catch {}
  }, []);
  const [headerDesign, setHeaderDesign] = useState(() => {
    try { return localStorage.getItem('incursion-header-design') || 'cinematic'; } catch { return 'cinematic'; }
  });
  useEffect(() => {
    document.documentElement.setAttribute('data-header-design', headerDesign);
    try { localStorage.setItem('incursion-header-design', headerDesign); } catch {}
  }, [headerDesign]);
  useEffect(() => {
    let recoveryTimer = null;
    const root = document.documentElement;
    const beginRecovery = () => {
      if (recoveryTimer) window.clearTimeout(recoveryTimer);
      root.setAttribute('data-render-recovery', 'on');
      recoveryTimer = window.setTimeout(() => {
        root.removeAttribute('data-render-recovery');
        recoveryTimer = null;
      }, 850);
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') beginRecovery();
      else if (recoveryTimer) {
        window.clearTimeout(recoveryTimer);
        recoveryTimer = null;
      }
    };
    const onPageShow = (event) => { if (event.persisted) beginRecovery(); };
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('pageshow', onPageShow);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('pageshow', onPageShow);
      if (recoveryTimer) window.clearTimeout(recoveryTimer);
      root.removeAttribute('data-render-recovery');
    };
  }, []);
  useEffect(() => {
    if (!quietBrowsingOn) return undefined;
    const keepNavigationInTab = (event) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const anchor = event.target?.closest?.('a[target="_blank"]');
      if (!anchor || anchor.hasAttribute('download')) return;
      let destination;
      try { destination = new URL(anchor.href, window.location.href); } catch { return; }
      if (!/^https?:$/.test(destination.protocol) || destination.origin === window.location.origin) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      window.location.assign(destination.href);
    };
    document.addEventListener('click', keepNavigationInTab, true);
    return () => document.removeEventListener('click', keepNavigationInTab, true);
  }, [quietBrowsingOn]);
  const [installPromptEvent, setInstallPromptEvent] = useState(null);
  const [appInstalled, setAppInstalled] = useState(() => {
    try { return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true; } catch { return false; }
  });
  const [installDialogOpen, setInstallDialogOpen] = useState(false);
  const [installHelpOpen, setInstallHelpOpen] = useState(false);

  // Installation is intentionally user-initiated from Settings. Never interrupt
  // a first visit with an unsolicited modal; this also avoids an accessibility
  // failure caused by an unexpected dialog appearing after the page loads.
  useEffect(() => {
    const onBeforeInstall = (event) => {
      event.preventDefault();
      setInstallPromptEvent(event);
    };
    const onInstalled = () => {
      setAppInstalled(true);
      setInstallPromptEvent(null);
      setInstallDialogOpen(false);
      try { localStorage.setItem('incursion-pwa-installed', '1'); } catch {}
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    try {
      if (localStorage.getItem('incursion-pwa-installed') === '1') setAppInstalled(true);
    } catch {}
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const installApp = async () => {
    if (!installPromptEvent) {
      setInstallHelpOpen(true);
      return false;
    }
    try {
      installPromptEvent.prompt();
      const choice = await installPromptEvent.userChoice;
      if (choice?.outcome === 'accepted') {
        setInstallDialogOpen(false);
        setInstallPromptEvent(null);
        return true;
      }
      return false;
    } catch {
      setInstallHelpOpen(true);
      return false;
    }
  };
  const dismissInstallDialog = () => {
    setInstallDialogOpen(false);
    try { localStorage.setItem('incursion-pwa-intro-dismissed', '1'); } catch {}
  };

  // Fresh is the single supported interface; migrate any previous Classic choice.
  useEffect(() => {
    document.documentElement.setAttribute('data-ui', 'fresh');
    try { localStorage.setItem('ui-variant', 'fresh'); } catch {}
  }, []);

  // Give a single soft pulse when a scrollable surface reaches either edge.
  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return undefined;
    const touchDevice = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0);
    if (!touchDevice) return undefined;

    const edgeState = new WeakMap();
    let raf = 0;
    let pendingTargets = new Set();

    const resolveScroller = (target) => {
      if (target === document || target === document.documentElement || target === document.body || target === window) {
        return document.scrollingElement || document.documentElement;
      }
      return target && typeof target.scrollTop === 'number' ? target : null;
    };

    const checkEdges = () => {
      raf = 0;
      const targets = pendingTargets;
      pendingTargets = new Set();
      targets.forEach((target) => {
        const scroller = resolveScroller(target);
        if (!scroller) return;

        const top = Math.max(0, scroller.scrollTop || 0);
        const max = Math.max(0, scroller.scrollHeight - scroller.clientHeight);
        const atTop = top <= 3;
        const atEnd = max > 3 && top >= max - 12;
        const previous = edgeState.get(scroller) || { top: atTop, end: false };

        if (atTop && !previous.top) hapticScrollEdge();
        if (atEnd && !previous.end) hapticScrollEdge();
        edgeState.set(scroller, { top: atTop, end: atEnd });
      });
    };

    const onScroll = (event) => {
      pendingTargets.add(event.target);
      if (raf) return;
      raf = window.requestAnimationFrame(checkEdges);
    };

    document.addEventListener('scroll', onScroll, { passive: true, capture: true });
    return () => {
      document.removeEventListener('scroll', onScroll, true);
      if (raf) window.cancelAnimationFrame(raf);
    };
  }, []);

  const [selected, setSelected] = useState(null);
  const [listPreferences, setListPreferences] = useState(() => {
    const preferences = saved.listPreferences || {};
    const linkedUniverse = initialListParams.get('universe') || saved.universe || 'marvel';
    const linked = {};
    for (const key of ['sort', 'direction', 'genre', 'rating', 'age', 'type', 'phase']) {
      const value = initialListParams.get(key);
      if (value !== null) linked[{ sort: 'sortBy', direction: 'sortDirection', age: 'ageRatingFilter', type: 'typeFilter', phase: 'phaseFilter' }[key] || key] = key === 'rating' ? Number(value) || 0 : value;
    }
    return Object.keys(linked).length ? { ...preferences, [linkedUniverse]: { ...(preferences[linkedUniverse] || {}), ...linked } } : preferences;
  });
  const currentListPreferences = listPreferences[universe] || {};
  const genre = currentListPreferences.genre ?? (universe === 'marvel' ? saved.genre : 'All') ?? 'All';
  const rating = currentListPreferences.rating ?? (universe === 'marvel' ? saved.rating : 0) ?? 0;
  const ageRatingFilter = currentListPreferences.ageRatingFilter ?? (universe === 'marvel' ? saved.ageRatingFilter : 'All') ?? 'All';
  const legacySortBy = universe === 'marvel' && saved.sortBy === 'doomsday-secret-wars' ? 'secret-wars-prep' : saved.sortBy;
  const sortBy = currentListPreferences.sortBy ?? (universe === 'marvel' ? legacySortBy : 'order') ?? 'order';
  const sortDirection = currentListPreferences.sortDirection ?? 'asc';
  const typeFilter = currentListPreferences.typeFilter ?? (universe === 'marvel' ? saved.typeFilter : 'All') ?? 'All';
  const setListPreference = (key, value) => setListPreferences(current => ({
    ...current,
    [universe]: { ...(current[universe] || {}), [key]: value },
  }));
  const setGenre = value => setListPreference('genre', value);
  const setRating = value => setListPreference('rating', value);
  const setAgeRatingFilter = value => setListPreference('ageRatingFilter', value);
  const setSortBy = value => setListPreference('sortBy', value);
  const setSortDirection = value => setListPreference('sortDirection', value);
  const setTypeFilter = value => setListPreference('typeFilter', value);
  const [phaseFilters, setPhaseFilters] = useState(() => {
    const phase = initialListParams.get('phase');
    const linkedUniverse = initialListParams.get('universe') || saved.universe || 'marvel';
    return phase ? { marvel: 'All', sony: 'All', xmen: 'All', dc: 'All', [linkedUniverse]: phase } : { marvel: 'All', sony: 'All', xmen: 'All', dc: 'All' };
  });
  const phaseFilter = phaseFilters[universe] ?? 'All';
  const setPhaseFilter = useCallback((value) => setPhaseFilters(current => ({ ...current, [universe]: value })), [universe]);
  const [phaseMenuOpen, setPhaseMenuOpen] = useState(false);
  const phaseButtonRef = useRef(null);
  const [phaseMenuPosition, setPhaseMenuPosition] = useState({ top: 0, left: 0 });
  // Dismiss the portalled phase picker whenever the user taps outside it.
  useEffect(() => {
    if (!phaseMenuOpen) return undefined;
    const dismissOnOutsidePointer = (event) => {
      const target = event.target;
      if (phaseButtonRef.current?.contains(target)) return;
      if (target instanceof Element && target.closest('.header-phase-dropdown')) return;
      setPhaseMenuOpen(false);
    };
    const dismissOnEscape = (event) => {
      if (event.key === 'Escape') setPhaseMenuOpen(false);
    };
    document.addEventListener('pointerdown', dismissOnOutsidePointer, true);
    document.addEventListener('keydown', dismissOnEscape);
    return () => {
      document.removeEventListener('pointerdown', dismissOnOutsidePointer, true);
      document.removeEventListener('keydown', dismissOnEscape);
    };
  }, [phaseMenuOpen]);

  const [heroRotation] = useState(() => {
    try {
      const key = 'mcu-carousel-pool-rotation';
      const next = (Number(localStorage.getItem(key)) || 0) + 1;
      localStorage.setItem(key, String(next));
      return next - 1;
    } catch { return Math.floor(Date.now() / 86400000); }
  });
  const [section, setSection] = useState(() => {
    const pathSegments = window.location.pathname.split('/').filter(Boolean);
    const hasRoomInvite = pathSegments[0] === 'watch-room' || new URLSearchParams(window.location.search).has('room');
    const hashSection = parseHash().section;
    // The Watch Together screen is transient: never restore its create/join
    // launcher from a stale hash or saved UI section after a normal reload.
    // Actual room invitations remain supported through /watch-room or ?room=.
    if (hasRoomInvite) return 'watch-together';
    if (hashSection === 'watch-together' || saved.section === 'watch-together') return 'home';
    return hashSection || saved.section || 'home';
  });
  const [watchRoomActive, setWatchRoomActive] = useState(false);
  const [sectionDirection, setSectionDirection] = useState(1);
  useEffect(() => {
    if (section !== 'list' || !focusListSearch) return undefined;
    const frame = window.requestAnimationFrame(() => {
      listSearchInputRef.current?.focus({ preventScroll: true });
      setFocusListSearch(false);
    });
    return () => window.cancelAnimationFrame(frame);
  }, [section, focusListSearch]);


  const [navHoldIndex, setNavHoldIndex] = useState(null);
  const [navHolding, setNavHolding] = useState(false);
  const navRef = useRef(null);
  const navHoldTimer = useRef(null);
  const navDragRef = useRef(false);
  const navHoldIndexRef = useRef(null);
  const navSwallowClick = useRef(false);
  const navPointerStart = useRef(null);
  const navIndexOf = (clientX) => {
    const nav = navRef.current;
    if (!nav) return 0;
    const buttons = Array.from(nav.querySelectorAll('button'));
    let best = 0;
    let bestDistance = Infinity;
    buttons.forEach((button, i) => {
      const rect = button.getBoundingClientRect();
      const distance = Math.abs(clientX - (rect.left + rect.width / 2));
      if (distance < bestDistance) { bestDistance = distance; best = i; }
    });
    return best;
  };
  const clearNavHoldTimer = () => {
    if (navHoldTimer.current) { window.clearTimeout(navHoldTimer.current); navHoldTimer.current = null; }
  };
  const resetNavHold = () => {
    clearNavHoldTimer();
    navPointerStart.current = null;
    navDragRef.current = false;
    navHoldIndexRef.current = null;
    setNavHoldIndex(null);
    setNavHolding(false);
  };
  const handleNavPointerDown = (event) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    navPointerStart.current = { x: event.clientX, y: event.clientY };
    const startIndex = navIndexOf(event.clientX);
    const pointerId = event.pointerId;
    clearNavHoldTimer();
    navHoldTimer.current = window.setTimeout(() => {
      // Capture only once the hold is real: capturing on pointerdown retargets
      // the click to the nav and swallowed every plain tap.
      try { navRef.current?.setPointerCapture(pointerId); } catch (error) { /* capture is optional */ }
      navDragRef.current = true;
      navHoldIndexRef.current = startIndex;
      setNavHoldIndex(startIndex);
      setNavHolding(true);
      hapticTap();
    }, 190);
  };
  const handleNavPointerMove = (event) => {
    if (!navDragRef.current) {
      const start = navPointerStart.current;
      if (start && Math.abs(event.clientX - start.x) > 12) clearNavHoldTimer();
      return;
    }
    event.preventDefault();
    const index = navIndexOf(event.clientX);
    if (navHoldIndexRef.current !== index) {
      navHoldIndexRef.current = index;
      setNavHoldIndex(index);
      hapticTap();
    }
  };
  const handleNavPointerUp = (event) => {
    const wasHolding = navDragRef.current;
    clearNavHoldTimer();
    navPointerStart.current = null;
    if (!wasHolding) return;
    const index = navHoldIndexRef.current ?? navIndexOf(event.clientX);
    navSwallowClick.current = true;
    window.setTimeout(() => { navSwallowClick.current = false; }, 80);
    resetNavHold();
    const target = NAV_VISIBLE[index];
    if (target) navigateSection(target);
  };

  const navHidden = false;
  useLayoutEffect(() => {
    const scroller = document.scrollingElement;
    if (scroller) scroller.scrollTop = 0;
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
  }, [section]);

  const navigateSection = (requestedId) => {
    const id = requestedId;
    const from = NAV_VISIBLE.indexOf(section);
    const to = NAV_VISIBLE.indexOf(id);
    if (to !== -1 && from !== -1 && to !== from) setSectionDirection(to > from ? 1 : -1);
    setSection(id);
    // Reset synchronously; smooth scrolling made page changes feel delayed.
    if (typeof document !== 'undefined') {
      const scroller = document.scrollingElement;
      if (scroller) scroller.scrollTop = 0;
      document.documentElement.scrollTop = 0;
      document.body.scrollTop = 0;
    }
    if (id === 'home') setWatchItem(null);
  };
  const handleNavClick = (id) => {
    if (navSwallowClick.current) return;
    if (id === section) return;
    hapticTap(8);
    navigateSection(id);
  };
  useEffect(() => {
    if (!WATCH_ENABLED && section === 'watch') setSection('home');
  }, [section]);
  // :active sticks on touch hardware, so the press glow is driven by pointer
  // events with a hard cleanup: it always fades back on release.
  useEffect(() => {
    let pressed = null;
    let timer = null;
    const release = () => {
      if (timer) { window.clearTimeout(timer); timer = null; }
      if (!pressed) return;
      const node = pressed;
      pressed = null;
      node.classList.remove('is-pressed');
    };
    const handleDown = (event) => {
      const target = event.target;
      if (!target || typeof target.closest !== 'function') return;
      const node = target.closest('button, a, [role="button"], .movie-card, .list-row');
      if (!node || node.disabled) return;
      release();
      pressed = node;
      node.classList.add('is-pressed');
      timer = window.setTimeout(release, 520);
    };
    document.addEventListener('pointerdown', handleDown, true);
    document.addEventListener('pointerup', release, true);
    document.addEventListener('pointercancel', release, true);
    window.addEventListener('blur', release);
    return () => {
      document.removeEventListener('pointerdown', handleDown, true);
      document.removeEventListener('pointerup', release, true);
      document.removeEventListener('pointercancel', release, true);
      window.removeEventListener('blur', release);
      if (timer) window.clearTimeout(timer);
    };
  }, []);
  const [actions, setActions] = useState(saved.actions || {});
  const [posterMap, setPosterMap] = useState({});
  const [omdbVersion, setOmdbVersion] = useState(0);
  const [trailer, setTrailer] = useState(null);
  const [watchItem, setWatchItem] = useState(saved.watchItem || null);
  const [lastWatchItem, setLastWatchItem] = useState(saved.lastWatchItem || saved.watchItem || null);
  const [profileName, setProfileName] = useState(saved.profileName || '');
  const [profileAvatar, setProfileAvatar] = useState(() => { try { return localStorage.getItem('incursion-profile-avatar') || ''; } catch { return ''; } });
  const [authOpen, setAuthOpen] = useState(false);
  const [watchConfirmSkipped, setWatchConfirmSkipped] = useState(() => localStorage.getItem('watch-confirm-skipped') === '1');
  const [nativePlayer, setNativePlayer] = useState(false);
  const [adBlockerDismissed, setAdBlockerDismissed] = useState(() => localStorage.getItem('adblocker-dismissed') === '1');
  const [watchConfirmItem, setWatchConfirmItem] = useState(null); // { item, tmdbId, mediaType, onConfirm }
  const [warningToast, setWarningToast] = useState('');
  const { user, login, signup, logout: authLogout, resetPassword, updatePassword, configured, recovery } = useAuth();

  // Count only browsers that actually interact with the site. Do not create
  // visitor rows for crawlers, link previews, prerenders or passive page loads.
  // One registration per app session; the browser identity itself persists.
  useEffect(() => {
    if (!configured) return;
    let registered = false;
    const eventNames = ['pointerdown', 'keydown', 'touchstart'];
    const removeListeners = () => eventNames.forEach(name => window.removeEventListener(name, registerOnEngagement, true));
    const registerOnEngagement = async (event) => {
      if (registered || !event.isTrusted || document.visibilityState !== 'visible') return;
      registered = true;
      removeListeners();
      try {
        const visitor = getOrCreateTemporaryVisitor();
        const guest = getGuestIdentity();
        await supabasePublicRequest('/rest/v1/rpc/register_temporary_visitor', {
          method: 'POST',
          body: JSON.stringify({ p_visitor_id: visitor.id, p_token: visitor.token, p_display_name: guest.name }),
        });
      } catch (error) {
        console.warn('Temporary visitor registration failed:', error?.message || error);
      }
    };
    eventNames.forEach(name => window.addEventListener(name, registerOnEngagement, true));
    return removeListeners;
  }, [configured]);
  const { pushToCloud, pushBeforeLogout, lastSynced, syncing, conflict, resolveUseRemote, resolveKeepLocal, resolveMerge, toast } = useCloudSync(user, actions, profileName, setActions, setProfileName, watchItem, setWatchItem, profileAvatar, setProfileAvatar);
  useEffect(() => { try { if (profileAvatar) localStorage.setItem('incursion-profile-avatar', profileAvatar); else localStorage.removeItem('incursion-profile-avatar'); } catch {} }, [profileAvatar]);
  useEffect(() => { if (recovery) setAuthOpen(true); }, [recovery]);
  useEffect(() => { if (user?.displayName && !profileName) { try { if (localStorage.getItem(`incursion-profile-name-cleared:${user.id || 'local'}`) === '1') return; } catch {} setProfileName(user.displayName); } }, [user?.id, user?.displayName, profileName]);
  const showWarningToast = useCallback((item) => {
  const guidance = getTitleGuidance(item);
  if (!guidance) return;
  setWarningToast(`${guidance.label}: hidden until ${guidance.watchAfter || 'the title is watched'}.`);
    window.clearTimeout(showWarningToast.timer);
    showWarningToast.timer = window.setTimeout(() => setWarningToast(''), 5200);
  }, []);

  // Playback belongs to its own title/universe. Browsing another universe must not
  // invalidate or unmount the active watch session.
  const safeWatchItem = watchItem;

  // Auto-start watching from item-level deep link (e.g. #watch/iron-man) on mount
  useEffect(() => {
    const { section: s, slug } = parseHash();
    setQuery('');
    if (s === 'watch' && slug && allItems.length && !watchItem) {
      const found = allItems.find(i => slugifyPosterName(i.title) === slug);
      if (found) handleStartWatch(found, found.tmdbId || null, found.type === 'series' ? 'tv' : 'movie');
    }
    if (s === 'detail' && slug && allItems.length) {
      const found = allItems.find(i => slugifyPosterName(i.title) === slug);
      if (found) setSelected(found);
    }
  }, []);

  const allItems = useMemo(() => [...RAW.map(item => enhance(item, 'marvel')), ...DC_RAW.map(item => enhance(item, 'dc')), ...XMEN_RAW.map(item => enhance(item, 'xmen')), ...SONY_RAW.map(item => enhance(item, 'sony'))], []);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ universe, listPreferences, genre, rating, ageRatingFilter, sortBy, sortDirection, typeFilter, actions, section, watchItem, lastWatchItem, profileName }));
  }, [universe, listPreferences, genre, rating, ageRatingFilter, sortBy, sortDirection, typeFilter, actions, section, watchItem, lastWatchItem, profileName]);

  // Keep list sorting and filters in the shareable hash URL. replaceState avoids
  // adding a browser-history entry for every chip or sort change.
  useEffect(() => {
    if (section !== 'list') return;
    const params = new URLSearchParams();
    params.set('universe', universe);
    if (sortBy !== 'order') params.set('sort', sortBy);
    if (sortDirection !== 'asc') params.set('direction', sortDirection);
    if (genre !== 'All') params.set('genre', genre);
    if (rating > 0) params.set('rating', String(rating));
    if (ageRatingFilter !== 'All') params.set('age', ageRatingFilter);
    if (typeFilter !== 'All') params.set('type', typeFilter);
    if (phaseFilter !== 'All') params.set('phase', phaseFilter);
    const query = params.toString();
    const nextHash = query ? `#list?${query}` : '#list';
    if (window.location.hash !== nextHash) window.history.replaceState(window.history.state, '', nextHash);
  }, [section, universe, sortBy, sortDirection, genre, rating, ageRatingFilter, typeFilter, phaseFilter]);

  const initialRender = useRef(true);
  useEffect(() => {
    const hashed = parseHash().section;
    if (hashed !== section) {
      const target = section === 'watch' && safeWatchItem
        ? `#watch/${slugifyPosterName(safeWatchItem.item.title)}`
        : `#${section}`;
      if (initialRender.current) {
        window.history.replaceState(null, '', target);
        initialRender.current = false;
      } else {
        window.history.pushState(null, '', target);
      }
    }
  }, [section, safeWatchItem]);

  // Android/browser Back should dismiss an open menu or dialog before
  // navigating away from the current page.
  useEffect(() => {
    const dismissTopOverlay = (event) => {
      if (phaseMenuOpen || sortOpen || filtersOpen || statsUniverseMenuOpen) {
        // popstate has already consumed the current history entry. Restore the
        // current URL so the next Back press can continue normal navigation.
        window.history.pushState({ ...(window.history.state || {}), overlayDismissed: true }, '', window.location.href);
        if (phaseMenuOpen) setPhaseMenuOpen(false);
        else if (sortOpen) setSortOpen(false);
        else if (filtersOpen) setFiltersOpen(false);
        else if (statsUniverseMenuOpen) setStatsUniverseMenuOpen(false);
      }
    };
    window.addEventListener('popstate', dismissTopOverlay);
    return () => window.removeEventListener('popstate', dismissTopOverlay);
  }, [phaseMenuOpen, sortOpen, filtersOpen, statsUniverseMenuOpen]);

  useEffect(() => {
    const syncLocation = (event) => {
      const { section: s, slug } = parseHash();
      // An empty hash is the canonical Home route. This matters when the
      // browser Back button returns to the URL that existed before the app
      // first wrote a section hash (for example, opening Watch Together from Home).
      setSection(s || 'home');
      if (s === 'list') setQuery('');
      if (s === 'watch' && slug && allItems.length) {
        const found = allItems.find(i => slugifyPosterName(i.title) === slug);
        if (found) handleStartWatch(found, found.tmdbId || null, found.type === 'series' ? 'tv' : 'movie');
      }
      if (s === 'detail' && window.history.state?.detailItem) {
        // Preserve external calendar entries as well as catalogue titles across Back/Forward.
        setSelected(window.history.state.detailItem);
      } else if (s === 'detail' && slug && allItems.length) {
        const found = allItems.find(i => slugifyPosterName(i.title) === slug);
        setSelected(found || null);
      } else {
        setSelected(null);
      }
    };
    window.addEventListener('hashchange', syncLocation);
    window.addEventListener('popstate', syncLocation);
    return () => {
      window.removeEventListener('hashchange', syncLocation);
      window.removeEventListener('popstate', syncLocation);
    };
  }, []);

  useEffect(() => {
    fetch(assetUrl('posters/posters.json?v=20261225-legacy-marvel-series-posters'))
      .then(response => response.ok ? response.json() : {})
      .then(data => setPosterMap(data || {}))
      .catch(() => setPosterMap({}));
  }, []);

  // Shared enrichment: adds user state from actions to any item
  const enrichItem = useCallback((item) => {
    // Check cache first, then posterMap, then local poster
    let poster = item.poster;
    let rating = item.rating;
    
    // Always check cache for rating + poster metadata
    let imdbRating = null;
    let tomatoRating = null;
    let metaRating = null;
    let voteCount = null;
    const ck = metadataCacheKey(item) || `omdb:${item.id}`;
    const cached = getFromCache(ck);
    if (cached) {
      if (!poster && cached.poster) poster = cached.poster;
      if (cached.rating) rating = cached.rating;
      if (cached.imdbRating) imdbRating = cached.imdbRating;
      if (cached.tomatoRating) tomatoRating = cached.tomatoRating;
      if (cached.metaRating) metaRating = cached.metaRating;
      if (cached.voteCount) voteCount = cached.voteCount;
    }
    
    // Prefer bundled artwork whenever the manifest has it. Cached TMDB URLs can
    // be stale, slower, or unavailable; all mapped local poster files are shipped
    // with the app and should render immediately (including Sony's Raimi films).
    const bundledPoster = posterFromManifest(item, posterMap);
    if (bundledPoster) poster = bundledPoster;

    const key = mediaKey(item);
    const action = actions[key] || actions[item.id] || {};
    const mapRating = posterMap?.ratings?.[String(item.id)];
    if (mapRating) rating = mapRating;

    return {
      ...item,
      poster,
      userStatus: action.status || 'unwatched',
      bookmarked: Boolean(action.bookmarked),
      watchStartedAt: action.watchStartedAt || null,
      watchedDuration: action.watchedDuration || 0,
      watchedEpisodes: action.watchedEpisodes || [],
      rating,
      imdbRating,
      tomatoRating,
      metaRating,
      voteCount,
    };
  }, [actions, posterMap, omdbVersion]);

  // Enrich each title once per data change. Search/filter keystrokes now work
  // against this in-memory snapshot instead of repeatedly parsing localStorage
  // metadata for every title.
  const universeItems = useMemo(
    () => allItems.filter(item => item.universe === universe),
    [allItems, universe],
  );
  const enrichedItems = useMemo(
    () => universeItems.map(enrichItem),
    [universeItems, enrichItem],
  );
  const allEnrichedItems = useMemo(() => allItems.map(enrichItem), [allItems, enrichItem]);

  const profileSettingsSearch = section === 'profile' && profileTab === 'settings';
  const activeItems = useMemo(() => {
    const activeQuery = section === 'list' ? query : '';
    const normalizedQuery = activeQuery.trim().toLowerCase();    const genreLower = genre.toLowerCase();
    const effectiveRating = (item) => Number(item.rating) || Number(item.imdbRating) || 0;
    const sourceItems = sortBy === 'doomsday-countdown' || sortBy === 'secret-wars-prep' ? allEnrichedItems : enrichedItems;
    const sorted = sourceItems.filter(item => {
      if (normalizedQuery && !item.title.toLowerCase().includes(normalizedQuery)) return false;
      if (genre !== 'All' && !item.genres.includes(genre) && item.type !== genreLower) return false;
      if (ageRatingFilter !== 'All' && (item.ageRating || (item.type === 'series' || item.type === 'special' ? 'TV-14' : 'PG-13')) !== ageRatingFilter) return false;
      if ((section === 'list' || section === 'watch') && sortBy !== 'doomsday-countdown' && sortBy !== 'secret-wars-prep' && phaseFilter !== 'All' && String(item.phase || '') !== String(phaseFilter)) return false;
      if (typeFilter === 'Movies' && item.type !== 'film') return false;
      if (typeFilter === 'Series' && item.type !== 'series') return false;
      if (typeFilter === 'Specials' && item.type !== 'special') return false;
      if (sortBy === 'doomsday-countdown' && !DOOMSDAY_COUNTDOWN_TITLES.has(item.title) && !(item.universe === 'xmen' && DOOMSDAY_COUNTDOWN_XMEN_TITLES.has(item.title))) return false;
      if (sortBy === 'secret-wars-prep' && !SECRET_WARS_PREP_TITLES.has(item.title)) return false;
      if (sortBy === 'essential' && !item.essential) return false;
      return effectiveRating(item) >= rating;
    });
    const timelineRank = (item) => {
      if (sortBy === 'chronological') return Number(item.storyYear || item.year || 9999) * 1000 + item.order;
      if (sortBy === 'doomsday-countdown') return item.universe === 'xmen' ? (DOOMSDAY_COUNTDOWN_XMEN_ORDER.get(item.title) ?? 99999) : (DOOMSDAY_COUNTDOWN_ORDER.get(item.title) ?? 99999);
      if (sortBy === 'secret-wars-prep') return SECRET_WARS_PREP_ORDER.get(item.title) ?? 99999;
      return item.order;
    };
    const dir = sortDirection === 'asc' ? 1 : -1;
    sorted.sort((a, b) => {
      if (sortBy === 'phase') return ((Number(a.phase) || 99) - (Number(b.phase) || 99)) * dir;
      if (sortBy === 'release') { const releaseRank = item => item.releaseDate ? Date.parse(item.releaseDate) : (Number(item.year) || 9999) * 10000; return (releaseRank(a) - releaseRank(b)) * dir || ((Number(a.order) || 0) - (Number(b.order) || 0)) * dir; }
      if (sortBy === 'year') return ((Number(a.year) || 9999) - (Number(b.year) || 9999)) * dir;
      if (sortBy === 'title') return a.title.localeCompare(b.title) * dir;
      if (sortBy === 'rating') return (effectiveRating(a) - effectiveRating(b)) * dir;
      if (sortBy === 'imdb') return ((Number(a.imdbRating) || 0) - (Number(b.imdbRating) || 0)) * dir;
      if (sortBy === 'tomato') return ((parseInt(a.tomatoRating) || 0) - (parseInt(b.tomatoRating) || 0)) * dir;
      if (sortBy === 'meta') return ((parseInt(a.metaRating) || 0) - (parseInt(b.metaRating) || 0)) * dir;
      if (sortBy === 'popularity') return ((Number(a.voteCount) || 0) - (Number(b.voteCount) || 0)) * dir;
      return (timelineRank(a) - timelineRank(b)) * dir;
    });
    return sorted;
  }, [enrichedItems, allEnrichedItems, universe, query, section, genre, rating, ageRatingFilter, sortBy, sortDirection, phaseFilter, typeFilter]);

  // Unfiltered items (no search/filter) for WatchPage/WatchBrowse suggestions
  const roadmapItems = useMemo(() => {
    const sorted = [...enrichedItems];
    sorted.sort((a, b) => a.order - b.order);
    return sorted;
  }, [enrichedItems]);

  const unfilteredItems = useMemo(
    () => roadmapItems,
    [roadmapItems],
  );

  const failedRef = useRef(new Set());
  const posterFetchInFlightRef = useRef(new Set());

  // Keep a ref of all known titles/TMDB IDs for deduplication
  const knownItemsRef = useRef({ titles: new Set(), tmdbIds: new Set() });
  useEffect(() => {
    const titles = new Set(allItems.map(i => i.title.toLowerCase()));
    const tmdbIds = new Set(allItems.filter(i => i.tmdbId).map(i => i.tmdbId));
    knownItemsRef.current = { titles, tmdbIds };
  }, [allItems]);

  // Search is a List-page tool only. Leaving List cancels and clears it.
  useEffect(() => {
    if (section !== 'list' || !query || query.length < 2) {
      setExternalSearchResults([]);
      setExternalSearchLoading(false);
      return undefined;
    }

    let cancelled = false;
    setExternalSearchLoading(true);
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(apiUrl(`/api/tmdb/search?q=${encodeURIComponent(query)}`));
        if (!response.ok) throw new Error('TMDB search failed');
        const data = await response.json();
        if (cancelled) return;
        const { titles, tmdbIds } = knownItemsRef.current;
        const filtered = (data.results || []).filter(r => {
          const titleMatch = r.title?.toLowerCase();
          return !titles.has(titleMatch) && !tmdbIds.has(r.id);
        });
        setExternalSearchResults(filtered);
      } catch (error) {
        if (!cancelled) {
          console.error('External search error:', error);
          setExternalSearchResults([]);
        }
      } finally {
        if (!cancelled) setExternalSearchLoading(false);
      }
    }, 300);

    return () => { cancelled = true; clearTimeout(timer); };
  }, [query, section]);

  // Clear expired cache entries and failed items on mount to retry posters
  useEffect(() => {
    clearExpiredCache();
    failedRef.current.clear(); // Retry failed items on remount
  }, []);

  useEffect(() => {
    // Offline (or a flaky APK connection) — keep the bundled posters we already
    // have instead of burning through requests and marking titles as failed.
    if (isOffline()) return undefined;
    const missing = activeItems.filter(item => {
      const title = String(item.title || '').trim();
      // Announced placeholders have no stable TMDB identity. Never spend
      // background requests guessing artwork for titles that do not exist yet.
      if (!item.tmdbId || !title || /\buntitled\b|^tba$/i.test(title)) return false;
      const cached = getFromCache(metadataCacheKey(item));
      return !item.poster && !cached?.poster && !posterFromManifest(item, posterMap)
        && !failedRef.current.has(item.id) && !posterFetchInFlightRef.current.has(item.id);
    });
    
    if (!missing.length) return;
    let cancelled = false;
    const batchSize = 4;
    
    const fetchBatch = async (startIndex) => {
      if (cancelled || startIndex >= missing.length) return;
      const batch = missing.slice(startIndex, startIndex + batchSize);
      batch.forEach(item => posterFetchInFlightRef.current.add(item.id));

      const results = await Promise.allSettled(batch.map(async (item) => {
        // Prefer description endpoint for comprehensive metadata
        const params = new URLSearchParams({ title: item.title, year: String(item.year || '') });
        if (item.tmdbId) params.set('tmdbId', String(item.tmdbId));
        params.set('mediaType', item.type === 'series' ? 'tv' : 'movie');
        if (item.season) params.set('season', String(item.season));
        
        try {
          // First try the stored TMDB ID. If that ID is stale or invalid, retry
          // by title/year instead of marking the title as permanently poster-less.
          let data = null;
          const response = await fetch(apiUrl(`/api/tmdb/description?${params.toString()}`));
          if (response.ok) data = await response.json();

          if ((!data?.success || !data?.poster) && item.tmdbId) {
            const titleParams = new URLSearchParams({
              title: item.title,
              year: String(item.year || ''),
              mediaType: item.type === 'series' ? 'tv' : 'movie',
            });
            if (item.season) titleParams.set('season', String(item.season));
            const titleResponse = await fetch(apiUrl(`/api/tmdb/description?${titleParams.toString()}`));
            if (titleResponse.ok) {
              const titleData = await titleResponse.json();
              if (titleData?.success && titleData?.poster) data = titleData;
            }
          }

          if (data?.success && data?.poster) return data;

          // Final fallback: use TMDB multi-search and choose the matching media
          // type/year rather than blindly taking the first result.
          console.log(`[v0] Fallback search for ${item.title} (no poster from description)`);
          const searchParams = new URLSearchParams({ q: item.title });
          const searchResponse = await fetch(apiUrl(`/api/tmdb/search?${searchParams.toString()}`));
          if (!searchResponse.ok) {
            console.warn(`[v0] Search fallback failed for ${item.title}: ${searchResponse.status}`);
            return null;
          }

          const searchData = await searchResponse.json();
          const results = searchData.results || [];
          const expectedType = item.type === 'series' ? 'tv' : 'movie';
          const typed = results.filter(result => result.type === expectedType);
          const normalizedTitle = value => String(value || '').toLowerCase().replace(/[^a-z0-9]+/g, '');
          const expectedTitle = item.title.replace(/\s+S\d+$/i, '');
          // Require an exact title match; year or result order alone can attach
          // unrelated artwork to a catalogue entry.
          const result = typed.find(candidate => normalizedTitle(candidate.title) === normalizedTitle(expectedTitle));

          if (result?.poster) {
            console.log(`[v0] Found poster via search fallback for ${item.title}`);
            return {
              success: true,
              poster: result.poster,
              backdrop: result.backdrop,
              overview: result.overview,
              rating: result.rating,
              releaseDate: result.year,
              mediaType: result.type,
              tmdbId: result.id,
            };
          }

          return null;
        } catch (err) {
          console.error(`[v0] Poster fetch error for ${item.title}:`, err.message);
          return null;
        }
      }));
      
      // Let requests populate the shared map even when StrictMode replays this
      // effect; the in-flight set prevents the replay from duplicating a batch.
      batch.forEach(item => posterFetchInFlightRef.current.delete(item.id));
      {
        const updates = {};
        const failed = [];
        
        results.forEach((result, i) => {
          const item = batch[i];
          if (result.status === 'fulfilled' && result.value && !result.value.error) {
            const data = result.value;
            if (data.success && data.poster) {
              updates[item.id] = data.poster;
              if (data.rating) updates[`rating_${item.id}`] = Number(data.rating);
              
              // Cache the metadata - use provided tmdbId or item's tmdbId
              const cacheKey = metadataCacheKey({ tmdbId: item.tmdbId || data.tmdbId, season: item.season });
              if (cacheKey) {
                const existing = getFromCache(cacheKey) || {};
                const hadImdb = !!existing.imdbRating;
                setCache(cacheKey, {
                  ...existing,
                  poster: data.poster,
                  backdrop: data.backdrop,
                  overview: data.overview,
                  rating: data.rating,
                  imdbId: data.imdbId || existing.imdbId,
                  voteCount: data.voteCount || existing.voteCount || 0,
                  releaseDate: data.releaseDate,
                  mediaType: data.mediaType,
                });
              
              console.log(`[v0] Successfully fetched poster for ${item.title}`);
              
              // Fire-and-forget: fetch IMDb rating from OMDb (only if not already cached)
              if (!hadImdb) {
                const omdbParams = new URLSearchParams({ title: item.title, year: String(item.year || '') });
                if (data.imdbId) omdbParams.set('imdbId', data.imdbId);
                fetch(apiUrl(`/api/omdb/rating?${omdbParams.toString()}`))
                  .then(r => r.json())
                  .then(omdb => {
                    if (omdb.rating || omdb.tomatoRating || omdb.metaRating) {
                      const cur = getFromCache(cacheKey) || {};
                      setCache(cacheKey, { ...cur, imdbRating: omdb.rating, tomatoRating: omdb.tomatoRating || cur.tomatoRating, metaRating: omdb.metaRating ? String(parseInt(omdb.metaRating)) : (cur.metaRating || '') });
                      setOmdbVersion(v => v + 1);
                    }
                  })
                  .catch(() => {});
              }
              }
            } else {
              console.warn(`[v0] No poster found for ${item.title} (error: ${data.error || 'no poster_path'})`);
              failed.push(item.id);
            }
          } else {
            console.warn(`[v0] Poster fetch failed for ${item.title} (status: ${result.status})`);
            failed.push(item.id);
          }
        });
        
        failed.forEach(id => failedRef.current.add(id));
        if (Object.keys(updates).length) setPosterMap(prev => ({ ...prev, ...updates }));
        if (!cancelled) fetchBatch(startIndex + batchSize);
      }
    };
    
    fetchBatch(0);
    return () => { cancelled = true; };
  }, [activeItems, posterMap]);

  // Build a rotating pool, but always present its titles in the universe's
  // actual viewing-order sequence. Series seasons share one pool slot so the
  // same show cannot dominate the carousel with Season 1, Season 2, etc.
  const heroItems = useMemo(() => {
    const timelineSort = (a, b) =>
      (Number(a.order) || 0) - (Number(b.order) || 0) ||
      (Number(a.year) || 0) - (Number(b.year) || 0) ||
      String(a.title || '').localeCompare(String(b.title || ''));

    const catalogue = allItems
      .filter(item => item.universe === universe)
      .map(enrichItem)
      .sort(timelineSort);
    if (!catalogue.length) return [];

    const available = catalogue.filter(item => item.userStatus !== 'watched' && item.userStatus !== 'dropped');
    const candidates = available.length >= 4 ? available : catalogue;
    const score = (item) => (Number(item.rating) || 0) * 1000 + Math.log10((Number(item.voteCount) || 0) + 1) * 100;
    const popularity = [...candidates].sort((a, b) =>
      (Number(b.voteCount) || 0) - (Number(a.voteCount) || 0) || score(b) - score(a) || timelineSort(a, b)
    );
    const bestSeries = candidates.filter(item => item.type === 'series')
      .sort((a, b) => score(b) - score(a) || timelineSort(a, b));
    const watchedHistory = catalogue.filter(item => item.userStatus === 'watched');
    const genreCounts = new Map();
    watchedHistory.forEach(item => (item.genres || []).forEach(value => {
      if (value && value !== 'Essential' && value !== 'Canon' && value !== 'Series') {
        genreCounts.set(value, (genreCounts.get(value) || 0) + 1);
      }
    }));
    const preferredGenres = [...genreCounts.entries()].sort((a, b) => b[1] - a[1]).map(([value]) => value);
    const personalized = [...candidates].sort((a, b) => {
      const affinity = (item) => (item.genres || []).reduce((sum, value) => {
        const rank = preferredGenres.indexOf(value);
        return sum + (rank < 0 ? 0 : preferredGenres.length - rank);
      }, 0);
      return affinity(b) - affinity(a) || score(b) - score(a) || timelineSort(a, b);
    });
    const essential = [...candidates].filter(item => item.essential).sort((a, b) => score(b) - score(a) || timelineSort(a, b));
    const continueWatching = [...candidates].filter(item => item.userStatus === 'watching');
    const nextUnwatched = [...candidates].filter(item => item.userStatus === 'unwatched');
    const rotations = [
      [...popularity.slice(0, 5), ...popularity.slice(5)],
      [...bestSeries, ...popularity],
      [...personalized, ...continueWatching, ...popularity],
      [...essential, ...popularity],
      [...continueWatching, ...nextUnwatched, ...popularity],
    ];
    const ordered = rotations[heroRotation % rotations.length];
    const unique = [];
    const seenIds = new Set();
    const seenSeries = new Set();
    for (const item of ordered) {
      if (!item || seenIds.has(item.id)) continue;
      seenIds.add(item.id);
      if (item.type === 'series') {
        const normalizedTitle = String(item.title || '')
          .toLowerCase()
          .normalize('NFKD')
          .replace(/[’']/g, '')
          .replace(/\b(?:season|series)\s*\d+.*$/i, '')
          .replace(/\bs\s*\d{1,2}\b.*$/i, '')
          .replace(/\b(?:episodes?|eps?)\s*\d+.*$/i, '')
          .replace(/\s*[|:–-]\s*(?:episodes?|eps?).*$/i, '')
          .replace(/[^a-z0-9]+/g, ' ')
          .replace(/\s+/g, ' ')
          .trim();
        // Avoid broad franchise tags: they can merge different shows.
        const seriesKey = normalizedTitle;
        if (seenSeries.has(seriesKey)) continue;
        seenSeries.add(seriesKey);
      }
      unique.push(item);
      if (unique.length >= 24) break;
    }

    // Rotation chooses the mix; timeline order determines how that mix is shown.
    return unique.sort(timelineSort);
  }, [allItems, universe, enrichItem, heroRotation]);

  // Keep the home rail datasets stable between unrelated UI updates. This avoids
  // rebuilding large arrays (and waking every rail) during carousel/header work.
  const homeUpNextItems = useMemo(() => activeItems.filter(item => item.userStatus === 'unwatched').slice(0, 10), [activeItems]);
  const homeEssentialItems = useMemo(() => activeItems.filter(item => item.essential), [activeItems]);
  const homeRecentlyWatchedItems = useMemo(() => activeItems.filter(item => item.userStatus === 'watched').slice(-24).reverse(), [activeItems]);
  const homeContinueWatchingItems = useMemo(() => activeItems.filter(item => item.userStatus === 'watching'), [activeItems]);

  // Fetch OMDb ratings (IMDb, Rotten Tomatoes, Metacritic) for ALL items
  // Items visible on screen are prioritised so the ratings users see populate first.
  const omdbFetchedRef = useRef(new Set());
  const omdbInFlightRef = useRef(new Map());
  const fetchOmdbForItem = useCallback(async (item) => {
    const ck = metadataCacheKey(item) || `omdb:${item.id}`;
    const cached = getFromCache(ck) || {};
    if (cached.imdbRating || cached.tomatoRating || cached.metaRating) return cached;
    if (omdbFetchedRef.current.has(ck)) return cached;
    if (omdbInFlightRef.current.has(ck)) return omdbInFlightRef.current.get(ck);

    const request = (async () => {
      try {
        const omdbParams = new URLSearchParams({ title: item.title, year: String(item.year || '') });
        if (cached.imdbId) omdbParams.set('imdbId', cached.imdbId);
        const response = await fetch(apiUrl(`/api/omdb/rating?${omdbParams.toString()}`));
        // Avoid repeating empty/rate-limited responses during this session.
        omdbFetchedRef.current.add(ck);
        if (!response.ok) return cached;
        const omdb = await response.json();
        if (!(omdb.rating || omdb.tomatoRating || omdb.metaRating)) return cached;
        const next = {
          ...getFromCache(ck),
          imdbRating: omdb.rating || cached.imdbRating,
          tomatoRating: omdb.tomatoRating || cached.tomatoRating,
          metaRating: omdb.metaRating ? String(parseInt(omdb.metaRating)) : (cached.metaRating || ''),
        };
        setCache(ck, next);
        setOmdbVersion(v => v + 1);
        return next;
      } catch {
        return cached;
      } finally {
        omdbInFlightRef.current.delete(ck);
      }
    })();
    omdbInFlightRef.current.set(ck, request);
    return request;
  }, []);
  useEffect(() => {
    // A detail view always wins. Its dedicated effect below requests that title
    // immediately; background catalogue work resumes when the detail view closes.
    if (selected) return;
    // Build a priority-ordered list: items likely on screen come first so they get
    // their ratings before off-screen items further down the timeline.
    const seen = new Set();
    const ordered = [];
    const gather = (items) => {
      for (const item of items) {
        if (!seen.has(item.id)) { seen.add(item.id); ordered.push(item); }
      }
    };

    // Prioritise Avengers: Doomsday so its live critic/audience ratings are
    // requested even when the catalogue contains more than the first 24 titles.
    gather(allItems.filter(item => /avengers:\s*doomsday/i.test(item.title || '')));

    if (section === 'home') {
      gather(heroItems);                                                        // Hero carousel
      gather(homeContinueWatchingItems);              // Continue watching
      gather(homeEssentialItems);                              // Essential picks
      gather(activeItems);                                                      // Everything else
    } else {
      gather(activeItems);
    }

    const needRatings = ordered.filter(item => {
      const ck = metadataCacheKey(item) || `omdb:${item.id}`;
      if (omdbFetchedRef.current.has(ck)) return false;
      const cached = getFromCache(ck);
      return !cached || (!cached.imdbRating && !cached.tomatoRating && !cached.metaRating);
    }).slice(0, 24);
    if (!needRatings.length) return;
    let cancelled = false;
    const fetchOmdbBatch = async (idx) => {
      if (cancelled) return;
      if (idx >= needRatings.length) {
        // Re-enrich the catalogue once after the full queue, not after every
        // six-title batch. Avoid repeated full-catalogue work during scrolling.
        setOmdbVersion(v => v + 1);
        return;
      }
      // A little more parallelism makes visible ratings populate quickly without
      // flooding the OMDb proxy with one request per title at once.
      const batch = needRatings.slice(idx, idx + 6);
      await Promise.allSettled(batch.map(item => fetchOmdbForItem(item)));
      if (!cancelled) fetchOmdbBatch(idx + 6);
    };
    fetchOmdbBatch(0);
    return () => { cancelled = true; };
  }, [activeItems, section, heroItems, selected, fetchOmdbForItem]);
  const genres = ['All', ...Array.from(new Set(enrichedItems.flatMap(item => item.genres || []))).sort((a, b) => a.localeCompare(b))];
  const profileItems = useMemo(() => allItems.map(enrichItem), [allItems, enrichItem]);
  const profileWatchingItem = profileItems.find(item => item.userStatus === 'watching');
  const profileNextUpItem = profileItems.find(item => item.userStatus !== 'watched' && item.userStatus !== 'dropped') || profileItems[0];
  // Scope every Insights calculation to the universes currently selected.
  const selectedStatsItems = useMemo(
    () => allItems.filter(item => statsUniverses.includes(item.universe)).map(enrichItem),
    [allItems, enrichItem, statsUniverses],
  );
  const externalTrackedItems = useMemo(() => Object.entries(actions)
    .filter(([key, action]) => key.startsWith('tmdb:') && action.media && statsUniverses.includes(action.media.universe))
    .map(([, action]) => enrichItem({ ...action.media, external: true })), [actions, enrichItem, statsUniverses]);
  const analyticsItems = useMemo(() => [...selectedStatsItems, ...externalTrackedItems], [selectedStatsItems, externalTrackedItems]);

  const stats = useMemo(() => {
    const total = analyticsItems.length;
    const watched = analyticsItems.filter(item => item.userStatus === 'watched').length;
    const watching = analyticsItems.filter(item => item.userStatus === 'watching').length;
    const dropped = analyticsItems.filter(item => item.userStatus === 'dropped').length;
    const unwatched = analyticsItems.filter(item => item.userStatus === 'unwatched').length;
    const bookmarked = analyticsItems.filter(item => item.bookmarked).length;
    const watchedMinutes = analyticsItems.filter(item => item.userStatus === 'watched').reduce((sum, i) => sum + (i.runtime || 0), 0);
    const watchedHours = Math.floor(watchedMinutes / 60);
    const watchedTime = watchedHours >= 1 ? `${watchedHours}h ${watchedMinutes % 60}m` : `${watchedMinutes}m`;
    const watchedByOrder = analyticsItems.filter(item => item.userStatus === 'watched').map(i => i.order).sort((a, b) => a - b);
    let streak = 0, best = 0;
    for (let i = 0; i < watchedByOrder.length; i++) {
      if (i === 0 || watchedByOrder[i] === watchedByOrder[i - 1] + 1) streak++;
      else streak = 1;
      if (streak > best) best = streak;
    }
    return { total, watched, watching, dropped, unwatched, bookmarked, percent: total ? Math.round((watched / total) * 100) : 0, watchedMinutes, watchedTime, streak: best };
  }, [analyticsItems]);
  const profileStats = useMemo(() => {
    const items = profileItems;
    const total = items.length;
    const watched = items.filter(item => item.userStatus === 'watched').length;
    const watching = items.filter(item => item.userStatus === 'watching').length;
    const dropped = items.filter(item => item.userStatus === 'dropped').length;
    const unwatched = items.filter(item => item.userStatus === 'unwatched').length;
    const bookmarked = items.filter(item => item.bookmarked).length;
    const watchedMinutes = items.filter(item => item.userStatus === 'watched').reduce((sum, item) => sum + (item.runtime || 0), 0);
    const watchedHours = Math.floor(watchedMinutes / 60);
    const watchedTime = watchedHours >= 1 ? String(watchedHours) + 'h ' + String(watchedMinutes % 60) + 'm' : String(watchedMinutes) + 'm';
    const watchedByOrder = items.filter(item => item.userStatus === 'watched').map(item => item.order).sort((a, b) => a - b);
    let streak = 0, best = 0;
    for (let i = 0; i < watchedByOrder.length; i++) {
      if (i === 0 || watchedByOrder[i] === watchedByOrder[i - 1] + 1) streak++;
      else streak = 1;
      if (streak > best) best = streak;
    }
    return { total, watched, watching, dropped, unwatched, bookmarked, percent: Math.round((watched / total) * 100), watchedMinutes, watchedTime, streak: best };
  }, [profileItems]);

  const updateAction = useCallback((item, patch) => setActions(prev => {
    const key = mediaKey(item);
    const media = item.external ? {
      id: item.id,
      external: true,
      title: item.title,
      type: item.type,
      mediaType: item.mediaType,
      tmdbId: item.tmdbId,
      poster: item.poster,
      backdrop: item.backdrop,
      year: item.year,
      rating: item.rating,
      runtime: item.runtime,
      genres: item.genres || [],
      desc: item.desc || item.overview,
      universe: item.universe,
      accent: item.accent,
    } : prev[key]?.media;
    return { ...prev, [key]: { ...(prev[key] || prev[item.id] || {}), ...(media ? { media } : {}), ...patch } };
  }), []);
  const setStatus = useCallback((item, status) => {
    if (status === 'watched') hapticSuccess(); else hapticSelect();
    updateAction(item, { status });
  }, [updateAction]);
  const toggleWatched = (item) => setStatus(item, item.userStatus === 'watched' ? 'unwatched' : 'watched');
  const togglePhaseWatched = (phase) => {
  const phaseItems = allItems
    .filter(item => item.universe === universe && String(item.phase) === String(phase))
    .map(enrichItem);
  const shouldWatch = phaseItems.some(item => item.userStatus !== 'watched');
  setActions(prev => phaseItems.reduce((next, item) => {
    const key = mediaKey(item);
    const existing = next[key] || next[item.id] || {};
    return { ...next, [key]: { ...existing, status: shouldWatch ? 'watched' : 'unwatched' } };
  }, { ...prev }));
  };
  const toggleBookmark = useCallback((item) => {
    const next = !item.bookmarked;
    if (next) hapticSuccess(); else hapticTap();
    updateAction(item, { bookmarked: next });
  }, [updateAction]);
  const selectItem = useCallback((item) => {
    if (item) {
      setSelected(item);
      const nextHash = `#detail--${slugifyPosterName(item.title)}`;
      if (window.location.hash !== nextHash) {
        window.history.pushState({ detail: true, detailItem: item, returnHash: window.location.hash || `#${section}` }, '', nextHash);
      } else {
        window.history.replaceState({ ...(window.history.state || {}), detail: true, detailItem: item }, '', nextHash);
      }
      return;
    }
    // Closing a detail view should return to the exact page/filter state that opened it.
    if (window.history.state?.detail) {
      window.history.back();
      return;
    }
    setSelected(null);
    if (parseHash().section === 'detail') window.history.replaceState(null, '', `#${section}`);
  }, [section]);
  const selectedItem = selected ? (activeItems.find(item => item.id === selected.id) || enrichItem(selected)) : null;
  useEffect(() => {
    if (!selectedItem) return;
    const ck = metadataCacheKey(selectedItem) || `omdb:${selectedItem.id}`;
    const cached = getFromCache(ck) || {};
    if (cached.imdbRating || cached.tomatoRating || cached.metaRating) return;
    // The detail view is the highest-priority rating request; cached values render
    // immediately through enrichItem while this request fills any missing ratings.
    fetchOmdbForItem(selectedItem);
  }, [selectedItem?.id, selectedItem?.tmdbId, selectedItem?.year, selectedItem?.title, fetchOmdbForItem]);
  const journeyItems = useMemo(() => {
    const merged = new Map();
    allItems.map(enrichItem).forEach(item => merged.set(mediaKey(item), item));
    Object.entries(actions).forEach(([key, action]) => {
      if (!key.startsWith('tmdb:') || !action?.media) return;
      const item = enrichItem({ ...action.media, external: true });
      merged.set(mediaKey(item), { ...item, userStatus: action.status || item.userStatus || 'unwatched', bookmarked: Boolean(action.bookmarked) });
    });
    return [...merged.values()];
  }, [allItems, enrichItem, actions]);
  // Freeze the page behind the detail dialog while it is open (declared here
  // because it depends on selectedItem, which does not exist higher up).
  useEffect(() => {
    if (!selectedItem) return undefined;
    const body = document.body;
    const previousOverflow = body.style.overflow;
    const previousPadding = body.style.paddingRight;
    const gutter = window.innerWidth - document.documentElement.clientWidth;
    body.style.overflow = 'hidden';
    if (gutter > 0) body.style.paddingRight = `${gutter}px`;
    return () => {
      body.style.overflow = previousOverflow;
      body.style.paddingRight = previousPadding;
    };
  }, [selectedItem]);
  const nextUp = roadmapItems.find(item => item.userStatus !== 'watched' && item.userStatus !== 'dropped') || roadmapItems[0];
  const [homeHeroArtwork, setHomeHeroArtwork] = useState(() => {
    let index = saved.heroIndex || 0;
    try { index = Number(localStorage.getItem('mcu-home-hero-index')) || index; } catch {}
    const featured = heroItems[index % Math.max(heroItems.length, 1)] || heroItems[0];
    return featured?.poster || '';
  });
  const headerWatchingItem = useMemo(() => activeItems.find(item => item.userStatus === 'watching') || null, [activeItems]);
  const headerQuickItem = headerWatchingItem || nextUp;
  const headerArtwork = section === 'home' ? (homeHeroArtwork || heroItems[0]?.poster || '') : (nextUp?.backdrop || nextUp?.poster || '');
  const playTrailer = useCallback((item) => {
    hapticTap();
    const match = getTrailerByTitle(item.title);
    const youtubeId = match?.primary?.youtubeId || match?.youtubeId;
    const options = match?.options;

    // 3. Play or YouTube search
    if (youtubeId) {
      setTrailer({ title: item.title, url: trailerEmbedUrl(youtubeId), options });
    } else {
      window.open(`https://www.youtube.com/results?search_query=${encodeURIComponent(`${item.title} official trailer`)}`, '_blank', 'noopener');
    }
  }, []);
  const resetFilters = () => {
    setQuery('');
    setGenre('All'); setRating(0); setAgeRatingFilter('All'); setPhaseFilter('All'); setTypeFilter('All');
    setSortBy('order'); setSortDirection('asc');
  };
  const handleStartWatch = useCallback((item, tmdbId, mediaType) => {
    if (!WATCH_ENABLED) {
      setStatus(item, 'watching');
      updateAction(item, { watchStartedAt: Date.now() });
      setSelected(item);
      return;
    }
    if (item.universe) setUniverse(item.universe);
    const nextWatchItem = { item, tmdbId, mediaType };
    setWatchItem(nextWatchItem);
    setLastWatchItem(nextWatchItem);
    setStatus(item, 'watching');
    updateAction(item, { watchStartedAt: Date.now() });
    setSelected(null);
    setSection('watch');
    window.history.replaceState(null, '', `#watch/${slugifyPosterName(item.title)}`);
    // Scroll to top so the player is visible, even when tapped from a long-scrolled page like the list/home.
    if (typeof window !== 'undefined' && window.scrollY > 4) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  // -- Watch confirmation: only shows the dialog for plays triggered FROM the Viewing Roadmap.
  // Every other play path (browse, continue watching, watch-page up-next, etc.) starts playback
  // immediately so the rest of the app feels snappy and uninterrupted. --
  const startWatchWithConfirm = useCallback((item, tmdbId, mediaType, fromRoadmap = false) => {
    if (!fromRoadmap || watchConfirmSkipped) {
      handleStartWatch(item, tmdbId, mediaType);
      return;
    }
    setWatchConfirmItem({ item, tmdbId, mediaType });
  }, [watchConfirmSkipped, handleStartWatch]);

  // Used by the DetailView — keeps the confirmation when tapping Watch Now from the Viewing Roadmap
  // (unless the user previously checked "Don't show this again").
  const startWatchFromRoadmap = useCallback((item, tmdbId, mediaType) => {
    startWatchWithConfirm(item, tmdbId, mediaType, true);
  }, [startWatchWithConfirm]);

  const confirmWatch = useCallback(() => {
    if (!watchConfirmItem) return;
    const { item, tmdbId, mediaType } = watchConfirmItem;
    setWatchConfirmItem(null);
    handleStartWatch(item, tmdbId, mediaType);
  }, [watchConfirmItem, handleStartWatch]);

  const dismissWatchConfirm = useCallback((skipFuture = false) => {
    setWatchConfirmItem(null);
    if (skipFuture) {
      setWatchConfirmSkipped(true);
      localStorage.setItem('watch-confirm-skipped', '1');
    }
  }, []);

  // Handle playing external search results (not in database)
  const onPlayExternal = (externalResult) => {
    // Create a temporary item object for external results
    const tempItem = {
      id: `tmdb-${externalResult.type}-${externalResult.id}`,
      external: true,
      title: externalResult.title,
      type: externalResult.type === 'tv' ? 'series' : 'film',
      poster: externalResult.poster,
      backdrop: externalResult.backdrop,
      year: externalResult.year,
      rating: externalResult.rating,
      overview: externalResult.overview,
      desc: externalResult.overview,
      genres: externalResult.genres || [],
      runtime: externalResult.runtime || (externalResult.type === 'tv' ? 45 : 120),
      tmdbId: externalResult.id,
      mediaType: externalResult.type,
      universe: universe,
      bookmarked: false,
      userStatus: 'unwatched',
    };
    
    startWatchWithConfirm(tempItem, externalResult.id, externalResult.type);
  };

  const universeName = universe === 'marvel' ? 'MCU' : universe === 'xmen' ? 'X-Men' : universe === 'sony' ? 'Sony' : 'DC';
  const universeAccent = universe === 'dc' ? '#2f80ed' : universe === 'marvel' ? '#8fae78' : '#78945a';
  const selectedTitle = selected?.title || safeWatchItem?.item?.title || '';
  const profileNameCleared = (() => { try { return localStorage.getItem(`incursion-profile-name-cleared:${user?.id || 'local'}`) === '1'; } catch { return false; } })();
  const statsDisplayName = (profileName || (profileNameCleared ? 'Your profile' : user?.displayName || user?.email?.split('@')[0] || getGuestIdentity().name)).trim();
  const statsAvatar = profileAvatar || user?.photoURL || `https://blobatar.dev/avatar/${encodeURIComponent(statsDisplayName)}?size=128&gen=2&background=squircle`;
  const activeFilterCount = [genre !== 'All', rating > 0, ageRatingFilter !== 'All', typeFilter !== 'All'].filter(Boolean).length;

  if (window.location.pathname !== '/') return <NotFoundPage onHome={() => { window.location.hash = 'home'; window.history.pushState(null, '', '/#home'); window.location.reload(); }} />;

  return (
  <>
  <SeoHead section={section} selectedTitle={selectedTitle} />
  <main key={section} className={`movie-site universe-${universe} page-${section} nav-page-transition`} data-direction={sectionDirection} style={{ '--brand-accent': universeAccent, '--accent': universeAccent, '--theme-accent': universeAccent, '--top-atmosphere-art': universe === 'dc' ? (headerArtwork ? `url("${headerArtwork}")` : 'none') : 'url("/posters/065-avengers-doomsday.jpg")' }}>
  <div className="site-glow" />
      {IS_NATIVE_APP && websitePromptOpen && createPortal(
        <div
          className="native-website-modal-backdrop"
          role="presentation"
          onClick={(event) => { if (event.target === event.currentTarget) setWebsitePromptOpen(false); }}
          onKeyDown={(event) => { if (event.key === 'Escape') setWebsitePromptOpen(false); }}
        >
          <section className="native-website-dialog" role="dialog" aria-modal="true" aria-labelledby="native-website-title" aria-describedby="native-website-description">
            <button type="button" className="native-website-dialog-close" aria-label="Close dialog" onClick={() => setWebsitePromptOpen(false)}>
              <X size={18} />
            </button>
            <span className="native-website-eyebrow">THE FULL EXPERIENCE</span>
            <h2 id="native-website-title">Take Incursion further</h2>
            <p id="native-website-description">Explore the complete Incursion experience on the web, with its full responsive layout and all your favourite viewing tools.</p>
            <div className="native-website-dialog-actions">
              <button type="button" className="native-website-open" onClick={() => { window.location.assign('https://mcu-viewing-order.vercel.app'); }}>
                Explore on web <ExternalLink size={15} />
              </button>
              <button type="button" className="native-website-later" onClick={() => setWebsitePromptOpen(false)}>Maybe later</button>
            </div>
          </section>
        </div>,
        document.body
      )}
      {section !== 'profile' && section !== 'watch-together' && (
      <header className="site-header header-cinematic" data-header="cinematic" style={{ "--header-next-art": headerArtwork ? `url("${headerArtwork}")` : "none" }}>
  <HeaderBackdrop src={headerArtwork} />
  <div className="header-universe-backdrop" aria-hidden="true"><span>{UNIVERSE_LOGOS[universe]}</span></div>
  <div className="header-top">
  {section === 'profile' ? null : <>
  <div className="header-quick-actions" aria-label="Quick viewing controls">
    <HeaderQuickAction item={headerQuickItem} watching={!!headerWatchingItem} onSelect={selectItem} />
  </div>
  <button className="brand" onClick={() => { setQuery(''); setSection(section === 'profile' || section === 'analytics' ? section : 'home'); setWatchItem(null); window.scrollTo({ top: 0, behavior: 'smooth' }); }} aria-label={section === 'profile' ? 'Profile' : section === 'analytics' ? 'Insights' : 'Go to Incursion home'}><b>{section === 'profile' ? 'Profile' : section === 'analytics' ? 'Insights' : 'Incursion'}</b><small>{section === 'profile' ? 'Your space' : section === 'analytics' ? 'Your viewing activity' : `${universeName} timeline`}</small></button>
  </>}
  </div>
  <div className="header-bar">
  {section === 'analytics' && <div className="stats-page-identity">
    <span className="stats-page-avatar">{statsAvatar ? <img src={statsAvatar} alt="" referrerPolicy="no-referrer" /> : <UserRound size={34} strokeWidth={1.8} />}</span>
    <strong>{statsDisplayName}</strong>
  </div>}
  {section !== 'profile' && section !== 'analytics' && <div className="universe-tabs" role="tablist" aria-label="Universe" style={{ "--universe-index": ["marvel", "sony", "xmen", "dc"].indexOf(universe), "--universe-active-color": ({ marvel: "#8fae78", sony: "#e0654a", xmen: "#8fa0bd", dc: "#3b82f6" })[universe] || "#8fa0bd" }}>
  {[['marvel', 'Marvel'], ['sony', 'Sony'], ['xmen', 'X-Men'], ['dc', 'DC']].map(([key, label]) => (
    <button key={key} data-universe={key} role="tab" aria-selected={universe === key} aria-label={`${label} universe`} title={`${label} universe`} className={universe === key ? 'active' : ''} onClick={() => { hapticTap(); setUniverse(key); }}><span className="universe-logo" aria-hidden="true">{UNIVERSE_LOGOS[key]}</span></button>
  ))}
  </div>}
        {section === 'home' && <div className="header-search home-header-search">
          <Search size={18} />
          <input type="search" readOnly value="" placeholder="Search titles & TMDB…" aria-label="Open title search" onClick={() => { setFocusListSearch(true); navigateSection('list'); }} />
        </div>}
        {section === 'list' && <div className="header-search">
          <Search size={18} />
          <input ref={listSearchInputRef} value={query} onChange={e => setQuery(e.target.value)} placeholder={`Search ${universe === 'marvel' ? 'Marvel' : universe === 'xmen' ? 'X-Men' : universe === 'sony' ? 'Sony' : 'DC'} titles & TMDB…`} aria-label="Search titles" />
          {query && <button className="search-clear" onClick={() => setQuery('')} aria-label="Clear search"><X size={16} /></button>}
        </div>}
        <div className="header-tools">
  {section === 'analytics' ? <div className="stats-universe-tabs shared-switcher" role="group" aria-label="Filter statistics by universe">
    <button data-universe="all" className={statsUniverses.length === 4 ? 'active' : ''} aria-pressed={statsUniverses.length === 4} onClick={() => { hapticTap(); setStatsUniverses(['marvel','sony','xmen','dc']); }}>All</button>
    {['marvel','sony','xmen','dc'].map(key => <button key={key} data-universe={key} className={statsUniverses.includes(key) && statsUniverses.length !== 4 ? 'active' : ''} aria-label={key === 'xmen' ? 'X-Men' : key[0].toUpperCase()+key.slice(1)} title={key === 'xmen' ? 'X-Men' : key[0].toUpperCase()+key.slice(1)} aria-pressed={statsUniverses.includes(key) && statsUniverses.length !== 4} onClick={() => { hapticTap(); setStatsUniverses(current => current.length === 4 ? [key] : current.includes(key) ? (current.length > 1 ? current.filter(item => item !== key) : current) : [...current,key]); }}><span className="universe-logo" aria-hidden="true">{UNIVERSE_LOGOS[key]}</span></button>)}
  </div> : null}
  {section === 'profile' ? null : section === 'analytics' ? null : <>
  {(section === 'list' || section === 'watch') && <div className="header-phase-menu">
  <button ref={phaseButtonRef} className={`header-phase-btn ${phaseFilter !== 'All' ? 'active' : ''}`} onClick={() => { const rect = phaseButtonRef.current?.getBoundingClientRect(); if (rect) setPhaseMenuPosition({ top: rect.bottom + 7, left: rect.left }); setPhaseMenuOpen(open => !open); }} aria-expanded={phaseMenuOpen} aria-haspopup="listbox">
  <ListFilter size={14} /> <span>{phaseFilter === 'All' ? 'All phases' : (({ marvel: PHASES, sony: SONY_PHASES, xmen: XMEN_PHASES, dc: DC_PHASES })[universe]?.find(entry => String(entry.id) === String(phaseFilter))?.name || `Phase ${phaseFilter}`)}</span><ChevronDown size={13} />
  </button>
  {phaseMenuOpen && typeof document !== 'undefined' && createPortal(
    <div className="header-phase-dropdown" style={{ position: 'fixed', top: phaseMenuPosition.top, left: phaseMenuPosition.left, zIndex: 2147483000 }} role="listbox" aria-label={`Select ${universe === 'xmen' ? 'X-Men' : universe[0].toUpperCase()+universe.slice(1)} timeline phase`}>
      <p className="phase-menu-title">Jump to {universe === 'marvel' ? 'MCU' : universe === 'sony' ? 'Sony' : universe === 'xmen' ? 'X-Men' : 'DC'} phase</p>
      {['All', ...(({ marvel: PHASES, sony: SONY_PHASES, xmen: XMEN_PHASES, dc: DC_PHASES })[universe] || []).map(entry => entry.id)].map(phase => {
        const phaseMeta = phase === 'All' ? null : (({ marvel: PHASES, sony: SONY_PHASES, xmen: XMEN_PHASES, dc: DC_PHASES })[universe] || []).find(entry => String(entry.id) === String(phase));
        const phaseItems = phase === 'All' ? [] : allItems.filter(item => item.universe === universe && String(item.phase) === String(phase)).map(enrichItem);
        const universeItems = allItems.filter(item => item.universe === universe);
        const phaseWatched = phaseItems.length > 0 && phaseItems.every(item => item.userStatus === 'watched');
        const phasePartiallyWatched = phaseItems.some(item => item.userStatus === 'watched') && !phaseWatched;
        const phaseName = phase === 'All' ? 'All phases' : phaseMeta?.name || `Phase ${phase}`;
        const phaseCount = phase === 'All' ? universeItems.length : phaseItems.length;
        const phaseSubtitle = phase === 'All' ? 'Show every title' : phaseMeta?.tagline || 'Release-era collection';
        return <div key={phase} className="phase-menu-row">
          <button className={String(phaseFilter) === String(phase) ? 'selected' : ''} style={{ '--phase-color': phaseMeta?.color || 'var(--brand-accent, #8fae78)' }} onClick={() => { setPhaseFilter(phase); setPhaseMenuOpen(false); }} role="option" aria-selected={String(phaseFilter) === String(phase)}>
            <span className="phase-menu-dot" />
            <span className="phase-menu-copy"><span className="phase-menu-name">{phaseName}</span><small>{phaseSubtitle}</small></span>
            <span className="phase-menu-count">{phaseCount}</span>
          </button>
          {phase !== 'All' && <input type="checkbox" checked={phaseWatched} ref={input => { if (input) input.indeterminate = phasePartiallyWatched; }} onClick={event => event.stopPropagation()} onChange={() => togglePhaseWatched(phase)} aria-checked={phasePartiallyWatched ? 'mixed' : phaseWatched} aria-label={`Mark all of ${phaseName} as watched`} />}
        </div>;
      })}
    </div>,
    document.body
  )}
  </div>}
  <button className={`header-sort-btn ${sortBy !== 'order' ? 'active' : ''}`} onClick={() => { hapticTap(); setPhaseMenuOpen(false); setFiltersOpen(false); setSortOpen(true); }} aria-haspopup="dialog" title={`Sorted by ${SORT_LABELS[sortBy]} ${sortDirection === 'asc' ? '↑' : '↓'} — tap to change`}>
    <ArrowUpDown size={15} />
    <span className="header-sort-label">{SORT_LABELS[sortBy]}</span>
    <small className="header-sort-arrow">{sortDirection === 'asc' ? '↑' : '↓'}</small>
  </button>
  <button className={`header-filter-btn ${activeFilterCount > 0 ? 'active' : ''}`} onClick={() => { hapticTap(); setPhaseMenuOpen(false); setSortOpen(false); setFiltersOpen(true); }} aria-haspopup="dialog" aria-label={`Open filters${activeFilterCount ? `, ${activeFilterCount} active` : ''}`}>
    <SlidersHorizontal size={15} />
    <span className="header-filter-label">Filters</span>
    {activeFilterCount > 0 && <b className="header-filter-count">{activeFilterCount}</b>}
  </button>
  </>}
        </div>
  </div>
  {section === 'analytics' && <div className="stats-header-progress" aria-label={`${stats.percent}% complete`}>
    <span className="stats-progress-label">{stats.percent}% complete</span>
    <div className="stats-progress-track"><span style={{ width: `${stats.percent}%` }} /></div>
  </div>}
      </header>
      )}

      <div className="nav-page-content">
      {section === 'home' && !adBlockerDismissed && <AdBlockerDialog onDismiss={() => { setAdBlockerDismissed(true); localStorage.setItem('adblocker-dismissed', '1'); }} />}
      {section === 'home' && <>
        <section className="hero-layout" key={universe}>
          <TopCarousel items={heroItems} initialIndex={(() => { try { return Number(localStorage.getItem('mcu-home-hero-index')) || saved.heroIndex || 0; } catch { return saved.heroIndex || 0; } })()} setSelected={selectItem} onFeaturedChange={setHomeHeroArtwork} />
        </section>
        <HomeContinueCard watchItem={lastWatchItem || safeWatchItem} onContinue={() => { if (lastWatchItem) setWatchItem(lastWatchItem); navigateSection('watch'); }} />
        <section className="home-browse-hint" aria-label="Browse the full viewing list">
          <div className="home-browse-hint-copy"><span>STILL EXPLORING?</span><p>Browse the full list to discover more movies and series.</p></div>
          <button type="button" onClick={() => { setQuery(''); navigateSection('list'); }}><ListFilter size={15}/><span>Explore the list</span><ChevronRight size={15}/></button>
        </section>
        {externalTrackedItems.length > 0 && (
          <MovieRail
            title="Your TMDB"
            items={externalTrackedItems}
            setSelected={selectItem}
           
            setStatus={setStatus}
            toggleBookmark={toggleBookmark}
           
            scrollable
            variant="upnext"
          />
        )}
        {externalSearchResults.length > 0 && (
          <section className="rail-card web-rail upnext-rail-card">
            <div className="section-title"><h2>Also Found</h2><button>{externalSearchResults.length} on TMDB</button></div>
            <div className="movie-grid web-grid rail-scroll upnext-grid">
              {externalSearchResults.map(result => {
                const actionKey = `tmdb:${result.type}:${result.id}`;
                const action = actions[actionKey] || {};
                const extItem = {
                  id: `tmdb-${result.type}-${result.id}`,
                  external: true,
                  title: result.title,
                  type: result.type === 'tv' ? 'series' : 'film',
                  poster: result.poster,
                  backdrop: result.backdrop,
                  year: result.year,
                  rating: result.rating,
                  overview: result.overview,
                  desc: result.overview,
                  genres: result.genres || [],
                  runtime: result.runtime || (result.type === 'tv' ? 45 : 120),
                  tmdbId: result.id,
                  mediaType: result.type,
                  universe: 'tmdb',
                  accent: '#4a5568',
                  userStatus: action.status || 'unwatched',
                  bookmarked: Boolean(action.bookmarked),
                };
                return (
                  <article key={extItem.id} className="movie-card" style={{ '--accent': '#4a5568' }}>
                    <button className="poster-button" onClick={() => onPlayExternal(result)}>
                      <PosterArt item={extItem} />
                    </button>
                    <div className="card-body">
                      <button className="title-button" onClick={() => onPlayExternal(result)}>{result.title}</button>
                      <span>{result.year || 'TBA'} · {result.type === 'tv' ? 'Series' : 'Movie'}{result.runtime ? ` · ${runtimeLabel(result.runtime, result.type === 'tv' ? 'series' : 'film')}` : ''}</span>
                    </div>
                    <div className="card-actions">
                      <button onClick={() => onPlayExternal(result)} className="trailer-chip"><Play size={16} fill="currentColor" /><span>Watch</span></button>
                      <StatusSelect item={extItem} setStatus={setStatus} compact />
                      <button onClick={() => toggleBookmark(extItem)} className={`bookmark-chip ${extItem.bookmarked ? 'saved' : ''}`}><Bookmark size={18} fill={extItem.bookmarked ? 'currentColor' : 'none'} /></button>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        )}
        {externalSearchLoading && (
          <p className="empty-state">Searching TMDB…</p>        )}
        <section className="home-watch-party-cta">
          <div className="home-watch-party-copy"><span>MAKE IT A GROUP NIGHT</span><h2>Good stories are better together.</h2><p>Host a Watch Party, invite your friends and keep everyone watching in sync.</p></div>
          <button type="button" onClick={() => { try { sessionStorage.setItem('mcu-watch-together-return', '#home'); } catch {} navigateSection('watch-together'); }}><Users size={17}/><span>Try Watch Party</span><ChevronRight size={16}/></button>
        </section>
        <UpcomingRail items={allItems} onNavigate={() => navigateSection('upcoming')} onSelect={selectItem} />
      </>}

      {section === 'online-streaming' && <OnlineStreaming onBack={() => navigateSection('watch')} onPlay={result => onPlayExternal(result)} />}
      {section === 'upcoming' && <UpcomingRail items={allItems} fullPage onNavigate={() => navigateSection('home')} onSelect={selectItem} />}
      {section === 'journey' && <JourneyChunkBoundary><Suspense fallback={<div className="journey-loading">Loading Story Journey…</div>}><CharacterJourney items={journeyItems} onSelectItem={selectItem} onSetStatus={setStatus} /></Suspense></JourneyChunkBoundary>}
      {section === 'list' && <ListSection items={activeItems} sortBy={sortBy} sortDirection={sortDirection} sortKey={`${sortBy}-${sortDirection}`} externalResults={externalSearchResults} externalLoading={externalSearchLoading} query="" setSelected={selectItem} setStatus={setStatus} toggleBookmark={toggleBookmark} onPlayExternal={onPlayExternal} onWarning={showWarningToast} />}
      {section === 'analytics' && <><AnalyticsPanel stats={stats} large onOpenJourney={() => navigateSection('journey')}><WatchTogetherStats user={user} /></AnalyticsPanel>{[['Watching','watching'],['Watched','watched'],['Dropped','dropped']].map(([label,status]) => { const items = analyticsItems.filter(item => item.userStatus === status); return items.length ? <MovieRail key={status} title={label} items={items} setSelected={selectItem} setStatus={setStatus} toggleBookmark={toggleBookmark} /> : null; })}</>}
            {section === 'profile' && <ProfilePage pageHeader={<ProfileHeader universe={universe} stats={stats} profileName={profileName} profileAvatar={profileAvatar} setProfileAvatar={setProfileAvatar} watchingItem={profileWatchingItem} nextUp={profileNextUpItem} onSelectItem={selectItem} setProfileName={setProfileName} user={user} configured={configured} onLogin={() => setAuthOpen(true)} onLogout={async () => { await pushBeforeLogout(); authLogout(); setWatchItem(null); }} lastSynced={lastSynced} syncing={syncing} onSync={pushToCloud} />} activeTab={profileTab} setActiveTab={(tab) => { hapticTap(); setProfileTab(tab); setQuery(''); }} installApp={installApp} installAvailable={!!installPromptEvent} appInstalled={appInstalled} stats={profileStats} activeItems={profileItems} universe="all" query={query} setSelected={selectItem} setStatus={setStatus} toggleBookmark={toggleBookmark} profileName={profileName} setProfileName={setProfileName} user={user} configured={configured} onLogin={() => setAuthOpen(true)} onLogout={async () => { await pushBeforeLogout(); authLogout(); setWatchItem(null); }} lastSynced={lastSynced} syncing={syncing} onSync={pushToCloud} conflict={conflict} onResolveRemote={resolveUseRemote} onResolveLocal={resolveKeepLocal} onResolveMerge={resolveMerge} syncToast={toast} quietBrowsingOn={quietBrowsingOn} setQuietBrowsingOn={setQuietBrowsingOn} />}
      {WATCH_ENABLED && section === 'watch' && safeWatchItem && <WatchPage watchItem={safeWatchItem} activeItems={roadmapItems} onBack={() => { setWatchItem(null); window.history.replaceState(null, '', '#watch'); }} setStatus={setStatus} toggleBookmark={toggleBookmark} onStartWatch={startWatchWithConfirm} updateAction={updateAction} nativePlayer={nativePlayer} setNativePlayer={setNativePlayer} user={user} profileName={profileName} profileAvatar={profileAvatar} onWatchTogether={() => { try { sessionStorage.setItem('mcu-watch-together-return', window.location.hash || '#watch'); } catch {} navigateSection('watch-together'); }} onOnlineStreaming={() => navigateSection('online-streaming')} />}
      {WATCH_ENABLED && <div className="wt-persistent-layer" data-active={section === 'watch-together' ? 'true' : 'false'}><WatchTogether item={safeWatchItem?.item || null} selectableItems={[...activeItems, ...externalSearchResults.map(result => ({ id: `tmdb-${result.type}-${result.id}`, title: result.title, type: result.type === 'tv' ? 'series' : 'film', mediaType: result.type, tmdbId: result.id, poster: result.poster, year: result.year, accent: universe === 'marvel' ? '#8fae78' : '#da1e37' }))]} requireMediaSelection={!safeWatchItem} defaultAccent={universe === 'marvel' ? '#8fae78' : undefined} user={user} profileName={profileName} profileAvatar={profileAvatar} onBeforeOpen={() => { if (section !== 'watch-together') navigateSection('watch-together'); }} startOpen={section === 'watch-together'} onRoomStateChange={setWatchRoomActive} onClose={() => { const target = (() => { try { return sessionStorage.getItem('mcu-watch-together-return') || '#watch'; } catch { return '#watch'; } })(); try { sessionStorage.removeItem('mcu-watch-together-return'); } catch {} const targetUrl = new URL(target, window.location.origin); targetUrl.searchParams.delete('room'); window.history.replaceState({ ...(window.history.state || {}), watchTogetherClosed: true }, '', `${targetUrl.pathname}${targetUrl.search}${targetUrl.hash}`); const targetSection = parseHash().section || 'watch'; setSection(targetSection === 'watch-together' ? 'watch' : targetSection); if (targetSection === 'watch' && !parseHash().slug) setWatchItem(null); }} /></div>}
      {WATCH_ENABLED && section === 'watch' && !safeWatchItem && <WatchBrowse activeItems={activeItems} externalResults={externalSearchResults} externalLoading={externalSearchLoading} actions={actions} query={query} onQueryChange={setQuery} onStartWatch={startWatchWithConfirm} onPlayExternal={onPlayExternal} setSelected={selectItem} setStatus={setStatus} toggleBookmark={toggleBookmark} user={user} profileName={profileName} profileAvatar={profileAvatar} onWatchTogether={() => { try { sessionStorage.setItem('mcu-watch-together-return', window.location.hash || '#watch'); } catch {} navigateSection('watch-together'); }} onOnlineStreaming={() => navigateSection('online-streaming')} />}
      </div>

      {warningToast && <div className="app-warning-toast" role="status"><ShieldAlert size={16} /><span>{warningToast}</span><button onClick={() => setWarningToast('')} aria-label="Dismiss warning"><X size={14} /></button></div>}
      {section !== 'watch-together' && createPortal(
        <nav
          ref={navRef}
          className={`bottom-nav${navHidden ? ' nav-auto-hidden' : ''}`}
          data-liquid-glass="false"
          aria-label="Primary"
          data-holding={navHolding ? 'true' : 'false'}
          style={{ '--nav-index': navHoldIndex ?? Math.max(0, NAV_VISIBLE.indexOf((section === 'watch-together' ? 'watch' : section === 'journey' ? 'analytics' : section))), '--nav-count': NAV_VISIBLE.length, '--nav-dur': navHolding ? '120ms' : '.32s' }}
          onPointerDown={handleNavPointerDown}
          onPointerMove={handleNavPointerMove}
          onPointerUp={handleNavPointerUp}
          onPointerCancel={resetNavHold}
          onContextMenu={(event) => { if (navHolding) event.preventDefault(); }}
        >
          <span className="nav-blob" aria-hidden="true" />
          {NAV_VISIBLE.map((id) => {
            const { label, Icon } = NAV_TAB_META[id];
            return <button key={id} className={(section === id || (section === 'journey' && id === 'analytics')) ? 'active' : ''} aria-label={label} title={label} aria-current={section === id ? 'page' : undefined} onClick={() => handleNavClick(id)}>
              <Icon size={28} strokeWidth={2.1} /><span aria-hidden="true">{label}</span>
            </button>;
          })}
        </nav>,
        document.body
      )}

      {selectedItem && typeof document !== 'undefined' && createPortal(<DetailView item={selectedItem} onClose={() => selectItem(null)} setStatus={setStatus} toggleBookmark={toggleBookmark} onStartWatch={startWatchWithConfirm} onOpenItem={selectItem} activeItems={roadmapItems} connectedItems={allEnrichedItems} />, document.body)}
      {trailer && <TrailerModal trailer={trailer} onClose={() => setTrailer(null)} />}
      {filtersOpen && typeof document !== 'undefined' && createPortal(
        <Filters genre={genre} setGenre={setGenre} rating={rating} setRating={setRating} ageRatingFilter={ageRatingFilter} setAgeRatingFilter={setAgeRatingFilter} universe={universe} typeFilter={typeFilter} setTypeFilter={setTypeFilter} genres={genres} count={activeItems.length} onClose={() => setFiltersOpen(false)} />,
        document.body
      )}
      {sortOpen && typeof document !== 'undefined' && createPortal(
        <SortSheet universe={universe} sortBy={sortBy} setSortBy={setSortBy} sortDirection={sortDirection} setSortDirection={setSortDirection} count={activeItems.length} onClose={() => setSortOpen(false)} />,
        document.body
      )}
      {installDialogOpen && !appInstalled && <InstallAppDialog onInstall={installApp} canInstall={!!installPromptEvent} onDismiss={dismissInstallDialog} onHelp={() => setInstallHelpOpen(true)} />}
      {installHelpOpen && <InstallHelpDialog onClose={() => setInstallHelpOpen(false)} />}
      {authOpen && <AuthModal onClose={() => setAuthOpen(false)} onLogin={login} onSignup={signup} onResetPassword={resetPassword} onUpdatePassword={updatePassword} configured={configured} recovery={recovery} />}
      {watchConfirmItem && <WatchConfirmDialog item={watchConfirmItem.item} onConfirm={confirmWatch} onDismiss={(skipFuture) => dismissWatchConfirm(skipFuture)} />}
      <Footer watchPage={section === 'watch-together'} />
    </main>
  </>
  );
}

/* Control room overview — editorial headline + mission-control progress board. */
function ControlOverview({ stats, items, nextUp, universeLabel, onOpen, onStart, onPhase }) {
  const phases = useMemo(
    () => [...new Set(items.filter(item => item.phase).map(item => Number(item.phase)))].sort((a, b) => a - b),
    [items],
  );
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (circumference * Math.max(0, Math.min(100, stats.percent))) / 100;
  const nextMeta = nextUp ? `${nextUp.year} · ${runtimeLabel(nextUp.runtime, nextUp.type)}` : '';

  return <section className="ct-overview">
    <div className="ct-lead">
      <p className="ct-eyebrow">{universeLabel} · Control room</p>
      <h1 className="ct-title">Your timeline,<br /><em>chapter by chapter.</em></h1>
      <p className="ct-sub">Every release in viewing order, with the progress you have already made. Pick up the next chapter and keep the streak alive.</p>
      <div className="ct-lead-actions">
        <button className="ct-primary" onClick={() => nextUp && onStart(nextUp)} disabled={!nextUp}><Play size={16} fill="currentColor" /><span>Continue{nextUp ? ` · ${nextUp.title}` : ''}</span></button>
        <button className="ct-ghost" onClick={() => nextUp && onOpen(nextUp)} disabled={!nextUp}>Details</button>
      </div>
      {nextUp && <button className="ct-nextup" onClick={() => onOpen(nextUp)}>
        <span className="ct-nextup-poster"><PosterArt item={nextUp} /></span>
        <span className="ct-nextup-copy">
          <small>Next up · #{String(nextUp.order || nextUp.id).padStart(2, '0')}</small>
          <strong>{nextUp.title}</strong>
          <em>{nextMeta}</em>
        </span>
        <ChevronRight size={18} className="ct-nextup-arrow" />
      </button>}
    </div>
    <div className="ct-board">
      <div className="ct-ring-card">
        <svg className="ct-ring" viewBox="0 0 120 120" role="img" aria-label={`${stats.percent}% of the timeline complete`}>
          <circle cx="60" cy="60" r={radius} className="ct-ring-track" />
          <circle cx="60" cy="60" r={radius} className="ct-ring-value" strokeDasharray={circumference} strokeDashoffset={offset} />
        </svg>
        <div className="ct-ring-copy"><b>{stats.percent}%</b><span>complete</span></div>
      </div>
      <div className="ct-stats">
        <div><b>{stats.watched}</b><span>Watched</span></div>
        <div><b>{stats.watching}</b><span>In progress</span></div>
        <div><b>{stats.bookmarked}</b><span>Saved</span></div>
        <div><b>{stats.watchedTime}</b><span>Runtime</span></div>
      </div>
      <div className="ct-phases">
        <p className="ct-phases-title">Phase progress</p>
        {phases.map(phase => {
          const phaseItems = items.filter(item => Number(item.phase) === phase);
          const done = phaseItems.filter(item => item.userStatus === 'watched').length;
          const percent = Math.round((done / Math.max(phaseItems.length, 1)) * 100);
          return <button key={phase} className="ct-phase" onClick={() => onPhase(String(phase))}>
            <span className="ct-phase-label">Phase {phase}</span>
            <span className="ct-phase-bar"><span style={{ width: `${percent}%` }} /></span>
            <span className="ct-phase-count">{done}/{phaseItems.length}</span>
          </button>;
        })}
      </div>
    </div>
  </section>;
}

function TopCarousel({ items, initialIndex = 0, setSelected, onFeaturedChange }) {
  const [heroIndex, setHeroIndex] = useState(() => Math.max(0, Number(initialIndex) || 0));
  const featured = items[heroIndex % Math.max(items.length, 1)] || items[0];
  useEffect(() => { onFeaturedChange?.(featured?.poster || ''); }, [featured?.id, featured?.poster, onFeaturedChange]);
  useEffect(() => {
    try { localStorage.setItem('mcu-home-hero-index', String(heroIndex)); } catch {}
  }, [heroIndex]);
  const [inlineTrailer, setInlineTrailer] = useState(null);
  const touchStartPoint = useRef(null);
  const didSwipe = useRef(false);
  const [leavingId, setLeavingId] = useState(null);
  const prevIndexRef = useRef(heroIndex);
  const [prevBg, setPrevBg] = useState(null);
  const prevBgIdRef = useRef(featured?.id ?? null);
  useEffect(() => {
    if (!leavingId) return undefined;
    const timer = window.setTimeout(() => setLeavingId(null), 880);
    return () => window.clearTimeout(timer);
  }, [leavingId]);
  // Resolve the outgoing poster during render so its exit class lands in the
  // same commit as the new index. The old backdrop is deliberately kept: it sits
  // underneath the incoming one, which is why the colour change has no seam.
  if (prevIndexRef.current !== heroIndex) {
    const previous = items[prevIndexRef.current % Math.max(items.length, 1)];
    prevIndexRef.current = heroIndex;
    const current = items[heroIndex % Math.max(items.length, 1)];
    if (previous && previous.id !== current?.id) setLeavingId(previous.id);
  }
  // Keep the previous backdrop mounted underneath so the change is a crossfade,
  // not a hard swap while the new image decodes.
  if (prevBgIdRef.current !== (featured?.id ?? null)) {
    const previous = items.find((entry) => entry.id === prevBgIdRef.current);
    prevBgIdRef.current = featured?.id ?? null;
    if (previous?.poster) setPrevBg(previous);
  }
  const move = (dir) => {
    setInlineTrailer(null);
    hapticSelect();
    setHeroIndex((heroIndex + dir + items.length) % Math.max(items.length, 1));
  };
  const handleTouchStart = (event) => {
    const touch = event.touches[0];
    touchStartPoint.current = touch ? { x: touch.clientX, y: touch.clientY } : null;
    didSwipe.current = false;
  };
  const handleTouchEnd = (event) => {
    const start = touchStartPoint.current;
    const touch = event.changedTouches[0];
    touchStartPoint.current = null;
    if (!start || !touch) return;
    const deltaX = touch.clientX - start.x;
    const deltaY = touch.clientY - start.y;
    const horizontalDistance = Math.abs(deltaX);
    const verticalDistance = Math.abs(deltaY);
    // Only accept a clear horizontal gesture (within roughly 34 degrees).
    // Vertical or diagonal scrolling should never change the featured poster.
    const isHorizontalSwipe = horizontalDistance > 46 && horizontalDistance >= verticalDistance * 1.5;
    didSwipe.current = isHorizontalSwipe;
    if (isHorizontalSwipe) {
      const section = event.currentTarget;
      // Use the regular carousel transition, but shorten it slightly for a manual gesture.
      section.dataset.fastSwipe = 'true';
      window.setTimeout(() => section.removeAttribute('data-fast-swipe'), 420);
      move(deltaX < 0 ? 1 : -1);
    }
  };
  const handleTouchCancel = () => {
    touchStartPoint.current = null;
    didSwipe.current = false;
  };
  const selectPoster = (item, rawIndex, offset) => {
    if (didSwipe.current) { didSwipe.current = false; return; }
    setInlineTrailer(null);
    if (offset) {
      hapticSelect();
      setHeroIndex(rawIndex);
    } else {
      setSelected(item);
    }
  };

  // Hero carousel is intentionally manual-only: no timed slide changes.
  // Navigation remains available through arrows, dots, poster selection and swipe.

  // Render only the four carousel cards that can be visible, plus an outgoing card during its exit.
  const carouselEntries = useMemo(() => {
    if (!items.length) return [];
    const entries = Array.from({ length: Math.min(items.length, 4) }, (_, offset) => {
      const rawIndex = (heroIndex + offset) % items.length;
      return { item: items[rawIndex], rawIndex, offset, isLeaving: false };
    });
    if (leavingId && !entries.some((entry) => entry.item.id === leavingId)) {
      const leavingIndex = items.findIndex((entry) => entry.id === leavingId);
      if (leavingIndex >= 0) entries.push({ item: items[leavingIndex], rawIndex: leavingIndex, offset: 4, isLeaving: true });
    }
    return entries;
  }, [items, heroIndex, leavingId]);

  // Pre-decode the next three posters so they are ready before the stack advances.
  useEffect(() => {
    if (!items.length || typeof window === 'undefined') return undefined;
    const warm = Array.from({ length: Math.min(3, items.length - 1) }, (_, index) => items[(heroIndex + index + 1) % items.length]).filter((item) => item && item.poster);
    warm.forEach((item) => {
      const image = new Image();
      image.decoding = 'async';
      image.src = item.poster;
      if (typeof image.decode === 'function') image.decode().catch(() => {});
    });
    return undefined;
  }, [items, heroIndex]);
  const showTrailer = () => {
    const match = getTrailerByTitle(featured.title);
    const id = match?.primary?.youtubeId || match?.youtubeId;
    if (id) {
      setInlineTrailer(`${trailerEmbedUrl(id)}&autoplay=1`);
    } else {
      window.open(`https://www.youtube.com/results?search_query=${encodeURIComponent(`${featured.title} official trailer`)}`, '_blank', 'noopener');
    }
  };

  return <section className="top-carousel" style={{ '--accent': featured?.accent || '#9a4a4a' }} onTouchStart={handleTouchStart} onTouchEnd={handleTouchEnd} onTouchCancel={handleTouchCancel}>
    <>
      <div className="carousel-backdrops" aria-hidden="true">
        {prevBg?.poster && <img className="carousel-backdrop is-previous" src={prevBg.poster} alt="" width="300" height="450" referrerPolicy="no-referrer" />}
        {featured?.poster && <img key={featured.id} className="carousel-backdrop is-current" src={featured.poster} alt="" width="300" height="450" referrerPolicy="no-referrer" />}
      </div>
      <div className="carousel-backdrop-shade" aria-hidden="true" />
      <div className="feature-stage">
        <div className="poster-stack smooth-stack">
          {inlineTrailer ? <div className="inline-trailer"><iframe src={inlineTrailer} title={featured.title + " trailer"} allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowFullScreen /><button onClick={() => setInlineTrailer(null)} aria-label="Close trailer"><X size={20} /></button></div> : carouselEntries.map(({ item, rawIndex, offset, isLeaving }) => { const posterClass = isLeaving ? 'poster-exit' : 'poster-' + offset; return <button key={item.id} aria-label={offset ? 'Show ' + item.title : 'View ' + item.title + ' details'} aria-hidden={offset === 3 || isLeaving ? 'true' : undefined} tabIndex={offset === 3 || isLeaving ? -1 : 0} className={'stack-poster ' + posterClass} onClick={() => selectPoster(item, rawIndex, offset)} style={{ '--accent': item.accent }}><PosterArt item={item} loading="eager" fetchPriority={offset === 0 ? 'high' : 'auto'} /></button>; })}
        </div>
        <div className="feature-copy">
          <div className="feature-text" key={featured?.id}>
            <div className="feature-kicker" aria-label="Title information"><span className="feature-meta-pill feature-meta-year">{featured?.year}</span><span className="feature-meta-pill feature-meta-duration">{runtimeLabel(featured?.runtime, featured?.type)}</span><span className="feature-meta-pill feature-meta-rating">{featured?.rating} rating</span></div>
            <h1>{featured?.title}</h1>
            <p key={featured?.id} className="feature-desc">{featured?.desc || ('Follow ' + featured?.title + ' in the complete viewing order.')}</p>
          </div>
          <div className="feature-footer"><button className="feature-play" onClick={showTrailer}><Clapperboard size={18} /> Watch trailer</button><div className="chips">{featured?.genres.slice(0, 3).map(g => <span key={g}>{g}</span>)}</div></div>
        </div>
      </div>
      <div className="carousel-nav"><button onClick={() => move(-1)} aria-label="Previous title"><ChevronLeft /></button><div className="dots">{Array.from({ length: Math.min(items.length, 6) }, (_, dotIndex) => {
          const dotCount = Math.min(items.length, 6);
          const currentIndex = ((heroIndex % items.length) + items.length) % items.length;
          const targetIndex = items.length <= 6 ? dotIndex : Math.floor(dotIndex * items.length / dotCount);
          const activeDot = Math.floor(currentIndex * dotCount / items.length) === dotIndex;
          return <button key={dotIndex} aria-label={"Show carousel group " + (dotIndex + 1)} className={activeDot ? 'active' : ''} onClick={() => { hapticSelect(); setHeroIndex(targetIndex); setInlineTrailer(null); }} />;
        })}</div><button onClick={() => move(1)} aria-label="Next title"><ChevronRight /></button></div>
    </>
  </section>;
}

function PosterArt({ item, loading: loadingProp = 'lazy', fetchPriority: fetchPriorityProp = 'auto' }) {
  const [retryAttempt, setRetryAttempt] = useState(0);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setRetryAttempt(0);
    setFailed(false);
  }, [item.poster]);

  if (!item.poster || failed) return <FallbackPoster item={item} />;

  const src = retryAttempt
    ? `${item.poster}${item.poster.includes('?') ? '&' : '?'}poster_retry=${retryAttempt}`
    : item.poster;

  return <img
    src={src}
    alt={`${item.title} poster`}
    width="300"
    height="450"
    loading={loadingProp}
    fetchPriority={fetchPriorityProp}
    decoding="async"
    referrerPolicy="no-referrer"
    onError={() => {
      if (retryAttempt < 1) setRetryAttempt(1);
      else setFailed(true);
    }}
  />;
}
function FallbackPoster({ item, hidden = false }) { return <div className="fallback-poster" hidden={hidden}><strong>{item.title}</strong><span>{item.year}</span></div>; }

function MovieRail({ title, items, setSelected, setStatus, toggleBookmark, empty, scrollable, paginated, gridControls = false, variant = 'default' }) {
  const pageSize = 12;
  const [page, setPage] = useState(1);
  const [gridDensity, setGridDensity] = useState(2);
  const pageCount = Math.max(1, Math.ceil(items.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const visibleItems = paginated ? items.slice((currentPage - 1) * pageSize, currentPage * pageSize) : items;
  useEffect(() => { setPage(1); }, [items.length]);

  return <section className={`rail-card web-rail ${variant === 'upnext' ? 'upnext-rail-card' : ''}`}>
    <div className="section-title"><h2>{title}</h2><div className="section-title-actions"><span>{items.length} titles</span>{gridControls && <div className="rail-density-toggle" role="group" aria-label={`${title} grid columns`}>{[2, 3].map(count => <button key={count} className={gridDensity === count ? 'active' : ''} onClick={() => setGridDensity(count)}>{count}</button>)}</div>}</div></div>
    {items.length
      ? <>
          <div className={`${scrollable ? 'movie-grid web-grid rail-scroll' : 'movie-grid web-grid'} grid-${gridDensity}${variant === 'upnext' ? ' upnext-grid' : ''}`}>
            {visibleItems.map(item => <MemoMovieCard key={item.id} item={item} setSelected={setSelected} setStatus={setStatus} toggleBookmark={toggleBookmark} />)}
          </div>
          {paginated && pageCount > 1 && <nav className="pagination" aria-label={`${title} pages`}>
            <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={currentPage === 1} aria-label="Previous page"><ChevronLeft size={18} /></button>
            {Array.from({ length: pageCount }, (_, i) => i + 1).map(n => <button key={n} className={currentPage === n ? 'active' : ''} aria-current={currentPage === n ? 'page' : undefined} onClick={() => setPage(n)}>{n}</button>)}
            <button onClick={() => setPage(p => Math.min(pageCount, p + 1))} disabled={currentPage === pageCount} aria-label="Next page"><ChevronRight size={18} /></button>
          </nav>}
        </>
      : <p className="empty-state">{empty || 'No titles match these filters.'}</p>}
  </section>;
}

function MovieCard({ item, setSelected, setStatus, toggleBookmark, onWarning, style }) {
  const guidance = getTitleGuidance(item);
  return <article className="movie-card" style={{ '--accent': item.accent, ...style }}>
    <button className="poster-button" onClick={() => setSelected(item)}>
      <PosterArt item={item} />
    </button>
    <div className="card-body">
      <div className="card-title-row">
        <button className="title-button" onClick={() => setSelected(item)} title={item.title}>{item.title}</button>
        {guidance && <button className="warning-info-button" onClick={() => onWarning(item)} aria-label={`Show viewing guidance for ${item.title}`} title="Viewing guidance"><Info size={12} /></button>}
      </div>
      <div className="card-tag-row"><span className="phase-classification-tag">Phase {item.phase || '—'}</span>{item.essential ? <span className="essential-tag">Essential</span> : <span className="optional-tag">Optional</span>}{item.type === 'special' && <span className="special-capsule" aria-label="Special"><b>SPECIAL</b></span>}</div><div className="card-meta-row"><span className="card-meta-text">{item.year || 'TBA'} · {runtimeLabel(item.runtime, item.type)}{item.userStatus === 'watching' && item.watchedDuration > 30000 ? ` · ${watchTimeLabel(item)}` : ''}{item.releaseStatus === 'upcoming' && item.releaseDate ? <span className="card-release-badge">{new Date(item.releaseDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</span> : ''}{item.releaseStatus === 'upcoming' && !item.releaseDate ? <span className="card-release-badge">Upcoming</span> : ''}{item.releaseStatus === 'announced' ? <span className="card-release-badge announced">Announced</span> : ''}{item.releaseStatus === 'development' ? <span className="card-release-badge development">In development</span> : ''}{item.releaseStatus === 'cancelled' ? <span className="card-release-badge cancelled">Cancelled · In memoriam</span> : ''}{item.releaseStatus === 'rumored' ? <span className="card-release-badge rumored">Rumored</span> : ''}{item.releaseStatus === 'uncertain' ? <span className="card-release-badge uncertain">Status unclear</span> : ''}</span></div>
        <div className="card-ratings-line">{item.rating && <span className="list-rating"><Star size={9} fill="currentColor" />{Number(item.rating).toFixed(1)}</span>}{item.imdbRating && <span className="list-rating list-rating-imdb">★{item.imdbRating}</span>}{item.tomatoRating && <span className={`list-rating list-rating-tomato ${getTomatoTier(item.tomatoRating).cls}`}>{getTomatoTier(item.tomatoRating).emoji}{item.tomatoRating}</span>}{item.metaRating && <span className="list-rating list-rating-meta">M{parseInt(item.metaRating)}</span>}{!(item.rating || item.imdbRating || item.tomatoRating || item.metaRating) && (item.tmdbId ? <span className="list-rating list-rating-loading" aria-label="Ratings loading"><span className="rating-skeleton" /></span> : <span className="list-rating list-rating-na">N/A</span>)}</div>
    </div>
    <div className="card-actions"><button onClick={() => setStatus(item, item.userStatus === 'watched' ? 'unwatched' : 'watched')} className={`watch-chip ${item.userStatus === 'watched' ? 'watched' : ''}`} aria-label={item.userStatus === 'watched' ? `Mark ${item.title} as unwatched` : `Mark ${item.title} as watched`} aria-pressed={item.userStatus === 'watched'}>{item.userStatus === 'watched' ? <><Check size={16} /><span>Watched</span></> : <><Play size={16} /><span>Watch</span></>}</button><button onClick={() => toggleBookmark(item)} className={`bookmark-chip ${item.bookmarked ? 'saved' : ''}`} aria-label={item.bookmarked ? 'Remove bookmark' : 'Save title'}><Bookmark size={18} fill={item.bookmarked ? 'currentColor' : 'none'} /></button></div>
  </article>;
}

const CARD_RENDER_FIELDS = [
  'id', 'title', 'poster', 'accent', 'phase', 'order', 'year', 'runtime', 'type', 'userStatus',
  'watchedDuration', 'releaseStatus', 'releaseDate', 'rating', 'imdbRating',
  'tomatoRating', 'metaRating', 'tmdbId', 'bookmarked', 'essential', 'universe',
];
const MemoMovieCard = React.memo(MovieCard, (previous, next) => (
  CARD_RENDER_FIELDS.every((field) => previous.item?.[field] === next.item?.[field]) &&
  previous.setSelected === next.setSelected &&
  previous.setStatus === next.setStatus &&
  previous.toggleBookmark === next.toggleBookmark &&
  previous.onWarning === next.onWarning &&
  previous.style?.['--accent'] === next.style?.['--accent'] &&
  previous.style?.animationDelay === next.style?.animationDelay
));

function ListSection({ items, sortBy = 'order', sortDirection = 'asc', sortKey, externalResults = [], externalLoading = false, query = '', setSelected, setStatus, toggleBookmark, onPlayExternal, onWarning }) {
  const pageSize = 12;
  const [page, setPage] = useState(1);
  const [viewMode, setViewMode] = useState('list');
  const pageCount = Math.max(1, Math.ceil(items.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const firstItem = (currentPage - 1) * pageSize;
  const visibleItems = items.slice(firstItem, firstItem + pageSize);
  const sortDescription = sortBy === 'order' ? 'Original story order'
    : sortBy === 'phase' ? 'Grouped by phase'
    : sortBy === 'year' || sortBy === 'release' ? (sortDirection === 'asc' ? 'Original release sequence' : 'Newest releases first')
    : sortBy === 'title' ? (sortDirection === 'asc' ? 'A to Z' : 'Z to A')
    : sortBy === 'popularity' ? (sortDirection === 'asc' ? 'Least popular first' : 'Most popular first')
    : sortBy === 'essential' ? 'Essential titles first'
    : (sortDirection === 'asc' ? 'Lowest rated first' : 'Highest rated first');
  useEffect(() => { setPage(1); }, [items.length]);

  // Swipe a row right to mark it watched, left to save it (touch only).
  const swipeRef = useRef(null);
  const suppressClickRef = useRef(false);
  const handleRowTouchStart = (event, item) => {
    const touch = event.touches[0];
    if (!touch) return;
    suppressClickRef.current = false;
    swipeRef.current = { x: touch.clientX, y: touch.clientY, dx: 0, vertical: false, item, el: event.currentTarget };
  };
  const handleRowTouchMove = (event) => {
    const state = swipeRef.current;
    const touch = event.touches[0];
    if (!state || !touch) return;
    const dx = touch.clientX - state.x;
    const dy = touch.clientY - state.y;
    if (!state.vertical && Math.abs(dy) > Math.abs(dx) + 6) {
      state.vertical = true;
      state.el.style.transform = '';
      return;
    }
    if (state.vertical) return;
    state.dx = Math.max(-120, Math.min(120, dx));
    state.el.style.transition = 'none';
    state.el.style.transform = `translateX(${state.dx}px)`;
  };
  const handleRowTouchEnd = () => {
    const state = swipeRef.current;
    swipeRef.current = null;
    if (!state) return;
    state.el.style.transition = '';
    state.el.style.transform = '';
    if (Math.abs(state.dx) < 64) return;
    suppressClickRef.current = true;
    const wasWatched = state.item.userStatus === 'watched';
    if (state.dx > 0) {
      setStatus(state.item, wasWatched ? 'unwatched' : 'watched');
      if (wasWatched) hapticTap(); else hapticSuccess();
    } else {
      toggleBookmark(state.item);
      hapticSelect();
    }
    window.setTimeout(() => { suppressClickRef.current = false; }, 420);
  };

  const goToPage = (nextPage) => {
    setPage(nextPage);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return <section className={`list-section ${viewMode === 'grid' ? 'is-grid-view' : 'is-list-view'}`}>
    <div className="list-results-bar">
      <div className="list-results-meta"><span className="list-results-count">{items.length ? `${String(firstItem + 1).padStart(2, '0')}–${String(Math.min(firstItem + pageSize, items.length)).padStart(2, '0')}` : '00'} <i>of</i> {String(items.length).padStart(2, '0')} <small>titles</small></span><span className="list-sort-description">{sortDescription}</span></div>
      <div className="list-results-actions">
        <div className="list-page-control" role="group" aria-label="Change list page"><button className="list-page-step" onClick={() => { hapticTap(); goToPage(currentPage - 1); }} disabled={currentPage === 1} aria-label="Previous page"><ChevronLeft size={15} /></button><span className="list-page-indicator" aria-label={`Page ${currentPage} of ${pageCount}`}><strong>{String(currentPage).padStart(2, '0')}</strong><i>/</i>{String(pageCount).padStart(2, '0')}</span><button className="list-page-step" onClick={() => { hapticTap(); goToPage(currentPage + 1); }} disabled={currentPage === pageCount} aria-label="Next page"><ChevronRight size={15} /></button></div>
        <div className={`list-view-toggle ${viewMode}`} role="group" aria-label="List view mode">
          <button className={viewMode === 'list' ? 'active' : ''} onClick={() => { hapticTap(); setViewMode('list'); }}>List</button>
          <button className={viewMode === 'grid' ? 'active' : ''} onClick={() => { hapticTap(); setViewMode('grid'); }}>Grid</button>
        </div>
      </div>
    </div>
    {viewMode === 'grid' ? <div key={`grid-${sortKey}`} className="movie-grid web-grid list-card-grid">{visibleItems.map((item, i) => <MemoMovieCard key={item.id} item={item} setSelected={setSelected} setStatus={setStatus} toggleBookmark={toggleBookmark} onWarning={onWarning} style={{ animationDelay: `${i * 30}ms` }} />)}</div> : <div key={`list-${sortKey}`} className="list-grid">{visibleItems.map((item, index) => <article className="list-row" key={item.id} data-state={item.userStatus} data-saved={item.bookmarked ? 'true' : 'false'} style={{ '--accent': item.accent, animationDelay: `${index * 30}ms` }} onClick={() => { if (suppressClickRef.current) return; hapticTap(); setSelected(item); }} onTouchStart={(event) => handleRowTouchStart(event, item)} onTouchMove={handleRowTouchMove} onTouchEnd={handleRowTouchEnd} onTouchCancel={handleRowTouchEnd} role="button" tabIndex={0} aria-label={`View ${item.title} details`} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSelected(item); } }}>
      <span className="list-index">{String(firstItem + index + 1).padStart(2, '0')}</span>
      <div className="list-poster"><PosterArt item={item} /></div>
      <div className="list-copy"><div className="list-title-line"><strong>{item.title}</strong>{getTitleGuidance(item) && <button className="warning-info-button" onClick={(event) => { event.stopPropagation(); onWarning(item); }} aria-label={`Show viewing guidance for ${item.title}`}><Info size={13} /></button>}<span className="phase-classification-tag">Phase {item.phase || '—'}</span>{item.essential ? <span className="essential-tag">Essential</span> : <span className="optional-tag">Optional</span>}{item.type === 'special' && <span className="special-capsule" aria-label="Special"><b>SPECIAL</b></span>}{item.releaseStatus === 'development' && <span className="card-release-badge development">In development</span>}{item.releaseStatus === 'rumored' && <span className="card-release-badge rumored">Rumored</span>}{item.releaseStatus === 'uncertain' && <span className="card-release-badge uncertain">Status unclear</span>}{item.userStatus !== 'unwatched' && <span className={`list-state ${item.userStatus}`}>{STATUS_LABELS[item.userStatus]}</span>}</div><div className="list-ratings-line">{item.rating && <span className="list-rating"><Star size={9} fill="currentColor" />{Number(item.rating).toFixed(1)}</span>}{item.imdbRating && <span className="list-rating list-rating-imdb">★{item.imdbRating}</span>}{item.tomatoRating && <span className={`list-rating list-rating-tomato ${getTomatoTier(item.tomatoRating).cls}`}>{getTomatoTier(item.tomatoRating).emoji}{item.tomatoRating}</span>}{item.metaRating && <span className="list-rating list-rating-meta">M{parseInt(item.metaRating)}</span>}{!(item.rating || item.imdbRating || item.tomatoRating || item.metaRating) && (item.tmdbId ? <span className="list-rating list-rating-loading" aria-label="Ratings loading"><span className="rating-skeleton" /></span> : <span className="list-rating list-rating-na">N/A</span>)}</div><div className="list-meta-line"><span>{item.year}</span><span>{item.type === 'film' ? 'Film' : item.type === 'series' ? 'Series' : item.type === 'special' ? 'Special' : 'One-Shot'}</span><span>{runtimeLabel(item.runtime, item.type)}</span>{item.season ? <span>Season {item.season}</span> : null}</div><p className="list-desc">{item.desc || `${item.title} in the complete ${item.universe === 'marvel' ? 'MCU' : 'DC'} story timeline.`}</p><div className="list-tags">{(item.genres || []).slice(0,3).map(g => <span key={g}>{g}</span>)}</div></div>
      <div className="list-actions" onClick={e => e.stopPropagation()}><button className={`list-watch ${item.userStatus === 'watched' ? 'watched' : ''}`} onClick={() => setStatus(item, item.userStatus === 'watched' ? 'unwatched' : 'watched')} aria-label={item.userStatus === 'watched' ? `Mark ${item.title} as unwatched` : `Mark ${item.title} as watched`} aria-pressed={item.userStatus === 'watched'}>{item.userStatus === 'watched' ? <><Check size={16} /><span>Watched</span></> : <><Play size={16} /><span>Watch</span></>}</button><StatusSelect item={item} setStatus={setStatus} /><button className={`list-bookmark ${item.bookmarked ? 'saved' : ''}`} onClick={() => toggleBookmark(item)} aria-label={item.bookmarked ? 'Remove bookmark' : 'Bookmark title'}><Bookmark size={18} fill={item.bookmarked ? 'currentColor' : 'none'} /></button></div>
    </article>)}</div>}
    {pageCount > 1 && <nav className="pagination" aria-label="Viewing list pages"><button onClick={() => goToPage(currentPage - 1)} disabled={currentPage === 1} aria-label="Previous page"><ChevronLeft size={18} /></button>{Array.from({ length: pageCount }, (_, index) => index + 1).map(pageNumber => <button key={pageNumber} className={currentPage === pageNumber ? 'active' : ''} aria-current={currentPage === pageNumber ? 'page' : undefined} onClick={() => goToPage(pageNumber)}>{pageNumber}</button>)}<button onClick={() => goToPage(currentPage + 1)} disabled={currentPage === pageCount} aria-label="Next page"><ChevronRight size={18} /></button></nav>}
    
    {items.length === 0 && externalResults.length === 0 && query && !externalLoading && (
      <div className="no-results">
        <p>No results found for "{query}"</p>
      </div>
    )}
  </section>;
}


const STATUS_META = {
  unwatched: { detail: 'Not started', icon: RotateCcw },
  watching: { detail: 'In progress', icon: Clock },
  watched: { detail: 'Completed', icon: Check },
  dropped: { detail: 'Stopped', icon: X },
};

function StatusSelect({ item, setStatus, compact = false, detail = false }) {
  const [open, setOpen] = React.useState(false);
  const [menuRect, setMenuRect] = React.useState(null);
  const ref = useRef(null);
  const menuRef = useRef(null);
  const triggerRef = useRef(null);
  const triggerLabel = compact && item.userStatus === 'unwatched' ? 'Unseen' : STATUS_LABELS[item.userStatus];

  const placeMenu = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const width = Math.min(280, window.innerWidth - 24);
    const height = detail ? 116 : 164;
    const left = Math.max(12, Math.min(rect.left + rect.width / 2 - width / 2, window.innerWidth - width - 12));
    const below = window.innerHeight - rect.bottom;
    const preferredTop = below >= height + 12 ? rect.bottom + 8 : rect.top - height - 8;
    const top = Math.max(12, Math.min(preferredTop, window.innerHeight - height - 12));
    setMenuRect({ left, top, width });
  }, []);

  useEffect(() => {
    const handleClick = (event) => {
      if (ref.current?.contains(event.target) || menuRef.current?.contains(event.target)) return;
      setOpen(false);
    };
    document.addEventListener('mousedown', handleClick);
    document.addEventListener('touchstart', handleClick, { passive: true });
    return () => {
      document.removeEventListener('mousedown', handleClick);
      document.removeEventListener('touchstart', handleClick);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    placeMenu();
    const closeOnEscape = (event) => { if (event.key === 'Escape') setOpen(false); };
    window.addEventListener('resize', placeMenu);
    window.addEventListener('scroll', placeMenu, true);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      window.removeEventListener('resize', placeMenu);
      window.removeEventListener('scroll', placeMenu, true);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [open, placeMenu]);

  const menu = open && menuRect ? createPortal(
    <div ref={menuRef} className={`status-dropdown status-dropdown-portal ${detail ? "detail-status-menu" : ""}`} style={{ left: menuRect.left, top: menuRect.top, width: menuRect.width, zIndex: 2147483000 }} role="listbox" aria-label={`Set status for ${item.title}`}>
      {STATUS.map(status => {
        const Icon = STATUS_META[status].icon;
        return <button key={status} className={`status-option ${status} ${item.userStatus === status ? 'active' : ''}`} role="option" aria-selected={item.userStatus === status} onClick={() => { if (status === 'watched') hapticSuccess(); else hapticSelect(); setStatus(item, status); setOpen(false); }}>
          <Icon size={18} className="status-option-icon" />
          <span className="status-option-label">{STATUS_LABELS[status]}</span>
          
          <small>{STATUS_META[status].detail}</small>
        </button>;
      })}
    </div>,
    document.body
  ) : null;

  return <>
    <div className={`status-select ${item.userStatus} ${compact ? 'compact' : ''} ${detail ? 'detail-status-select' : ''} ${open ? 'open' : ''}`} ref={ref}>
      <button ref={triggerRef} className="status-trigger" onClick={() => { hapticTap(); setOpen(value => !value); }} aria-haspopup="listbox" aria-expanded={open}>
        <span className="status-dot" aria-hidden="true" />
        <span className="status-label">{triggerLabel}</span>
        <ChevronDown size={13} className="status-chevron" aria-hidden="true" />
      </button>
    </div>
    {menu}
  </>;
}

/* ── Server Dropdown ─────────────────────────────────────────────────────────── */
function ServerDropdown({ server, onSelect }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    const handleClick = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);
  const SERVERS = { videasy: 'Videasy', moviepire: 'MoviePire' };
  return (
    <div className={`custom-dropdown server-dropdown ${open ? 'open' : ''}`} ref={ref}>
      <button className="custom-dropdown-trigger" onClick={() => setOpen(!open)} aria-haspopup="listbox" aria-expanded={open}>
        <span>{SERVERS[server] || server}</span>
        <ChevronDown size={14} className="dropdown-chevron" />
      </button>
      {open && (
        <div className="custom-dropdown-menu" role="listbox" aria-label="Select server">
          {Object.entries(SERVERS).map(([key, label]) => (
            <button
              key={key}
              className={`custom-dropdown-option ${server === key ? 'active' : ''}`}
              role="option"
              aria-selected={server === key}
              onClick={() => { onSelect(key); setOpen(false); }}
            >
              <span className="option-label">{label}</span>
              {server === key && <Check size={15} />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/* ── Episode Dropdown ───────────────────────────────────────────────────────── */
function EpisodeDropdown({ episodes, selected, onSelect, season }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    const handleClick = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);
  if (!episodes.length) {
    return (
      <div className="custom-dropdown episode-dropdown disabled">
        <button className="custom-dropdown-trigger" disabled>
          <span>No episodes</span>
          <ChevronDown size={14} className="dropdown-chevron" />
        </button>
      </div>
    );
  }
  return (
    <div className={`custom-dropdown episode-dropdown ${open ? 'open' : ''}`} ref={ref}>
      <button className="custom-dropdown-trigger" onClick={() => setOpen(!open)} aria-haspopup="listbox" aria-expanded={open} aria-label="Select episode to download">
        <span>S{season} E{selected}</span>
        <ChevronDown size={14} className="dropdown-chevron" />
      </button>
      {open && (
        <div className="custom-dropdown-menu episode-menu" role="listbox" aria-label="Select episode">
          {episodes.map(ep => (
            <button
              key={ep.episode}
              className={`custom-dropdown-option ${selected === ep.episode ? 'active' : ''}`}
              role="option"
              aria-selected={selected === ep.episode}
              onClick={() => { onSelect(ep.episode); setOpen(false); }}
            >
              <span className="option-label">
                <span className="ep-num">E{String(ep.episode).padStart(2, '0')}</span>
                <span className="ep-title">{ep.title || `Episode ${ep.episode}`}</span>
              </span>
              {selected === ep.episode && <Check size={15} />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/* ── Rating Chips (DetailView) ──────────────────────────────────────────────── */
const getTomatoTier = (rating) => {
  const pct = parseInt(rating) || 0;
  if (pct >= 75) return { emoji: '🍅', cls: 'certified-fresh', label: 'Certified Fresh' };
  if (pct >= 60) return { emoji: '🍅', cls: 'fresh', label: 'Fresh' };
  return { emoji: '💀', cls: 'rotten', label: 'Rotten' };
};

function RatingChips({ item }) {
  const tmdb = item.rating?.toFixed ? item.rating.toFixed(1) : (item.rating ?? null);
  const imdb = item.imdbRating;
  const tomato = item.tomatoRating;
  const meta = item.metaRating ? parseInt(item.metaRating) : null;
  return (
    <>
      {tmdb && <span className="detail-rating tmdb-rating"><Star size={15} fill="currentColor" /> {tmdb}<small>TMDB</small></span>}
      {imdb && <span className="detail-rating imdb-rating">★ {imdb}<small>IMDb</small></span>}
      {tomato && (() => { const t = getTomatoTier(tomato); return <span className={`detail-rating tomato-rating ${t.cls}`}>{t.emoji} {tomato}<small>{t.label}</small></span>; })()}
      {meta && <span className="detail-rating meta-rating">M {meta}<small>Meta</small></span>}
      {!tmdb && !imdb && !tomato && !meta && (item.tmdbId
        ? <span className="detail-rating is-loading" aria-label="Ratings loading"><span className="rating-skeleton" /><small>Loading</small></span>
        : <span className="detail-rating is-empty"><Star size={15} fill="currentColor" /> N/A</span>)}
    </>
  );
}

function AnalyticsPanel({ stats, large = false, children, onOpenJourney }) {
  const total = Math.max(0, Number(stats.total) || 0);
  const watched = Math.max(0, Number(stats.watched) || 0);
  const watching = Math.max(0, Number(stats.watching) || 0);
  const dropped = Math.max(0, Number(stats.dropped) || 0);
  const saved = Math.max(0, Number(stats.bookmarked) || 0);
  const unwatched = Math.max(0, Number(stats.unwatched) || 0);
  const percent = Math.max(0, Math.min(100, Number(stats.percent) || 0));
  const format = value => value.toLocaleString();
  const breakdown = [
    { label: 'Watched', value: watched, tone: 'watched' },
    { label: 'Watching', value: watching, tone: 'watching' },
    { label: 'Unwatched', value: unwatched, tone: 'unwatched' },
    { label: 'Dropped', value: dropped, tone: 'dropped' },
  ];
  const summary = total === 0
    ? 'Your watchlist is ready for its first chapter.'
    : watched === total
      ? 'Every title in this collection is marked watched.'
      : percent >= 75
        ? 'You have made serious progress through this collection.'
        : percent >= 35
          ? 'Your collection is taking shape. Keep the momentum going.'
          : 'A whole universe of stories is still waiting for you.';
  return (
    <section className={`analytics-panel stats-dashboard ${large ? 'large' : ''}`}>
      <div className="stats-dashboard-hero">
        <div className="stats-dashboard-copy">
          <span className="stats-dashboard-eyebrow"><BarChart3 size={14}/> YOUR COLLECTION AT A GLANCE</span>
          <h1>Every story.<br/><span>Your progress.</span></h1>
          <p>{summary}</p>
          <div className="stats-dashboard-progress">
            <div className="stats-dashboard-progress-label"><span>Overall completion</span><strong>{percent}%</strong></div>
            <div className="stats-dashboard-track" role="progressbar" aria-label="Overall completion" aria-valuenow={percent} aria-valuemin="0" aria-valuemax="100"><span style={{ width: `${percent}%` }}/></div>
            <small>{format(watched)} watched out of {format(total)} tracked titles</small>
          </div>
        </div>
        <div className="stats-dashboard-ring-wrap">
          <div className="stats-dashboard-ring" style={{ '--stats-progress': `${percent * 3.6}deg` }}>
            <div className="stats-dashboard-ring-inner"><strong>{percent}<small>%</small></strong><span>COMPLETE</span></div>
          </div>
          <span className="stats-dashboard-ring-caption">YOUR JOURNEY SO FAR</span>
        </div>
      </div>

      <div className="stats-dashboard-cards">
        <article className="stats-dashboard-card stats-card-total">
          <span className="stats-card-icon"><Clapperboard size={18}/></span>
          <span className="stats-card-label">Total tracked</span>
          <strong>{format(total)}</strong>
          <small>Titles in this universe</small>
        </article>
        <article className="stats-dashboard-card">
          <span className="stats-card-icon"><Check size={18}/></span>
          <span className="stats-card-label">Watched</span>
          <strong>{format(watched)}</strong>
          <small>Marked as complete</small>
        </article>
        <article className="stats-dashboard-card">
          <span className="stats-card-icon"><Play size={18}/></span>
          <span className="stats-card-label">In progress</span>
          <strong>{format(watching)}</strong>
          <small>Currently watching</small>
        </article>
        <article className="stats-dashboard-card">
          <span className="stats-card-icon"><Bookmark size={18}/></span>
          <span className="stats-card-label">Saved</span>
          <strong>{format(saved)}</strong>
          <small>Titles on your watchlist</small>
        </article>
        <article className="stats-dashboard-card">
          <span className="stats-card-icon"><Clock size={18}/></span>
          <span className="stats-card-label">Watch time</span>
          <strong className="stats-card-time">{stats.watchedTime || '0m'}</strong>
          <small>Runtime of watched titles</small>
        </article>
        <article className="stats-dashboard-card">
          <span className="stats-card-icon"><Star size={18}/></span>
          <span className="stats-card-label">Longest sequence</span>
          <strong>{format(Number(stats.streak) || 0)}</strong>
          <small>Consecutive titles in timeline</small>
        </article>
      </div>

      {children && <div className="stats-dashboard-shared-activity">{children}</div>}

      {onOpenJourney && <button type="button" className="stats-journey-launch" onClick={onOpenJourney}>
        <span className="stats-journey-launch-icon"><Compass size={20}/></span>
        <span className="stats-journey-launch-copy"><small>GO BEYOND THE NUMBERS</small><strong>Explore your story journey</strong><em>Trace performers, keep a movie journal and collect milestones.</em></span>
        <span className="stats-journey-launch-action">Explore <ChevronRight size={16}/></span>
      </button>}

      <div className="stats-dashboard-breakdown">
        <div className="stats-breakdown-heading">
          <div><span>THE DETAILS</span><h2>Collection breakdown</h2></div>
          <strong>{format(total)} <small>titles</small></strong>
        </div>
        <div className="stats-breakdown-bar" role="img" aria-label={breakdown.map(item => `${item.label}: ${item.value}`).join(', ')}>
          {breakdown.map(item => <span key={item.tone} className={`stats-segment-${item.tone}`} style={{ width: total ? `${item.value / total * 100}%` : '0%' }}/>)}
        </div>
        <div className="stats-breakdown-legend">
          {breakdown.map(item => (
            <div className="stats-breakdown-item" key={item.tone}>
              <span className={`stats-breakdown-dot stats-segment-${item.tone}`}/>
              <span>{item.label}</span>
              <strong>{format(item.value)}</strong>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function DetailView({ item, onClose, setStatus, toggleBookmark, onStartWatch, onOpenItem, activeItems, connectedItems }) {
  // Keep the selected title's universe in local scope; this portal is outside App's state tree.
  const universe = item?.universe || 'marvel';
  const universeLabel = item.external
    ? ({ anime: 'Anime', hollywood: 'Hollywood', marvel: 'Marvel', dc: 'DC', sony: 'Sony', xmen: 'X-Men' }[item.category] || 'Upcoming release')
    : universeFullName(item.universe);
  const guidance = getTitleGuidance(item);
  const [inlineTrailer, setInlineTrailer] = useState(null);
  const [isTrailerExpanded, setIsTrailerExpanded] = useState(false);
  const [searchSheet, setSearchSheet] = useState(false);
  const [detailEpisodes, setDetailEpisodes] = useState([]);
  const [episodesLoading, setEpisodesLoading] = useState(false);
  const [externalDetails, setExternalDetails] = useState(null);
  const [externalDetailsLoading, setExternalDetailsLoading] = useState(false);
  const [downloadWarningOpen, setDownloadWarningOpen] = useState(false);
  const [descriptionRevealed, setDescriptionRevealed] = useState(false);
  useEffect(() => { setDescriptionRevealed(false); }, [item.id]);
  const detailDownloadUrl = buildDownloadUrl({ mediaType: item.type === 'series' ? 'tv' : 'movie', tmdbId: item.tmdbId, season: item.season || 1, episode: item.epStart || 1 });
  useEffect(() => {
    let cancelled = false;
    const mediaType = item.mediaType || (item.type === 'series' || item.type === 'tv' ? 'tv' : 'movie');
    const normalizedTitle = String(item.title || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const detailKey = `detail:v2:${mediaType}:${item.tmdbId || `${normalizedTitle}:${String(item.year || '').slice(0, 4)}`}`;
    const cachedDetail = getFromCache(detailKey);
    const legacyCacheKey = metadataCacheKey({ tmdbId: item.tmdbId, season: item.season });
    const legacyCached = legacyCacheKey ? getFromCache(legacyCacheKey) : null;
    const usableCachedCast = Array.isArray(cachedDetail?.cast) && cachedDetail.cast.some(person => person.character);
    setExternalDetails(cachedDetail || (legacyCached ? { ...legacyCached, cast: legacyCached.cast || [] } : null));
    setExternalDetailsLoading(!usableCachedCast);
    if (usableCachedCast) {
      setExternalDetailsLoading(false);
      return undefined;
    }
    if (!item.tmdbId && !item.title) {
      setExternalDetailsLoading(false);
      return undefined;
    }
    const params = new URLSearchParams({ mediaType });
    if (item.tmdbId) params.set('tmdbId', String(item.tmdbId));
    params.set('title', item.title || '');
    if (item.year) params.set('year', String(item.year).slice(0, 4));
    fetch(apiUrl(`/api/tmdb/description?${params.toString()}`))
      .then(response => response.ok ? response.json() : null)
      .then(data => {
        if (cancelled || !data?.success) return;
        setExternalDetails(data);
        setCache(detailKey, data);
        if (legacyCacheKey) {
          const previous = getFromCache(legacyCacheKey) || {};
          setCache(legacyCacheKey, { ...previous, overview: data.overview, cast: data.cast || [], crew: data.crew || [], runtime: data.runtime, genres: data.genres });
        }
      })
      .catch(() => {})
      .finally(() => { if (!cancelled) setExternalDetailsLoading(false); });
    return () => { cancelled = true; };
  }, [item.id, item.external, item.tmdbId, item.mediaType, item.type, item.title, item.year, item.season]);
  useEffect(() => {
    if (item.type !== 'series' && item.type !== 'tv') {
      setDetailEpisodes([]);
      return undefined;
    }
    let cancelled = false;
    const season = Number(item.season || 1);
    const seriesKey = item.tmdbId || String(item.title || '').toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const episodeCacheKey = `series-episodes:v1:${seriesKey}:${season}`;
    const cachedEpisodes = getFromCache(episodeCacheKey);
    const cachedList = Array.isArray(cachedEpisodes) ? cachedEpisodes : [];
    const filterRange = rows => (rows || []).filter(episode =>
      (!item.epStart || Number(episode.episode) >= item.epStart) &&
      (!item.epEnd || Number(episode.episode) <= item.epEnd)
    );
    setDetailEpisodes(filterRange(cachedList));
    setEpisodesLoading(!cachedList.length);
    fetch(apiUrl(`/api/tmdb/episodes?tmdbId=${encodeURIComponent(item.tmdbId || '')}&title=${encodeURIComponent(item.title || '')}&season=${season}&expectedEpisodes=${encodeURIComponent(item.episodes || '')}`))
      .then(response => response.ok ? response.json() : null)
      .then(data => {
        if (cancelled) return;
        const rows = Array.isArray(data?.episodes) ? data.episodes : [];
        if (rows.length) setCache(episodeCacheKey, rows);
        if (rows.length || !cachedList.length) setDetailEpisodes(filterRange(rows));
      })
      .catch(() => { if (!cancelled && !cachedList.length) setDetailEpisodes([]); })
      .finally(() => { if (!cancelled) setEpisodesLoading(false); });
    return () => { cancelled = true; };
  }, [item.id, item.tmdbId, item.type, item.season, item.epStart, item.epEnd]);
  const prerequisiteEntries = useMemo(() => {
    if (!guidance) return [];
    const source = Array.isArray(connectedItems) && connectedItems.length ? connectedItems : activeItems;
    const titles = guidance.watchTitles || [];
    return titles.map(title => {
      const key = String(title).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
      return source?.find(entry => entry?.id !== item.id && String(entry?.title || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim() === key) || null;
    }).filter(entry => entry && entry.userStatus !== 'watched');
  }, [guidance, connectedItems, activeItems, item.id]);
  const showTrailer = () => {
    const match = getTrailerByTitle(item.title);
    const id = match?.primary?.youtubeId || match?.youtubeId;
    if (id) {
      setInlineTrailer(`${trailerEmbedUrl(id)}&autoplay=1`);
      setIsTrailerExpanded(true);
    } else {
      window.open(`https://www.youtube.com/results?search_query=${encodeURIComponent(`${item.title} official trailer`)}`, '_blank', 'noopener');
    }
  };
  const closeTrailer = () => {
    setIsTrailerExpanded(false);
    setTimeout(() => setInlineTrailer(null), 400);
  };

  const [snapping, setSnapping] = useState(false);
  const [snapError, setSnapError] = useState(null);
  const snapCard = async () => {
    if (snapping) return;
    setSnapping(true);
    setSnapError(null);
    let posterUrl = null;
    try {
      const W = 1080, H = 1350, scale = 2;
      const light = document.documentElement.getAttribute('data-theme') === 'light';
      const accent = item.accent || '#d6a45b';
      const ink = '#ffffff';
      const muted = 'rgba(255,255,255,.76)';
      let poster = null;
      if (item.poster) {
        try {
          const response = await fetch(item.poster, { mode: 'cors' });
          if (response.ok) {
            posterUrl = URL.createObjectURL(await response.blob());
            poster = await new Promise(resolve => {
              const image = new Image();
              image.onload = () => resolve(image);
              image.onerror = () => resolve(null);
              image.src = posterUrl;
            });          }
        } catch { /* Cross-origin artwork is optional; the card still renders. */ }
      }

      const canvas = document.createElement('canvas');
      canvas.width = W * scale;
      canvas.height = H * scale;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas unavailable');
      ctx.scale(scale, scale);
      const rounded = (x, y, w, h, r) => {
        ctx.beginPath();
        ctx.roundRect(x, y, w, h, r);
      };
      const cover = (image, x, y, w, h) => {
        const iw = image.naturalWidth || image.width;
        const ih = image.naturalHeight || image.height;
        const ratio = Math.max(w / iw, h / ih);
        const sw = w / ratio, sh = h / ratio;
        ctx.drawImage(image, (iw - sw) / 2, (ih - sh) / 2, sw, sh, x, y, w, h);
      };
      const fitText = (text, font, maxWidth, maxLines = 2) => {
        ctx.font = font;
        const words = String(text || '').trim().split(/\s+/).filter(Boolean);
        const lines = [];
        let line = '';
        for (const word of words) {
          const candidate = line ? line + ' ' + word : word;
          if (ctx.measureText(candidate).width <= maxWidth) line = candidate;
          else {
            if (line) lines.push(line);
            line = word;
            if (lines.length >= maxLines) break;
          }
        }
        if (line && lines.length < maxLines) lines.push(line);
        if (lines.length === maxLines && words.length && lines.join(' ').length < String(text || '').trim().length) {
          let last = lines[maxLines - 1];
          while (last && ctx.measureText(last + '…').width > maxWidth) last = last.slice(0, -1);
          lines[maxLines - 1] = last.trimEnd() + '…';
        }
        return lines;
      };
      const universeLabel = item.external
        ? ({ anime:'ANIME', hollywood:'HOLLYWOOD', marvel:'MARVEL', dc:'DC', sony:'SONY', xmen:'X-MEN' }[item.category] || 'COMING SOON')
        : item.universe === 'marvel' ? 'MARVEL CINEMATIC UNIVERSE'
        : item.universe === 'xmen' ? 'X-MEN UNIVERSE'
        : item.universe === 'sony' ? 'SONY SPIDER-MAN UNIVERSE' : 'DC UNIVERSE';
      const chapter = item.external ? (item.source === 'anilist' ? 'ANIME COLLECTION' : 'FEATURED TITLE') : 'THE SAGA · ' + String(item.order || item.id).padStart(2, '0');

      // Full-bleed artwork atmosphere, with the same restrained cinematic blur used by the site.
      ctx.fillStyle = '#090d14';
      ctx.fillRect(0, 0, W, H);
      if (poster) {
        ctx.save();
        ctx.globalAlpha = light ? .34 : .52;
        if ('filter' in ctx) ctx.filter = 'blur(64px) saturate(1.45) brightness(.72)';
        cover(poster, -90, -90, W + 180, H + 180);
        ctx.restore();
      }
      const atmosphere = ctx.createLinearGradient(0, 0, 0, H);
      atmosphere.addColorStop(0, 'rgba(5,9,15,.42)');
      atmosphere.addColorStop(.38, 'rgba(5,9,15,.35)');
      atmosphere.addColorStop(.68, 'rgba(5,9,15,.88)');
      atmosphere.addColorStop(1, 'rgba(5,9,15,.98)');
      ctx.fillStyle = atmosphere;
      ctx.fillRect(0, 0, W, H);

      // Fine frame and quiet brand line.
      ctx.strokeStyle = 'rgba(255,255,255,.18)';
      ctx.lineWidth = 2;
      rounded(28, 28, W - 56, H - 56, 30);
      ctx.stroke();
      ctx.fillStyle = accent;
      rounded(76, 78, 54, 6, 3);
      ctx.fill();

      ctx.font = '800 22px Inter, sans-serif';
      ctx.fillStyle = 'rgba(255,255,255,.88)';
      ctx.fillText('INCURSION', 76, 132);
      ctx.font = '700 17px Inter, sans-serif';
      ctx.fillStyle = 'rgba(255,255,255,.68)';
      const labelWidth = ctx.measureText(universeLabel).width;
      ctx.fillText(universeLabel, W - 76 - labelWidth, 132);

      // Artwork is the hero: no competing info tiles or crowded rating strips.
      const posterBox = { x: 255, y: 174, w: 570, h: 700 };
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,.42)';
      ctx.shadowBlur = 48;
      ctx.shadowOffsetY = 24;
      rounded(posterBox.x, posterBox.y, posterBox.w, posterBox.h, 22);
      ctx.fillStyle = 'rgba(255,255,255,.08)';
      ctx.fill();
      ctx.restore();
      ctx.save();
      rounded(posterBox.x, posterBox.y, posterBox.w, posterBox.h, 22);
      ctx.clip();
      if (poster) cover(poster, posterBox.x, posterBox.y, posterBox.w, posterBox.h);
      else {
        const fallback = ctx.createLinearGradient(posterBox.x, posterBox.y, posterBox.x + posterBox.w, posterBox.y + posterBox.h);
        fallback.addColorStop(0, '#27384a');
        fallback.addColorStop(1, '#111923');
        ctx.fillStyle = fallback;
        ctx.fillRect(posterBox.x, posterBox.y, posterBox.w, posterBox.h);
        ctx.fillStyle = 'rgba(255,255,255,.8)';
        ctx.font = '800 34px Inter, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(item.title || 'FEATURED TITLE', W / 2, posterBox.y + posterBox.h / 2);
        ctx.textAlign = 'left';
      }
      ctx.restore();
      ctx.strokeStyle = 'rgba(255,255,255,.32)';
      ctx.lineWidth = 2;
      rounded(posterBox.x, posterBox.y, posterBox.w, posterBox.h, 22);
      ctx.stroke();

      // Editorial information block with deliberate hierarchy and generous spacing.
      const infoTop = 922;
      ctx.fillStyle = accent;
      ctx.font = '800 17px Inter, sans-serif';
      ctx.fillText(chapter.toUpperCase(), 76, infoTop);
      const title = item.title || 'Untitled';
      let titleSize = 66;
      let titleLines;
      do {
        titleLines = fitText(title, `900 ${titleSize}px Inter, sans-serif`, W - 152, 2);
        if (titleLines.length <= 2 && titleSize <= 66) break;
        titleSize -= 3;
      } while (titleSize > 38);
      ctx.font = `900 ${titleSize}px Inter, sans-serif`;
      ctx.fillStyle = ink;
      titleLines.forEach((line, index) => ctx.fillText(line, 76, infoTop + 82 + index * (titleSize + 5)));

      const metaBits = [item.year, runtimeLabel(item.runtime, item.type), item.type === 'series' || item.type === 'tv' ? 'Series' : item.type === 'special' ? 'Special' : item.type === 'short' ? 'One-Shot' : 'Film', item.phase ? `Phase ${item.phase}` : null].filter(Boolean);
      const metaY = infoTop + 82 + titleLines.length * (titleSize + 5) + 18;
      ctx.font = '600 23px Inter, sans-serif';
      ctx.fillStyle = muted;
      ctx.fillText(metaBits.join('   ·   '), 78, metaY);

      const lineY = 1250;
      ctx.strokeStyle = 'rgba(255,255,255,.22)';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(76, lineY); ctx.lineTo(W - 76, lineY); ctx.stroke();
      ctx.font = '700 16px Inter, sans-serif';
      ctx.fillStyle = 'rgba(255,255,255,.66)';
      ctx.fillText('YOUR UNIVERSE. YOUR VIEWING JOURNEY.', 76, 1292);
      ctx.fillStyle = accent;
      ctx.beginPath(); ctx.arc(W - 82, 1286, 6, 0, Math.PI * 2); ctx.fill();

      const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
      if (!blob) throw new Error('Image export failed');
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${slugifyPosterName(item.title)}-snap.png`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      console.error('Snap failed:', err);
      setSnapError('Failed');
      setTimeout(() => setSnapError(null), 2500);
    } finally {
      if (posterUrl) URL.revokeObjectURL(posterUrl);
      setSnapping(false);
    }
  };

  const modalRef = React.useRef(null);
  React.useEffect(() => {
    if (isTrailerExpanded && modalRef.current) modalRef.current.scrollTo({ top: 0, behavior: 'smooth' });
  }, [isTrailerExpanded]);

  const itemRoadmap = useMemo(() => getRoadmap(item, activeItems), [activeItems, item]);
  // DetailView is rendered in a portal and has no access to App's universe state.
  // Derive the styling scope from the selected item, with a safe fallback.
  const detailUniverse = item.universe || 'marvel';

  return <div className="detail-overlay is-fullscreen-detail" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <article role="dialog" aria-modal="true" aria-labelledby="detail-title" style={{ '--accent': item.accent }} data-universe={detailUniverse} className={`detail-modal is-fullscreen-detail-modal universe-${detailUniverse}`}>
      {item.poster && <div className="detail-bg" aria-hidden="true"><img className="detail-backdrop" src={item.poster} alt="" width="300" height="450" decoding="async" /><div className="detail-backdrop-shade" /></div>}
      <div className="detail-modal-scroll" ref={modalRef}>
      <div className="detail-close-dock">
        <button className="detail-back-link" onClick={onClose} aria-label={item.external ? 'Back to release calendar' : 'Back'}>
          <ArrowLeft size={17} /><span>{item.external ? 'Release calendar' : 'Back'}</span>
        </button>
      </div>
      <div className={`detail-layout${isTrailerExpanded ? ' has-trailer' : ''}`}>
        <div className="detail-media">
          <div className={`detail-poster${isTrailerExpanded ? ' is-expanded' : ''}`}>
            {inlineTrailer
              ? <div className="detail-inline-trailer"><iframe src={inlineTrailer} title={`${item.title} trailer`} allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowFullScreen /><button onClick={closeTrailer} aria-label="Close trailer"><X size={20} /></button></div>
              : <PosterArt item={item} />}
          </div>
        </div>
        <div className="detail-content">
          {!isTrailerExpanded && (
            <div className="detail-actions-row">
              <button className="detail-watch-now" onClick={() => setSearchSheet(true)} aria-label={`Find where to watch ${item.title}`}><Play size={18} /> Watch Now</button>
              <button className="detail-trailer" onClick={showTrailer}><Clapperboard size={18} /> Watch trailer</button>
              {detailDownloadUrl && <button className="detail-download" onClick={()=>setDownloadWarningOpen(true)}><Download size={17}/> Download</button>}
            </div>
          )}
          <div className="detail-kicker"><span>{item.external ? universeLabel : universeFullName(item.universe)}</span><span>{item.external ? (item.source==='anilist'?'ANILIST':'TMDB') : `#${String(item.order || item.id).padStart(2, '0')}`}</span></div>
          <h1 id="detail-title">{item.title} {!item.external&&<span className="phase-badge">Phase {item.phase || '—'}</span>}</h1>
          {prerequisiteEntries.length > 0 && <div className="detail-spoiler-warning"><ShieldAlert size={18} /><div><strong>Watch before this</strong><p>Watch first: {prerequisiteEntries.map(entry => entry.title).join(' · ')}</p></div></div>}
          <div className="detail-chips"><RatingChips item={item} />{(item.genres || []).slice(0,3).map(g => <span key={g}>{g}</span>)}</div>
          {item.memorial && <div className="armor-wars-memorial"><span className="armor-wars-memorial-mark">✦</span><div><span className="armor-wars-memorial-kicker">IN MEMORIAM</span><strong>Armor Wars</strong><p>One last salute to the War Machine project that never took flight. Cancelled, but not forgotten. Rhodey deserved his moment.</p></div></div>}{item.userStatus === 'watched' || descriptionRevealed ? <p className="detail-description">{externalDetails?.overview || item.desc || `Discover ${item.title} and its release details.`}</p> : <div className="detail-spoiler-locked"><ShieldAlert size={19}/><div><strong>Spoiler alert</strong><p>The synopsis may reveal story details. Keep it hidden until you’re ready.</p></div><button type="button" onClick={() => setDescriptionRevealed(true)}>Reveal synopsis</button></div>}
          <section className="external-cast-section detail-characters-section"><div className="external-cast-heading"><div><span className="detail-section-eyebrow">THE FACES OF THIS STORY</span><h2>Characters & cast</h2>{externalDetails?.castSource==='tvmaze'&&<small>TV data: <a href="https://www.tvmaze.com/" target="_blank" rel="noopener noreferrer">TVmaze</a></small>}</div>{externalDetailsLoading&&<small>Loading…</small>}</div>{externalDetails?.cast?.length?<div className="external-cast-grid">{externalDetails.cast.slice(0,24).map(person=><div className="external-cast-person" key={`${person.id}-${person.character}`}><div className="external-cast-photo">{person.profile&&<img src={person.profile} alt="" loading="lazy"/>}</div><span><strong>{person.name}</strong></span></div>)}</div>:!externalDetailsLoading&&<p className="external-cast-empty">Character information is not available for this title yet.</p>}</section>
          {(item.external||externalDetails?.tmdbUrl||externalDetails?.tvmazeUrl||externalDetails?.wikidataUrl||externalDetails?.imageAttribution)&&<div className="external-source-links"><span>Metadata & image sources</span>{(externalDetails?.homepage||item.externalSourceUrl)&&<a href={externalDetails?.homepage||item.externalSourceUrl} target="_blank" rel="noopener noreferrer">Official source <ExternalLink size={14}/></a>}{externalDetails?.tmdbUrl&&<a href={externalDetails.tmdbUrl} target="_blank" rel="noopener noreferrer">TMDB <ExternalLink size={14}/></a>}{externalDetails?.tvmazeUrl&&<a href={externalDetails.tvmazeUrl} target="_blank" rel="noopener noreferrer">TVmaze <ExternalLink size={14}/></a>}{externalDetails?.wikidataUrl&&<a href={externalDetails.wikidataUrl} target="_blank" rel="noopener noreferrer">Wikidata <ExternalLink size={14}/></a>}{externalDetails?.wikipediaUrl&&<a href={externalDetails.wikipediaUrl} target="_blank" rel="noopener noreferrer">Wikipedia <ExternalLink size={14}/></a>}{externalDetails?.imdbUrl&&<a href={externalDetails.imdbUrl} target="_blank" rel="noopener noreferrer">IMDb <ExternalLink size={14}/></a>}{externalDetails?.imageAttribution&&<a href={externalDetails.imageAttribution.filePage} target="_blank" rel="noopener noreferrer">Image: Wikimedia Commons · {externalDetails.imageAttribution.license}{externalDetails.imageAttribution.artist?` · ${externalDetails.imageAttribution.artist}`:``} <ExternalLink size={14}/></a>}</div>}
          <div className="detail-facts"><div><Calendar size={18} /><span>{item.external?'Release date':'Release year'}</span><strong>{item.external&&item.releaseDate?new Date(`${item.releaseDate}T12:00:00`).toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'}):item.year}</strong></div><div><Timer size={18} /><span>Runtime</span><strong>{runtimeLabel(externalDetails?.runtime||item.runtime, item.type)}</strong></div><div><Sparkles size={18} /><span>Format</span><strong>{item.type}</strong></div>{item.userStatus === 'watching' && item.watchedDuration > 30000 && <div><Clock size={18} /><span>Watched</span><strong>{watchTimeLabel(item)}</strong></div>}</div>
          {(item.type === 'series' || item.type === 'tv') && (
             <section className="detail-episodes" aria-label="Episodes">
               <div className="detail-episodes-heading">
                 <div><span className="detail-section-eyebrow">Season {item.season || 1}</span><h3>Episodes</h3></div>
                 <span>{episodesLoading ? 'Loading episodes…' : detailEpisodes.length ? `${detailEpisodes.length} episodes` : 'Episode list unavailable'}</span>
               </div>
               {detailEpisodes.length > 0 && (
                 <div className="detail-episode-list">
                   {detailEpisodes.map(episode => (
                     <div className="detail-episode-item" key={episode.episode}>
                       <span className="detail-episode-number">{String(episode.episode).padStart(2, '0')}</span>
                       <span className="detail-episode-name">{episode.title || `Episode ${episode.episode}`}</span>
                       {episode.runtime ? <span className="detail-episode-runtime">{episode.runtime} min</span> : null}
                     </div>
                   ))}
                 </div>
               )}
             </section>
           )}
           <div className="detail-progress-actions">{!item.external&&<StatusSelect item={item} setStatus={setStatus} compact detail />}<button className={`detail-bookmark ${item.bookmarked ? 'saved' : ''}`} onClick={() => toggleBookmark(item)} aria-label={item.bookmarked ? 'Remove bookmark' : 'Save title'}><Bookmark size={19} fill={item.bookmarked ? 'currentColor' : 'none'} /></button>{!item.external&&<button className={`detail-snap${snapError ? ' snap-failed' : ''}`} onClick={snapCard} disabled={snapping} aria-label={`Snapshot ${item.title} as shareable card`}><Camera size={17} /><span>{snapping ? '…' : snapError || 'Snap'}</span></button>}</div>
          {!item.external && <ConnectedStoriesBoard item={item} items={connectedItems || activeItems} existingRoadmapIds={itemRoadmap?.siblings?.map(part => part.id) || []} onPlay={(target) => onOpenItem(target)} />}
          {!item.external&&itemRoadmap && (
            <RoadmapBoard
              segments={itemRoadmap.segments}
              complete={itemRoadmap.complete}
              total={itemRoadmap.siblings.length}
              title="Viewing roadmap"
              eyebrow="Recommended sequence"
              onPlay={(target) => onOpenItem(target)}
            />
          )}
          </div>
      </div>
      </div>
      {downloadWarningOpen && <div className="watch-download-warning" role="presentation"><section role="dialog" aria-modal="true" aria-label="External download warning"><div className="watch-download-warning-icon"><ShieldAlert size={22}/></div><h2>You're leaving Incursion</h2><p>This download page is operated by an external third party. It is not affiliated with or endorsed by MCU Viewing Order / Incursion and may contain advertisements, pop-ups or misleading buttons. The listed download destination is a legacy external link and availability is not guaranteed.</p><div><button type="button" onClick={()=>setDownloadWarningOpen(false)}>Stay here</button><a href={detailDownloadUrl} target="_blank" rel="noopener noreferrer" onClick={()=>setDownloadWarningOpen(false)}>Continue externally <ExternalLink size={14}/></a></div></section></div>}
      {searchSheet && <SearchLinksDialog
        item={item}
        onClose={() => setSearchSheet(false)}
        onWatchNow={() => { setSearchSheet(false); onStartWatch(item, item.tmdbId, item.type === 'series' ? 'tv' : 'movie'); }}
      />}
    </article>
  </div>;
}

/* Watch Now hands off to the web instead of pretending to stream in place. */
function SearchLinksDialog({ item, onClose, onWatchNow }) {
  const query = encodeURIComponent(`${item.title} ${item.year || ''}`.trim());
  const options = [
    { key: 'youtube', label: 'YouTube', note: 'Official trailers and clips', href: `https://www.youtube.com/results?search_query=${encodeURIComponent(`${item.title} official trailer`)}` },
    { key: 'justwatch', label: 'JustWatch', note: 'Which service streams it', href: `https://www.justwatch.com/us/search?q=${encodeURIComponent(item.title)}` },
    { key: 'google', label: 'Google', note: 'Everywhere it is available', href: `https://www.google.com/search?q=${query}+where+to+watch` },
  ];
  return <div className="search-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <div className="search-sheet" role="dialog" aria-modal="true" aria-labelledby="search-sheet-title">
      <header>
        <p className="eyebrow">Playback lives elsewhere</p>
        <h2 id="search-sheet-title">Where to watch {item.title}</h2>
      </header>
      <div className="search-links">
        {options.map(option => <a key={option.key} href={option.href} target="_blank" rel="noopener noreferrer" onClick={onClose}>
          <span><strong>{option.label}</strong><small>{option.note}</small></span>
          <ExternalLink size={16} />
        </a>)}
      </div>
      <div className="search-sheet-actions">
        <button className="search-primary" onClick={onWatchNow}><Play size={16} /> Watch now</button>
        <button className="search-secondary" onClick={onClose}>Close</button>
      </div>
    </div>
  </div>;
}
/* Shared viewing roadmap: numbered timeline rail with branch chips. */
function RoadmapBoard({ segments = [], complete = 0, total = 0, title = 'Viewing roadmap', eyebrow = 'Recommended sequence', onPlay, footer }) {
  const steps = useMemo(() => {
    const list = [];
    (Array.isArray(segments) ? segments : []).forEach((seg) => {
      if (seg?.type === 'part' && seg.item?.id != null) {
        list.push({ part: seg.item, isActive: Boolean(seg.isActive), branches: [] });
      } else if (seg?.type === 'interstitials' && list.length) {
        const branch = Array.isArray(seg.items) ? seg.items.filter(entry => entry?.id != null) : [];
        if (branch.length) list[list.length - 1].branches.push(branch);
      }
    });
    return list;
  }, [segments]);
  const percent = total ? Math.round((complete / total) * 100) : 0;

  return <section className="rm-board detail-roadmap">
    <header className="rm-head">
      <div className="rm-head-copy">
        <p className="eyebrow">{eyebrow}</p>
        <h2>{title}</h2>
      </div>
      <div className="rm-meter" aria-label={`${complete} of ${total} watched`}>
        <span className="rm-meter-count"><b>{complete}</b>/{total} watched</span>
        <span className="rm-meter-track"><span style={{ width: `${percent}%` }} /></span>
      </div>
    </header>
    <ol className="rm-track">
      {steps.map((step, index) => {
        const item = step.part;
        const watched = item.userStatus === 'watched';
        return <li key={item.id} className={`rm-step${step.isActive ? ' is-active' : ''}${watched ? ' is-watched' : ''}`}>
          <span className="rm-node" aria-hidden="true">{watched ? <Check size={13} /> : String(index + 1).padStart(2, '0')}</span>
          <button type="button" className="rm-card" onClick={() => onPlay(item)} title={`View ${item.title} details`} style={{ '--accent': item.accent }}>
            <span className="rm-poster">
              {item.poster ? <img src={item.poster} alt="" width="300" height="450" loading="lazy" decoding="async" /> : <FallbackPoster item={item} />}
            </span>
            <span className="rm-copy">
              <span className="rm-state">{step.isActive ? 'Now playing' : watched ? 'Watched' : `Chapter ${index + 1}`}{item.season ? ` · Season ${item.season}` : ''}</span>
              <strong className="rm-title">{item.title.replace(/^Agents of SHIELD S\d+ /, '')}</strong>
              <span className="rm-meta">{item.year || 'TBA'} · {runtimeLabel(item.runtime, item.type)}</span>
            </span>
            <ChevronRight size={16} className="rm-arrow" aria-hidden="true" />
          </button>
          {step.branches.map((branch, branchIndex) => <div className="rm-branch" key={`branch-${index}-${branchIndex}`}>
            <span className="rm-branch-label">Connected stories</span>
            <div className="rm-branch-items">
              {branch.map(intItem => <button type="button" key={intItem.id} className="rm-chip" onClick={() => onPlay(intItem)} style={{ '--accent': intItem.accent }} title={intItem.connectionNote || intItem.title}>
                <span className="rm-chip-poster">{intItem.poster ? <img src={intItem.poster} alt="" width="300" height="450" loading="lazy" decoding="async" /> : null}</span>
                <span className="rm-chip-copy">
                  <strong>{intItem.title}</strong>
                  {intItem.connectionNote ? <small>{intItem.connectionNote}</small> : null}
                </span>
              </button>)}
            </div>
          </div>)}
        </li>;
      })}
    </ol>
    {footer}
  </section>;
}

/* Compact connected-story explorer: one selected path, with nested arcs kept inside it. */
function ConnectedStoriesBoard({ item, items = [], onPlay, existingRoadmapIds = [] }) {
  const isDoomsday = Number(item?.id) === 65;
  const definitions = isDoomsday ? DOOMSDAY_STORY_ARCS : CONNECTED_STORY_ARCS.filter(arc => arc.itemIds.includes(Number(item?.id)));
  const existingIds = new Set(existingRoadmapIds.map(Number));
  const arcs = definitions.map(arc => ({
    ...arc,
    entries: arc.itemIds.map(id => items.find(candidate => Number(candidate.id) === Number(id))).filter(Boolean),
  })).filter(arc => arc.entries.length > 1 && !(existingIds.size > 1 && arc.itemIds.length === existingIds.size && arc.itemIds.every(id => existingIds.has(Number(id)))));
  const [activeArcId, setActiveArcId] = useState(null);
  const [activeNestedId, setActiveNestedId] = useState(null);
  const activeArc = arcs.find(arc => arc.id === activeArcId) || arcs[0];
  if (!arcs.length) return null;
  const nestedArcs = !isDoomsday && activeArc
    ? arcs.filter(arc => arc.id !== activeArc.id && arc.itemIds.length < activeArc.itemIds.length && arc.itemIds.every(id => activeArc.itemIds.includes(id)) && /trilogy|duology|trilogy|duology/i.test(arc.title))
    : [];
  const nestedArc = nestedArcs.find(arc => arc.id === activeNestedId) || null;
  const visibleEntries = nestedArc?.entries || activeArc?.entries || [];
  return <section className="rm-board connected-stories-board compact-story-explorer">
    <header className="rm-head">
      <div className="rm-head-copy">
        <p className="eyebrow">{isDoomsday ? 'Focused crossover guide' : 'Story connections'}</p>
        <h2>{isDoomsday ? 'Doomsday viewing roadmap' : 'Connected stories'}</h2>
      </div>
      <span className="connected-stories-count">{arcs.length} paths</span>
    </header>
    <nav className="story-path-nav" aria-label="Connected story paths">
      {arcs.map((arc, index) => <button type="button" key={arc.id} className={`story-path-tab${activeArc.id === arc.id ? ' is-active' : ''}`} aria-pressed={activeArc.id === arc.id} onClick={() => { setActiveArcId(arc.id); setActiveNestedId(null); }}>
        <span>{arc.title}</span><small>{arc.entries.length}</small>
      </button>)}
    </nav>
    {activeArc && <div className="story-path-content">
      <div className="story-path-description">
        <strong>{activeArc.title}</strong>
        {activeArc.description && <p>{activeArc.description}</p>}
      </div>
      {nestedArcs.length > 0 && <div className="story-nested-nav" aria-label="Sequences within this story">
        <span className="story-nested-label">Within this story</span>
        {nestedArcs.map(arc => <button type="button" key={arc.id} className={`story-nested-tab${nestedArc?.id === arc.id ? ' is-active' : ''}`} aria-pressed={nestedArc?.id === arc.id} onClick={() => setActiveNestedId(v => v === arc.id ? null : arc.id)}>{arc.title}</button>)}
      </div>}
      <div className="story-sequence-strip" aria-label={nestedArc ? nestedArc.title : activeArc.title}>
        {visibleEntries.map((entry, index) => <React.Fragment key={entry.id}>
          <button type="button" className={`story-sequence-item${Number(entry.id) === Number(item.id) ? ' is-current' : ''}`} onClick={() => onPlay(entry)} title={`Open ${entry.title}`}>
            <span className="story-sequence-poster">{entry.poster ? <img src={entry.poster} alt="" loading="lazy" decoding="async" /> : <span>{String(entry.title || '?').split(/\s+/).slice(0,2).map(word => word[0]).join('')}</span>}</span>
            <span className="story-sequence-copy"><small>{Number(entry.id) === 65 ? 'Crossover' : `Part ${index + 1}`}</small><strong>{entry.title}</strong><small>{entry.year || (entry.type === 'series' ? 'Series' : 'Film')}</small></span>
          </button>
          {index < visibleEntries.length - 1 && <span className="story-sequence-arrow" aria-hidden="true">›</span>}
        </React.Fragment>)}
      </div>
    </div>}
  </section>;
}

/* Up next: one spotlight chapter plus the queue behind it, instead of a card grid. */
function UpNextBoard({ items = [], setSelected, onStart }) {
  if (!items.length) return null;
  const [lead, ...rest] = items;
  const queue = rest.slice(0, 3);
  return <section className="unb-board">
    <header className="unb-head">
      <div>
        <p className="unb-eyebrow">Up next</p>
        <h2>Continue the timeline</h2>
      </div>
      <span className="unb-count">{items.length} unwatched</span>
    </header>
    <div className="unb-body">
      <article className="unb-lead" style={{ '--accent': lead.accent }}>
        <button className="unb-poster" onClick={() => setSelected(lead)} aria-label={`Open ${lead.title}`}>
          <PosterArt item={lead} />
        </button>
        <div className="unb-lead-copy">
          <span className="unb-chapter">{universeShortName(lead.universe)} · Chapter {String(lead.order || lead.id).padStart(2, '0')}</span>
          <button className="unb-title" onClick={() => setSelected(lead)}>{lead.title}</button>
          <span className="unb-meta">{lead.year} · {runtimeLabel(lead.runtime, lead.type)} · {lead.type === 'series' ? 'Series' : 'Film'}</span>
          {lead.desc && <p className="unb-desc">{lead.desc}</p>}
          <div className="unb-actions">
            <button className="unb-start" onClick={() => onStart(lead)}><Play size={15} fill="currentColor" /> Start</button>
            <button className="unb-detail" onClick={() => setSelected(lead)}><Info size={15} /> Details</button>
          </div>
        </div>
      </article>
      {queue.length > 0 && <div className="unb-queue">
        <p className="unb-queue-label">Then{rest.length > queue.length ? ` · +${rest.length - queue.length} more` : ''}</p>
        <div className="unb-queue-items">
          {queue.map((item, index) => <button key={item.id} className="unb-item" onClick={() => setSelected(item)} style={{ '--accent': item.accent }}>
            <span className="unb-item-index">{String(index + 1).padStart(2, '0')}</span>
            <span className="unb-item-poster">{item.poster ? <img src={item.poster} alt="" width="300" height="450" loading="lazy" decoding="async" referrerPolicy="no-referrer" /> : <FallbackPoster item={item} />}</span>
            <span className="unb-item-copy"><strong>{item.title}</strong><small>{item.year || 'TBA'} · {runtimeLabel(item.runtime, item.type)}</small></span>
            <ChevronRight size={15} className="unb-item-arrow" aria-hidden="true" />
          </button>)}
        </div>
      </div>}
    </div>
  </section>;
}
function TrailerModal({ trailer, onClose }) {
  return <aside className="trailer-modal"><div><button className="trailer-close" onClick={onClose}><X /></button><h2>{trailer.title} trailer</h2><iframe src={trailer.url} title={`${trailer.title} trailer`} allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowFullScreen /></div></aside>;
}

function ContinueWatching({ items, setSelected, setStatus, toggleBookmark, playTrailer, onResume }) {
  const handleResume = async (item) => {
    if (item.id === 2401 || /endgame\s*\(?(?:theatrical\s*)?encore\)?/i.test(item.title || '')) { onStartWatch({ ...item, tmdbId: 299534, streamTmdbId: 299534 }, 299534, 'movie'); return; }
    const params = new URLSearchParams({ title: item.title, year: String(item.year || '') });
    if (item.tmdbId) params.set('tmdbId', String(item.tmdbId));
    const res = await fetch(apiUrl(`/api/tmdb/poster?${params.toString()}`));
    if (res.ok) {
      const data = await res.json();
      if (data.tmdbId) { onResume(item, data.tmdbId, data.mediaType === 'tv' ? 'tv' : 'movie'); return; }
    }
    onResume(item, item.tmdbId || null, item.type === 'series' ? 'tv' : 'movie');
  };
  const pageSize = 12;
  const [page, setPage] = useState(1);
  const pageCount = Math.max(1, Math.ceil(items.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const visibleItems = items.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  useEffect(() => { setPage(1); }, [items.length]);
  return (
    <section className="rail-card web-rail">
      <div className="section-title"><h2>Continue Watching</h2><span>{items.length} in progress</span></div>
      <div className="movie-grid web-grid grid-3">
        {visibleItems.map(item => (
          <article key={item.id} className="movie-card continue-card" style={{ '--accent': item.accent }}>
            <button className="poster-button" onClick={() => handleResume(item)}>
              <PosterArt item={item} />
              <div className="continue-overlay"><Play size={28} fill="currentColor" /></div>
            </button>
            <div className="card-body">
              <button className="title-button" onClick={() => setSelected(item)}>{item.title}</button>
              <span>{elapsedPctLabel(item)} complete</span>
            </div>
            <div className="card-actions">
              <button onClick={() => handleResume(item)} className={`watch-chip resume-chip ${item.userStatus === 'watching' ? 'resuming' : ''}`} aria-label={`Resume ${item.title}`}><Play size={16} fill="currentColor" /><span>Resume</span></button>
              <button onClick={() => toggleBookmark(item)} className={`bookmark-chip ${item.bookmarked ? 'saved' : ''}`} aria-label={item.bookmarked ? 'Remove bookmark' : 'Save title'}><Bookmark size={18} fill={item.bookmarked ? 'currentColor' : 'none'} /></button>
            </div>
          </article>
        ))}
      </div>
      {pageCount > 1 && <nav className="pagination" aria-label="Continue Watching pages"><button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={currentPage === 1} aria-label="Previous page"><ChevronLeft size={18} /></button>{Array.from({ length: pageCount }, (_, i) => i + 1).map(n => <button key={n} className={currentPage === n ? 'active' : ''} aria-current={currentPage === n ? 'page' : undefined} onClick={() => setPage(n)}>{n}</button>)}<button onClick={() => setPage(p => Math.min(pageCount, p + 1))} disabled={currentPage === pageCount} aria-label="Next page"><ChevronRight size={18} /></button></nav>}
    </section>
  );
}

function WatchBrowse({ activeItems, externalResults = [], externalLoading = false, actions = {}, query = '', onQueryChange, onStartWatch, onPlayExternal, setSelected, setStatus, toggleBookmark, user, profileName, profileAvatar, onWatchTogether, onOnlineStreaming }) {
  const pageSize = 12;
  const [watchSearch, setWatchSearch] = useState(query);
  const [watchTmdbResults, setWatchTmdbResults] = useState([]);
  const [watchTmdbLoading, setWatchTmdbLoading] = useState(false);
  const [savedWatchRoom, setSavedWatchRoom] = useState(() => { try { return JSON.parse(localStorage.getItem('mcu-watch-together-active-room-v1') || 'null'); } catch { return null; } });
  useEffect(() => { setWatchSearch(query); }, [query]);
  useEffect(() => {
    const term=watchSearch.trim();
    if(term.length<2){setWatchTmdbResults([]);setWatchTmdbLoading(false);return undefined;}
    let cancelled=false;
    const timer=setTimeout(async()=>{
      setWatchTmdbLoading(true);
      try{
        const response=await fetch(apiUrl('/api/tmdb/search?q='+encodeURIComponent(term)));
        if(!response.ok)throw new Error('TMDB search failed');
        const data=await response.json();
        if(!cancelled){
          const known=new Set(activeItems.map(item=>Number(item.tmdbId)).filter(Boolean));
          setWatchTmdbResults((data.results||[]).filter(result=>!known.has(Number(result.id))));
        }
      }catch{if(!cancelled)setWatchTmdbResults([]);}
      finally{if(!cancelled)setWatchTmdbLoading(false);}
    },300);
    return()=>{cancelled=true;clearTimeout(timer);};
  },[watchSearch,activeItems]);
  const watchSearchResults=useMemo(()=>{
    const seen=new Set();
    return [...externalResults,...watchTmdbResults].filter(result=>{const key=result.type+':'+result.id;if(seen.has(key))return false;seen.add(key);return true;});
  },[externalResults,watchTmdbResults]);

  const resumeSavedWatchRoom = () => {
    if (!savedWatchRoom?.code) return;
    const url = new URL(window.location.href);
    url.searchParams.set('room', savedWatchRoom.code);
    window.history.replaceState(null, '', url.toString());
    onWatchTogether?.();
  };
  const browseItems = activeItems.filter(item => {
    const term = watchSearch.trim().toLowerCase();
    return !term || [item.title, item.year, item.type, ...(item.genres || [])].some(value => String(value || '').toLowerCase().includes(term));
  });
  const [upNextPage, setUpNextPage] = useState(1);
  const [upNextGridDensity, setUpNextGridDensity] = useState(4);
  const inProgress = browseItems.filter(i => i.userStatus === 'watching');
  const allUpNext = browseItems.filter(i => i.userStatus === 'unwatched');
  const upNextPageCount = Math.max(1, Math.ceil(allUpNext.length / pageSize));
  const currentUpNextPage = Math.min(upNextPage, upNextPageCount);
  const upNext = allUpNext.slice((currentUpNextPage - 1) * pageSize, currentUpNextPage * pageSize);
  const watched = activeItems.filter(i => i.userStatus === 'watched').length;
  const nextWatch = inProgress[0] || allUpNext[0] || null;
  const total = activeItems.length || 1;
  const pct = Math.round((watched / total) * 100);
  useEffect(() => { setUpNextPage(1); }, [allUpNext.length]);
  const handleResume = async (item) => {
    const params = new URLSearchParams({ title: item.title, year: String(item.year || '') });
    if (item.tmdbId) params.set('tmdbId', String(item.tmdbId));
    const res = await fetch(apiUrl(`/api/tmdb/poster?${params.toString()}`));
    if (res.ok) {
      const data = await res.json();
      if (data.tmdbId) { onStartWatch(item, data.tmdbId, data.mediaType === 'tv' ? 'tv' : 'movie'); return; }
    }
    onStartWatch(item, item.tmdbId || null, item.type === 'series' ? 'tv' : 'movie');
  };

  const renderRatingBadges = (item) => (
    <div className="wb-rating-badges">
      {item.rating && <span className="wb-rating-badge wb-tmdb"><Star size={10} fill="currentColor" />{Number(item.rating).toFixed(1)}</span>}
      {item.imdbRating && <span className="wb-rating-badge wb-imdb">★{item.imdbRating}</span>}
      {item.tomatoRating && (() => { const t = getTomatoTier(item.tomatoRating); return <span className={`wb-rating-badge wb-tomato ${t.cls}`}>{t.emoji}{item.tomatoRating}</span>; })()}
      {item.metaRating && <span className="wb-rating-badge wb-meta">M{parseInt(item.metaRating)}</span>}
      {!(item.rating || item.imdbRating || item.tomatoRating || item.metaRating) && <span className="wb-rating-badge wb-na">N/A</span>}
    </div>
  );

  return (
    <main className="watch-hub-v3">
      <header className="wh3-top">
        <div>
          <span className="wh3-kicker">YOUR SCREENING ROOM</span>
          <h1>Watch</h1>
          <p>Your films and series, ready when you are.</p>
        </div>
        <div className="wh3-top-actions">
          <button type="button" className="wh3-discover-button" onClick={event=>{event.preventDefault();event.stopPropagation();onOnlineStreaming?.();}}><Clapperboard size={15}/> Explore all titles</button>
          <WatchTogether launchOnly onWatchTogether={onWatchTogether} item={null} user={user} profileName={profileName} profileAvatar={profileAvatar} />
          <div className="wh3-total"><Clapperboard size={17} /><span>{activeItems.length} titles</span></div>
        </div>
      </header>

      <div className="wh3-browser-search">
        <Search size={17} aria-hidden="true" />
        <input
          type="search"
          value={watchSearch}
          onChange={event => { setWatchSearch(event.target.value); onQueryChange?.(event.target.value); setUpNextPage(1); }}
          placeholder="Search movies and series…"
          aria-label="Search watch browser"
        />
        {watchSearch && <button type="button" onClick={() => { setWatchSearch(''); onQueryChange?.(''); setUpNextPage(1); }} aria-label="Clear search"><X size={16} /></button>}
      </div>

      <section className="wh3-overview" aria-label="Viewing progress">
        <div className="wh3-progress-copy">
          <span className="wh3-overline">YOUR PROGRESS</span>
          <strong>{pct}% <small>complete</small></strong>
          <div className="wh3-progress-track"><span style={{width:`${pct}%`}} /></div>
        </div>
        <div className="wh3-stat"><strong>{watched}</strong><span>Watched</span></div>
        <div className="wh3-stat"><strong>{inProgress.length}</strong><span>In progress</span></div>
        <div className="wh3-stat"><strong>{allUpNext.length}</strong><span>To watch</span></div>
      </section>

      {savedWatchRoom?.code && (
        <section className="wh3-room-resume" aria-label="Your created Watch Party">
          <div className="wh3-room-resume-art">{savedWatchRoom.media?.poster ? <img src={savedWatchRoom.media.poster} alt="" /> : <Clapperboard size={22} />}</div>
          <div className="wh3-room-resume-copy"><span className="wh3-overline">YOUR SCREENING ROOM · {savedWatchRoom.code}</span><strong>{savedWatchRoom.media?.title || 'Watch Party'}</strong><small>Saved room · Pick up where your group left off</small></div>
          <button type="button" className="wh3-room-resume-action" onClick={resumeSavedWatchRoom}><Play size={14} fill="currentColor"/> Continue</button>
        </section>
      )}

      {nextWatch && (
        <section className="wh3-resume">
          <button className="wh3-resume-poster" onClick={() => setSelected(nextWatch)} aria-label={`Details for ${nextWatch.title}`}>
            <PosterArt item={nextWatch} loading="eager" />
          </button>
          <div className="wh3-resume-copy">
            <span className="wh3-overline">{inProgress.length ? 'PICK UP WHERE YOU LEFT OFF' : 'UP NEXT IN YOUR ORDER'}</span>
            <h2>{nextWatch.title}</h2>
            <p>{nextWatch.year || ''}{nextWatch.year && nextWatch.type ? ' · ' : ''}{nextWatch.type === 'series' ? 'Series' : 'Movie'}{inProgress.length ? ` · ${elapsedPctLabel(nextWatch)} complete` : ''}</p>
            <div className="wh3-resume-actions">
              <button className="wh3-primary" onClick={() => handleResume(nextWatch)}><Play size={15} fill="currentColor" />{inProgress.length ? 'Resume' : 'Watch now'}</button>
              <button className="wh3-secondary" onClick={() => setSelected(nextWatch)}>Details</button>
            </div>
          </div>
        </section>
      )}

      {inProgress.length > 0 && (
        <section className="wh3-section">
          <div className="wh3-section-title"><div><span className="wh3-overline">IN PROGRESS</span><h2>Continue watching</h2></div><span>{inProgress.length}</span></div>
          <div className="wh3-continue-list">
            {inProgress.map(item => (
              <article className="wh3-continue-item" key={item.id}>
                <button className="wh3-mini-poster" onClick={() => setSelected(item)}><PosterArt item={item} /></button>
                <div className="wh3-continue-info">
                  <button className="wh3-title-link" onClick={() => setSelected(item)}>{item.title}</button>
                  <span>{item.year || '—'} · {elapsedPctLabel(item)} complete</span>
                  <div className="wh3-mini-track"><i style={{width:`${Math.max(0,Math.min(100,parseInt(elapsedPctLabel(item))||0))}%`}} /></div>
                </div>
                <button className="wh3-resume-icon" onClick={() => handleResume(item)} aria-label={`Resume ${item.title}`}><Play size={16} fill="currentColor" /></button>
              </article>
            ))}
          </div>
        </section>
      )}

      {allUpNext.length > 0 && (
        <section className="wh3-section">
          <div className="wh3-section-title"><div><span className="wh3-overline">YOUR LIST</span><h2>Ready to watch</h2></div><span>{allUpNext.length} titles</span></div>
          <div className="wh3-watchlist">
            {upNext.map((item,index) => (
              <article className="wh3-watch-row" key={item.id}>
                <span className="wh3-watch-index">{String((currentUpNextPage-1)*pageSize+index+1).padStart(2,'0')}</span>
                <button className="wh3-watch-thumb" onClick={() => setSelected(item)} aria-label={`Details for ${item.title}`}><PosterArt item={item}/></button>
                <div className="wh3-watch-info">
                  <button className="wh3-title-link" onClick={() => setSelected(item)}>{item.title}</button>
                  <span>{item.year || '—'} <i>·</i> {item.type === 'series' ? 'Series' : runtimeLabel(item.runtime,item.type)}</span>
                </div>
                <button className="wh3-watch-now" onClick={() => handleResume(item)}><Play size={14} fill="currentColor"/> <span>Watch</span></button>
              </article>
            ))}
          </div>
          {upNextPageCount > 1 && <nav className="wh3-pagination" aria-label="Watch list pages"><button onClick={() => setUpNextPage(p => Math.max(1,p-1))} disabled={currentUpNextPage===1} aria-label="Previous page"><ChevronLeft size={17}/></button><span>{currentUpNextPage} / {upNextPageCount}</span><button onClick={() => setUpNextPage(p => Math.min(upNextPageCount,p+1))} disabled={currentUpNextPage===upNextPageCount} aria-label="Next page"><ChevronRight size={17}/></button></nav>}
        </section>
      )}

      {watchSearchResults.length > 0 && (
        <section className="wh3-section">
          <div className="wh3-section-title"><div><span className="wh3-overline">DISCOVER</span><h2>Search results</h2></div><span>{watchSearchResults.length} found · TMDB</span></div>
          <div className="wh3-watchlist wh3-search-list">
            {watchSearchResults.map((result,index) => {
              const action=actions[`tmdb:${result.type}:${result.id}`]||{};
              const extItem={id:`tmdb-${result.type}-${result.id}`,external:true,title:result.title,type:result.type==='tv'?'series':'film',poster:result.poster,backdrop:result.backdrop,year:result.year,rating:result.rating,overview:result.overview,desc:result.overview,genres:result.genres||[],runtime:result.runtime||(result.type==='tv'?45:120),tmdbId:result.id,mediaType:result.type,universe:'tmdb',accent:'#4a5568',userStatus:action.status||'unwatched',bookmarked:Boolean(action.bookmarked),_raw:result};
              return <article className="wh3-watch-row" key={extItem.id}>
                <span className="wh3-watch-index">{String(index+1).padStart(2,'0')}</span>
                <button className="wh3-watch-thumb" onClick={() => onPlayExternal(result)} aria-label={`Open ${result.title}`}><PosterArt item={extItem}/></button>
                <div className="wh3-watch-info"><button className="wh3-title-link" onClick={() => onPlayExternal(result)}>{result.title}</button><span>{result.year||'Date TBA'} <i>·</i> {result.type==='tv'?'Series':'Movie'}</span></div>
                <button className="wh3-watch-now" onClick={() => onPlayExternal(result)}><Play size={14} fill="currentColor"/> <span>Watch</span></button>
              </article>;
            })}
          </div>
        </section>
      )}

      {inProgress.length===0 && allUpNext.length===0 && watchSearchResults.length===0 && !watchTmdbLoading && !externalLoading && <div className="wh3-empty"><Clapperboard size={26}/><h2>Your watchlist is waiting</h2><p>Search for a movie or series to add it here.</p></div>}
      {(externalLoading||watchTmdbLoading) && <div className="wh3-loading"><span/>Finding titles on TMDB…</div>}
      {query && <p className="wh3-query">Results for “{query}”</p>}
    </main>
  );
}

/* ── Server preference cache (per-title, persisted to localStorage) ──────────── */

function WatchPage({ watchItem, activeItems, onBack, setStatus, toggleBookmark, onStartWatch, updateAction, nativePlayer, setNativePlayer, user, profileName, profileAvatar, onWatchTogether, onOnlineStreaming }) {
  const { item, tmdbId, mediaType } = watchItem;
const readServerCache = () => {
  try { return JSON.parse(localStorage.getItem('server-prefs') || '{}'); } catch { return {}; }
};

const saveServerPref = (tmdbId, server) => {
  if (!tmdbId) return;
  try {
    const cache = readServerCache();
    cache[tmdbId] = server;
    localStorage.setItem('server-prefs', JSON.stringify(cache));
  } catch {}
};

  const [switching, setSwitching] = useState(false);
  const [toast, setToast] = useState('');
  const [contextExpanded, setContextExpanded] = useState(false);
  const [downloadWarningOpen, setDownloadWarningOpen] = useState(false);
  const currentItem = activeItems.find(i => i.id === item.id) || item;
  const watchSessionKey = `incursion-watch-session:${currentItem.id}`;
  const readWatchSession=()=>{try{return JSON.parse(localStorage.getItem(watchSessionKey)||'null')||{}}catch{return {}}};
  const [selectedServer,setSelectedServer]=useState(()=>{try{const x=JSON.parse(localStorage.getItem(`incursion-watch-session:${item.id}`)||'null')||{};return x.provider||localStorage.getItem('incursion-stream-provider')||(mediaType==='tv'?'vidfast':'cinesrc')}catch{return mediaType==='tv'?'vidfast':'cinesrc'}});
  const seriesTmdbId = currentItem.tmdbId || tmdbId || (currentItem.type === 'tv' ? currentItem.id : null);
  const isSeries = currentItem.type === 'series' || currentItem.type === 'tv';
  const playbackSelectionKey = `incursion-playback-selection:${seriesTmdbId || currentItem.id}`;
  const previousPlaybackSelectionKeyRef = useRef(playbackSelectionKey);
  const readPlaybackSelection = () => {
    try {
      const savedSelection = JSON.parse(localStorage.getItem(playbackSelectionKey) || 'null');
      if (savedSelection && Number.isFinite(Number(savedSelection.season)) && Number.isFinite(Number(savedSelection.episode))) {
        return { season: Math.max(0, Number(savedSelection.season)), episode: Math.max(1, Number(savedSelection.episode)) };
      }
    } catch {}
    return { season: currentItem.season || 1, episode: currentItem.epStart || 1 };
  };
  const [episodes, setEpisodes] = useState([]);
  const [availableSeasons, setAvailableSeasons] = useState([]);
  const [seasonsLoading, setSeasonsLoading] = useState(false);
  const [selectedSeason, setSelectedSeason] = useState(() => readPlaybackSelection().season);
  const [selectedEpisode, setSelectedEpisode] = useState(() => readPlaybackSelection().episode);
  const downloadUrl = buildDownloadUrl({ mediaType, tmdbId: seriesTmdbId || tmdbId, season: selectedSeason, episode: selectedEpisode });
  const providerOptions = useMemo(() => [getProvider('cinesrc'), ...getProviderFallbacks(isSeries ? 'tv' : mediaType).map(getProvider)], [isSeries, mediaType]);
  useEffect(() => { try { localStorage.setItem('incursion-stream-provider', selectedServer); } catch {} }, [selectedServer]);
  useEffect(()=>{autoFallbackAttemptedRef.current=false;fallbackProviderIndexRef.current=0;setProviderNotice('');const x=readWatchSession();setSelectedServer(x.provider||(isSeries?'vidfast':'cinesrc'));setStreamError('');setIframeTimedOut(false);setRestartCounter(v=>v+1);initProgressRef.current=Math.floor((Number(x.positionMs)||currentItem.watchedDuration||0)/1000)},[currentItem.id,isSeries]);
  // Keep the iframe's URL episode separate: CineSrc can navigate episodes internally.
  const [playerEpisode, setPlayerEpisode] = useState(() => readPlaybackSelection().episode);
  useEffect(()=>{if(previousPlaybackSelectionKeyRef.current!==playbackSelectionKey){previousPlaybackSelectionKeyRef.current=playbackSelectionKey;return;}try{localStorage.setItem(playbackSelectionKey,JSON.stringify({season:selectedSeason,episode:selectedEpisode}));const x=readWatchSession();localStorage.setItem(watchSessionKey,JSON.stringify({...x,season:selectedSeason,episode:selectedEpisode,provider:selectedServer,updatedAt:Date.now()}))}catch{}},[playbackSelectionKey,selectedSeason,selectedEpisode,selectedServer,watchSessionKey]);
  const [episodeLoading, setEpisodeLoading] = useState(false);
  const watchedEpisodes = currentItem.watchedEpisodes || [];
  const loadTimeoutRef = useRef(null);
  const [iframeTimedOut, setIframeTimedOut] = useState(false);
  const [streamError, setStreamError] = useState('');
  const [playerInView, setPlayerInView] = useState(false);
  const playerWrapRef = useRef(null);
  const [restartCounter, setRestartCounter] = useState(0);
  const [providerNotice, setProviderNotice] = useState('');
  const autoFallbackAttemptedRef = useRef(false);
  const fallbackProviderIndexRef = useRef(0);
  const tryNextFallbackProvider = reason => {
    const fallbacks = getProviderFallbacks(isSeries ? 'tv' : mediaType);
    const nextProvider = fallbacks[fallbackProviderIndexRef.current];
    if (!nextProvider) return false;
    fallbackProviderIndexRef.current += 1;
    autoFallbackAttemptedRef.current = true;
    setProviderNotice(`${reason} Trying ${getProvider(nextProvider).name} (${fallbackProviderIndexRef.current} of ${fallbacks.length}).`);
    setSelectedServer(nextProvider);
    setStreamError('');
    setIframeTimedOut(false);
    return true;
  };
  const iframeRef = useRef(null);
  const iframeKey = `${selectedServer}-${isSeries ? `ep-${seriesTmdbId}-${selectedSeason}-${playerEpisode}` : seriesTmdbId || item.id}-r${restartCounter}`;

  // Mount the third-party player only shortly before it enters the viewport.
  useEffect(() => {
    const target = playerWrapRef.current;
    if (!target || playerInView || typeof IntersectionObserver === 'undefined') {
      if (!target || typeof IntersectionObserver === 'undefined') setPlayerInView(true);
      return undefined;
    }
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) { setPlayerInView(true); observer.disconnect(); }
    }, { rootMargin: '320px 0px' });
    observer.observe(target);
    return () => observer.disconnect();
  }, [playerInView]);

  // Start the load watchdog only once the iframe is actually mounted.
  useEffect(() => {
    if (nativePlayer || !playerInView) return undefined;
    clearTimeout(loadTimeoutRef.current);
    setToast(''); setStreamError(''); setIframeTimedOut(false);
    loadTimeoutRef.current = setTimeout(() => {
      if (selectedServer === 'cinesrc' && tryNextFallbackProvider('Trying the next source.')) return;
      if (selectedServer !== 'cinesrc' && autoFallbackAttemptedRef.current) {
        const fallbacks = getProviderFallbacks(isSeries ? 'tv' : mediaType);
        const nextProvider = fallbacks[fallbackProviderIndexRef.current];
        if (nextProvider) {
          fallbackProviderIndexRef.current += 1;
          setProviderNotice(`Trying ${getProvider(nextProvider).name} (${fallbackProviderIndexRef.current} of ${fallbacks.length})…`);
          setSelectedServer(nextProvider);
          setIframeTimedOut(false);
          return;
        }
      }
      setToast(''); setStreamError('The available sources did not respond. Choose another source or retry.'); setIframeTimedOut(true);
    }, 45000);
    return () => clearTimeout(loadTimeoutRef.current);
  }, [iframeKey, nativePlayer, playerInView, selectedServer, mediaType, isSeries]);

  const toggleEpisode = (epNum) => {
    const next = watchedEpisodes.includes(epNum)
      ? watchedEpisodes.filter(e => e !== epNum)
      : [...watchedEpisodes, epNum].sort((a, b) => a - b);
    updateAction(currentItem, { watchedEpisodes: next });
  };

  const episodeRangeTotal = currentItem.epEnd ? (currentItem.epEnd - (currentItem.epStart || 1) + 1) : episodes.length;
  const watchedInRange = watchedEpisodes.filter(episode => episode >= (currentItem.epStart || 1) && episode <= (currentItem.epEnd || Infinity));
  const allEpisodesWatched = episodeRangeTotal > 0 && watchedInRange.length >= episodeRangeTotal;

  useEffect(()=>{const x=readPlaybackSelection();setSelectedSeason(x.season);setSelectedEpisode(x.episode);setPlayerEpisode(x.episode);setContextExpanded(false)},[currentItem.id,currentItem.epStart,currentItem.season]);

  useEffect(() => {
    if (!isSeries) { setAvailableSeasons([]); setEpisodes([]); return; }
    let cancelled = false;
    const seriesKey = seriesTmdbId || String(currentItem.title || '').toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const seasonsCacheKey = `series-seasons:v1:${seriesKey}`;
    const cachedSeasons = getFromCache(seasonsCacheKey);
    const cachedList = Array.isArray(cachedSeasons) ? cachedSeasons : [];
    setAvailableSeasons(cachedList);
    setSeasonsLoading(!cachedList.length);
    fetch(apiUrl(`/api/tmdb/seasons?tmdbId=${encodeURIComponent(seriesTmdbId || '')}&title=${encodeURIComponent(currentItem.title || '')}`))
      .then(r => r.ok ? r.json() : null)
      .then(data => {
        if (cancelled) return;
        const rows = Array.isArray(data?.seasons) ? data.seasons : [];
        if (rows.length) setCache(seasonsCacheKey, rows);
        if (rows.length || !cachedList.length) setAvailableSeasons(rows);
      })
      .catch(() => { if (!cancelled && !cachedList.length) setAvailableSeasons([]); })
      .finally(() => { if (!cancelled) setSeasonsLoading(false); });
    return () => { cancelled = true; };
  }, [seriesTmdbId, isSeries, currentItem.title]);

  useEffect(() => {
    if (!isSeries) { setEpisodes([]); return; }
    let cancelled = false;
    const season = Number(selectedSeason);
    const seriesKey = seriesTmdbId || String(currentItem.title || '').toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const episodeCacheKey = `series-episodes:v1:${seriesKey}:${season}`;
    const cachedEpisodes = getFromCache(episodeCacheKey);
    const cachedList = Array.isArray(cachedEpisodes) ? cachedEpisodes : [];
    const filterEpisodeRange = rows => {
      const isOriginalRoadmapSeason = season === Number(currentItem.season || 1);
      return rows.filter(ep =>
        !(isOriginalRoadmapSeason && currentItem.epStart) ||
        (ep.episode >= (currentItem.epStart || 1) && ep.episode <= (currentItem.epEnd || 999))
      );
    };
    setEpisodes(filterEpisodeRange(cachedList));
    setEpisodeLoading(!cachedList.length);
    fetch(apiUrl(`/api/tmdb/episodes?tmdbId=${encodeURIComponent(seriesTmdbId || '')}&title=${encodeURIComponent(currentItem.title || '')}&season=${season}&expectedEpisodes=${encodeURIComponent(currentItem.episodes || '')}`))
      .then(r => r.ok ? r.json() : null)
      .then(data => {
        if (cancelled) return;
        const rows = Array.isArray(data?.episodes) ? data.episodes : [];
        if (rows.length) setCache(episodeCacheKey, rows);
        if (rows.length || !cachedList.length) {
          const filtered = filterEpisodeRange(rows);
          setEpisodes(filtered);
          if (filtered.length) setSelectedEpisode(prev => filtered.find(e => e.episode === prev) ? prev : filtered[0].episode);
        }
      })
      .catch(() => { if (!cancelled && !cachedList.length) setEpisodes([]); })
      .finally(() => { if (!cancelled) setEpisodeLoading(false); });
    return () => { cancelled = true; };
  }, [seriesTmdbId, selectedSeason, currentItem.title, currentItem.season, currentItem.epStart, currentItem.epEnd, isSeries]);

  const initProgressRef = useRef(Math.floor((currentItem.watchedDuration || 0) / 1000));
  const playerUrl = useMemo(() => buildPlayerUrl({
    preferredServer: (() => { try { return localStorage.getItem(`cinesrc-last-server-${seriesTmdbId}`) || ''; } catch { return ''; } })(),
    provider: selectedServer, mediaType: isSeries ? 'tv' : mediaType,
    tmdbId: seriesTmdbId || tmdbId, title: currentItem.title,
    season: selectedSeason, episode: playerEpisode, accent: currentItem.accent, poster: currentItem.poster,
    // Resume position is a mount-time snapshot. Live progress updates must never
    // mutate the iframe URL, or the browser reloads the player every few seconds.
    progressSeconds: initProgressRef.current,
  }), [selectedServer, seriesTmdbId, currentItem.title, currentItem.type, currentItem.accent, currentItem.poster, selectedSeason, playerEpisode, mediaType, tmdbId, isSeries]);
  const roadmapInfo = useMemo(() => getRoadmap(currentItem, activeItems), [activeItems, currentItem]);

  const currentOrder = currentItem.order || currentItem.id;
  const contextItems = useMemo(() => {
    return activeItems.filter(i => {
      if (contextExpanded) return true;
      return Math.abs(i.order - currentOrder) <= 2;
    }).sort((a, b) => a.order - b.order);
  }, [activeItems, currentOrder, contextExpanded]);

  const upNext = roadmapInfo 
    ? roadmapInfo.nextInSequence.slice(0, 12)
    : (() => {
        // Smart suggestions: items after current in timeline order first, then upcoming
        const after = activeItems.filter(i => i.order > currentItem.order && i.id !== currentItem.id && i.userStatus !== 'watched' && i.userStatus !== 'dropped');
        const upcoming = activeItems.filter(i => i.id !== currentItem.id && i.userStatus !== 'watched' && i.userStatus !== 'dropped');        // Deduplicate: prefer items after current, fill with upcoming
        const seen = new Set();
        const result = [];
        for (const i of after) { if (!seen.has(i.id) && i.userStatus !== 'dropped') { seen.add(i.id); result.push(i); } }
        for (const i of upcoming) { if (!seen.has(i.id)) { seen.add(i.id); result.push(i); } }
        return result.slice(0, 12);
      })();
  const totalMs = (item.runtime || 120) * 60 * 1000;
  const initialElapsed=Math.min(Number(readWatchSession().positionMs)||currentItem.watchedDuration||0,totalMs);
  const [elapsed, setElapsed] = useState(initialElapsed);
  const elapsedRef = useRef(elapsed);
  const progress = Math.min((elapsed / totalMs) * 100, 100);
  const isComplete = progress >= 90;

  const itemRef = useRef(item);
  const updateActionRef = useRef(updateAction);
  const setStatusRef = useRef(setStatus);
  const handleBackRef = useRef(null);

  useEffect(() => { itemRef.current = item; }, [item]);
  useEffect(() => { updateActionRef.current = updateAction; }, [updateAction]);
  useEffect(() => { setStatusRef.current = setStatus; }, [setStatus]);

  const handleBack = useCallback(() => {
    updateActionRef.current(itemRef.current, { watchedDuration: elapsedRef.current, watchStartedAt: null });
    onBack();
  }, [onBack]);
  useEffect(() => { handleBackRef.current = handleBack; }, [handleBack]);

  useEffect(() => { elapsedRef.current = elapsed; }, [elapsed]);

  useEffect(() => {
    const handleKey = (e) => { if (e.key === 'Escape') handleBack(); };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [handleBack]);

  useEffect(() => {
    const saved = Number(readWatchSession().positionMs) || currentItem.watchedDuration || 0;
    setElapsed(Math.min(saved, totalMs));
  }, [currentItem.id, totalMs, restartCounter]);

  useEffect(() => {
    const save = setInterval(() => {
      updateActionRef.current(itemRef.current,{watchedDuration:elapsedRef.current});try{const x=readWatchSession();localStorage.setItem(watchSessionKey,JSON.stringify({...x,season:selectedSeason,episode:selectedEpisode,provider:selectedServer,positionMs:elapsedRef.current,updatedAt:Date.now()}))}catch{}
    },15000);
    return () => {
      clearInterval(save);
      updateActionRef.current(itemRef.current, { watchedDuration: elapsedRef.current, watchStartedAt: null });
    };
  },[watchSessionKey,selectedSeason,selectedEpisode,selectedServer]);

  useEffect(()=>{
    if(!isSeries&&isComplete && currentItem.userStatus === 'watching') setStatusRef.current(currentItem, 'watched');
  }, [isSeries, isComplete, currentItem.userStatus, currentItem.id]);

  useEffect(() => {
    const onPlayerMessage = (event) => {
      if (selectedServer !== 'cinesrc' || event.origin !== 'https://cinesrc.st' || event.source !== iframeRef.current?.contentWindow) return;
      const data = event.data;
      if (!data || typeof data !== 'object' || typeof data.type !== 'string') return;
      if (data.type === 'cinesrc:ready') {
        // The iframe's load event only confirms the document loaded. CineSrc's
        // own ready event confirms the player initialized, so never fall back
        // just because playback has not started yet.
        clearTimeout(loadTimeoutRef.current);
        autoFallbackAttemptedRef.current = false;
        fallbackProviderIndexRef.current = 0;
        setProviderNotice('');
      }
      if (data.type === 'cinesrc:sourceused' && data.sourceId != null) {
        try { localStorage.setItem(`cinesrc-last-server-${seriesTmdbId}`, String(data.sourceId)); } catch {}
      }
      if (data.type === 'cinesrc:timeupdate' && Number.isFinite(Number(data.currentTime))) {
        clearTimeout(loadTimeoutRef.current);
        const ms=Math.max(0,Number(data.currentTime)*1000);elapsedRef.current=ms;setElapsed(ms);try{const x=readWatchSession();localStorage.setItem(watchSessionKey,JSON.stringify({...x,season:selectedSeason,episode:selectedEpisode,provider:selectedServer,positionMs:ms,updatedAt:Date.now()}))}catch{}
      }
      if (data.type === 'cinesrc:nextepisode' && data.internalNavigation === true) {
        // The player has advanced without replacing its iframe. Record the
        // episode that just finished, then mirror the new episode in the UI.
        const completed = selectedEpisode;
        const next = Array.from(new Set([...(watchedEpisodes || []), completed])).sort((x,y) => x-y);
        updateActionRef.current(itemRef.current, { watchedEpisodes: next });
        const episode = Number(data.episode);
        if (Number.isInteger(episode) && episode > 0) setSelectedEpisode(episode);
      }
      if (data.type === 'cinesrc:ended') {
        if (isSeries) {
          const next = Array.from(new Set([...(itemRef.current.watchedEpisodes || []), selectedEpisode])).sort((x,y) => x-y);
          updateActionRef.current(itemRef.current, { watchedEpisodes: next });
        } else setStatusRef.current(itemRef.current, 'watched');
      }
      if (data.type === 'cinesrc:error') {
        // Some CineSrc streams report an early error while the source is still resolving.
        // Keep the player mounted and let the 45-second watchdog decide whether to fall back.
        setProviderNotice('CineSrc is still checking this stream. Waiting a little longer…');
      }
      if (data.type === 'cinesrc:close') handleBackRef.current?.();
    };
    window.addEventListener('message', onPlayerMessage);
    return () => window.removeEventListener('message', onPlayerMessage);
  }, [isSeries, selectedEpisode, watchedEpisodes, selectedServer, mediaType]);

  useEffect(() => {
    if (isSeries && allEpisodesWatched && currentItem.userStatus === 'watching') {
      setStatusRef.current(currentItem, 'watched');
    }
  }, [isSeries, allEpisodesWatched, currentItem.userStatus, currentItem.id]);

  const handleSwitchItem = async (rec) => {
    if (switching) return;
    updateAction(item, { watchedDuration: elapsedRef.current, watchStartedAt: null });
    if (rec.tmdbId) {
      onStartWatch(rec, rec.tmdbId, rec.type === 'series' ? 'tv' : 'movie');
      return;
    }
    setSwitching(true);
    try {
      const params = new URLSearchParams({ title: rec.title, year: String(rec.year || '') });
      const res = await fetch(apiUrl(`/api/tmdb/poster?${params.toString()}`));
      if (res.ok) {
        const data = await res.json();
        if (data.tmdbId) { onStartWatch(rec, data.tmdbId, data.mediaType === 'tv' ? 'tv' : 'movie'); return; }
      }
    } catch {}
    onStartWatch(rec, rec.tmdbId || null, rec.type === 'series' ? 'tv' : 'movie');
    setSwitching(false);
  };
  return (
    <section className="watch-v2" style={{ '--accent': currentItem.accent || (universe === 'marvel' ? '#8fae78' : '#da1e37') }}>
      <header className="watch-v2-header">
        <button className="watch-v2-back" onClick={handleBack} aria-label="Back"><ChevronLeft size={22} /></button>
        <div className="watch-v2-heading">
          <span>{universeShortName(currentItem.universe)} · #{String(currentItem.order || currentItem.id).padStart(2, '0')}</span>
          <h1>{currentItem.title}</h1>
        </div>
        <div className="watch-v2-header-actions"><WatchTogether item={{ ...currentItem, season: selectedSeason }} tmdbId={seriesTmdbId || tmdbId} mediaType={mediaType} season={selectedSeason} episode={selectedEpisode} playerUrl={playerUrl} onEpisodeChange={next => { setSelectedEpisode(next); setPlayerEpisode(next); }} onBeforeOpen={() => iframeRef.current?.contentWindow?.postMessage({ type: 'cinesrc:command', command: 'pause', args: [] }, 'https://cinesrc.st')} launchOnly onWatchTogether={onWatchTogether} user={user} profileName={profileName} profileAvatar={profileAvatar} /><span className="watch-v2-provider">{getProvider(selectedServer).name}</span></div>
      </header>

      {toast && <div className="watch-v2-toast" role="status"><span>{toast}</span><button onClick={() => { setToast(''); setIframeTimedOut(false); }} aria-label="Dismiss"><X size={15} /></button></div>}

      {isSeries && availableSeasons.length > 0 && (
        <div className="watch-v2-season-switcher" aria-label="Choose season">
          <div className="watch-v2-season-heading"><span>SEASONS</span><small>{seasonsLoading ? 'Loading seasons…' : `${availableSeasons.length} available`}</small></div>
          <div className="watch-v2-season-row" role="tablist" aria-label="Available seasons">
            {availableSeasons.map(season => (
              <button key={season.season_number} type="button" role="tab" aria-selected={selectedSeason === season.season_number} className={selectedSeason === season.season_number ? 'active' : ''} onClick={() => {
                if (selectedSeason === season.season_number) return;
                setSelectedSeason(season.season_number);
                setSelectedEpisode(1);
                setPlayerEpisode(1);
                setToast('');
              }}>{season.season_number === 0 ? 'Specials' : `S${season.season_number}`}</button>
            ))}
          </div>
        </div>
      )}

      <div className="watch-provider-bar" aria-label="Streaming source"><span>STREAM SOURCE</span><div>{providerOptions.map(provider => <button key={provider.id} type="button" className={selectedServer===provider.id?'active':''} onClick={()=>{if(provider.id==='cinesrc'){autoFallbackAttemptedRef.current=false;fallbackProviderIndexRef.current=0;}setProviderNotice('');setSelectedServer(provider.id);setStreamError('');setIframeTimedOut(false);setRestartCounter(value=>value+1);}}>{provider.name}{provider.qualityLabel?<small>{provider.qualityLabel}</small>:null}</button>)}</div>{providerNotice&&<p className="watch-provider-notice" role="status">{providerNotice}</p>}</div>
      <div className="watch-v2-player-wrap" ref={playerWrapRef}>
        <div className="watch-v2-player">
          {nativePlayer ? (
            <div className="watch-native-launch">
              <div className="watch-native-icon-ring"><Play size={30} fill="currentColor" /></div>
              <h2>External player</h2>
              <p>Open {currentItem.title} in your browser player.</p>
              <a className="watch-native-btn" href={playerUrl} target="_blank" rel="noopener noreferrer"><Play size={17} fill="currentColor" /><span>Open player</span></a>
              <button className="watch-native-embed-link" onClick={() => { setNativePlayer(false); localStorage.setItem('native-player', '0'); }}>Use embedded player</button>
            </div>
          ) : playerUrl ? (
            streamError ? (
              <div className="watch-stream-fallback" role="alert"><div className="watch-stream-fallback-icon"><ShieldAlert size={25} /></div><h2>Stream unavailable</h2><p>{streamError}</p><div className="watch-stream-fallback-actions"><button type="button" onClick={() => { clearTimeout(loadTimeoutRef.current); setStreamError(''); setToast(''); setIframeTimedOut(false); setRestartCounter(value => value + 1); }}><RotateCcw size={15} /> Try again</button><a href={playerUrl} target="_blank" rel="noopener noreferrer"><ExternalLink size={15} /> Open separately</a></div><div className="watch-stream-fallback-sources"><span>Try another source</span>{providerOptions.filter(provider=>provider.id!==selectedServer).map(provider=><button key={provider.id} type="button" onClick={()=>{if(provider.id==='cinesrc'){autoFallbackAttemptedRef.current=false;fallbackProviderIndexRef.current=0;}setProviderNotice('');setSelectedServer(provider.id);setStreamError('');setIframeTimedOut(false);setRestartCounter(value=>value+1);}}>{provider.name}{provider.qualityLabel?` · ${provider.qualityLabel}`:''}</button>)}</div></div>
            ) : playerInView ? (
              <iframe ref={iframeRef} key={iframeKey} src={playerUrl} title={`Watch ${currentItem.title}`} frameBorder="0" allowFullScreen allow="autoplay; fullscreen; picture-in-picture; encrypted-media" loading="lazy" onLoad={() => { if (selectedServer !== 'cinesrc') clearTimeout(loadTimeoutRef.current); setToast(''); setStreamError(''); setIframeTimedOut(false); }} onError={() => {
                clearTimeout(loadTimeoutRef.current);
                if (selectedServer === 'cinesrc' && tryNextFallbackProvider('The CineSrc player document failed to load.')) return;
                if (selectedServer !== 'cinesrc' && autoFallbackAttemptedRef.current) {
                  const fallbacks = getProviderFallbacks(isSeries ? 'tv' : mediaType);
                  const nextProvider = fallbacks[fallbackProviderIndexRef.current];
                  if (nextProvider) {
                    fallbackProviderIndexRef.current += 1;
                    setProviderNotice(`That source failed to load. Trying ${getProvider(nextProvider).name} (${fallbackProviderIndexRef.current} of ${fallbacks.length})…`);
                    setSelectedServer(nextProvider);
                    setStreamError('');
                    setIframeTimedOut(false);
                    return;
                  }
                }
                setStreamError(`The ${getProvider(selectedServer).name} player failed to load. Try another source.`);
              }} />
            ) : <div className="watch-stream-placeholder" aria-live="polite"><Play size={24} /><span>Player will load when you scroll here</span></div>
          ) : <div className="watch-native-launch"><h2>Player unavailable</h2><p>This title has no TMDB ID yet.</p></div>}
        </div>
      </div>

      <div className="watch-v2-progress">
        <div className="watch-v2-progress-track"><span style={{ width: `${progress}%` }} /></div>
        <div className="watch-v2-progress-meta">
          <span>{Math.round(progress)}% watched{roadmapInfo ? ` · ${roadmapInfo.complete}/${roadmapInfo.siblings.length} parts` : ''}</span>
          {!nativePlayer && <button onClick={() => { setRestartCounter(c => c + 1); setToast(''); setIframeTimedOut(false); }}><RotateCcw size={14} /> Restart</button>}
        </div>
      </div>

      <section className="watch-v2-details">
        <div className="watch-v2-detail-copy">
          <div className="watch-v2-meta">
            {currentItem.year && <span>{currentItem.year}</span>}
            <span>{runtimeLabel(currentItem.runtime, currentItem.type)}</span>
            {currentItem.rating != null && <span><Star size={13} fill="currentColor" /> {currentItem.rating?.toFixed ? currentItem.rating.toFixed(1) : currentItem.rating}</span>}
          </div>
          <p>{currentItem.desc || `Watch ${currentItem.title} in the complete viewing order.`}</p>
        </div>
        <div className="watch-v2-actions">
          <StatusSelect item={currentItem} setStatus={setStatus} />
          <button onClick={() => toggleBookmark(currentItem)} className={`watch-v2-icon-action ${currentItem.bookmarked ? 'saved' : ''}`} aria-label={currentItem.bookmarked ? 'Remove bookmark' : 'Save title'}><Bookmark size={18} fill={currentItem.bookmarked ? 'currentColor' : 'none'} /></button>
          {currentItem.userStatus !== 'watched' && <button className="watch-v2-done" onClick={() => { setStatus(currentItem, 'watched'); setToast('Marked as watched'); setTimeout(() => setToast(''), 2000); }}><Check size={16} /> Watched</button>}
        </div>
      </section>
      {downloadUrl && <section className="watch-download-section"><div><span>EXTERNAL DOWNLOAD</span><strong>Download options open outside Incursion</strong><small>Opens VidVault in a separate page. Availability depends on the external provider.</small></div><button type="button" onClick={()=>setDownloadWarningOpen(true)}><Download size={16}/> VidVault download <ExternalLink size={14}/></button></section>}
      {downloadWarningOpen && <div className="watch-download-warning" role="presentation"><section role="dialog" aria-modal="true" aria-label="External download warning"><div className="watch-download-warning-icon"><ShieldAlert size={22}/></div><h2>You're leaving Incursion</h2><p>This page is operated by an external third party. It is not affiliated with or endorsed by MCU Viewing Order / Incursion and may contain advertisements, pop-ups or misleading buttons. Continue only if you trust the destination.</p><div><button type="button" onClick={()=>setDownloadWarningOpen(false)}>Stay here</button><a href={downloadUrl} target="_blank" rel="noopener noreferrer" onClick={()=>setDownloadWarningOpen(false)}>Continue externally <ExternalLink size={14}/></a></div></section></div>}

      {isSeries && (
        <section className="watch-v2-episodes">
          <div className="watch-v2-section-head">
            <div><span>SEASON {selectedSeason}</span><h2>Episodes</h2></div>
            <small>{episodeLoading ? 'Loading…' : `${watchedInRange.length}/${episodeRangeTotal} watched`}</small>
          </div>
          {episodes.length > 0 ? <div className="watch-v2-episode-list">
            {episodes.map(ep => {
              const isWatched = watchedEpisodes.includes(ep.episode);
              const isSelected = selectedEpisode === ep.episode;
              return <div key={ep.episode} className={`watch-v2-episode ${isSelected ? 'active' : ''} ${isWatched ? 'done' : ''}`}>
                <div className="watch-v2-episode-main">{ep.still&&<img className="watch-v2-episode-still" src={ep.still} alt="" loading="lazy"/>}<button className="watch-v2-episode-play" onClick={()=>{setSelectedEpisode(ep.episode);setPlayerEpisode(ep.episode)}}><span>{String(ep.episode).padStart(2,'0')}</span><span className="watch-v2-episode-name">{ep.title||`Episode ${ep.episode}`}</span>{isSelected?<span className="watch-v2-now">Playing</span>:<Play size={14}/>}</button>{(ep.overview||ep.air_date||ep.runtime)&&<div className="watch-v2-episode-meta">{ep.overview&&<p>{ep.overview}</p>}<span>{[ep.air_date?new Date(`${ep.air_date}T12:00:00`).toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'}):null,ep.runtime?`${ep.runtime} min`:null].filter(Boolean).join(' · ')}</span></div>}</div>
                <button className="watch-v2-episode-check" onClick={() => toggleEpisode(ep.episode)} aria-label={isWatched ? 'Mark episode unwatched' : 'Mark episode watched'}>{isWatched ? <Check size={16} /> : <span />}</button>
              </div>;
            })}
          </div> : <p className="watch-v2-empty">{episodeLoading ? 'Fetching episode list…' : 'Episode information is unavailable.'}</p>}
        </section>
      )}

      <RoadmapBoard
        segments={roadmapInfo ? roadmapInfo.segments : contextItems.map(entry => ({ type: 'part', item: entry, isActive: entry.id === currentItem.id }))}
        complete={roadmapInfo ? roadmapInfo.complete : contextItems.filter(entry => entry.userStatus === 'watched').length}
        total={roadmapInfo ? roadmapInfo.siblings.length : contextItems.length}
        title={roadmapInfo ? 'Viewing roadmap' : 'Viewing order'}
        eyebrow={roadmapInfo ? 'Recommended sequence' : 'Story context'}
        onPlay={handleSwitchItem}
        footer={!roadmapInfo && activeItems.length > 5 ? (
          <button className="roadmap-expand-btn" onClick={() => setContextExpanded(!contextExpanded)}>
            {contextExpanded ? 'Show less' : `View full timeline (${activeItems.length} titles)`}
            <ChevronDown size={14} style={{ transform: contextExpanded ? 'rotate(180deg)' : 'none', transition: 'transform .2s ease' }} />
          </button>
        ) : null}
      />
    </section>
  );
}


const AGE_RATINGS = ['PG-13', 'R', 'TV-14', 'TV-PG', 'TV-MA', 'Not Rated'];

const SORT_OPTIONS = [
  { value: 'order', label: 'Viewing Order' },
  { value: 'phase', label: 'Universe Era / Phase' },
  { value: 'chronological', label: 'Story Chronological' },
  { value: 'release', label: 'Release Order' },
  { value: 'doomsday-countdown', label: 'Marvel Doomsday Countdown' },
  { value: 'secret-wars-prep', label: 'Secret Wars Preparation' },
  { value: 'essential', label: 'Essential Only' },
  { value: 'rating', label: 'TMDB Rating' },
  { value: 'imdb', label: 'IMDb Rating' },
  { value: 'tomato', label: 'Rotten Tomatoes' },
  { value: 'meta', label: 'Metacritic' },
  { value: 'popularity', label: 'Popularity' },
  { value: 'year', label: 'Release Year' },
  { value: 'title', label: 'Title A–Z' },
];

const getSortOptionsForUniverse = (universe) => {
  const common = SORT_OPTIONS.filter(option => !['doomsday-countdown', 'secret-wars-prep'].includes(option.value));
  if (universe === 'marvel') return SORT_OPTIONS;
  if (universe === 'xmen') return [...common.filter(option => option.value !== 'essential'), SORT_OPTIONS.find(option => option.value === 'doomsday-countdown'), SORT_OPTIONS.find(option => option.value === 'secret-wars-prep')].map(option => option.value === 'order' ? { ...option, label: 'X-Men Release Order' } : option);
  if (universe === 'sony') return [...common.filter(option => option.value !== 'essential'), SORT_OPTIONS.find(option => option.value === 'secret-wars-prep')].map(option => option.value === 'order' ? { ...option, label: 'Sony Release Order' } : option);
  return common.filter(option => option.value !== 'essential').map(option => option.value === 'order' ? { ...option, label: 'DC Viewing Order' } : option);
};

function Sheet({ titleId, eyebrow, title, meta, onClose, children, footer }) {
  useEffect(() => {
    const onKey = (event) => { if (event.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = previousOverflow; };
  }, [onClose]);

  return <div className="filter-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <aside className={`filter-screen web-filter ${titleId === 'sort-dialog-title' ? 'sort-sheet' : 'filters-sheet'}`} role="dialog" aria-modal="true" aria-labelledby={titleId}>
      <div className="filter-head">
        <div className="filter-head-copy">
          <p className="eyebrow">{eyebrow}</p>
          <h2 id={titleId}>{title}</h2>
          <span className="filter-head-meta">{meta}</span>
        </div>
        <button className="filter-close-btn" onClick={onClose} aria-label="Close"><X size={18} /></button>
      </div>
      <div className="filter-body">{children}</div>
      <div className="filter-footer">{footer}</div>
    </aside>
  </div>;
}

function Filters({ genre, setGenre, rating, setRating, ageRatingFilter, setAgeRatingFilter, universe, typeFilter, setTypeFilter, genres, count, onClose }) {
  const TYPE_OPTIONS = ['All', 'Movies', 'Series', 'Specials'];
  const RATING_OPTIONS = [{ value: 0, label: 'Any' }, { value: 6, label: '6+' }, { value: 7, label: '7+' }, { value: 8, label: '8+' }, { value: 9, label: '9+' }];
  const activeFilters = [genre !== 'All', rating > 0, ageRatingFilter !== 'All', typeFilter !== 'All'].filter(Boolean).length;
  const resetFilters = () => { hapticWarning(); setGenre('All'); setRating(0); setAgeRatingFilter('All'); setTypeFilter('All'); };

  return <Sheet
    titleId="filter-dialog-title"
    eyebrow="Narrow the list"
    title="Filters"
    meta={`${count} titles match`}
    onClose={onClose}
    footer={<>
      <button className="filter-clear-btn" onClick={resetFilters} disabled={activeFilters === 0}>
        <RotateCcw size={14} />
        {activeFilters > 0 ? `Reset ${activeFilters}` : 'Reset'}
      </button>
      <button className="filter-results-btn" onClick={onClose}><Check size={16} /> Show {count} results</button>
    </>}
  >
    <div className="filter-status-row">
      <span className={`filter-status-pill ${activeFilters ? 'is-active' : ''}`}>
        {activeFilters ? `${activeFilters} filter${activeFilters > 1 ? 's' : ''} active` : 'Showing everything'}
      </span>
      <span className="filter-status-hint">Phase and order live in the header</span>
    </div>

      <section className="filter-card">
        <div className="filter-card-head"><span className="filter-card-icon"><Clapperboard size={14} /></span><h3>Format</h3></div>
        <div className="filter-chip-row">
          {TYPE_OPTIONS.map(t => (
            <button key={t} className={`filter-chip ${typeFilter === t ? 'selected' : ''}`} onClick={() => { hapticTap(); setTypeFilter(t); }}>{t}</button>
          ))}
        </div>
      </section>

      <section className="filter-card">
        <div className="filter-card-head"><span className="filter-card-icon"><Sparkles size={14} /></span><h3>Genre</h3></div>
        <div className="filter-chip-row">
          {genres.map(g => (
            <button key={g} className={`filter-chip ${genre === g ? 'selected' : ''}`} onClick={() => { hapticTap(); setGenre(g === genre ? 'All' : g); }}>{g}</button>
          ))}
        </div>
      </section>

      <section className="filter-card">
        <div className="filter-card-head"><span className="filter-card-icon"><Star size={14} /></span><h3>Minimum rating</h3></div>
        <div className="filter-chip-row">
          {RATING_OPTIONS.map(r => (
            <button key={r.value} className={`filter-chip filter-chip-star ${rating === r.value ? 'selected' : ''}`} aria-pressed={rating === r.value} onClick={() => { hapticTap(); setRating(r.value); }}>{r.value > 0 && <Star size={11} fill="currentColor" />}{r.label}</button>
          ))}
        </div>
      </section>

      <section className="filter-card">
        <div className="filter-card-head"><span className="filter-card-icon"><ShieldAlert size={14} /></span><h3>Age rating</h3></div>
        <div className="filter-chip-row">
          {[{ value: 'All', label: 'All' }, ...AGE_RATINGS.map(r => ({ value: r, label: r }))].map(a => (
            <button key={a.value} className={`filter-chip ${ageRatingFilter === a.value ? 'selected' : ''}`} onClick={() => { hapticTap(); setAgeRatingFilter(a.value); }}>{a.label}</button>
          ))}
        </div>
      </section>
  </Sheet>;
}

function SortSheet({ universe, sortBy, setSortBy, sortDirection, setSortDirection, count, onClose }) {
  const options = getSortOptionsForUniverse(universe);
  const isDefault = sortBy === 'order' && sortDirection === 'asc';
  return <Sheet
    titleId="sort-dialog-title"
    eyebrow="Choose the order"
    title="Sort list"
    meta={`${count} titles in view`}
    onClose={onClose}
    footer={<>
      <button className="filter-clear-btn" onClick={() => { setSortBy('order'); setSortDirection('asc'); }} disabled={isDefault}>
        <RotateCcw size={14} />
        Default
      </button>
      <button className="filter-results-btn" onClick={onClose}><Check size={16} /> Show {count} results</button>
    </>}
  >
    <div className="sort-direction-bar" role="group" aria-label="Sort direction">
      <button className={sortDirection === 'asc' ? 'active' : ''} aria-pressed={sortDirection === 'asc'} onClick={() => { hapticTap(); setSortDirection('asc'); }}>
        <ChevronUp size={15} />
        <span>Ascending</span>
      </button>
      <button className={sortDirection === 'desc' ? 'active' : ''} aria-pressed={sortDirection === 'desc'} onClick={() => { hapticTap(); setSortDirection('desc'); }}>
        <ChevronDown size={15} />
        <span>Descending</span>
      </button>
    </div>
    <div className="sort-option-list">
      {options.map(opt => (
        <button key={opt.value} className={`sort-option ${sortBy === opt.value ? 'selected' : ''}`} aria-pressed={sortBy === opt.value} onClick={() => { hapticTap(); setSortBy(opt.value); }}>
          <span className="sort-option-label">{opt.label}</span>
          {sortBy === opt.value ? <span className="sort-option-check"><Check size={13} /></span> : <span className="sort-option-mark" aria-hidden="true" />}
        </button>
      ))}
    </div>
  </Sheet>;
}

/* ── Watch confirmation dialog ─────────────────────────────────────────────── */
function WatchConfirmDialog({ item, onConfirm, onDismiss }) {
  return (
    <div className="confirm-overlay" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) onDismiss(); }}>
      <div className="confirm-modal" role="dialog" aria-modal="true" aria-labelledby="wconfirm-title">
        <button className="confirm-close" onClick={() => onDismiss(false)} aria-label="Close"><X size={18} /></button>
        <div className="confirm-icon-ring">
          <Play size={24} fill="currentColor" />
        </div>
        <h2 id="wconfirm-title">Start watching?</h2>
        <p className="confirm-item-title">{item?.title}</p>
        <p className="confirm-hint">You will be redirected to the player. An ad blocker is recommended for the best experience.</p>
        <div className="confirm-actions">
          <button className="confirm-btn confirm-btn-primary" onClick={onConfirm}>Watch now</button>
          <button className="confirm-btn confirm-btn-secondary" onClick={() => onDismiss(false)}>Cancel</button>
        </div>
        <button className="confirm-skip" onClick={() => onDismiss(true)}>Don't show this again</button>
      </div>
    </div>
  );
}

function AdBlockerDialog({ onDismiss }) {
  const [visible, setVisible] = useState(false);
  const [exiting, setExiting] = useState(false);

  useEffect(() => {
    // Stagger entrance so it slides in after the page loads
    const t = setTimeout(() => setVisible(true), 600);
    return () => clearTimeout(t);
  }, []);

  // Auto-dismiss after 5s once visible
  useEffect(() => {
    if (!visible) return;
    const t = setTimeout(handleDismiss, 5000);
    return () => clearTimeout(t);
  }, [visible]);

  const handleDismiss = () => {
    setExiting(true);
    setTimeout(onDismiss, 200);
  };

  if (!visible && !exiting) return null;

  return (
    <div className={`adblocker-toast${exiting ? ' adblocker-toast-exit' : ''}`} role="status" aria-live="polite">
      <div className="adblocker-toast-icon">
        <ShieldAlert size={16} />
      </div>
      <div className="adblocker-toast-body">
        <span className="adblocker-toast-title">Pro tip</span>
        <p className="adblocker-toast-desc">
          Use an ad blocker for cleaner streams.{' '}
          <a href="https://github.com/gorhill/uBlock" target="_blank" rel="noopener noreferrer">uBlock Origin</a>
        </p>
      </div>
      <button className="adblocker-toast-close" onClick={handleDismiss} aria-label="Dismiss">
        <X size={14} />
      </button>
    </div>
  );
}

/* ── Footer ──────────────────────────────────────────────────────────────────── */
function HomeContinueCard({ watchItem, onContinue }) {
  if (!watchItem?.item) return null;
  const item=watchItem.item, seriesId=item.tmdbId||watchItem.tmdbId||item.id;
  let session={},selection={};
  try { session=JSON.parse(localStorage.getItem('incursion-watch-session:'+item.id)||'{}')||{}; selection=JSON.parse(localStorage.getItem('incursion-playback-selection:'+seriesId)||'{}')||{}; } catch {}
  const season=Number(session.season||selection.season||item.season||1), episode=Number(session.episode||selection.episode||item.epStart||1);
  const position=Number(session.positionMs||item.watchedDuration||0), mins=Math.floor(position/60000);
  const progress=item.runtime?Math.min(99,Math.round((mins/(item.runtime*60))*100)):0;
  return <section className="inc-home-continue"><div className="inc-home-continue-art">{item.poster&&<img src={item.poster} alt=""/>}</div><div className="inc-home-continue-copy"><span>YOUR LAST SESSION</span><strong>{item.title}</strong><small>{item.type==='series'?'Season '+season+' · Episode '+episode:'Movie'} · {session.provider||'Last used source'}{mins?' · '+mins+' min watched':''}</small><div><i style={{width:progress+'%'}}/></div></div><button onClick={onContinue}><Play size={15} fill="currentColor"/> Continue</button></section>;
}
function UpcomingRail({items=[],onNavigate,onSelect,fullPage=false}){
  const [external,setExternal]=useState(()=>{try{const cached=JSON.parse(localStorage.getItem('inc-upcoming-cache-v3')||'null');return cached&&Array.isArray(cached.events)?cached.events:[]}catch{return[]}});
  const [filter,setFilter]=useState('all'),[subFilter,setSubFilter]=useState('all'),[genre,setGenre]=useState('all'),[sort,setSort]=useState('popular'),[page,setPage]=useState(1);
  const [loading,setLoading]=useState(true),[failed,setFailed]=useState(false),[retry,setRetry]=useState(0);
  useEffect(()=>{
    let dead=false;
    const controller=new AbortController();
    const load=async()=>{
      try{
        const response=await fetch(apiUrl('/api/tmdb/upcoming'),{signal:controller.signal});
        const data=await response.json().catch(()=>null);
        if(!response.ok||!Array.isArray(data?.events))throw new Error(data?.error||'Release feed request failed');
        const next=data.events;
        if(!dead){
          if(next.length){
            setExternal(next);
            try{localStorage.setItem('inc-upcoming-cache-v3',JSON.stringify({savedAt:Date.now(),events:next}))}catch{}
          }
          setFailed(false);
        }
      }catch(error){
        if(!dead&&!controller.signal.aborted)setFailed(true);
      }finally{if(!dead)setLoading(false)}
    };
    load();
    return()=>{dead=true;controller.abort()};
  },[retry]);
  const today=new Date().toISOString().slice(0,10);
  const catalogue=useMemo(()=>items.filter(x=>x.releaseDate&&x.releaseDate>=today&&x.releaseStatus!=='released'&&['marvel','sony','xmen','dc'].includes(String(x.universe||'').toLowerCase())).map(x=>({...x,id:'catalogue-'+x.universe+'-'+x.id,category:String(x.universe).toLowerCase(),kind:x.type==='series'?'series':x.type==='special'?'special':'movie',date:x.releaseDate,label:x.releaseLabel||(x.type==='series'?'Series premiere':'Movie release'),poster:x.poster||'',sourceItem:x})),[items,today]);
  const events=useMemo(()=>{const merged=[...catalogue,...external];const seen=new Set();return merged.filter(x=>{if(!x.title||!x.date||x.date<today)return false;const key=[String(x.title).toLowerCase().replace(/[^a-z0-9]/g,''),x.date,x.kind].join('|');if(seen.has(key))return false;seen.add(key);return true})},[catalogue,external,today]);
  const categoryTabs=[['all','Everything'],['hollywood','Hollywood'],['anime','Anime'],['universes','Universes']];
  const universeTabs=[['all','All universes'],['marvel','Marvel'],['dc','DC'],['sony','Sony'],['xmen','X-Men']];
  const typeTabs=[['all','All'],['movie','Movies'],['series','Series'],['special','Specials'],['episode','Episodes'],['premiere','Premieres']];
  const genreTabs=['all','Action','Adventure','Animation','Comedy','Drama','Fantasy','Horror','Mystery','Romance','Sci-Fi','Thriller'];
  const showGenres=filter==='hollywood'||filter==='anime';
  const visible=useMemo(()=>{let rows=events.filter(x=>{const isUniverse=['marvel','dc','sony','xmen'].includes(x.category);if(filter==='hollywood'&&x.category!=='hollywood')return false;if(filter==='anime'&&x.category!=='anime')return false;if(filter==='universes'&&!isUniverse)return false;if(filter==='universes'&&subFilter!=='all'&&x.category!==subFilter)return false;if(filter!=='universes'&&subFilter!=='all'&&x.kind!==subFilter)return false;if(genre!=='all'&&!(x.genres||[]).some(g=>String(g).toLowerCase()===genre.toLowerCase()))return false;return true});rows.sort((a,b)=>sort==='popular'?((b.popularity||0)-(a.popularity||0))||String(a.date).localeCompare(String(b.date)):String(a.date).localeCompare(String(b.date))||String(a.title).localeCompare(String(b.title)));return fullPage?rows:rows.slice(0,3)},[events,filter,subFilter,genre,sort,fullPage]);
  const pageSize=20,pageCount=Math.max(1,Math.ceil(visible.length/pageSize)),currentPage=Math.min(page,pageCount),pageVisible=fullPage?visible.slice((currentPage-1)*pageSize,currentPage*pageSize):visible;
  useEffect(()=>{setPage(1)},[filter,subFilter,genre,sort]);
  const dateParts=d=>{if(!d||d==='TBA')return {month:'TBA',day:'—',year:''};const [y,m,day]=String(d).split('-').map(Number);const date=new Date(y,m-1,day);return {month:date.toLocaleDateString(undefined,{month:'short'}).toUpperCase(),day:String(day).padStart(2,'0'),year:String(y)}};
  const openEvent=x=>{if(x.sourceItem&&onSelect){onSelect(x.sourceItem);return;}if(!onSelect)return;const mediaType=x.mediaType||(x.kind==='series'?'tv':'movie');onSelect({id:`upcoming-${x.id}`,external:true,tmdbId:x.tmdbId||null,mediaType,type:mediaType==='tv'?'series':'film',title:x.title,year:x.date?String(x.date).slice(0,4):'',releaseDate:x.date,poster:x.poster||'',backdrop:x.backdrop||'',rating:x.rating||null,runtime:x.runtime||null,genres:x.genres||[],desc:x.overview||'',overview:x.overview||'',popularity:x.popularity||0,externalSourceUrl:x.url||null,source:x.source||'tmdb',category:x.category,accent:'#7c8ca8'});};
  return <section className={`inc-upcoming${fullPage?' inc-upcoming-page':''}`}>
   <div className={`inc-upcoming-head${fullPage?' inc-upcoming-head-full':''}`}>{fullPage&&<button className="inc-upcoming-back" onClick={onNavigate} aria-label="Back to previous page" title="Back"><ChevronLeft size={19}/></button>}<div><h2>{fullPage?'Release calendar':'Coming up'}</h2>{!fullPage&&<p>Popular releases arriving next.</p>}</div>{!fullPage&&<span className="inc-upcoming-count">{events.length} releases</span>}</div>
   {fullPage&&<div className="inc-upcoming-controls">
    <div className="inc-upcoming-filters" aria-label="Release category">{categoryTabs.map(([v,t])=><button key={v} aria-pressed={filter===v} className={filter===v?'active':''} onClick={()=>{setFilter(v);setSubFilter('all');setGenre('all')}}>{t}</button>)}</div>
    {filter==='universes'?<div className="inc-upcoming-subfilters" aria-label="Universe">{universeTabs.map(([v,t])=><button key={v} aria-pressed={subFilter===v} className={subFilter===v?'active':''} onClick={()=>setSubFilter(v)}>{t}</button>)}</div>:<div className="inc-upcoming-subfilters" aria-label="Format">{typeTabs.map(([v,t])=><button key={v} aria-pressed={subFilter===v} className={subFilter===v?'active':''} onClick={()=>setSubFilter(v)}>{t}</button>)}</div>}
    {showGenres&&<div className="inc-upcoming-subfilters inc-upcoming-genres" aria-label="Genre">{genreTabs.map(v=><button key={v} aria-pressed={genre===v} className={genre===v?'active':''} onClick={()=>setGenre(v)}>{v==='all'?'All genres':v}</button>)}</div>}
    <div className="inc-upcoming-sort"><span>Sort by</span><button aria-pressed={sort==='date'} className={sort==='date'?'active':''} onClick={()=>setSort('date')}>Soonest</button><button aria-pressed={sort==='popular'} className={sort==='popular'?'active':''} onClick={()=>setSort('popular')}>Most popular</button></div>
   </div>}
   {loading&&!events.length?<div className="inc-upcoming-skeletons" aria-label="Loading upcoming releases">{Array.from({length:5},(_,i)=><div className="inc-upcoming-skeleton" key={i}><i/><i/><span><b/><em/></span><small/></div>)}</div>:visible.length?<><div className="inc-upcoming-list">{pageVisible.map(x=>{const date=dateParts(x.date);const categoryLabel=({anime:'Anime',hollywood:'Hollywood',marvel:'Marvel',sony:'Sony',xmen:'X-Men',dc:'DC'})[x.category]||'Release';return <article className="inc-upcoming-event" key={x.id} onClick={()=>openEvent(x)} role={x.sourceItem||x.url?'button':undefined} tabIndex={x.sourceItem||x.url?0:undefined} onKeyDown={e=>{if((e.key==='Enter'||e.key===' ')&&(x.sourceItem||x.url)){e.preventDefault();openEvent(x)}}}><div className="inc-upcoming-date" aria-label={x.date||'Date to be announced'}><span>{date.month}</span><strong>{date.day}</strong>{date.year&&<small>{date.year}</small>}</div><div className="inc-upcoming-art">{x.poster?<img src={x.poster} alt="" loading="lazy" decoding="async"/>:<Clapperboard size={20}/>}</div><div className="inc-upcoming-copy"><strong>{x.title}</strong><span>{categoryLabel} <i>·</i> {x.label||'Release date'}</span></div><small className="inc-upcoming-kind">{x.kind==='premiere'?'PREMIERE':x.kind==='episode'?'EPISODE':x.kind==='series'?'SERIES':x.kind==='special'?'SPECIAL':'FILM'}</small><ChevronRight className="inc-upcoming-chevron" size={16}/></article>})}</div>{fullPage&&pageCount>1&&<nav className="inc-upcoming-pagination" aria-label="Release calendar pages"><button type="button" onClick={()=>{setPage(p=>Math.max(1,p-1));document.querySelector('.inc-upcoming-page')?.scrollIntoView({behavior:'smooth',block:'start'})}} disabled={currentPage===1}><ChevronLeft size={16}/> Previous</button><span>Page <strong>{currentPage}</strong> of {pageCount} <i>·</i> {visible.length} releases</span><button type="button" onClick={()=>{setPage(p=>Math.min(pageCount,p+1));document.querySelector('.inc-upcoming-page')?.scrollIntoView({behavior:'smooth',block:'start'})}} disabled={currentPage===pageCount}>Next <ChevronRight size={16}/></button></nav>}</>:<div className="inc-upcoming-state">{failed&&!events.length?<><span>Release schedule couldn’t load.</span><button onClick={()=>{setLoading(true);setRetry(v=>v+1)}}>Try again</button></>:<>No upcoming releases match these filters.</>}</div>}
   {loading&&events.length>0&&<div className="inc-upcoming-refresh" role="status">Updating release schedule…</div>}
   {failed&&events.length>0&&<div className="inc-upcoming-refresh" role="status">Showing saved releases. Live refresh failed.</div>}
   {fullPage&&<div className="inc-upcoming-foot">Release dates can change. Hollywood listings are English-language productions; anime listings are Japanese productions. Chinese-language titles are intentionally excluded from the combined feed. TV schedule data is provided by <a href="https://www.tvmaze.com/" target="_blank" rel="noopener noreferrer">TVmaze</a>.</div>}
   {!fullPage&&<button className="inc-upcoming-more" onClick={onNavigate}>Explore the full calendar <ChevronRight size={16}/></button>}
  </section>;
}
function Footer({ watchPage = false }) {
  const [open, setOpen] = useState(false);
  return (
    <footer className={`site-footer${open ? ' footer-expanded' : ''}${watchPage ? ' wt-screening-footer' : ''}`}>
      <div className="footer-bottom">
        <span>&copy; {new Date().getFullYear()} Cinematic Viewing Order. All rights reserved.</span>
        <span>Not affiliated with Marvel, DC, Disney, Warner Bros., or any film studio.</span>
        <button className="footer-info-btn" onClick={() => setOpen(!open)} title={open ? 'Hide details' : 'Show disclaimers & attribution'}>{open ? '✕' : 'ⓘ'}</button>
      </div>
      {open && (
        <div className="footer-content">
          <div className="footer-col">
            <h4>Disclaimer</h4>
            <p>This website does not host, store, or distribute any video files, media content, or copyrighted material. All content is provided by third-party services and is the property of their respective owners.</p>
          </div>
          <div className="footer-col">
            <h4>Legal</h4>
            <p>This site operates under the principles of fair use and does not intend to infringe upon any copyrights. If you believe your copyrighted work has been used inappropriately, please contact the respective third-party provider directly. We comply with DMCA and take intellectual property rights seriously.</p>
          </div>
          <div className="footer-col">
            <h4>Data Attribution</h4>
            <p>Movie and series metadata are primarily sourced from <a href="https://www.themoviedb.org/" target="_blank" rel="noopener noreferrer">TMDB</a>; this product uses the TMDB API but is not endorsed or certified by TMDB. Television metadata and cast fallbacks may be sourced from <a href="https://www.tvmaze.com/" target="_blank" rel="noopener noreferrer">TVmaze</a> under CC BY-SA terms. Supplementary facts may come from <a href="https://www.wikidata.org/" target="_blank" rel="noopener noreferrer">Wikidata</a> (CC0). Freely licensed images may come from <a href="https://commons.wikimedia.org/" target="_blank" rel="noopener noreferrer">Wikimedia Commons</a>; each Commons image links to its file page with its specific licence and attribution details.</p>
          </div>
        </div>
      )}
    </footer>
  );
}


function InstallAppDialog({ onInstall, canInstall, onDismiss, onHelp }) {
  return <div className="pwa-dialog-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) onDismiss(); }}>
    <section className="pwa-dialog" role="dialog" aria-modal="true" aria-labelledby="pwa-dialog-title">
      <button className="pwa-dialog-close" onClick={onDismiss} aria-label="Not now"><X size={18} /></button>
      <div className="pwa-dialog-icon"><Download size={27} /></div>
      <span className="pwa-dialog-kicker">INCursion · APP</span>
      <h2 id="pwa-dialog-title">Take your timeline with you.</h2>
      <p>Install Incursion for a cleaner, app-like experience with offline access to cached pages and images.</p>
      <button className="pwa-primary" onClick={canInstall ? onInstall : onHelp}>{canInstall ? 'Install app' : 'How to install'}</button>
      <button className="pwa-secondary" onClick={onDismiss}>Maybe later</button>
    </section>
  </div>;
}

function InstallHelpDialog({ onClose }) {
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const isSamsung = /samsungbrowser/i.test(navigator.userAgent);
  return <div className="pwa-dialog-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="pwa-dialog pwa-help-dialog" role="dialog" aria-modal="true" aria-labelledby="pwa-help-title">
      <button className="pwa-dialog-close" onClick={onClose} aria-label="Close"><X size={18} /></button>
      <div className="pwa-dialog-icon"><Download size={25} /></div>
      <h2 id="pwa-help-title">Add Incursion to your device</h2>
      {isIOS ? <p>In Safari, tap <strong>Share</strong>, scroll down, then choose <strong>Add to Home Screen</strong>.</p>
        : isSamsung ? <p>In Samsung Internet, open the browser menu and choose <strong>Add page to</strong> or <strong>Add to Home screen</strong>.</p>
        : <p>In Chrome or a supported browser, open the browser menu (⋮), then choose <strong>Install app</strong> or <strong>Add to Home screen</strong>.</p>}
      <p className="pwa-help-note">The install option appears only in supported browsers over HTTPS. If it is missing, update your browser and try again.</p>
      <button className="pwa-primary" onClick={onClose}>Got it</button>
    </section>
  </div>;
}