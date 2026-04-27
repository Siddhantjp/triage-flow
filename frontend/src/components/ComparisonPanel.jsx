import React from 'react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from 'recharts';

export default function ComparisonPanel({ isOpen, onClose }) {
  if (!isOpen) return null;

  const data = [
    { name: 'Without TriageFlow', time: 11, color: '#E24B4A' },
    { name: 'With TriageFlow', time: 4, color: '#1D9E75' },
  ];

  return (
    <div className="fixed bottom-0 left-0 w-full bg-[#1a1d27] border-t border-[#2a2d3a] shadow-[0_-10px_40px_rgba(0,0,0,0.5)] z-[2000] p-8 animate-[slideUp_0.4s_ease-out]">
      <div className="max-w-4xl mx-auto">
        <div className="flex justify-between items-center mb-6">
          <h2 className="text-2xl font-bold text-[#e8e6e0]">Impact Analysis: Response Times</h2>
          <button 
            onClick={onClose}
            className="text-[#888780] hover:text-[#e8e6e0] text-3xl font-bold leading-none"
          >
            &times;
          </button>
        </div>

        <div className="h-[250px] bg-[#0f1117] rounded-lg p-6 mb-6 border border-[#2a2d3a]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} layout="vertical" margin={{ top: 0, right: 30, left: 40, bottom: 0 }}>
              <XAxis type="number" stroke="#888780" unit=" min" />
              <YAxis dataKey="name" type="category" stroke="#e8e6e0" width={150} tick={{ fill: '#e8e6e0' }} />
              <Tooltip 
                cursor={{ fill: '#2a2d3a', opacity: 0.4 }}
                contentStyle={{ backgroundColor: '#1a1d27', borderColor: '#2a2d3a', color: '#e8e6e0' }}
                formatter={(value) => [`${value} minutes`, 'Avg Response Time']}
              />
              <Bar dataKey="time" radius={[0, 4, 4, 0]} barSize={40}>
                {data.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={entry.color} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="text-center">
          <p className="text-xl text-[#e8e6e0] font-medium tracking-wide">
            In a flood, that <span className="text-[#E24B4A] font-bold">7-minute gap</span> is the difference.
          </p>
        </div>
      </div>
      <style>{`
        @keyframes slideUp {
          from { transform: translateY(100%); }
          to { transform: translateY(0); }
        }
      `}</style>
    </div>
  );
}
