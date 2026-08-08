import { useState } from 'react';
import { markAlertRead, resolveAlert } from '../api';

const TYPE_CFG = {
  severity_escalation: { icon:'🚨', color:'#f87171', bg:'#1a0505', border:'#2d0d0d', stripe:'#ef4444', label:'Severity Escalation' },
  trajectory_decline:  { icon:'📉', color:'#fb923c', bg:'#1a0c05', border:'#2d1800', stripe:'#f97316', label:'Trajectory Decline'  },
  missed_sessions:     { icon:'📅', color:'#fcd34d', bg:'#1a1500', border:'#2d2500', stripe:'#f59e0b', label:'Missed Sessions'     },
  crisis_keywords:     { icon:'⚠️', color:'#f87171', bg:'#1a0505', border:'#2d0d0d', stripe:'#ef4444', label:'Crisis Keywords'    },
};

export default function AlertFeed({ alerts, onReload }) {
  const [resolving, setResolving] = useState(null);
  const [note,      setNote]      = useState('');

  if (!alerts?.length) return (
    <div style={{ color:'#0f1f35', textAlign:'center', padding:24, fontSize:13, fontWeight:600 }}>
      ✓ &nbsp;No active alerts
    </div>
  );

  return (
    <div>
      {alerts.map(a => {
        const cfg = TYPE_CFG[a.alertType] || TYPE_CFG.severity_escalation;
        return (
          <div key={a._id} style={{ background:cfg.bg, border:`1px solid ${cfg.border}`, borderRadius:10, padding:12, marginBottom:8, position:'relative', overflow:'hidden' }}>
            <div style={{ position:'absolute', top:0, left:0, right:0, height:1, background:`linear-gradient(90deg,${cfg.stripe},transparent)` }} />
            <div style={{ display:'flex', gap:10 }}>
              <div style={{ width:3, borderRadius:2, flexShrink:0, alignSelf:'stretch', minHeight:50, background:cfg.stripe, boxShadow:`0 0 8px ${cfg.stripe}66` }} />
              <div style={{ flex:1 }}>
                <div style={{ fontSize:9, fontWeight:800, letterSpacing:'.1em', textTransform:'uppercase', color:cfg.color, marginBottom:4 }}>
                  {cfg.icon} {cfg.label}
                </div>
                <div style={{ color:'#e2e8f0', fontWeight:700, fontSize:12, marginBottom:3 }}>
                  {a.patient?.caseCode || 'Unknown patient'}
                  {!a.isRead && <span style={{ marginLeft:6, width:6, height:6, background:'#3b82f6', borderRadius:'50%', display:'inline-block', boxShadow:'0 0 5px #3b82f6', verticalAlign:'middle' }} />}
                </div>
                <div style={{ color:'#334155', fontSize:11, lineHeight:1.5, marginBottom:9, fontWeight:500 }}>{a.message}</div>
                <div style={{ display:'flex', gap:6 }}>
                  {!a.isRead && (
                    <button style={s.btnRead} onClick={async()=>{ await markAlertRead(a._id); onReload(); }}>Mark read</button>
                  )}
                  <button style={{ ...s.btnResolve, background:cfg.bg, color:cfg.color, borderColor:cfg.border }}
                    onClick={()=>setResolving(a._id)}>✓ Resolve</button>
                </div>
                {resolving===a._id && (
                  <div style={{ marginTop:10 }}>
                    <textarea style={s.textarea} rows={2} placeholder="Resolution note (optional)..."
                      value={note} onChange={e=>setNote(e.target.value)} />
                    <div style={{ display:'flex', gap:6 }}>
                      <button style={{ ...s.btnResolve, background:'#031408', color:'#4ade80', borderColor:'#0a3318' }}
                        onClick={async()=>{ await resolveAlert(a._id,note); setResolving(null); setNote(''); onReload(); }}>
                        Confirm
                      </button>
                      <button style={s.btnRead} onClick={()=>setResolving(null)}>Cancel</button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

const s = {
  btnRead:    { background:'#0a1628', color:'#334155', border:'1px solid #0f1f35', borderRadius:6, padding:'3px 9px', cursor:'pointer', fontSize:10, fontWeight:700 },
  btnResolve: { background:'#031408', color:'#4ade80', border:'1px solid #0a3318', borderRadius:6, padding:'3px 9px', cursor:'pointer', fontSize:10, fontWeight:700 },
  textarea:   { width:'100%', padding:'8px 10px', borderRadius:6, border:'1px solid #0f1f35', background:'#050912', color:'#f1f5f9', fontSize:11, resize:'none', boxSizing:'border-box', outline:'none', marginBottom:8, fontFamily:'Inter,sans-serif' },
};