import { useState, useEffect } from 'react';
import { getAlerts, markAlertRead, resolveAlert } from '../api';
import Sidebar from '../components/Sidebar';
import SeverityBadge from '../components/SeverityBadge';

const TYPE_CFG = {
  severity_escalation: { icon:'🚨', color:'#f87171', bg:'#1a0505', border:'#2d0d0d', stripe:'#ef4444', label:'Severity Escalation' },
  trajectory_decline:  { icon:'📉', color:'#fb923c', bg:'#1a0c05', border:'#2d1800', stripe:'#f97316', label:'Trajectory Decline'  },
  missed_sessions:     { icon:'📅', color:'#fcd34d', bg:'#1a1500', border:'#2d2500', stripe:'#f59e0b', label:'Missed Sessions'     },
  crisis_keywords:     { icon:'⚠️', color:'#f87171', bg:'#1a0505', border:'#2d0d0d', stripe:'#ef4444', label:'Crisis Keywords'    },
};

export default function AlertsPage() {
  const [alerts,    setAlerts]    = useState([]);
  const [loading,   setLoading]   = useState(true);
  const [filter,    setFilter]    = useState('all');
  const [resolving, setResolving] = useState(null);
  const [note,      setNote]      = useState('');

  const load = () => getAlerts().then(r => setAlerts(r.data.data)).finally(() => setLoading(false));
  useEffect(() => { load(); }, []);

  const handleRead    = async (id) => { await markAlertRead(id); load(); };
  const handleResolve = async (id) => { await resolveAlert(id, note); setResolving(null); setNote(''); load(); };

  const filtered = alerts.filter(a =>
    filter === 'all'        ? true :
    filter === 'unresolved' ? !a.isResolved :
    filter === 'resolved'   ? a.isResolved : true
  );

  const unresolved = alerts.filter(a => !a.isResolved).length;

  return (
    <div style={{ display:'flex', minHeight:'100vh', background:'#050912', fontFamily:'Inter,sans-serif' }}>
      <Sidebar alertCount={unresolved} />
      <main style={{ flex:1, display:'flex', flexDirection:'column', overflow:'hidden' }}>

        {/* Topbar */}
        <div style={s.topbar}>
          <div>
            <div style={s.title}>Alerts & Escalations</div>
            <div style={s.sub}>{unresolved} unresolved · {alerts.length} total</div>
          </div>
        </div>

        {/* Filter tabs */}
        <div style={s.filterBar}>
          {[['all','All'],['unresolved','Unresolved'],['resolved','Resolved']].map(([val,label])=>(
            <button key={val} style={{ ...s.filterBtn, ...(filter===val?s.filterActive:{}) }}
              onClick={()=>setFilter(val)}>{label}</button>
          ))}
        </div>

        <div style={{ flex:1, overflowY:'auto', padding:'20px 24px' }}>
          {loading ? (
            <div style={s.empty}>Loading alerts...</div>
          ) : filtered.length === 0 ? (
            <div style={s.empty}>
              <div style={{ fontSize:32, marginBottom:12 }}>✅</div>
              <div style={{ color:'#f1f5f9', fontWeight:700, marginBottom:6 }}>No alerts</div>
              <div style={{ color:'#334155', fontSize:13 }}>All clear — no escalations matching this filter.</div>
            </div>
          ) : (
            <div style={{ maxWidth:760, margin:'0 auto' }}>
              {filtered.map(a => {
                const cfg = TYPE_CFG[a.alertType] || TYPE_CFG.severity_escalation;
                return (
                  <div key={a._id} style={{ background:cfg.bg, border:`1px solid ${cfg.border}`, borderRadius:12, padding:20, marginBottom:12, position:'relative', overflow:'hidden' }}>
                    <div style={{ position:'absolute', top:0, left:0, right:0, height:2, background:`linear-gradient(90deg,${cfg.stripe},transparent)` }} />
                    <div style={{ display:'flex', gap:14 }}>
                      <div style={{ width:4, borderRadius:2, flexShrink:0, background:cfg.stripe, boxShadow:`0 0 8px ${cfg.stripe}66`, alignSelf:'stretch', minHeight:60 }} />
                      <div style={{ flex:1 }}>
                        <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', marginBottom:8 }}>
                          <div>
                            <div style={{ fontSize:10, fontWeight:800, letterSpacing:'.1em', textTransform:'uppercase', color:cfg.color, marginBottom:4 }}>
                              {cfg.icon} {cfg.label}
                            </div>
                            <div style={{ color:'#f1f5f9', fontWeight:700, fontSize:15, marginBottom:2 }}>
                              {a.patient?.caseCode || 'Unknown patient'}
                              {!a.isRead && <span style={{ marginLeft:8, background:'#1d4ed8', color:'#fff', borderRadius:20, padding:'1px 7px', fontSize:10, fontWeight:700 }}>New</span>}
                            </div>
                          </div>
                          <div style={{ display:'flex', flexDirection:'column', alignItems:'flex-end', gap:6 }}>
                            {a.severity && <SeverityBadge level={a.severity} />}
                            <div style={{ color:'#1e3a5f', fontSize:11 }}>{new Date(a.createdAt).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'})}</div>
                          </div>
                        </div>
                        <div style={{ color:'#64748b', fontSize:13, lineHeight:1.6, marginBottom:12 }}>{a.message}</div>
                        {a.isResolved ? (
                          <div style={{ background:'#031408', border:'1px solid #0a3318', borderRadius:8, padding:'8px 12px', fontSize:12 }}>
                            <span style={{ color:'#4ade80', fontWeight:600 }}>✓ Resolved</span>
                            {a.resolutionNote && <span style={{ color:'#334155', marginLeft:8 }}>{a.resolutionNote}</span>}
                          </div>
                        ) : (
                          <div>
                            <div style={{ display:'flex', gap:8, marginBottom: resolving===a._id?12:0 }}>
                              {!a.isRead && (
                                <button style={s.btnRead} onClick={()=>handleRead(a._id)}>Mark read</button>
                              )}
                              <button style={{ ...s.btnResolve, background:cfg.bg, color:cfg.color, borderColor:cfg.border }}
                                onClick={()=>setResolving(resolving===a._id?null:a._id)}>
                                {resolving===a._id?'Cancel':'✓ Resolve'}
                              </button>
                            </div>
                            {resolving===a._id && (
                              <div>
                                <textarea style={s.textarea} rows={2} placeholder="Resolution note (optional)..."
                                  value={note} onChange={e=>setNote(e.target.value)} />
                                <button style={s.btnConfirm} onClick={()=>handleResolve(a._id)}>Confirm Resolution</button>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

const s = {
  topbar:      { padding:'14px 24px', borderBottom:'1px solid #0f1f35', background:'#050912', flexShrink:0 },
  title:       { fontSize:17, fontWeight:800, color:'#f1f5f9', letterSpacing:'-.4px' },
  sub:         { color:'#1e3a5f', fontSize:11, marginTop:2, fontWeight:500 },
  filterBar:   { display:'flex', gap:4, padding:'12px 24px', borderBottom:'1px solid #0f1f35', background:'#070e1a' },
  filterBtn:   { background:'none', border:'1px solid #0f1f35', color:'#334155', borderRadius:7, padding:'6px 14px', cursor:'pointer', fontSize:12, fontWeight:600, fontFamily:'Inter,sans-serif' },
  filterActive:{ background:'#0a1f3d', color:'#60a5fa', borderColor:'#1e3a5f' },
  empty:       { textAlign:'center', padding:'60px 20px', color:'#334155', fontSize:13 },
  btnRead:     { background:'#0a1628', color:'#334155', border:'1px solid #0f1f35', borderRadius:7, padding:'5px 12px', cursor:'pointer', fontSize:11, fontWeight:700, fontFamily:'Inter,sans-serif' },
  btnResolve:  { borderRadius:7, padding:'5px 12px', cursor:'pointer', fontSize:11, fontWeight:700, fontFamily:'Inter,sans-serif', border:'1px solid' },
  btnConfirm:  { background:'linear-gradient(135deg,#166534,#14532d)', color:'#4ade80', border:'1px solid #166534', borderRadius:7, padding:'6px 14px', cursor:'pointer', fontSize:12, fontWeight:700, fontFamily:'Inter,sans-serif' },
  textarea:    { width:'100%', padding:'8px 10px', borderRadius:7, border:'1px solid #0f1f35', background:'#050912', color:'#f1f5f9', fontSize:12, resize:'none', boxSizing:'border-box', outline:'none', marginBottom:8, fontFamily:'Inter,sans-serif', lineHeight:1.5 },
};