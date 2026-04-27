import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';

const statusColors = {
  green: '#1D9E75',
  amber: '#BA7517',
  red: '#E24B4A',
};

export default function ZoneDrillDown({ zoneId, zoneData, onClose }) {
  const [history, setHistory] = useState([]);

  useEffect(() => {
    if (zoneId) {
      axios.get(`http://localhost:8000/history/${zoneId}`)
        .then(res => {
          // Format data for Recharts
          const formatted = res.data.map(entry => ({
            time: new Date(entry.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            pressure: entry.pressure_score,
          }));
          setHistory(formatted);
        })
        .catch(err => console.error('Error fetching history:', err));
    }
  }, [zoneId, zoneData]); // Re-fetch or update when zoneData changes if needed, but primarily driven by zoneId

  if (!zoneId || !zoneData) return null;

  const signals = zoneData.signals || {};
  const statusColor = statusColors[zoneData.status] || statusColors.green;

  return (
    <div className="fixed top-0 right-0 h-full w-[400px] bg-[#1a1d27] border-l border-[#2a2d3a] shadow-2xl z-[1000] p-6 overflow-y-auto animate-[slideIn_0.3s_ease-out]">
      <div className="flex justify-between items-center mb-6">
        <div>
          <h2 className="text-xl font-bold text-[#e8e6e0]">{zoneData.name || `Zone ${zoneId}`}</h2>
          <span 
            className="inline-block mt-1 px-2 py-1 rounded text-xs text-white uppercase font-semibold"
            style={{ backgroundColor: statusColor }}
          >
            {zoneData.status}
          </span>
        </div>
        <button 
          onClick={onClose}
          className="text-[#888780] hover:text-[#e8e6e0] text-2xl font-bold leading-none"
        >
          &times;
        </button>
      </div>

      <div className="mb-6">
        <h3 className="text-sm font-semibold text-[#888780] mb-3 uppercase tracking-wider">Pressure Trend (30 min)</h3>
        <div className="h-[200px] bg-[#0f1117] rounded p-2">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={history}>
              <XAxis dataKey="time" stroke="#888780" fontSize={10} tickMargin={5} />
              <YAxis domain={[0, 100]} stroke="#888780" fontSize={10} />
              <Tooltip 
                contentStyle={{ backgroundColor: '#1a1d27', borderColor: '#2a2d3a', color: '#e8e6e0' }}
                itemStyle={{ color: statusColor }}
              />
              <Line type="monotone" dataKey="pressure" stroke={statusColor} strokeWidth={2} dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div>
        <h3 className="text-sm font-semibold text-[#888780] mb-3 uppercase tracking-wider">Live Signals</h3>
        <div className="space-y-4">
          <SignalBar label="ER Wait Delta (hrs)" value={signals.er_wait_delta} max={5} />
          <SignalBar label="Ambulance Count" value={signals.ambulance_count} max={10} />
          <SignalBar label="Volunteer Availability" value={signals.volunteer_availability * 100} max={100} unit="%" />
          <SignalBar label="Adjacent Incidents" value={signals.incident_density_adjacent} max={5} />
          <SignalBar label="Crowd Density" value={signals.crowd_density * 100} max={100} unit="%" />
          <SignalBar label="Time of Day" value={signals.time_of_day} max={24} />
        </div>
      </div>

      <style>{`
        @keyframes slideIn {
          from { transform: translateX(100%); }
          to { transform: translateX(0); }
        }
      `}</style>
    </div>
  );
}

function SignalBar({ label, value, max, unit = '' }) {
  // Normalize percentage for width
  let percentage = (Number(value) / max) * 100;
  if (percentage < 0) percentage = 0;
  if (percentage > 100) percentage = 100;
  
  // Choose color based on percentage (rough heuristic)
  let color = '#1D9E75';
  if (percentage > 50) color = '#BA7517';
  if (percentage > 80) color = '#E24B4A';

  return (
    <div>
      <div className="flex justify-between text-xs text-[#e8e6e0] mb-1">
        <span>{label}</span>
        <span>{typeof value === 'number' ? value.toFixed(1) : value}{unit}</span>
      </div>
      <div className="h-2 w-full bg-[#2a2d3a] rounded-full overflow-hidden">
        <div 
          className="h-full rounded-full transition-all duration-500" 
          style={{ width: `${percentage}%`, backgroundColor: color }}
        ></div>
      </div>
    </div>
  );
}
