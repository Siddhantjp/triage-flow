import React, { useEffect, useState, useRef } from 'react';
import axios from 'axios';
import PressureMap from './components/PressureMap';
import SuggestionQueue from './components/SuggestionQueue';
import UnitTracker from './components/UnitTracker';
import IncidentFeed from './components/IncidentFeed';
import ZoneDrillDown from './components/ZoneDrillDown';
import ComparisonPanel from './components/ComparisonPanel';
import './App.css';

export default function App() {
  const [appState, setAppState] = useState({
    zones: [],
    units: [],
    suggestions: [],
    incidents: [],
  });
  
  const [isComparisonOpen, setIsComparisonOpen] = useState(false);
  const [acceptedCount, setAcceptedCount] = useState(0);
  
  const [selectedZoneId, setSelectedZoneId] = useState(null);
  const [isFloodLoading, setIsFloodLoading] = useState(false);
  const [isResetLoading, setIsResetLoading] = useState(false);
  
  const [notifiedIds, setNotifiedIds] = useState(new Set());
  const [notificationCount, setNotificationCount] = useState(0);
  const [mapAnimations, setMapAnimations] = useState([]);
  
  const [isFlashingQueue, setIsFlashingQueue] = useState(false);
  const previousRedCountRef = useRef(0);

  const [wsStatus, setWsStatus] = useState('reconnecting');
  const reconnectDelayRef = useRef(3000);

  const wsRef = useRef(null);
  const reconnectTimeoutRef = useRef(null);

  const connectWebSocket = () => {
    if (wsRef.current?.readyState === WebSocket.OPEN) return;

    const ws = new WebSocket('ws://localhost:8000/ws');
    
    ws.onopen = () => {
      console.log('WebSocket connected');
      setWsStatus('connected');
      reconnectDelayRef.current = 3000; // Reset delay on successful connection
    };

    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        setAppState(data);
      } catch (e) {
        console.error("Failed to parse websocket message", e);
      }
    };

    ws.onclose = () => {
      setWsStatus('reconnecting');
      console.log(`WebSocket closed. Reconnecting in ${reconnectDelayRef.current/1000}s...`);
      reconnectTimeoutRef.current = setTimeout(connectWebSocket, reconnectDelayRef.current);
      
      // Exponential backoff up to 15s
      reconnectDelayRef.current = Math.min(reconnectDelayRef.current + 3000, 15000);
    };

    ws.onerror = (err) => {
      console.error('WebSocket error:', err);
      ws.close();
    };

    wsRef.current = ws;
  };

  useEffect(() => {
    connectWebSocket();
    // Initial fetch to get state immediately
    axios.get('http://localhost:8000/state')
      .then(res => setAppState(res.data))
      .catch(err => console.error("Failed to fetch initial state", err));

    return () => {
      if (wsRef.current) {
        wsRef.current.close();
      }
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const currentRedCount = appState.zones.filter(z => z.status === 'red').length;
    if (currentRedCount > previousRedCountRef.current) {
      setIsFlashingQueue(true);
      setTimeout(() => setIsFlashingQueue(false), 1000);
    }
    previousRedCountRef.current = currentRedCount;
  }, [appState.zones]);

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
            setNotificationCount(prev => prev + 1);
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

  const handleRunFlood = async () => {
    setIsFloodLoading(true);
    try {
      await axios.post('http://localhost:8000/simulate/flood');
    } catch (e) {
      console.error("Failed to start flood scenario", e);
    }
    setTimeout(() => setIsFloodLoading(false), 1000);
  };

  const handleReset = async () => {
    setIsResetLoading(true);
    try {
      await axios.post('http://localhost:8000/simulate/reset');
      setSelectedZoneId(null);
      setAcceptedCount(0);
      setMapAnimations([]);
      setNotifiedIds(new Set());
      setNotificationCount(0);
    } catch (e) {
      console.error("Failed to reset scenario", e);
    }
    setTimeout(() => setIsResetLoading(false), 1000);
  };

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
      
      await axios.post(`http://localhost:8000/suggestions/${id}/accept`);
      setAcceptedCount(prev => prev + 1);
    } catch (e) {
      console.error("Failed to accept suggestion", e);
    }
  };

  const handleDismissSuggestion = async (id) => {
    try {
      await axios.post(`http://localhost:8000/suggestions/${id}/dismiss`);
    } catch (e) {
      console.error("Failed to dismiss suggestion", e);
    }
  };

  const selectedZoneData = appState.zones.find(z => z.id === selectedZoneId);

  const zonesCritical = appState.zones.filter(z => z.status === 'red').length;
  const suggestionsPending = appState.suggestions.length;
  const unitsDeployed = appState.units.filter(u => u.status !== 'available').length;

  return (
    <div className="min-h-screen bg-[#0f1117] text-[#e8e6e0] flex flex-col font-sans">
      {/* Header */}
      <header className="h-16 border-b border-[#2a2d3a] bg-[#1a1d27] flex items-center justify-between px-6 shrink-0">
        <div className="flex items-center gap-8">
          <div className="flex items-center gap-3">
            <div className={`w-2.5 h-2.5 rounded-full ${wsStatus === 'connected' ? 'bg-[#1D9E75] shadow-[0_0_8px_#1D9E75]' : 'bg-[#E24B4A] animate-pulse'}`} />
            <h1 className="text-xl font-bold tracking-wide">TriageFlow Command Center</h1>
          </div>
          
          {/* Live Counters */}
          <div className="flex gap-6 border-l border-[#2a2d3a] pl-8">
            <div className="flex flex-col items-center">
              <span className="text-2xl font-medium leading-none text-[#e8e6e0]">{zonesCritical}</span>
              <span className="text-xs font-semibold text-[#E24B4A] uppercase mt-1">Zones Critical</span>
            </div>
            <div className="flex flex-col items-center">
              <span className="text-2xl font-medium leading-none text-[#e8e6e0]">{suggestionsPending}</span>
              <span className="text-xs font-semibold text-[#BA7517] uppercase mt-1">Suggestions Pending</span>
            </div>
            <div className="flex flex-col items-center">
              <span className="text-2xl font-medium leading-none text-[#e8e6e0]">{unitsDeployed}</span>
              <span className="text-xs font-semibold text-[#3b82f6] uppercase mt-1">Units Deployed</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-4">
          <div className="relative mr-4 flex items-center justify-center text-[#888780]">
            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"></path>
              <path d="M13.73 21a2 2 0 0 1-3.46 0"></path>
            </svg>
            {notificationCount > 0 && (
              <span className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-[#E24B4A] text-[10px] font-bold text-white">
                {notificationCount}
              </span>
            )}
          </div>

          {acceptedCount > 0 && (
            <button 
              onClick={() => setIsComparisonOpen(true)}
              className="bg-[#1D9E75] hover:bg-[#157a5a] text-white px-4 py-2 rounded font-medium transition-colors"
            >
              Impact Analysis
            </button>
          )}
          <button 
            onClick={handleRunFlood}
            disabled={isFloodLoading}
            className="bg-[#BA7517] hover:bg-[#9a6012] text-white px-4 py-2 rounded font-medium transition-colors disabled:opacity-70 flex items-center gap-2"
          >
            {isFloodLoading ? <span className="spinner" /> : 'Run Flood Scenario'}
          </button>
          <button 
            onClick={handleReset}
            disabled={isResetLoading}
            className="bg-[#2a2d3a] hover:bg-[#3a3d4a] text-white px-4 py-2 rounded font-medium transition-colors disabled:opacity-70 flex items-center gap-2"
          >
            {isResetLoading ? <span className="spinner" /> : 'Reset'}
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 flex overflow-hidden p-6 gap-6 relative">
        {/* Left Column - Map (65%) */}
        <div className="w-[65%] h-full flex flex-col">
          <PressureMap 
            zones={appState.zones} 
            units={appState.units} 
            onZoneClick={setSelectedZoneId} 
            mapAnimations={mapAnimations}
          />
        </div>

        {/* Right Column - Dashboards (35%) */}
        <div className="w-[35%] h-full flex flex-col overflow-y-auto pr-2 custom-scrollbar">
          <SuggestionQueue 
            suggestions={appState.suggestions} 
            onAccept={handleAcceptSuggestion} 
            onDismiss={handleDismissSuggestion} 
            hasRedZone={isFlashingQueue}
          />
          <UnitTracker units={appState.units} />
          <IncidentFeed incidents={appState.incidents} />
        </div>

        {/* Zone Drill-Down Panel */}
        <ZoneDrillDown 
          zoneId={selectedZoneId} 
          zoneData={selectedZoneData} 
          onClose={() => setSelectedZoneId(null)} 
        />
        
        {/* Comparison Panel */}
        <ComparisonPanel 
          isOpen={isComparisonOpen} 
          onClose={() => setIsComparisonOpen(false)} 
        />
      </main>

      <style>{`
        .spinner {
          border: 2px solid rgba(255,255,255,0.3);
          border-left-color: #fff;
          border-radius: 50%;
          width: 16px;
          height: 16px;
          animation: spin 1s linear infinite;
        }
        @keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }
        
        .custom-scrollbar::-webkit-scrollbar { width: 6px; }
        .custom-scrollbar::-webkit-scrollbar-track { background: transparent; }
        .custom-scrollbar::-webkit-scrollbar-thumb { background-color: #2a2d3a; border-radius: 10px; }
      `}</style>
    </div>
  );
}
