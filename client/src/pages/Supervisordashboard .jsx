import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { getSupervisorOverview, getAlerts, reassignPatient, overrideSeverity, togglePatientActive, exportCaseSummary } from '../api';
import Sidebar from '../components/Sidebar';
import SeverityBadge from '../components/SeverityBadge';
import AlertFeed from '../components/AlertFeed';
import { trajectory } from '../theme';

const SEVERITY_ORDER = { Crisis:0, High:1, Moderate:2, Low:3, Unknown:4 };

export default function SupervisorDashboard() {
  const navigate                    = useNavigate();
  const [data,       setData]       = useState(null);
  const [alerts,     setAlerts]     = useState([]);
  const [loading,    setLoading]    = useState(true);
  const [expanded,   setExpanded]   = useState({});
  const [reassigning,setReassigning]= useState(null);
  const [overriding, setOverriding] = useState(null);
  const [ovSev,      setOvSev]      = useState('');
  const [ovReason,   setOvReason]   = useState('');
  const [newCounsId, setNewCounsId] = useState('');

  const load = () => Promise.all([getSupervisorOverview(), getAlerts()])
    .then(([d, a]) => { setData(d.data.data); setAlerts(a.data.data); })
    .finally(() => setLoading(false));

  useEffect(() => { load(); }, []);

  const handleReassign = async (patientId) => {
    if (!newCounsId) return;
    await reassignPatient(patientId, newCounsId);
    setReassigning(null); setNewCounsId(''); load();
  };

  const handleOverride = async (patientId) => {
    if (!ovSev) return;
    await overrideSeverity(patientId, ovSev, ovReason);
    setOverriding(null); setOvSev(''); setOvReason(''); load();
  };

  const handleExport = async (patientId, caseCode) => {
    const res = await exportCaseSummary(patientId);
    const blob = new Blob([JSON.stringify(res.data.data, null, 2)], { type:'application/json' });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement('a');
    a.href = url; a.download = `${caseCode}-case-summary.json`; a.click();
  };

  const handleToggle = async (patientId) => {
    await togglePatientActive(patientId); load();
  };

  const unresolved = alerts.filter(a => !a.isResolved);

  if (loading) return <div style={{ color:'#334155', padding:40, background:'#050912', minHeight:'100vh', fontFamily:'Inter,sans-serif' }}>Loading supervisor overview...</div>;

  const { stats, counselors } = data || { stats:{}, counselors:[] };

  // All patients sorted by severity
  const allPatients = counselors.flatMap(c => (c.patients||[]).map(p => ({ ...p, counselorName: c.counselor.name })));
  const crisisHighPatients = allPatients.filter(p => ['Crisis','High'].includes(p.currentSeverity))
    .sort((a,b) => SEVERITY_ORDER[a.currentSeverity] - SEVERITY_ORDER[b.currentSeverity]);

  return (
    <div style={{ display:'flex', minHeight:'100vh', background:'#050912', fontFamily:'Inter,sans-serif' }}>
      <Sidebar alertCount={unresolved.length} />
      <main style={{ flex:1, display:'flex', flexDirection:'column', overflow:'hidden' }}>

        {/* Topbar */}
        <div style={s.topbar}>
          <div>
            <div style={s.title}>Supervisor Dashboard</div>
            <div style={s.sub}>{new Date().toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long',year:'numeric'})} · Organisation Overview</div>
          </div>
          <div style={s.supervisorBadge}>🔍 Supervisor View</div>
        </div>

        <div style={{ flex:1, overflowY:'auto', padding:'20px 24px' }}>

          {/* Org Stats */}
          <div style={{ display:'grid', gridTemplateColumns:'repeat(5,1fr)', gap:12, marginBottom:20 }}>
            {[
              { icon:'👥', val:stats.totalCounselors, lbl:'Counselors',     glow:'#3b82f6', pill:'Active staff'         },
              { icon:'🗂', val:stats.totalPatients,   lbl:'Total Patients', glow:'#6366f1', pill:'Across all counselors' },
              { icon:'🚨', val:stats.crisis,          lbl:'Crisis',         glow:'#ef4444', pill:'⚠ Immediate review'   },
              { icon:'📉', val:stats.high,            lbl:'High Risk',      glow:'#f97316', pill:'↑ Monitor closely'    },
              { icon:'🔔', val:unresolved.length,     lbl:'Active Alerts',  glow:'#a855f7', pill:'Unresolved'           },
            ].map((st,i)=>(
              <div key={st.lbl} style={s.stat}>
                <div style={{ position:'absolute', top:-20, right:-20, width:80, height:80, borderRadius:'50%', background:st.glow, opacity:.07, filter:'blur(20px)' }} />
                <div style={{ fontSize:18, marginBottom:8 }}>{st.icon}</div>
                <div style={{ fontSize:24, fontWeight:800, color:st.glow, letterSpacing:'-.5px', marginBottom:2 }}>{st.val}</div>
                <div style={{ color:'#1e3a5f', fontSize:10, fontWeight:600, textTransform:'uppercase', letterSpacing:'.05em' }}>{st.lbl}</div>
                <div style={{ fontSize:9, color:st.glow, background:st.glow+'15', borderRadius:20, padding:'2px 6px', marginTop:6, fontWeight:600 }}>{st.pill}</div>
              </div>
            ))}
          </div>

          {/* Crisis/High priority strip */}
          {crisisHighPatients.length > 0 && (
            <div style={s.prioritySection}>
              <div style={s.priorityTitle}>🚨 Priority Cases — Immediate Attention Required</div>
              <div style={{ display:'flex', gap:10, flexWrap:'wrap' }}>
                {crisisHighPatients.map(p=>(
                  <div key={p._id} style={s.priorityCard} onClick={()=>navigate(`/patient/${p._id}`)}>
                    <SeverityBadge level={p.currentSeverity} />
                    <div style={{ color:'#f1f5f9', fontWeight:700, fontSize:13, marginTop:6 }}>{p.caseCode}</div>
                    <div style={{ color:'#334155', fontSize:11 }}>{p.counselorName}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div style={{ display:'grid', gridTemplateColumns:'1fr 280px', gap:16 }}>

            {/* Counselors + their patients */}
            <div>
              <div style={s.sectionTitle}>Counselors & Their Patients</div>
              {counselors.map(c => {
                const isOpen = expanded[c.counselor._id];
                const sev    = c.severityCounts;
                return (
                  <div key={c.counselor._id} style={s.counselorCard}>
                    {/* Counselor header */}
                    <div style={s.counselorHd} onClick={()=>setExpanded({...expanded,[c.counselor._id]:!isOpen})}>
                      <div style={s.counselorAvatar}>{c.counselor.name?.split(' ').map(w=>w[0]).join('').slice(0,2)}</div>
                      <div style={{ flex:1 }}>
                        <div style={{ color:'#f1f5f9', fontWeight:700, fontSize:14 }}>{c.counselor.name}</div>
                        <div style={{ color:'#334155', fontSize:11 }}>{c.counselor.email}</div>
                      </div>
                      <div style={{ display:'flex', gap:8, alignItems:'center' }}>
                        {sev.Crisis>0  && <span style={s.sevDot('#ef4444')}>{sev.Crisis} Crisis</span>}
                        {sev.High>0    && <span style={s.sevDot('#f97316')}>{sev.High} High</span>}
                        <span style={s.chip}>{c.patientCount} patients</span>
                        <span style={s.chip}>{c.totalSessions} sessions</span>
                        <span style={{ color:'#334155', fontSize:14 }}>{isOpen?'▲':'▼'}</span>
                      </div>
                    </div>

                    {/* Patient rows */}
                    {isOpen && (
                      <div style={{ padding:'0 16px 12px' }}>
                        {c.patients.length===0 ? (
                          <div style={{ color:'#1e3a5f', fontSize:13, padding:'12px 0' }}>No patients assigned.</div>
                        ) : c.patients.map(p => {
                          const traj = trajectory[p.currentTrajectory]||trajectory.Unknown;
                          return (
                            <div key={p._id} style={s.patientRow}>
                              <div style={{ flex:1, cursor:'pointer' }} onClick={()=>navigate(`/patient/${p._id}`)}>
                                <div style={{ display:'flex', alignItems:'center', gap:10 }}>
                                  <div style={{ fontWeight:600, fontSize:13, color:'#e2e8f0' }}>{p.caseCode}</div>
                                  <SeverityBadge level={p.currentSeverity} />
                                  <span style={{ background:traj.bg, color:traj.color, borderRadius:5, padding:'2px 7px', fontSize:10, fontWeight:700 }}>{traj.label}</span>
                                  {!p.isActive && <span style={{ background:'#1a0505', color:'#fca5a5', borderRadius:5, padding:'2px 7px', fontSize:10, fontWeight:700 }}>Inactive</span>}
                                </div>
                                <div style={{ color:'#334155', fontSize:11, marginTop:3 }}>
                                  {p.ageGroup} · {p.diagnosisCategory||'No diagnosis'} · {p.totalSessions} sessions
                                </div>
                              </div>
                              {/* Action buttons */}
                              <div style={{ display:'flex', gap:6, flexShrink:0 }}>
                                <button style={s.actionBtn} title="Reassign counselor"
                                  onClick={()=>setReassigning(p._id)}>↔ Reassign</button>
                                <button style={s.actionBtn} title="Override severity"
                                  onClick={()=>setOverriding(p._id)}>⚡ Override</button>
                                <button style={{ ...s.actionBtn, color:p.isActive?'#fca5a5':'#4ade80' }} title="Toggle active"
                                  onClick={()=>handleToggle(p._id)}>{p.isActive?'Deactivate':'Activate'}</button>
                                <button style={s.actionBtn} title="Export case summary"
                                  onClick={()=>handleExport(p._id, p.caseCode)}>📥 Export</button>
                              </div>

                              {/* Reassign panel */}
                              {reassigning===p._id && (
                                <div style={s.actionPanel}>
                                  <div style={s.actionPanelTitle}>Reassign to:</div>
                                  <select style={s.select} value={newCounsId} onChange={e=>setNewCounsId(e.target.value)}>
                                    <option value="">Select counselor...</option>
                                    {counselors.filter(cc=>cc.counselor._id!==c.counselor._id).map(cc=>(
                                      <option key={cc.counselor._id} value={cc.counselor._id}>{cc.counselor.name}</option>
                                    ))}
                                  </select>
                                  <div style={{ display:'flex', gap:6, marginTop:8 }}>
                                    <button style={s.confirmBtn} onClick={()=>handleReassign(p._id)}>Confirm</button>
                                    <button style={s.cancelBtn}  onClick={()=>setReassigning(null)}>Cancel</button>
                                  </div>
                                </div>
                              )}

                              {/* Override panel */}
                              {overriding===p._id && (
                                <div style={s.actionPanel}>
                                  <div style={s.actionPanelTitle}>Override Severity:</div>
                                  <select style={s.select} value={ovSev} onChange={e=>setOvSev(e.target.value)}>
                                    <option value="">Select severity...</option>
                                    {['Low','Moderate','High','Crisis'].map(sv=><option key={sv}>{sv}</option>)}
                                  </select>
                                  <input style={{ ...s.select, marginTop:6 }} placeholder="Reason for override..."
                                    value={ovReason} onChange={e=>setOvReason(e.target.value)} />
                                  <div style={{ display:'flex', gap:6, marginTop:8 }}>
                                    <button style={s.confirmBtn} onClick={()=>handleOverride(p._id)}>Confirm</button>
                                    <button style={s.cancelBtn}  onClick={()=>setOverriding(null)}>Cancel</button>
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Alert feed */}
            <div>
              <div style={s.sectionTitle}>Active Alerts</div>
              <div style={{ background:'#070e1a', border:'1px solid #0f1f35', borderRadius:12, padding:16 }}>
                <AlertFeed alerts={unresolved} onReload={()=>getAlerts().then(r=>setAlerts(r.data.data))} />
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

const s = {
  topbar:           { padding:'14px 24px', borderBottom:'1px solid #0f1f35', background:'#050912', display:'flex', justifyContent:'space-between', alignItems:'center', flexShrink:0 },
  title:            { fontSize:17, fontWeight:800, color:'#f1f5f9', letterSpacing:'-.4px' },
  sub:              { color:'#1e3a5f', fontSize:11, marginTop:2, fontWeight:500 },
  supervisorBadge:  { background:'linear-gradient(135deg,#1d4ed8,#7c3aed)', color:'#fff', borderRadius:8, padding:'6px 14px', fontSize:12, fontWeight:700, boxShadow:'0 0 16px #1d4ed855' },
  stat:             { background:'#070e1a', border:'1px solid #0f1f35', borderRadius:12, padding:14, position:'relative', overflow:'hidden' },
  prioritySection:  { background:'#1a0505', border:'1px solid #3d1010', borderRadius:12, padding:16, marginBottom:18 },
  priorityTitle:    { color:'#f87171', fontSize:12, fontWeight:700, marginBottom:12, textTransform:'uppercase', letterSpacing:'.07em' },
  priorityCard:     { background:'#0d0404', border:'1px solid #2d0d0d', borderRadius:9, padding:'10px 14px', cursor:'pointer', minWidth:140 },
  sectionTitle:     { fontSize:11, fontWeight:700, color:'#334155', textTransform:'uppercase', letterSpacing:'.07em', marginBottom:12 },
  counselorCard:    { background:'#070e1a', border:'1px solid #0f1f35', borderRadius:12, marginBottom:12, overflow:'hidden' },
  counselorHd:      { display:'flex', alignItems:'center', gap:12, padding:'14px 16px', cursor:'pointer' },
  counselorAvatar:  { width:36, height:36, borderRadius:'50%', background:'linear-gradient(135deg,#1d4ed8,#7c3aed)', display:'flex', alignItems:'center', justifyContent:'center', fontSize:13, fontWeight:800, color:'#fff', flexShrink:0 },
  chip:             { background:'#0a1628', color:'#334155', border:'1px solid #0f1f35', borderRadius:20, padding:'2px 8px', fontSize:10, fontWeight:600 },
  sevDot:           (color) => ({ background:color+'22', color, border:`1px solid ${color}44`, borderRadius:20, padding:'2px 8px', fontSize:10, fontWeight:700 }),
  patientRow:       { background:'#050912', border:'1px solid #0f1f35', borderRadius:9, padding:'10px 12px', marginBottom:8, display:'flex', flexDirection:'column', gap:8 },
  actionBtn:        { background:'#0a1628', color:'#334155', border:'1px solid #0f1f35', borderRadius:6, padding:'4px 8px', cursor:'pointer', fontSize:10, fontWeight:700, fontFamily:'Inter,sans-serif', whiteSpace:'nowrap' },
  actionPanel:      { background:'#070e1a', border:'1px solid #1e3a5f', borderRadius:8, padding:12, marginTop:4 },
  actionPanelTitle: { color:'#60a5fa', fontSize:11, fontWeight:700, marginBottom:8 },
  select:           { width:'100%', padding:'7px 10px', borderRadius:7, border:'1px solid #0f1f35', background:'#050912', color:'#f1f5f9', fontSize:12, outline:'none', fontFamily:'Inter,sans-serif' },
  confirmBtn:       { background:'#0a1f3d', color:'#60a5fa', border:'1px solid #1e3a5f', borderRadius:6, padding:'5px 12px', cursor:'pointer', fontSize:11, fontWeight:700, fontFamily:'Inter,sans-serif' },
  cancelBtn:        { background:'#0a1628', color:'#334155', border:'1px solid #0f1f35', borderRadius:6, padding:'5px 12px', cursor:'pointer', fontSize:11, fontWeight:700, fontFamily:'Inter,sans-serif' },
};