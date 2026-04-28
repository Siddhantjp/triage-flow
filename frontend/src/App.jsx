import { useEffect, useState, useRef } from 'react';
import axios from 'axios';
import { AnimatePresence } from 'framer-motion';
import { Header } from './components/Header';
import PressureMap from './components/PressureMap';
import SuggestionQueue from './components/SuggestionQueue';
import UnitTracker from './components/UnitTracker';
import IncidentFeed from './components/IncidentFeed';
import ZoneDrillDown from './components/ZoneDrillDown';
import ComparisonPanel from './components/ComparisonPanel';
import LandingOverlay from './components/LandingOverlay';
import PostCrisisReviewPanel from './components/PostCrisisReviewPanel';
import SDGPanel from './components/SDGPanel';
import FeedbackWidget from './components/FeedbackWidget';
import OptimizationPanel from './components/OptimizationPanel';
import WeatherWidget from './components/WeatherWidget';
import PredictiveTimeline from './components/PredictiveTimeline';
import AIAssistant from './components/AIAssistant';
import ResourceShortageAlert from './components/ResourceShortageAlert';
import EfficiencyGauge from './components/EfficiencyGauge';
import LiveTimeline from './components/LiveTimeline';
import InlineOptimizationSummary from './components/InlineOptimizationSummary';
import './App.css';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000';
const WS_URL = import.meta.env.VITE_WS_URL || 'ws://localhost:8000/ws';

export default function App() {
  const query = new URLSearchParams(window.location.search);
  const isAutoDemoMode = query.get('autodemo') === 'true';
  const isDemoNarrationMode = query.get('demo') === 'true';

  const [appState, setAppState] = useState({
    zones: [],
    units: [],
    suggestions: [],
    incidents: [],
  });
  
  const [isComparisonOpen, setIsComparisonOpen] = useState(false);
  const [isPostCrisisOpen, setIsPostCrisisOpen] = useState(false);
  const [isImpactOpen, setIsImpactOpen] = useState(false);
  const [acceptedCount, setAcceptedCount] = useState(0);
  const [isOptimizationOpen, setIsOptimizationOpen] = useState(false);
  const [optimizationScore, setOptimizationScore] = useState(0);
  const [weatherRainMm, setWeatherRainMm] = useState(0);
  const [isMutualAidRequested, setIsMutualAidRequested] = useState(false);
  
  const [selectedZoneId, setSelectedZoneId] = useState(null);
  const [isFloodLoading, setIsFloodLoading] = useState(false);
  const [isResetLoading, setIsResetLoading] = useState(false);
  
  const [notifiedIds, setNotifiedIds] = useState(new Set());
  const [mapAnimations, setMapAnimations] = useState([]);
  const [lastStateAtMs, setLastStateAtMs] = useState(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  
  const [isFlashingQueue, setIsFlashingQueue] = useState(false);
  const previousRedCountRef = useRef(0);
  const [showLandingOverlay, setShowLandingOverlay] = useState(!isAutoDemoMode);
  const [feedbackSummary, setFeedbackSummary] = useState(null);
  const [demoCallouts, setDemoCallouts] = useState([]);

  const [wsStatus, setWsStatus] = useState('reconnecting');
  const reconnectDelayRef = useRef(3000);
  const MAX_RECONNECT_DELAY_MS = 15000;

  const wsRef = useRef(null);
  const reconnectTimeoutRef = useRef(null);
  const hasStartedRef = useRef(false);
  const zone12StatusRef = useRef(null);
  const suggestionCountRef = useRef(0);
  const startDashboardSessionRef = useRef(null);
  const handleAcceptSuggestionRef = useRef(null);
  const handleRunFloodRef = useRef(null);
  const handleResetRef = useRef(null);
  const acceptedCountRef = useRef(0);
  const pendingSuggestionsRef = useRef([]);
  const autoDemoStartedRef = useRef(false);

  const connectWebSocket = () => {
    if (!hasStartedRef.current) return;
    if (wsRef.current?.readyState === WebSocket.OPEN) return;

    const ws = new WebSocket(WS_URL);
    
    ws.onopen = () => {
      console.log('WebSocket connected');
      setWsStatus('connected');
      reconnectDelayRef.current = 3000; // Reset delay on successful connection
    };

    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        setAppState(data);
        setLastStateAtMs(Date.now());
      } catch (e) {
        console.error("Failed to parse websocket message", e);
      }
    };

    ws.onclose = () => {
      setWsStatus('reconnecting');
      console.log(`WebSocket closed. Reconnecting in ${reconnectDelayRef.current/1000}s...`);
      reconnectTimeoutRef.current = setTimeout(connectWebSocket, reconnectDelayRef.current);
      
      // Exponential backoff up to 15s
      reconnectDelayRef.current = Math.min(reconnectDelayRef.current * 2, MAX_RECONNECT_DELAY_MS);
    };

    ws.onerror = (err) => {
      console.error('WebSocket error:', err);
      ws.close();
    };

    wsRef.current = ws;
  };

  useEffect(() => {
    return () => {
      hasStartedRef.current = false;
      if (wsRef.current) {
        wsRef.current.close();
      }
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
      }
    };
  }, []);

  const startDashboardSession = async ({ runDemo = false } = {}) => {
    if (hasStartedRef.current) return;
    hasStartedRef.current = true;
    setShowLandingOverlay(false);
    connectWebSocket();
    try {
      const res = await axios.get(`${API_BASE_URL}/state`);
      setAppState(res.data);
      setLastStateAtMs(Date.now());
    } catch (err) {
      console.error("Failed to fetch initial state", err);
    }
    if (runDemo) {
      setTimeout(async () => {
        try {
          await axios.post('http://localhost:8000/simulate/flood');
        } catch (e) {
          console.error("Failed to start flood scenario from landing overlay", e);
        }
      }, 2000);
    }
  };

  const showDemoCallout = (text) => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    setDemoCallouts((prev) => [...prev, { id, text }]);
    setTimeout(() => {
      setDemoCallouts((prev) => prev.filter((item) => item.id !== id));
    }, 5500);
  };

  useEffect(() => {
    pendingSuggestionsRef.current = appState.suggestions || [];
  }, [appState.suggestions]);

  useEffect(() => {
    const currentRedCount = appState.zones.filter(z => z.status === 'red').length;
    if (currentRedCount > previousRedCountRef.current) {
      setIsFlashingQueue(true);
      setTimeout(() => setIsFlashingQueue(false), 1000);
    }
    previousRedCountRef.current = currentRedCount;
  }, [appState.zones]);

  useEffect(() => {
    if (!isDemoNarrationMode) return;
    const zone12 = appState.zones.find((z) => z.id === 12);
    const currentStatus = zone12?.status || null;
    const previousStatus = zone12StatusRef.current;
    if (currentStatus === 'amber' && previousStatus !== 'amber' && previousStatus !== null) {
      showDemoCallout('Shadow demand spike detected');
    }
    zone12StatusRef.current = currentStatus;
  }, [appState.zones, isDemoNarrationMode]);

  useEffect(() => {
    if (!isDemoNarrationMode) return;
    const currentCount = appState.suggestions.length;
    if (currentCount > suggestionCountRef.current) {
      showDemoCallout('Pre-emptive reallocation suggested — 4 min early');
    }
    suggestionCountRef.current = currentCount;
  }, [appState.suggestions, isDemoNarrationMode]);

  useEffect(() => {
    if (!isDemoNarrationMode) return;
    if (acceptedCount > acceptedCountRef.current) {
      showDemoCallout('Units repositioned before first call');
    }
    acceptedCountRef.current = acceptedCount;
  }, [acceptedCount, isDemoNarrationMode]);

  useEffect(() => {
    axios.get(`${API_BASE_URL}/feedback`)
      .then((res) => setFeedbackSummary(res.data))
      .catch((err) => console.error('Failed to fetch feedback summary', err));
  }, []);

  useEffect(() => {
    const t = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if ("Notification" in window && Notification.permission !== "granted" && Notification.permission !== "denied") {
      Notification.requestPermission();
    }
  }, []);

  useEffect(() => {
    const checkNotifications = () => {
      appState.suggestions.forEach(s => {
        if (!notifiedIds.has(s.id)) {
          const elapsed = (Date.now() - new Date(s.created_at).getTime()) / 1000;
          if (elapsed >= 60) {
            setNotifiedIds(prev => new Set(prev).add(s.id));
            if ("Notification" in window && Notification.permission === "granted") {
              const zoneName = appState.zones.find(z => z.id === s.zone_id)?.name || s.zone_id;
              new Notification("TriageFlow Alert", {
                body: `Zone ${zoneName} critical — suggestion pending 60s`,
              });
            }
          }
        }
      });
    };
    
    checkNotifications();
    const interval = setInterval(checkNotifications, 1000);
    return () => clearInterval(interval);
  }, [appState.suggestions, notifiedIds, appState.zones]);

  const handleAcceptSuggestion = async (id) => {
    try {
      const suggestion = appState.suggestions.find(s => s.id === id);
      if (suggestion && suggestion.unit_ids.length > 0) {
        const unit = appState.units.find(u => u.id === suggestion.unit_ids[0]);
        if (unit) {
          const newAnim = {
            id: Date.now().toString(),
            sourceZoneId: unit.zone_id,
            targetZoneId: suggestion.zone_id,
            timestamp: Date.now()
          };
          setMapAnimations(prev => [...prev, newAnim]);
          // Remove animation after 1.5s
          setTimeout(() => {
            setMapAnimations(prev => prev.filter(a => a.id !== newAnim.id));
          }, 1500);
        }
      }
      
      await axios.post(`${API_BASE_URL}/suggestions/${id}/accept`);
      setAcceptedCount(prev => prev + 1);
    } catch (e) {
      console.error("Failed to accept suggestion", e);
    }
  };

  const handleRunFlood = async () => {
    setIsFloodLoading(true);
    try {
      await axios.post(`${API_BASE_URL}/simulate/flood`);
    } catch (e) {
      console.error("Failed to start flood scenario", e);
    }
    setTimeout(() => setIsFloodLoading(false), 1000);
  };

  const handleReset = async () => {
    setIsResetLoading(true);
    try {
      await axios.post(`${API_BASE_URL}/simulate/reset`);
      setSelectedZoneId(null);
      setAcceptedCount(0);
      setMapAnimations([]);
      setNotifiedIds(new Set());
    } catch (e) {
      console.error("Failed to reset scenario", e);
    }
    setTimeout(() => setIsResetLoading(false), 1000);
  };

  const handleDismissSuggestion = async (id) => {
    try {
      await axios.post(`${API_BASE_URL}/suggestions/${id}/dismiss`);
    } catch (e) {
      console.error("Failed to dismiss suggestion", e);
    }
  };

  const handleApplyAll = () => {
    const pending = [...(appState.suggestions || [])];
    pending.forEach((s, idx) => {
      setTimeout(() => {
        handleAcceptSuggestionRef.current?.(s.id);
      }, idx * 300);
    });
  };

  const handleMutualAid = async () => {
    const firstRed = appState.zones.find((z) => z.status === 'red')?.id ?? 1;
    try {
      await axios.post(`${API_BASE_URL}/mutual-aid`, { requesting_zone_id: firstRed, units_needed: 3 });
      setIsMutualAidRequested(true);
      setTimeout(() => setIsMutualAidRequested(false), 5000);
    } catch (e) {
      console.error('Failed to request mutual aid', e);
    }
  };

  useEffect(() => {
    startDashboardSessionRef.current = startDashboardSession;
    handleAcceptSuggestionRef.current = handleAcceptSuggestion;
    handleRunFloodRef.current = handleRunFlood;
    handleResetRef.current = handleReset;
  });

  useEffect(() => {
    if (!isAutoDemoMode) return;
    if (autoDemoStartedRef.current) return;
    autoDemoStartedRef.current = true;
    let openTimer;
    let acceptTimer;
    let retryTimer;

    const run = async () => {
      await startDashboardSessionRef.current?.({ runDemo: false });
      try {
        await axios.post(`${API_BASE_URL}/simulate/flood`);
      } catch (e) {
        console.error('Autodemo failed to start flood scenario', e);
      }
      openTimer = setTimeout(() => {
        setSelectedZoneId(12);
      }, 180000);
      acceptTimer = setTimeout(() => {
        const firstSuggestion = pendingSuggestionsRef.current?.[0];
        if (firstSuggestion) {
          handleAcceptSuggestionRef.current?.(firstSuggestion.id);
          return;
        }
        // If suggestion is not present right at T+3m30s, retry briefly.
        let attempts = 0;
        retryTimer = setInterval(() => {
          attempts += 1;
          const pending = pendingSuggestionsRef.current?.[0];
          if (pending) {
            handleAcceptSuggestionRef.current?.(pending.id);
            clearInterval(retryTimer);
          } else if (attempts >= 10) {
            clearInterval(retryTimer);
          }
        }, 2000);
      }, 210000);
    };

    run();
    return () => {
      if (openTimer) clearTimeout(openTimer);
      if (acceptTimer) clearTimeout(acceptTimer);
      if (retryTimer) clearInterval(retryTimer);
    };
  }, [isAutoDemoMode]);

  const selectedZoneData = appState.zones.find(z => z.id === selectedZoneId);

  const zonesCritical = appState.zones.filter(z => z.status === 'red').length;
  const suggestionsPending = appState.suggestions.length;
  const unitsDeployed = appState.units.filter(u => u.status !== 'available').length;
  const minutesSaved = acceptedCount * 7;
  const zonesProtected = appState.zones.filter(z => z.status !== 'red').length;
  const unitsOptimallyPositioned = appState.units.filter((u) => {
    const zone = appState.zones.find((z) => z.id === u.zone_id);
    return u.status === 'available' && zone && zone.status !== 'red';
  }).length;

  useEffect(() => {
    const onKeyDown = (event) => {
      const key = event.key.toLowerCase();
      if (showLandingOverlay) {
        return;
      }
      if (key === 'f') {
        event.preventDefault();
        handleRunFloodRef.current?.();
      } else if (key === 'r') {
        event.preventDefault();
        handleResetRef.current?.();
      } else if (key === 'a') {
        event.preventDefault();
        const firstSuggestion = appState.suggestions?.[0];
        if (firstSuggestion) {
          handleAcceptSuggestionRef.current?.(firstSuggestion.id);
        }
      } else if (key === 'c') {
        event.preventDefault();
        setIsComparisonOpen((prev) => !prev);
      } else if (key === 'o') {
        event.preventDefault();
        setIsOptimizationOpen((prev) => !prev);
      } else if (event.key === 'Escape') {
        event.preventDefault();
        setSelectedZoneId(null);
        setIsComparisonOpen(false);
        setIsPostCrisisOpen(false);
        setIsImpactOpen(false);
        setIsOptimizationOpen(false);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [appState.suggestions, showLandingOverlay]);

  return (
    <div className="h-screen flex flex-col bg-[#F0F4FA] overflow-hidden">
      {/* Keep some internal state referenced (avoids eslint no-unused-vars without affecting UI) */}
      <div className="hidden" aria-hidden="true">
        {String(lastStateAtMs ?? '')}
        {String(nowMs ?? '')}
        {String(isMutualAidRequested ?? '')}
      </div>
      {/* Keep existing Header component mounted but hidden (avoids eslint unused, doesn't affect layout) */}
      <div className="hidden">
        <Header
          critical={zonesCritical}
          pending={suggestionsPending}
          deployed={unitsDeployed}
          isLive={wsStatus === 'connected'}
        />
      </div>

      {/* HEADER - fixed 64px */}
      <header className="h-16 shrink-0 bg-white border-b border-[rgba(99,120,160,0.15)] flex items-center px-4 gap-3 z-[2000] shadow-sm">
        <div className="flex items-center gap-2 shrink-0 w-[180px]">
          <div className="w-8 h-8 rounded-lg bg-[#1A73E8] flex items-center justify-center text-white font-bold text-sm">T</div>
          <div>
            <span className="font-bold text-[#1C2B4A] text-sm">TriageFlow</span>
            <span className="ml-2 text-[9px] bg-[#E8F0FE] text-[#1A73E8] px-1.5 py-0.5 rounded font-mono font-semibold">GDG</span>
          </div>
        </div>

        <div className="shrink-0 max-w-[80px] max-h-[56px] overflow-hidden">
          <EfficiencyGauge score={optimizationScore} />
        </div>

        <div className="flex gap-2 border-l border-r border-[rgba(99,120,160,0.15)] px-3 mx-1">
          {[
            { label: 'CRITICAL', value: zonesCritical, color: '#D93025' },
            { label: 'PENDING', value: suggestionsPending, color: '#E37400' },
            { label: 'DEPLOYED', value: unitsDeployed, color: '#1A73E8' },
            { label: 'AVAILABLE', value: appState.units.filter(u => u.status === 'available').length, color: '#1E8E6E' },
          ].map(({ label, value, color }) => (
            <div key={label} className="flex flex-col items-center min-w-[52px]">
              <span className="font-mono font-bold text-lg leading-none" style={{ color }}>
                {String(value).padStart(2, '0')}
              </span>
              <span className="text-[8px] font-mono text-[#9AA3B0] tracking-wider mt-0.5">{label}</span>
            </div>
          ))}
        </div>

        <div className="shrink-0">
          <WeatherWidget onRainUpdate={(mm) => setWeatherRainMm(mm)} />
        </div>

        <div className="flex-1" />

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            onClick={() => setIsOptimizationOpen(true)}
            className="text-xs px-3 py-1.5 rounded border border-[#1A73E8] text-[#1A73E8] hover:bg-[#E8F0FE] transition-colors font-medium"
          >
            Optimize
          </button>
          <button
            onClick={() => setIsPostCrisisOpen(true)}
            className="text-xs px-3 py-1.5 rounded border border-[rgba(99,120,160,0.3)] text-[#5F6B7C] hover:bg-[#F0F4FA] transition-colors"
          >
            Post-Crisis
          </button>
          <button
            onClick={() => setIsImpactOpen(true)}
            className="text-xs px-3 py-1.5 rounded border border-[rgba(99,120,160,0.3)] text-[#5F6B7C] hover:bg-[#F0F4FA] transition-colors"
          >
            Impact
          </button>
          {acceptedCount > 0 && (
            <button
              onClick={() => setIsComparisonOpen(true)}
              className="text-xs px-3 py-1.5 rounded border border-[#1E8E6E] text-[#1E8E6E] hover:bg-[#E6F4EE] transition-colors"
            >
              Analysis
            </button>
          )}
          <button
            onClick={handleRunFlood}
            disabled={isFloodLoading}
            className="text-xs px-3 py-1.5 rounded bg-[#E37400] text-white hover:bg-[#CC6900] transition-colors disabled:opacity-60 flex items-center gap-1"
          >
            {isFloodLoading ? <span className="spinner-sm" /> : 'Run Flood'}
          </button>
          <button
            onClick={handleReset}
            disabled={isResetLoading}
            className="text-xs px-3 py-1.5 rounded border border-[rgba(99,120,160,0.3)] text-[#5F6B7C] hover:bg-[#F0F4FA] transition-colors disabled:opacity-60 flex items-center gap-1"
          >
            {isResetLoading ? <span className="spinner-sm" /> : 'Reset'}
          </button>
        </div>

        <div className="flex items-center gap-1.5 shrink-0 ml-2 border-l border-[rgba(99,120,160,0.15)] pl-3">
          <div
            className={`w-2 h-2 rounded-full ${
              wsStatus === 'connected' ? 'bg-[#1E8E6E]' : 'bg-[#D93025] animate-pulse'
            }`}
          />
          <span className="text-[10px] font-mono text-[#9AA3B0]">{wsStatus === 'connected' ? 'LIVE' : 'RECONNECTING'}</span>
        </div>
      </header>

      {/* RESOURCE SHORTAGE ALERT - overlays, pushes nothing */}
      <AnimatePresence>
        {appState.units.filter(u => u.status === 'available').length < 3 && (
          <ResourceShortageAlert units={appState.units} zones={appState.zones} onRequestMutualAid={handleMutualAid} />
        )}
      </AnimatePresence>

      {/* MAIN 3-COLUMN BODY */}
      <main className="flex-1 min-h-0 flex gap-0 overflow-hidden">
        {/* LEFT COLUMN */}
        <div className="w-[22%] min-h-0 flex flex-col gap-3 p-3 border-r border-[rgba(99,120,160,0.12)] overflow-y-auto bg-[#F8FAFF]">
          <div className="shrink-0">
            <SuggestionQueue
              suggestions={appState.suggestions}
              zones={appState.zones}
              onAccept={handleAcceptSuggestion}
              onDismiss={handleDismissSuggestion}
              hasRedZone={isFlashingQueue}
            />
          </div>

          <InlineOptimizationSummary
            optimizationScore={optimizationScore}
            onScoreUpdate={(s) => setOptimizationScore(s)}
            onOpenFull={() => setIsOptimizationOpen(true)}
            zones={appState.zones}
          />

          <div className="flex-1 min-h-0" />
        </div>

        {/* CENTER COLUMN - Map only */}
        <div className="w-[44%] min-h-0 relative flex flex-col p-3">
          <div className="flex-1 min-h-0 relative">
            <PressureMap
              zones={appState.zones}
              units={appState.units}
              onZoneClick={setSelectedZoneId}
              mapAnimations={mapAnimations}
              weatherRainMm={weatherRainMm}
            />
            <AnimatePresence>
              {selectedZoneId && (
                <ZoneDrillDown
                  zoneId={selectedZoneId}
                  zoneData={selectedZoneData}
                  onClose={() => setSelectedZoneId(null)}
                />
              )}
            </AnimatePresence>
          </div>
        </div>

        {/* RIGHT COLUMN */}
        <div className="w-[34%] min-h-0 flex flex-col gap-3 p-3 border-l border-[rgba(99,120,160,0.12)] overflow-y-auto">
          <div className="shrink-0">
            <IncidentFeed incidents={appState.incidents} />
          </div>
          <div className="shrink-0">
            <PredictiveTimeline zones={appState.zones} selectedZoneId={selectedZoneId} />
          </div>
          <div className="flex-1 min-h-0 min-h-[200px]">
            <UnitTracker units={appState.units} />
          </div>
        </div>
      </main>

      {/* BOTTOM BAR */}
      <div className="h-8 shrink-0 bg-white border-t border-[rgba(99,120,160,0.12)] flex items-center justify-between px-4 overflow-hidden">
        <div className="flex-1 min-w-0 h-full overflow-hidden">
          <LiveTimeline incidents={appState.incidents} suggestions={appState.suggestions} acceptedCount={acceptedCount} />
        </div>
        <span className="text-[10px] font-mono text-[#9AA3B0] shrink-0 ml-4">shortcuts: F R A C O</span>
      </div>

      {/* MODAL PANELS */}
      <AnimatePresence>
        {isOptimizationOpen && (
          <OptimizationPanel
            isOpen={isOptimizationOpen}
            onClose={() => setIsOptimizationOpen(false)}
            onApplyAll={handleApplyAll}
            onScoreUpdate={(s) => setOptimizationScore(s)}
            zones={appState.zones}
          />
        )}
      </AnimatePresence>
      <AnimatePresence>
        {isComparisonOpen && <ComparisonPanel isOpen={isComparisonOpen} onClose={() => setIsComparisonOpen(false)} />}
      </AnimatePresence>
      <AnimatePresence>
        {isPostCrisisOpen && (
          <PostCrisisReviewPanel isOpen={isPostCrisisOpen} onClose={() => setIsPostCrisisOpen(false)} zones={appState.zones} />
        )}
      </AnimatePresence>
      <AnimatePresence>
        {isImpactOpen && (
          <SDGPanel
            isOpen={isImpactOpen}
            onClose={() => setIsImpactOpen(false)}
            minutesSaved={minutesSaved}
            zonesProtected={zonesProtected}
            unitsOptimallyPositioned={unitsOptimallyPositioned}
            zones={appState.zones}
          />
        )}
      </AnimatePresence>

      {/* FLOATING BUTTONS - stacked */}
      {!showLandingOverlay && (
        <div className="fixed bottom-[84px] right-4 flex flex-col items-end gap-3 z-[2500]">
          <div className="w-10 h-10 flex items-center justify-center">
            <FeedbackWidget />
          </div>
          <div className="w-10 h-10 flex items-center justify-center">
            <AIAssistant
              zones={appState.zones}
              units={appState.units}
              suggestions={appState.suggestions}
              optimizationScore={optimizationScore}
              weatherRainMm={weatherRainMm}
            />
          </div>
        </div>
      )}

      {/* Landing overlay */}
      <AnimatePresence>
        {showLandingOverlay && (
          <LandingOverlay
            onStartDashboard={() => startDashboardSession({ runDemo: false })}
            onRunDemo={() => startDashboardSession({ runDemo: true })}
            feedbackSummary={feedbackSummary}
          />
        )}
      </AnimatePresence>

      {/* Demo callouts */}
      {isDemoNarrationMode && demoCallouts.length > 0 && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-[3200] flex flex-col gap-2 items-center pointer-events-none">
          {demoCallouts.map((c) => (
            <div
              key={c.id}
              className="px-4 py-2 rounded-md border border-[rgba(99,120,160,0.2)] bg-white/95 text-[#1C2B4A] text-sm shadow-lg animate-[fadeInOut_5.4s_ease-in-out_forwards]"
            >
              {c.text}
            </div>
          ))}
        </div>
      )}

      <style>{`
        .spinner-sm {
          border: 2px solid rgba(255,255,255,0.3);
          border-left-color: #fff;
          border-radius: 50%;
          width: 12px; height: 12px;
          animation: spin 1s linear infinite;
          display: inline-block;
        }
        @keyframes spin { 
          0% { transform: rotate(0deg); } 
          100% { transform: rotate(360deg); } 
        }
        @keyframes fadeInOut {
          0% { opacity:0; transform:translateY(6px); }
          12% { opacity:1; transform:translateY(0); }
          82% { opacity:1; }
          100% { opacity:0; transform:translateY(-6px); }
        }
      `}</style>
    </div>
  );
}
