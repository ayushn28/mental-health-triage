// Shared design tokens used across all pages
export const colors = {
  bg:        '#050912',
  bgCard:    '#070e1a',
  bgSurface: '#060b14',
  border:    '#0f1f35',
  borderHover:'#1e3a5f',
  text:      '#f1f5f9',
  textMuted: '#334155',
  textSub:   '#1e3a5f',
  blue:      '#3b82f6',
  blueGlow:  '#2563eb',
};

export const severity = {
  Crisis:   { bg:'#1a0505', color:'#fca5a5', border:'#3d1010', dot:'#ef4444', glow:'#ef444466' },
  High:     { bg:'#1a0c05', color:'#fdba74', border:'#3d200a', dot:'#f97316', glow:'#f9731666' },
  Moderate: { bg:'#1a1500', color:'#fcd34d', border:'#3d2e00', dot:'#f59e0b', glow:'' },
  Low:      { bg:'#031408', color:'#86efac', border:'#0a3318', dot:'#22c55e', glow:'#22c55e66' },
  Unknown:  { bg:'#0a1628', color:'#475569', border:'#0f1f35', dot:'#334155', glow:'' },
};

export const trajectory = {
  Stable:     { bg:'#031408', color:'#4ade80', label:'— Stable'     },
  Recovering: { bg:'#05101a', color:'#60a5fa', label:'↓ Recovering' },
  Declining:  { bg:'#1a0c05', color:'#fb923c', label:'↑ Declining'  },
  Crisis:     { bg:'#1a0505', color:'#f87171', label:'↑ Crisis'     },
  Unknown:    { bg:'#0a1628', color:'#475569', label:'— Unknown'    },
};