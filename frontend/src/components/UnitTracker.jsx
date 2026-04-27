import React from 'react';

const statusColors = {
  available: '#1D9E75', // green
  en_route: '#BA7517',  // amber
  deployed: '#E24B4A',  // red
};

export default function UnitTracker({ units }) {
  // Sort: deployed first, then en_route, then available
  const sortedUnits = [...(units || [])].sort((a, b) => {
    const order = { deployed: 0, en_route: 1, available: 2 };
    return order[a.status] - order[b.status];
  });

  return (
    <div className="mb-4">
      <h2 className="text-lg font-semibold text-[#e8e6e0] mb-3">Unit Tracker</h2>
      <div className="bg-[#1a1d27] border border-[#2a2d3a] rounded-lg overflow-hidden">
        <div className="max-h-[300px] overflow-y-auto">
          <table className="w-full text-left text-sm text-[#e8e6e0]">
            <thead className="bg-[#2a2d3a] sticky top-0 text-[#888780]">
              <tr>
                <th className="py-2 px-4 font-medium">Unit ID</th>
                <th className="py-2 px-4 font-medium">Current Zone</th>
                <th className="py-2 px-4 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#2a2d3a]">
              {sortedUnits.map((u) => (
                <tr key={u.id} className="hover:bg-[#2a2d3a]/50">
                  <td className="py-2 px-4">Unit {u.id}</td>
                  <td className="py-2 px-4">Zone {u.zone_id}</td>
                  <td className="py-2 px-4 flex items-center gap-2">
                    <span 
                      className="w-2 h-2 rounded-full inline-block" 
                      style={{ backgroundColor: statusColors[u.status] }}
                    ></span>
                    {u.status.replace('_', ' ')}
                  </td>
                </tr>
              ))}
              {sortedUnits.length === 0 && (
                <tr>
                  <td colSpan="3" className="py-4 text-center text-[#888780]">No units available</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
