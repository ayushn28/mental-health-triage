import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, ReferenceLine } from 'recharts';
import { trajectory } from '../theme';

const STATE_SCORE = { Stable:1, Recovering:2, Declining:3, Crisis:4, Unknown:0 };

const Dot = ({ cx, cy, payload }) => {
  const cfg = trajectory[payload.state] || trajectory.Unknown;
  return <circle cx={cx} cy={cy} r={5} fill={cfg.color} stroke="#050912" strokeWidth={2} />;
};

const TooltipBox = ({ active, payload }) => {
  if (!active || !payload?.length) return null;
  const d   = payload[0].payload;
  const cfg = trajectory[d.state] || trajectory.Unknown;
  return (
    <div style={{ background:'#070e1a', border:'1px solid #0f1f35', borderRadius:9, padding:'10px 14px' }}>
      <div style={{ color:'#334155', fontSize:11, marginBottom:4 }}>Session {d.session}</div>
      <div style={{ color:cfg.color, fontWeight:700, fontSize:14, marginBottom:2 }}>{d.state}</div>
      <div style={{ color:'#334155', fontSize:11 }}>Severity: {d.severity}</div>
    </div>
  );
};

const LEGEND = [['Stable','#4ade80'],['Recovering','#60a5fa'],['Declining','#fb923c'],['Crisis','#f87171']];

export default function MoodTimeline({ sessions }) {
  if (!sessions?.length) return <div style={{ color:'#1e3a5f', textAlign:'center', padding:32, fontSize:14 }}>No sessions yet.</div>;

  const data = sessions.map(s => ({
    session:  s.sessionNumber,
    score:    STATE_SCORE[s.trajectoryState] || 0,
    state:    s.trajectoryState || 'Unknown',
    severity: s.severityResult?.severityLevel || 'Unknown',
  }));

  return (
    <div>
      <div style={{ display:'flex', gap:14, marginBottom:14 }}>
        {LEGEND.map(([label, color]) => (
          <span key={label} style={{ display:'flex', alignItems:'center', gap:5, fontSize:11, color:'#334155', fontWeight:500 }}>
            <span style={{ width:8, height:8, borderRadius:'50%', background:color, display:'inline-block' }} />
            {label}
          </span>
        ))}
      </div>
      <ResponsiveContainer width="100%" height={200}>
        <LineChart data={data} margin={{ top:8, right:16, left:-28, bottom:0 }}>
          <CartesianGrid stroke="#0f1f35" strokeDasharray="3 3" />
          <XAxis dataKey="session" tick={{ fill:'#334155', fontSize:11 }} tickFormatter={v=>`S${v}`} />
          <YAxis domain={[0,5]} ticks={[1,2,3,4]}
            tickFormatter={v=>(['','Stable','Recov.','Declining','Crisis'][v]||'')}
            tick={{ fill:'#334155', fontSize:10 }} width={68} />
          <Tooltip content={<TooltipBox />} />
          <ReferenceLine y={3.5} stroke="#ef4444" strokeDasharray="4 4" opacity={0.3} />
          <Line type="monotone" dataKey="score" stroke="#3b82f6" strokeWidth={2} dot={<Dot />} activeDot={{ r:7 }} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}