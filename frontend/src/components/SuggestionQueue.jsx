import React, { useState, useEffect } from 'react';

const formatTimeAgo = (seconds) => {
  if (seconds < 60) return `${seconds}s ago`;
  const minutes = Math.floor(seconds / 60);
  return `${minutes}m ago`;
};

function SuggestionCard({ s, onAccept, onDismiss }) {
  const [elapsed, setElapsed] = useState(0);
  const [isAccepting, setIsAccepting] = useState(false);

  useEffect(() => {
    const start = new Date(s.created_at).getTime();
    const tick = () => {
      setElapsed(Math.floor((Date.now() - start) / 1000));
    };
    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [s.created_at]);

  const handleAccept = () => {
    setIsAccepting(true);
    setTimeout(() => {
      onAccept(s.id);
    }, 800); // Wait for flash (500ms) and collapse (300ms)
  };

  const isUrgent = elapsed >= 60;
  
  let animationClass = 'animate-[slideIn_0.2s_ease-out]';
  if (isAccepting) {
    animationClass = 'animate-[acceptCollapse_0.8s_ease-out_forwards]';
  } else if (isUrgent) {
    // We only want it to shake occasionally or just when it hits 60s, but a constant shake might be annoying.
    // CSS will handle it if we apply the shake class.
    animationClass = 'shake-animation';
  }

  return (
    <div className={`bg-[#1a1d27] border ${isUrgent && !isAccepting ? 'border-[#E24B4A]' : 'border-[#2a2d3a]'} rounded-lg p-4 mb-3 transition-colors ${animationClass} overflow-hidden`}>
      <div className="flex justify-between items-start mb-2">
        <h3 className="text-[#e8e6e0] font-medium">Move {s.unit_ids.length} units: → Zone {s.zone_id}</h3>
        <span className={`text-xs ${isUrgent ? 'text-[#E24B4A] font-bold' : 'text-[#888780]'}`}>
          {formatTimeAgo(elapsed)}
        </span>
      </div>
      
      <div className="flex flex-wrap gap-2 mb-4">
        {s.explanation && s.explanation.map((reason, i) => (
          <span key={i} className="px-2 py-1 bg-[#2a2d3a] text-xs rounded text-[#e8e6e0]">
            {reason}
          </span>
        ))}
      </div>
      
      <div className="flex gap-2">
        <button 
          onClick={handleAccept}
          disabled={isAccepting}
          className="flex-1 bg-[#1D9E75] hover:bg-[#157a5a] disabled:bg-[#157a5a] disabled:opacity-50 text-white py-1.5 rounded text-sm transition-colors"
        >
          {isAccepting ? 'Accepted' : 'Accept'}
        </button>
        <button 
          onClick={() => onDismiss(s.id)}
          disabled={isAccepting}
          className="flex-1 bg-[#2a2d3a] hover:bg-[#3a3d4a] disabled:opacity-50 text-white py-1.5 rounded text-sm transition-colors"
        >
          Dismiss
        </button>
      </div>
    </div>
  );
}

export default function SuggestionQueue({ suggestions, onAccept, onDismiss, hasRedZone }) {
  if (!suggestions || suggestions.length === 0) {
    return (
      <div className="bg-[#1a1d27] border border-[#2a2d3a] rounded-lg p-4 mb-4 text-[#888780] text-center text-sm">
        System nominal — no action needed
      </div>
    );
  }

  return (
    <div className={`mb-4 transition-colors duration-1000 p-2 -mx-2 rounded ${hasRedZone ? 'border border-[#E24B4A] bg-[#E24B4A]/10' : 'border border-transparent'}`}>
      <h2 className="text-lg font-semibold text-[#e8e6e0] mb-3 px-2">Suggestion Queue</h2>
      <div className="space-y-1">
        {suggestions.map((s) => (
          <SuggestionCard key={s.id} s={s} onAccept={onAccept} onDismiss={onDismiss} />
        ))}
      </div>
      <style>{`
        @keyframes slideIn {
          from { opacity: 0; transform: translateX(20px); }
          to { opacity: 1; transform: translateX(0); }
        }
        
        @keyframes acceptCollapse {
          0% { background-color: #1a1d27; max-height: 200px; opacity: 1; }
          20% { background-color: rgba(29, 158, 117, 0.4); max-height: 200px; opacity: 1; }
          60% { background-color: rgba(29, 158, 117, 0.4); max-height: 200px; opacity: 1; margin-bottom: 0.75rem; padding: 1rem; }
          100% { background-color: rgba(29, 158, 117, 0); max-height: 0px; opacity: 0; margin-bottom: 0; padding: 0; border-width: 0; }
        }
        
        .shake-animation {
          animation: shake 0.3s cubic-bezier(.36,.07,.19,.97) both;
          animation-iteration-count: 3;
        }

        @keyframes shake {
          0%, 100% { transform: translateX(0); }
          25% { transform: translateX(-3px); }
          75% { transform: translateX(3px); }
        }
      `}</style>
    </div>
  );
}
