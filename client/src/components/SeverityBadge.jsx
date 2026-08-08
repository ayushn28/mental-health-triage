import { severity } from '../theme';

export default function SeverityBadge({ level = 'Unknown', large = false }) {
  const cfg  = severity[level] || severity.Unknown;
  const size = large
    ? { padding: '5px 14px', fontSize: 13 }
    : { padding: '3px 9px',  fontSize: 10 };

  return (
    <span style={{ ...s.badge, ...size, background: cfg.bg, color: cfg.color, border: `1px solid ${cfg.border}` }}>
      <span style={{ ...s.dot, background: cfg.dot, boxShadow: cfg.glow ? `0 0 5px ${cfg.dot}` : 'none' }} />
      {level}
    </span>
  );
}

const s = {
  badge: { display:'inline-flex', alignItems:'center', gap:5, borderRadius:20, fontWeight:700, letterSpacing:'.02em', whiteSpace:'nowrap' },
  dot:   { width:5, height:5, borderRadius:'50%', flexShrink:0 },
};