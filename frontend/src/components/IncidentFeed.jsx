import React from 'react';

const formatTimeAgo = (isoString) => {
  if (!isoString) return '';
  const seconds = Math.floor((new Date() - new Date(isoString)) / 1000);
  if (seconds < 60) return `${seconds}s ago`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  return 'A while ago';
};

const severityColors = {
  low: '#1D9E75',    // green
  medium: '#BA7517', // amber
  high: '#E24B4A',   // red
};

export default function IncidentFeed({ incidents }) {
  // Sort most recent first
  const sortedIncidents = [...(incidents || [])].sort((a, b) => 
    new Date(b.timestamp) - new Date(a.timestamp)
  );

  return (
    <div className="mb-4">
      <h2 className="text-lg font-semibold text-[#e8e6e0] mb-3">Incident Feed</h2>
      <div className="bg-[#1a1d27] border border-[#2a2d3a] rounded-lg p-2 h-[200px] overflow-y-auto">
        <div className="space-y-2">
          {sortedIncidents.map((inc) => (
            <div key={inc.id} className="flex justify-between items-center p-2 hover:bg-[#2a2d3a]/50 rounded">
              <div className="flex flex-col">
                <span className="text-[#e8e6e0] text-sm">Zone {inc.zone_id} • {inc.type}</span>
                <span className="text-[#888780] text-xs">{formatTimeAgo(inc.timestamp)}</span>
              </div>
              <span 
                className="px-2 py-1 rounded text-xs text-white"
                style={{ backgroundColor: severityColors[inc.severity] || severityColors.low }}
              >
                {inc.severity}
              </span>
            </div>
          ))}
          {sortedIncidents.length === 0 && (
            <div className="text-center text-[#888780] text-sm py-4">No incidents</div>
          )}
        </div>
      </div>
    </div>
  );
}
