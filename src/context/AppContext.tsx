import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import type { UserProfile, Song, Playlist, HomeSongsResponse } from '../api';
import { api } from '../api';
import * as dashjs from 'dashjs';

interface AppContextType {
  // Theme
  theme: 'dark' | 'bright';
  toggleTheme: () => void;

  // Settings
  authUrl: string;
  mainUrl: string;
  updateUrls: (authUrl: string, mainUrl: string) => void;

  // Auth
  isLoggedIn: boolean;
  isCheckingAuth: boolean;
  userProfile: UserProfile | null;
  loginEmail: string;
  authStep: 'login' | 'otp' | 'register' | 'register-details' | 'pending-approval' | 'dashboard';
  setAuthStep: (step: 'login' | 'otp' | 'register' | 'register-details' | 'pending-approval' | 'dashboard') => void;
  setLoginEmail: (email: string) => void;
  checkAuthOnMount: () => Promise<void>;
  handleLoginSuccess: (user: UserProfile) => void;
  logout: (password?: string) => Promise<void>;

  // Library & Data
  songs: Song[];
  songsLoading: boolean;
  hasMoreSongs: boolean;
  playlists: Playlist[];
  refreshSongs: () => Promise<void>;
  loadMoreSongs: () => Promise<void>;
  refreshPlaylists: () => Promise<void>;

  // Search State
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  searchResults: Song[];
  searchLoading: boolean;

  // Navigation
  activeSection: 'home' | 'history' | 'search' | 'library' | 'playlist-detail' | 'profile-settings' | 'song-detail' | 'playlist-create' | 'song-upload';
  setActiveSection: (section: 'home' | 'history' | 'search' | 'library' | 'playlist-detail' | 'profile-settings' | 'song-detail' | 'playlist-create' | 'song-upload') => void;
  selectedPlaylistId: string | null;
  setSelectedPlaylistId: (id: string | null) => void;
  selectedSongId: string | null;
  setSelectedSongId: (id: string | null) => void;
  isAddModalOpen: boolean;
  setIsAddModalOpen: (open: boolean) => void;
  isCreateMenuOpen: boolean;
  setIsCreateMenuOpen: (open: boolean) => void;
  isMobileDrawerOpen: boolean;
  setIsMobileDrawerOpen: (open: boolean) => void;

  // Playback Control
  currentSong: Song | null;
  isPlaying: boolean;
  volume: number;
  playbackProgress: number;
  playbackDuration: number;
  isShuffle: boolean;
  isRepeat: boolean;
  playbackQuality: '32' | '64' | '128';
  setVolume: (vol: number) => void;
  playSong: (song: Song, contextSongs?: Song[], playlistContextId?: string | null) => void;
  togglePlay: () => void;
  seekTo: (time: number) => void;
  nextTrack: () => void;
  prevTrack: () => void;
  setShuffle: (shuffle: boolean) => void;
  setRepeat: (repeat: boolean) => void;
  setPlaybackQuality: (quality: '32' | '64' | '128') => void;
  isLyricsOpen: boolean;
  setIsLyricsOpen: (open: boolean) => void;
  
  // Audio Mode Toggle
  toggleAudioMode: () => Promise<void>;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Theme
  const [theme, setTheme] = useState<'dark' | 'bright'>('dark');

  // Settings
  const [authUrl, setAuthUrl] = useState(api.getAuthUrl());
  const [mainUrl, setMainUrl] = useState(api.getMainUrl());

  // Auth State
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [loginEmail, setLoginEmail] = useState('');
  const [authStep, setAuthStep] = useState<'login' | 'otp' | 'register' | 'register-details' | 'pending-approval' | 'dashboard'>('login');

  // Content Data
  const [songs, setSongs] = useState<Song[]>([]);
  const [songsLoading, setSongsLoading] = useState(false);
  const [hasMoreSongs, setHasMoreSongs] = useState(true);
  const lastSongIdRef = useRef<string | null>(null);
  const hasMoreSongsRef = useRef(true);
  const isFetchingSongsRef = useRef(false);
  const songsRequestVersionRef = useRef(0);
  const [playlists, setPlaylists] = useState<Playlist[]>([]);

  // Search State
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<Song[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);

  // Navigation
  const [activeSection, setActiveSection] = useState<'home' | 'history' | 'search' | 'library' | 'playlist-detail' | 'profile-settings' | 'song-detail' | 'playlist-create' | 'song-upload'>(() => {
    const path = window.location.pathname;
    if (path.startsWith('/playlists/create')) return 'playlist-create';
    if (path.startsWith('/playlists/')) return 'playlist-detail';
    if (path.startsWith('/songs/upload')) return 'song-upload';
    if (path.startsWith('/songs/')) return 'song-detail';
    if (path.startsWith('/search')) return 'search';
    if (path.startsWith('/library')) return 'library';
    if (path.startsWith('/history')) return 'history';
    if (path.startsWith('/profile')) return 'profile-settings';
    return 'home';
  });
  const [selectedPlaylistId, setSelectedPlaylistId] = useState<string | null>(() => {
    const path = window.location.pathname;
    if (path.startsWith('/playlists/') && !path.startsWith('/playlists/create')) {
      return path.substring(11);
    }
    return null;
  });
  const [selectedSongId, setSelectedSongId] = useState<string | null>(() => {
    const path = window.location.pathname;
    if (path.startsWith('/songs/') && !path.startsWith('/songs/upload')) {
      return path.substring(7);
    }
    return null;
  });
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isCreateMenuOpen, setIsCreateMenuOpen] = useState(false);
  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = useState(false);

  // Playback State
  const [currentSong, setCurrentSong] = useState<Song | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [volume, setVolumeState] = useState(0.8);
  const [playbackProgress, setPlaybackProgress] = useState(0);
  const [playbackDuration, setPlaybackDuration] = useState(0);
  const [isShuffle, setShuffle] = useState(false);
  const [isRepeat, setRepeat] = useState(false);
  const [playbackQuality, setPlaybackQualityState] = useState<'32' | '64' | '128'>('128');
  const playbackQualityRef = useRef(playbackQuality);
  useEffect(() => {
    playbackQualityRef.current = playbackQuality;
  }, [playbackQuality]);
  const playbackDurationRef = useRef(playbackDuration);
  useEffect(() => {
    playbackDurationRef.current = playbackDuration;
  }, [playbackDuration]);
  const [isLyricsOpen, setIsLyricsOpen] = useState(false);

  // Playback Queue
  const [queue, setQueue] = useState<Song[]>([]);
  const [currentQueueIndex, setCurrentQueueIndex] = useState(-1);
  const [activePlaylistId, setActivePlaylistId] = useState<string | null>(null);

  // DASH player references
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const playerRef = useRef<dashjs.MediaPlayerClass | null>(null);
  const silentAudioRef = useRef<HTMLAudioElement | null>(null);
  const wakeLockRef = useRef<any>(null);
  const isAdvancingTrackRef = useRef(false);
  const isFetchingAutoplayRef = useRef(false);

  // WebSocket for server player
  const wsRef = useRef<WebSocket | null>(null);

  // Theme Toggler
  const toggleTheme = () => {
    const nextTheme = theme === 'dark' ? 'bright' : 'dark';
    setTheme(nextTheme);
    document.body.className = `${nextTheme}-theme`;
  };

  const updateUrls = (newAuthUrl: string, newMainUrl: string) => {
    api.setAuthUrl(newAuthUrl);
    api.setMainUrl(newMainUrl);
    setAuthUrl(newAuthUrl);
    setMainUrl(newMainUrl);
  };

  // Auth Functions
  const checkAuthOnMount = async () => {
    try {
      const data = await api.getProfile() as any;
      handleLoginSuccess(data.profile || data.user);
    } catch (err) {
      // Access token failed or missing, try refresh token up to 2 times
      let refreshed = false;
      for (let i = 0; i < 2; i++) {
        try {
          const refreshRes = await api.refreshToken();
          // If we successfully get a token (or it sets a cookie), try getting profile
          if (refreshRes) {
            const data = await api.getProfile() as any;
            handleLoginSuccess(data.profile || data.user);
            refreshed = true;
            break;
          }
        } catch {
          // If it fails, it will loop and try one more time
        }
      }
      
      if (!refreshed) {
        handleLogoutState();
      }
    } finally {
      setIsCheckingAuth(false);
    }
  };

  const handleLoginSuccess = (user: UserProfile) => {
    setIsLoggedIn(true);
    setUserProfile(user);
    const pref = user?.preference === 'bright' ? 'bright' : 'dark';
    setTheme(pref);
    document.body.className = `${pref}-theme`;
    setAuthStep('dashboard');
    // Load initial songs & playlists
    refreshSongs();
    refreshPlaylists();
  };

  const handleLogoutState = () => {
    setIsLoggedIn(false);
    setUserProfile(null);
    setAuthStep('login');
    songsRequestVersionRef.current += 1;
    isFetchingSongsRef.current = false;
    lastSongIdRef.current = null;
    hasMoreSongsRef.current = true;
    setSongs([]);
    setSongsLoading(false);
    setHasMoreSongs(true);
    if (window.location.pathname !== '/') {
      window.history.replaceState({}, '', '/');
    }
  };

  const logout = async (password?: string) => {
    try {
      if (userProfile) {
        await api.logout(userProfile.email, password || '');
      } else {
        api.clearTokens();
      }
    } catch {
      api.clearTokens();
    } finally {
      handleLogoutState();
      // Reset player
      if (playerRef.current) {
        playerRef.current.reset();
      }
      silentAudioRef.current?.pause();
      setCurrentSong(null);
      setIsPlaying(false);
    }
  };

  const toggleAudioMode = async () => {
    try {
      if (userProfile?.audioOut === 'server') {
        await api.stopServerStreaming();
      } else {
        await api.startServerStreaming();
      }
      // Fetch updated profile
      const data = await api.getProfile() as any;
      setUserProfile(data.profile || data.user);
    } catch (err) {
      console.error('Failed to toggle audio mode', err);
    }
  };

  const serverLastSyncTimeRef = useRef(0);
  const serverLastSyncPosRef = useRef(0);
  const isServerPlayingRef = useRef(false);

  const syncServerState = async () => {
    if (userProfile?.audioOut !== 'server') return;
    try {
      const res = await api.getServerStreamingState();
      if (res.success && res.state) {
        serverLastSyncTimeRef.current = performance.now();
        serverLastSyncPosRef.current = res.state.position;
        isServerPlayingRef.current = !res.state.paused;
        
        setPlaybackProgress(res.state.position);
        if (res.state.duration > 0) {
          setPlaybackDuration(res.state.duration);
        }
        setIsPlaying(!res.state.paused);

        // If the page was just reloaded, the local currentSong is null.
        // We extract the song name from the MPV path and fetch its real details from the DB.
        if (res.state && res.state.path) {
          const parts = res.state.path.split('/');
          const rawSongName = parts.length > 1 ? parts[parts.length - 2] : null;
          const songName = rawSongName ? decodeURIComponent(rawSongName) : null;
            
          if (songName) {
            api.getSongDetailsByName(songName).then(songRes => {
              // Some APIs might not return success boolean consistently, so just check if song exists
              if (songRes.song) {
                setCurrentSong(prev => {
                  if (!prev) {
                    setVolumeState(100);
                    api.controlServerStream('volume', 100).catch(console.warn);
                    return songRes.song;
                  }
                  return prev;
                });
              }
            }).catch(e => console.warn('Failed to fetch reloaded song details', e));
          }
        }
      }
    } catch (e) {
      console.warn("Failed to sync server state", e);
    }
  };

  // WebSocket and visibility for server player progress
  useEffect(() => {
    if (userProfile?.audioOut === 'server') {
      let reconnectTimeout: any;
      let triggeredNext = false;
      const wsProtocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${wsProtocol}//${window.location.host}/ws/server-player`;
      
      const connectWs = () => {
        syncServerState();
        const ws = new WebSocket(wsUrl);
        wsRef.current = ws;

        ws.onmessage = (event) => {
          try {
            const data = JSON.parse(event.data);
            if (data.type === 'player-update') {
              if (data.property === 'time-pos') {
                serverLastSyncTimeRef.current = performance.now();
                serverLastSyncPosRef.current = data.value;
                setPlaybackProgress(data.value);
                
                if (data.value < 2) {
                  triggeredNext = false;
                }
                const currentDur = playbackDurationRef.current;
                if (currentDur > 0 && data.value >= currentDur - 0.5 && !triggeredNext) {
                  triggeredNext = true;
                  nextTrackRef.current();
                }
              } else if (data.property === 'duration' || data.property === 'length') {
                setPlaybackDuration(data.value);
              } else if (data.property === 'pause') {
                isServerPlayingRef.current = !data.value;
                setIsPlaying(!data.value);
                serverLastSyncTimeRef.current = performance.now();
              } else if (data.property === 'eof-reached' && data.value === true && !triggeredNext) {
                triggeredNext = true;
                nextTrackRef.current();
              }
            } else if (data.type === 'event' && data.event === 'end-file' && !triggeredNext) {
              const reason = data.reason || (data.data && data.data.reason);
              if (reason === 'eof' || reason === undefined) {
                triggeredNext = true;
                nextTrackRef.current();
              }
            } else if (data.type === 'song-loaded') {
              triggeredNext = false;
              syncServerState();
            }
          } catch (e) {
            // ignore
          }
        };

        ws.onclose = () => {
          reconnectTimeout = setTimeout(connectWs, 3000);
        };
      };
      
      connectWs();

      const handleVisibilityChange = () => {
        if (document.visibilityState === 'visible') {
          syncServerState();
        }
      };
      document.addEventListener('visibilitychange', handleVisibilityChange);

      return () => {
        clearTimeout(reconnectTimeout);
        if (wsRef.current) {
          wsRef.current.onclose = null;
          wsRef.current.close();
          wsRef.current = null;
        }
        document.removeEventListener('visibilitychange', handleVisibilityChange);
      };
    }
  }, [userProfile?.audioOut]);

  // Local interpolation for server player
  useEffect(() => {
    if (userProfile?.audioOut === 'server') {
      let animationFrameId: number;
      const loop = () => {
        if (isServerPlayingRef.current) {
          const now = performance.now();
          const elapsed = (now - serverLastSyncTimeRef.current) / 1000;
          const newPos = serverLastSyncPosRef.current + elapsed;
          setPlaybackProgress(newPos);
        }
        animationFrameId = requestAnimationFrame(loop);
      };
      animationFrameId = requestAnimationFrame(loop);
      return () => cancelAnimationFrame(animationFrameId);
    }
  }, [userProfile?.audioOut]);

  // Data Refresh functions
  const fetchSongsBatch = async (append: boolean) => {
    if (append) {
      if (isFetchingSongsRef.current || !hasMoreSongsRef.current || !lastSongIdRef.current) {
        return;
      }
    } else {
      lastSongIdRef.current = null;
      hasMoreSongsRef.current = true;
      setHasMoreSongs(true);
    }

    const requestVersion = append ? songsRequestVersionRef.current : ++songsRequestVersionRef.current;
    const cursor = append ? lastSongIdRef.current : null;
    isFetchingSongsRef.current = true;
    setSongsLoading(true);

    try {
      const res: HomeSongsResponse = await api.getHomeSongs(20, cursor);
      if (requestVersion !== songsRequestVersionRef.current) return;

      // Handle responses containing either 'songs', 'data', or 'result' arrays
      const songsList = res.songs || res.data || res.result || [];
      if (append) {
        if (songsList.length > 0) {
          setSongs(prev => {
            const existingIds = new Set(prev.map(s => s._id));
            const newSongs = songsList.filter(s => !existingIds.has(s._id));
            return newSongs.length > 0 ? [...prev, ...newSongs] : prev;
          });
        }
      } else {
        setSongs(songsList);
      }

      const rawCursor = res.lastSongId;
      const nextCursor = rawCursor !== undefined && rawCursor !== null && rawCursor !== '' ? String(rawCursor) : null;
      const nextHasMore = Boolean(res.hasMore) && nextCursor !== null;
      lastSongIdRef.current = nextCursor;
      hasMoreSongsRef.current = nextHasMore;
      setHasMoreSongs(nextHasMore);
    } catch (err) {
      if (requestVersion !== songsRequestVersionRef.current) return;
      console.error(append ? 'Error fetching more songs:' : 'Error fetching songs:', err);
      if (!append) {
        hasMoreSongsRef.current = false;
        setHasMoreSongs(false);
      }
    } finally {
      if (requestVersion === songsRequestVersionRef.current) {
        isFetchingSongsRef.current = false;
        setSongsLoading(false);
      }
    }
  };

  const refreshSongs = () => fetchSongsBatch(false);

  const loadMoreSongs = () => fetchSongsBatch(true);

  const refreshPlaylists = async () => {
    try {
      const data = await api.getAllPlaylists();
      setPlaylists(data.playlists || []);
    } catch (err) {
      console.error('Error fetching playlists:', err);
    }
  };

  // Sync state from current URL pathname
  const syncStateFromUrl = () => {
    const path = window.location.pathname;
    
    if (path.startsWith('/songs/')) {
      const songId = path.substring(7);
      if (songId) {
        setSelectedSongId(songId);
        setActiveSection('song-detail');
        return;
      }
    } else if (path === '/playlists/create') {
      setActiveSection('playlist-create');
      setSelectedPlaylistId(null);
      setSelectedSongId(null);
      return;
    } else if (path === '/songs/upload') {
      setActiveSection('song-upload');
      setSelectedPlaylistId(null);
      setSelectedSongId(null);
      return;
    } else if (path.startsWith('/playlists/')) {
      const playlistId = path.substring(11);
      if (playlistId) {
        setSelectedPlaylistId(playlistId);
        setActiveSection('playlist-detail');
        return;
      }
    } else if (path === '/history') {
      setActiveSection('history');
      setSelectedPlaylistId(null);
      setSelectedSongId(null);
      return;
    } else if (path === '/search') {
      setActiveSection('search');
      return;
    } else if (path === '/library') {
      setActiveSection('library');
      return;
    } else if (path === '/profile') {
      setActiveSection('profile-settings');
      return;
    } else if (path === '/home' || path === '/') {
      setActiveSection('home');
      setSelectedPlaylistId(null);
      setSelectedSongId(null);
      if (path === '/') {
        window.history.replaceState({}, '', '/home');
      }
      return;
    }

    // Default fallback: navigate to home and replace URL
    setActiveSection('home');
    setSelectedPlaylistId(null);
    setSelectedSongId(null);
    window.history.replaceState({}, '', '/home');
  };

  // Popstate event listener for browser back/forward buttons
  useEffect(() => {
    if (!isLoggedIn || authStep !== 'dashboard') return;

    const handlePopState = () => {
      syncStateFromUrl();
    };

    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
    };
  }, [isLoggedIn, authStep]);

  // Push state to history when navigation state changes
  useEffect(() => {
    if (!isLoggedIn || authStep !== 'dashboard') return;

    let targetPath = '/home';
    if (activeSection === 'song-detail' && selectedSongId) {
      targetPath = `/songs/${selectedSongId}`;
    } else if (activeSection === 'playlist-create') {
      targetPath = '/playlists/create';
    } else if (activeSection === 'song-upload') {
      targetPath = '/songs/upload';
    } else if (activeSection === 'playlist-detail' && selectedPlaylistId) {
      targetPath = `/playlists/${selectedPlaylistId}`;
    } else if (activeSection === 'search') {
      targetPath = '/search';
    } else if (activeSection === 'library') {
      targetPath = '/library';
    } else if (activeSection === 'profile-settings') {
      targetPath = '/profile';
    } else if (activeSection === 'history') {
      targetPath = '/history';
    }

    if (window.location.pathname !== targetPath) {
      window.history.pushState({ activeSection, selectedPlaylistId, selectedSongId }, '', targetPath);
    }
  }, [activeSection, selectedPlaylistId, selectedSongId, isLoggedIn, authStep]);

  // Synchronize on initial dashboard mount or login success
  useEffect(() => {
    if (isLoggedIn && authStep === 'dashboard') {
      syncStateFromUrl();
    }
  }, [isLoggedIn, authStep]);

  // Trigger search on query change
  useEffect(() => {
    if (!searchQuery.trim()) {
      setSearchResults([]);
      return;
    }

    const delayDebounce = setTimeout(async () => {
      setSearchLoading(true);
      try {
        const data = await api.searchSongs(searchQuery);
        setSearchResults(data.result || data.songs || []);
      } catch (err) {
        console.error('Search failed:', err);
      } finally {
        setSearchLoading(false);
      }
    }, 400);

    return () => clearTimeout(delayDebounce);
  }, [searchQuery]);



  // Adjust audio tag volume
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = Math.max(0, Math.min(1, volume));
    }
  }, [volume]);

  // Play a song
  const playSong = async (song: Song, contextSongs: Song[] = [], playlistContextId: string | null = null) => {
    setCurrentSong(song);
    setIsPlaying(true);

    // Context management
    if (contextSongs.length > 0) {
      setQueue(contextSongs);
      setActivePlaylistId(playlistContextId);
      const index = contextSongs.findIndex(s => s._id === song._id);
      setCurrentQueueIndex(index !== -1 ? index : 0);
    } else {
      setQueue([song]);
      setCurrentQueueIndex(0);
      setActivePlaylistId(null);
    }

    // Call /song/read to fetch details along with playing
    api.getSongDetails(song._id).then(res => {
      if (res && res.song) {
        setCurrentSong(prev => prev?._id === song._id ? res.song : prev);
      }
    }).catch(err => {
      console.warn('Failed to fetch song details:', err);
    });

    if (userProfile?.audioOut === 'server') {
      try {
        await api.playServerStream(song._id);
        // Default to 100 on new song as per user instruction
        setVolumeState(100);
        await api.controlServerStream('volume', 100);
        // Duration and progress will be synced by syncServerState or websocket updates
        setPlaybackDuration(0);
        setPlaybackProgress(0);
        isServerPlayingRef.current = true;
      } catch (err) {
        console.warn('Server stream failed:', err);
      }
    } else {
      if (!audioRef.current || !playerRef.current) return;
      isAdvancingTrackRef.current = false;

      // Keep mobile audio pipeline awake through silent background audio
      if (silentAudioRef.current) {
        silentAudioRef.current.play().catch(() => {});
      }

      const manifestUrl = api.getManifestUrl(song._id);
      playerRef.current.attachSource(manifestUrl);

      // Apply active quality logic
      updateQualitySettings(playbackQuality);

      audioRef.current.play().catch(err => {
        console.warn('Auto-play blocked by browser or failed stream:', err);
      });
    }
  };

  // Handle quality settings for MPEG-DASH
  const updateQualitySettings = (quality: '32' | '64' | '128', forceSeek = false) => {
    if (!playerRef.current) return;
    
    const kbpsVal = parseInt(quality, 10);

    playerRef.current.updateSettings({
      streaming: {
        abr: {
          autoSwitchBitrate: {
            audio: true // Disable auto scaling to force selected quality (chnaged on 26/08/2026)
          }
        }
      }
    });

    try {
      const p = playerRef.current as any;
      const list = p.getBitrateInfoListFor('audio');
      if (list && list.length > 0) {
        // Find the representation that is closest to our target bitrate (kbpsVal)
        const best = list.reduce((prev: any, curr: any) => {
          const prevKbps = prev.bitrate > 1000 ? Math.round(prev.bitrate / 1000) : prev.bitrate;
          const currKbps = curr.bitrate > 1000 ? Math.round(curr.bitrate / 1000) : curr.bitrate;
          return Math.abs(currKbps - kbpsVal) < Math.abs(prevKbps - kbpsVal) ? curr : prev;
        });
        
        const qualityIndex = typeof best.qualityIndex === 'number' ? best.qualityIndex : list.indexOf(best);
        p.setQualityFor('audio', qualityIndex);
        console.log(`DASH: Programmatically mapped ${quality} kbps to qualityIndex ${qualityIndex} (bitrate: ${best.bitrate} kbps)`);
      } else {
        // Fallback if list is not populated yet
        const qualityIndex = quality === '128' ? 0 : quality === '64' ? 1 : 2;
        p.setQualityFor('audio', qualityIndex);
        console.log(`DASH: Fallback mapping ${quality} kbps to qualityIndex ${qualityIndex}`);
      }
    } catch (err) {
      console.warn('Failed to set quality representation index in dash.js:', err);
    }

    // Seek slightly to force segment re-fetching at new quality representation
    if (forceSeek && audioRef.current) {
      const current = audioRef.current.currentTime;
      audioRef.current.currentTime = current;
    }
  };

  const setPlaybackQuality = (quality: '32' | '64' | '128') => {
    setPlaybackQualityState(quality);
    if (userProfile?.audioOut !== 'server') {
      updateQualitySettings(quality, true);
    }
  };

  const togglePlay = async () => {
    if (userProfile?.audioOut === 'server') {
      if (isPlaying) {
        await api.controlServerStream('pause');
        setIsPlaying(false);
      } else {
        if (currentSong) {
          await api.controlServerStream('resume');
          setIsPlaying(true);
        } else if (songs.length > 0) {
          playSong(songs[0], songs);
        }
      }
    } else {
      if (!audioRef.current) return;
      if (isPlaying) {
        audioRef.current.pause();
        silentAudioRef.current?.pause();
        setIsPlaying(false);
      } else {
        if (currentSong) {
          silentAudioRef.current?.play().catch(() => {});
          audioRef.current.play().catch(console.warn);
          setIsPlaying(true);
        } else if (songs.length > 0) {
          playSong(songs[0], songs);
        }
      }
    }
  };

  const seekTo = (time: number) => {
    if (userProfile?.audioOut === 'server') {
      api.controlServerStream('seek', time);
    } else {
      if (audioRef.current) {
        audioRef.current.currentTime = time;
      }
    }
    setPlaybackProgress(time);
  };

  // Next Track logic (incorporates Autoplay microservice endpoint)
  const nextTrack = async () => {
    if (queue.length === 0 && !(isShuffle && currentSong)) return;

    if (isRepeat) {
      seekTo(0);
      if (audioRef.current) audioRef.current.play().catch(console.warn);
      return;
    }

    if (isShuffle && currentSong) {
      if (isFetchingAutoplayRef.current) return;
      isFetchingAutoplayRef.current = true;
      try {
        const randomRes = await api.getRandomAutoplayNext(currentSong._id);
        if (randomRes && randomRes.success && randomRes.hasNext !== false && randomRes.song) {
          const alreadyInQueue = queue.some(s => s._id === randomRes.song!._id);
          const updatedQueue = alreadyInQueue ? queue : [...queue, randomRes.song];
          playSong(randomRes.song, updatedQueue, activePlaylistId);
          return;
        }
      } catch (err) {
        console.warn('Random autoplay lookup failed:', err);
      } finally {
        isFetchingAutoplayRef.current = false;
      }

      if (queue.length > 0) {
        const randomIndex = Math.floor(Math.random() * queue.length);
        const fallbackSong = queue[randomIndex];
        if (fallbackSong) {
          playSong(fallbackSong, queue, activePlaylistId);
        }
      }
      return;
    }

    let nextIndex = currentQueueIndex + 1;

    // Check if end of queue is reached
    if (nextIndex >= queue.length) {
      if (activePlaylistId && currentSong) {
        // Fallback to Autoplay microservice for next suggestion
        try {
          const autoplayRes = await api.getAutoplayNext(activePlaylistId, currentSong._id);
          if (autoplayRes && autoplayRes.nextSongId) {
            const nextSongDetails = await api.getSongDetails(autoplayRes.nextSongId);
            if (nextSongDetails && nextSongDetails.song) {
              const updatedQueue = [...queue, nextSongDetails.song];
              setQueue(updatedQueue);
              playSong(nextSongDetails.song, updatedQueue, activePlaylistId);
              return;
            }
          }
        } catch (err) {
          console.warn('Autoplay lookup failed:', err);
        }
      }

      // Default wraps around to start of queue
      nextIndex = 0;
    }

    const nextTrackSong = queue[nextIndex];
    if (nextTrackSong) {
      playSong(nextTrackSong, queue, activePlaylistId);
    }
  };

  const prevTrack = () => {
    if (queue.length === 0) return;

    let prevIndex = currentQueueIndex - 1;
    if (prevIndex < 0) {
      prevIndex = queue.length - 1;
    }

    const prevTrackSong = queue[prevIndex];
    if (prevTrackSong) {
      playSong(prevTrackSong, queue, activePlaylistId);
    }
  };

  const setVolume = (vol: number) => {
    if (userProfile?.audioOut === 'server') {
      const clamped = Math.max(0, Math.min(200, vol));
      setVolumeState(clamped);
      api.controlServerStream('volume', clamped);
    } else {
      const clamped = Math.max(0, Math.min(1, vol));
      setVolumeState(clamped);
    }
  };

  // Keep ref to latest nextTrack to avoid destroying player/audio element on queue/state updates
  const nextTrackRef = useRef<() => void>(nextTrack);
  useEffect(() => {
    nextTrackRef.current = nextTrack;
  }, [nextTrack]);

  const prevTrackRef = useRef<() => void>(prevTrack);
  useEffect(() => {
    prevTrackRef.current = prevTrack;
  }, [prevTrack]);

  const seekToRef = useRef<(time: number) => void>(seekTo);
  useEffect(() => {
    seekToRef.current = seekTo;
  }, [seekTo]);

  // Stable ref for updateQualitySettings to use inside player event listeners
  const updateQualitySettingsRef = useRef(updateQualitySettings);
  useEffect(() => {
    updateQualitySettingsRef.current = updateQualitySettings;
  }, [updateQualitySettings]);

  // Initialize Audio Element, Silent Keep-Alive for Mobile Chrome, and dash.js
  useEffect(() => {
    // 1. Inaudible Silent Audio Keep-Alive:
    // Mobile Chrome/Android automatically throttles or freezes background tabs the millisecond
    // audio output ceases. A continuous inaudible silent audio loop holds the Android audio focus
    // and keeps JavaScript/network execution 100% active between DASH track changes.
    const silentAudio = document.createElement('audio');
    silentAudio.id = 'hotify-silent-keepalive';
    silentAudio.loop = true;
    silentAudio.src = 'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';
    silentAudio.volume = 0.001;
    document.body.appendChild(silentAudio);
    silentAudioRef.current = silentAudio;

    // 2. Primary MPEG-DASH audio element
    const audio = document.createElement('audio');
    audio.id = 'hotify-global-audio';
    audio.crossOrigin = 'anonymous'; // critical for CORS headers on manifests
    document.body.appendChild(audio);
    audioRef.current = audio;

    const player = dashjs.MediaPlayer().create();
    player.initialize(audio, '', true); // autoPlay = true to auto-start when segments load
    playerRef.current = player;

    // Listeners for progress, play/pause
    const onTimeUpdate = () => {
      const cur = audio.currentTime;
      setPlaybackProgress(cur);

      // Synchronize MediaSession position state for system lock screen scrubber
      if ('mediaSession' in navigator && 'setPositionState' in navigator.mediaSession) {
        const dur = audio.duration;
        if (dur && !isNaN(dur) && dur > 0) {
          try {
            navigator.mediaSession.setPositionState({
              duration: dur,
              playbackRate: audio.playbackRate || 1,
              position: Math.min(cur, dur)
            });
          } catch {
            // Ignore position state sync conflicts
          }
        }
      }

      // Safeguard for DASH streams: small timestamp offsets can cause streams to stall
      // at (duration - 0.2s) without firing the native DOM 'ended' event.
      const dur = audio.duration;
      if (dur > 0 && cur >= dur - 0.4 && !isAdvancingTrackRef.current) {
        isAdvancingTrackRef.current = true;
        console.log('DASH: Reached end threshold, auto-advancing to next track...');
        nextTrackRef.current();
      }
    };

    const onDurationChange = () => {
      setPlaybackDuration(audio.duration || 0);
    };

    const onEnded = () => {
      if (!isAdvancingTrackRef.current) {
        isAdvancingTrackRef.current = true;
        console.log('DASH: Native audio ended event, auto-advancing to next track...');
        nextTrackRef.current();
      }
    };

    const onPlaybackEnded = () => {
      if (!isAdvancingTrackRef.current) {
        isAdvancingTrackRef.current = true;
        console.log('DASH: MediaPlayer PLAYBACK_ENDED event, auto-advancing to next track...');
        nextTrackRef.current();
      }
    };

    audio.addEventListener('timeupdate', onTimeUpdate);
    audio.addEventListener('durationchange', onDurationChange);
    audio.addEventListener('ended', onEnded);
    player.on(dashjs.MediaPlayer.events.PLAYBACK_ENDED, onPlaybackEnded);

    // Apply quality settings once the stream is initialized and representations are parsed
    const onStreamInitialized = () => {
      console.log('DASH: streamInitialized event fired, applying current quality:', playbackQualityRef.current);
      updateQualitySettingsRef.current(playbackQualityRef.current);
    };
    player.on(dashjs.MediaPlayer.events.STREAM_INITIALIZED, onStreamInitialized);

    return () => {
      player.off(dashjs.MediaPlayer.events.STREAM_INITIALIZED, onStreamInitialized);
      player.off(dashjs.MediaPlayer.events.PLAYBACK_ENDED, onPlaybackEnded);
      player.destroy();
      audio.removeEventListener('timeupdate', onTimeUpdate);
      audio.removeEventListener('durationchange', onDurationChange);
      audio.removeEventListener('ended', onEnded);
      audio.remove();
      if (silentAudioRef.current) {
        silentAudioRef.current.pause();
        silentAudioRef.current.remove();
        silentAudioRef.current = null;
      }
    };
  }, []);

  // Media Session API: Synchronize metadata with mobile lockscreen and notification drawer
  useEffect(() => {
    if (!('mediaSession' in navigator) || !currentSong) return;

    const artistName = currentSong.firstSinger || currentSong.singer || currentSong.artist || 'Hotify Music';
    const artworkUrl = currentSong.coverUrl || currentSong.assetUrl || '/logo-dark-bg.png';

    navigator.mediaSession.metadata = new MediaMetadata({
      title: currentSong.title,
      artist: artistName,
      album: currentSong.album || currentSong.albumName || currentSong.movieName || 'Hotify',
      artwork: [
        { src: artworkUrl, sizes: '96x96', type: 'image/png' },
        { src: artworkUrl, sizes: '128x128', type: 'image/png' },
        { src: artworkUrl, sizes: '192x192', type: 'image/png' },
        { src: artworkUrl, sizes: '256x256', type: 'image/png' },
        { src: artworkUrl, sizes: '512x512', type: 'image/png' }
      ]
    });
  }, [currentSong]);

  // Media Session API: Sync playbackState
  useEffect(() => {
    if (!('mediaSession' in navigator)) return;
    navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused';
  }, [isPlaying]);

  // Media Session API: Register system lockscreen / notification action handlers
  useEffect(() => {
    if (!('mediaSession' in navigator)) return;

    try {
      navigator.mediaSession.setActionHandler('play', () => {
        togglePlayRef.current();
      });
      navigator.mediaSession.setActionHandler('pause', () => {
        togglePlayRef.current();
      });
      navigator.mediaSession.setActionHandler('nexttrack', () => {
        nextTrackRef.current();
      });
      navigator.mediaSession.setActionHandler('previoustrack', () => {
        prevTrackRef.current();
      });
      navigator.mediaSession.setActionHandler('seekto', (details) => {
        if (typeof details.seekTime === 'number') {
          seekToRef.current(details.seekTime);
        }
      });
    } catch (e) {
      console.warn('Failed to register MediaSession action handlers', e);
    }
  }, []);

  // Screen Wake Lock API: Prevent screen dimming while Hotify is open and active
  useEffect(() => {
    const requestWakeLock = async () => {
      if ('wakeLock' in navigator && isPlaying) {
        try {
          wakeLockRef.current = await (navigator as any).wakeLock.request('screen');
        } catch {
          // May fail on low battery or if document is backgrounded
        }
      } else if (wakeLockRef.current) {
        wakeLockRef.current.release().catch(() => {});
        wakeLockRef.current = null;
      }
    };
    requestWakeLock();

    return () => {
      if (wakeLockRef.current) {
        wakeLockRef.current.release().catch(() => {});
        wakeLockRef.current = null;
      }
    };
  }, [isPlaying]);

  // Mount logic
  useEffect(() => {
    checkAuthOnMount();
  }, []);

  // Global spacebar listener for play/pause toggle
  const togglePlayRef = useRef(togglePlay);
  useEffect(() => {
    togglePlayRef.current = togglePlay;
  }, [togglePlay]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!isLoggedIn || authStep !== 'dashboard') return;

      if (e.code === 'Space' || e.key === ' ') {
        const activeEl = document.activeElement;
        if (
          activeEl &&
          (activeEl.tagName === 'INPUT' ||
            activeEl.tagName === 'TEXTAREA' ||
            activeEl.tagName === 'SELECT' ||
            activeEl.getAttribute('contenteditable') === 'true')
        ) {
          return;
        }
        e.preventDefault();
        togglePlayRef.current();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isLoggedIn, authStep]);

  return (
    <AppContext.Provider value={{
      theme,
      toggleTheme,
      authUrl,
      mainUrl,
      updateUrls,
      isLoggedIn,
      isCheckingAuth,
      userProfile,
      loginEmail,
      authStep,
      setAuthStep,
      setLoginEmail,
      checkAuthOnMount,
      handleLoginSuccess,
      logout,
      songs,
      songsLoading,
      hasMoreSongs,
      playlists,
      refreshSongs,
      loadMoreSongs,
      refreshPlaylists,
      searchQuery,
      setSearchQuery,
      searchResults,
      searchLoading,
      activeSection,
      setActiveSection,
      selectedPlaylistId,
      setSelectedPlaylistId,
      selectedSongId,
      setSelectedSongId,
      isAddModalOpen,
      setIsAddModalOpen,
      isCreateMenuOpen,
      setIsCreateMenuOpen,
      isMobileDrawerOpen,
      setIsMobileDrawerOpen,
      currentSong,
      isPlaying,
      volume,
      playbackProgress,
      playbackDuration,
      isShuffle,
      isRepeat,
      playbackQuality,
      setVolume,
      playSong,
      togglePlay,
      seekTo,
      nextTrack,
      prevTrack,
      setShuffle,
      setRepeat,
      setPlaybackQuality,
      isLyricsOpen,
      setIsLyricsOpen,
      toggleAudioMode
    }}>
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) throw new Error('useApp must be used inside AppProvider');
  return context;
};
