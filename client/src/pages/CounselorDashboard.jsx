import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { getPatients, getAlerts, createPatient } from '../api';
import Sidebar from '../components/Sidebar';
import SeverityBadge from '../components/SeverityBadge';
import AlertFeed from '../components/AlertFeed';
import { severity, trajectory } from '../theme';

const Sparkline = ({ sessions=[] }) => {
  const STATE_H = { Stable:6, Recovering:10, Declining:16, Crisis:22, Unknown:4 };
  const STATE_C = { Stable:'#4ade80', Recovering:'#60a5fa', Declining:'#fb923c', Crisis:'#f87171', Unknown:'#334155' };
  const bars = sessions.slice(-7);
  return (
    <div style={{ display:'flex', alignItems:'flex-end', gap:2, height:24 }}>
      {bars.map((s,i)=>(
        <div key={i} style={{ width:5, borderRadius:'2px 2px 0 0', background: STATE_C[s.trajectoryState]||'#334155', height: STATE_H[s.trajectoryState]||4, opacity:.85 }} />
      ))}
    </div>
  );
};

export default function CounselorDashboard() {
  const navigate                = useNavigate();
  const [patients, setPatients] = useState([]);
  const [alerts,   setAlerts]   = useState([]);
  const [loading,  setLoading]  = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [form,     setForm]     = useState({ caseCode:'', ageGroup:'adult', gender:'prefer_not_to_say', diagnosisCategory:'' });
  const [formErr,  setFormErr]  = useState('');
  const [search,   setSearch]   = useState('');
  const [sessions, setSessions] = useState({});

  useEffect(()=>{
    Promise.all([getPatients(), getAlerts()])
      .then(([p,a])=>{ setPatients(p.data.data); setAlerts(a.data.data); })
      .finally(()=>setLoading(false));
  },[]);

  const handleCreate = async (e) => {
    e.preventDefault(); setFormErr('');
    try {
      const res = await createPatient(form);
      setPatients([res.data.data,...patients]);
      setShowForm(false);
      setForm({ caseCode:'', ageGroup:'adult', gender:'prefer_not_to_say', diagnosisCategory:'' });
    } catch(err){ setFormErr(err.response?.data?.message||'Failed to create'); }
  };

  const unresolved = alerts.filter(a=>!a.isResolved);
  const filtered   = patients.filter(p=>
    p.caseCode?.toLowerCase().includes(search.toLowerCase()) ||
    p.diagnosisCategory?.toLowerCase().includes(search.toLowerCase())
  );

  const STATS = [
    { icon:'🗂', val:patients.length,                                              lbl:'Total Patients', pill:'↑ Active',            pillBg:'#0a1f3d', pillColor:'#60a5fa' },
    { icon:'🚨', val:patients.filter(p=>p.currentSeverity==='Crisis').length,      lbl:'Crisis',         pill:'⚠ Needs review',      pillBg:'#1a0505', pillColor:'#f87171' },
    { icon:'📉', val:patients.filter(p=>p.currentSeverity==='High').length,        lbl:'High Risk',      pill:'↑ Monitor closely',   pillBg:'#1a0c05', pillColor:'#fb923c' },
    { icon:'🔔', val:unresolved.length,                                            lbl:'Active Alerts',  pill:'Unresolved',          pillBg:'#1a0a2d', pillColor:'#c084fc' },
  ];
  const GLOW = ['#3b82f6','#ef4444','#f97316','#a855f7'];

  if (loading) return <div style={{ color:'#334155', padding:40, fontFamily:'Inter,sans-serif', background:'#050912', minHeight:'100vh' }}>Loading...</div>;

  return (
    <div style={{ display:'flex', minHeight:'100vh', background:'#050912', fontFamily:'Inter,sans-serif' }}>
      <Sidebar alertCount={unresolved.length} />

      <main style={{ flex:1, display:'flex', flexDirection:'column', overflow:'hidden' }}>
        {/* Topbar */}
        <div style={s.topbar}>
          <div>
            <div style={s.pageTitle}>Patient Dashboard</div>
            <div style={s.pageSub}>{new Date().toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long',year:'numeric'})} &nbsp;·&nbsp; {patients.length} active cases</div>
          </div>
          <div style={{ display:'flex', alignItems:'center', gap:10 }}>
            <div style={s.search}>
              <span style={{ color:'#1e3a5f' }}>🔍</span>
              <input style={s.searchInput} placeholder="Search patients..."
                value={search} onChange={e=>setSearch(e.target.value)} />
            </div>
            <div style={s.notifBtn} onClick={()=>navigate('/alerts')}>
              🔔
              {unresolved.length>0 && <span style={s.notifDot}/>}
            </div>
            <button style={s.addBtn} onClick={()=>setShowForm(true)}>＋ &nbsp;New Patient</button>
          </div>
        </div>

        <div style={{ flex:1, overflowY:'auto', padding:'20px 24px' }}>
          {/* Stats */}
          <div style={{ display:'grid', gridTemplateColumns:'repeat(4,1fr)', gap:12, marginBottom:20 }}>
            {STATS.map((st,i)=>(
              <div key={st.lbl} style={s.stat}>
                <div style={{ position:'absolute', top:-20, right:-20, width:80, height:80, borderRadius:'50%', background:GLOW[i], opacity:.07, filter:'blur(20px)' }} />
                <div style={{ fontSize:20, marginBottom:10 }}>{st.icon}</div>
                <div style={{ fontSize:26, fontWeight:800, letterSpacing:'-.5px', color:GLOW[i], marginBottom:2 }}>{st.val}</div>
                <div style={{ color:'#1e3a5f', fontSize:11, fontWeight:600, textTransform:'uppercase', letterSpacing:'.05em' }}>{st.lbl}</div>
                <div style={{ display:'inline-flex', alignItems:'center', gap:4, fontSize:10, fontWeight:600, borderRadius:20, padding:'2px 7px', marginTop:8, background:st.pillBg, color:st.pillColor }}>{st.pill}</div>
              </div>
            ))}
          </div>

          {/* Two col */}
          <div style={{ display:'grid', gridTemplateColumns:'1fr 240px', gap:14 }}>
            {/* Patients */}
            <div style={s.section}>
              <div style={s.secHd}>
                <span style={s.secTitle}>Patients</span>
                <span style={s.secChip}>{filtered.length} total</span>
              </div>
              {filtered.length===0 ? (
                <div style={{ color:'#1e3a5f', textAlign:'center', padding:32, fontSize:14, fontWeight:500 }}>
                  {search ? 'No patients match your search.' : 'No patients yet. Add one to get started.'}
                </div>
              ) : filtered.map(p => {
                const traj = trajectory[p.currentTrajectory] || trajectory.Unknown;
                return (
                  <div key={p._id} style={{ ...s.patient, borderLeft:`3px solid ${(severity[p.currentSeverity]||severity.Unknown).dot}`, boxShadow: p.currentSeverity==='Crisis'?`-2px 0 8px ${severity.Crisis.glow}`:'none' }}
                    onClick={()=>navigate(`/patient/${p._id}`)}>
                    <div style={{ width:36, height:36, borderRadius:9, background:(severity[p.currentSeverity]||severity.Unknown).bg, color:(severity[p.currentSeverity]||severity.Unknown).color, display:'flex', alignItems:'center', justifyContent:'center', fontSize:14, fontWeight:800, flexShrink:0 }}>
                      {p.caseCode?.split('-').pop()?.slice(-2)||'?'}
                    </div>
                    <div style={{ flex:1, minWidth:0 }}>
                      <div style={{ fontWeight:700, fontSize:13, color:'#e2e8f0', marginBottom:3 }}>{p.caseCode}</div>
                      <div style={{ color:'#1e3a5f', fontSize:11, display:'flex', gap:8, marginBottom:6, fontWeight:500 }}>
                        <span>{p.ageGroup}</span><span>·</span>
                        <span>{p.diagnosisCategory||'No diagnosis'}</span><span>·</span>
                        <span>{p.totalSessions} sessions</span>
                      </div>
                      <Sparkline sessions={[]} />
                    </div>
                    <div style={{ display:'flex', flexDirection:'column', alignItems:'flex-end', gap:5 }}>
                      <SeverityBadge level={p.currentSeverity} />
                      <span style={{ fontSize:10, fontWeight:700, padding:'2px 7px', borderRadius:5, background:traj.bg, color:traj.color }}>{traj.label}</span>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Alerts */}
            <div style={s.section}>
              <div style={s.secHd}>
                <span style={s.secTitle}>Active Alerts</span>
                {unresolved.length>0
                  ? <span style={{ ...s.secChip, background:'#1a0505', color:'#f87171', border:'1px solid #2d0d0d' }}>{unresolved.length} urgent</span>
                  : <span style={s.secChip}>All clear</span>
                }
              </div>
              <AlertFeed alerts={unresolved} onReload={()=>getAlerts().then(r=>setAlerts(r.data.data))} />
            </div>
          </div>
        </div>
      </main>

      {/* New patient modal */}
      {showForm && (
        <div style={s.overlay}>
          <div style={s.modal}>
            <div style={s.modalGlow} />
            <h2 style={s.modalTitle}>Register New Patient</h2>
            <p style={{ color:'#334155', fontSize:12, marginBottom:22, fontWeight:500 }}>Case codes are de-identified — no full names stored.</p>
            {formErr && <div style={s.formErr}>{formErr}</div>}
            <form onSubmit={handleCreate}>
              {[{label:'Case Code',key:'caseCode',ph:'NGO-2024-001',req:true},{label:'Diagnosis Category',key:'diagnosisCategory',ph:'Anxiety, Depression...'}].map(f=>(
                <div key={f.key} style={{ marginBottom:14 }}>
                  <label style={s.label}>{f.label}</label>
                  <input style={s.input} placeholder={f.ph} value={form[f.key]} required={f.req}
                    onChange={e=>setForm({...form,[f.key]:e.target.value})} />
                </div>
              ))}
              <div style={{ marginBottom:14 }}>
                <label style={s.label}>Age Group</label>
                <select style={s.input} value={form.ageGroup} onChange={e=>setForm({...form,ageGroup:e.target.value})}>
                  {['child','adolescent','adult','elderly'].map(o=><option key={o}>{o}</option>)}
                </select>
              </div>
              <div style={{ marginBottom:22 }}>
                <label style={s.label}>Gender</label>
                <select style={s.input} value={form.gender} onChange={e=>setForm({...form,gender:e.target.value})}>
                  {['male','female','non_binary','prefer_not_to_say'].map(o=><option key={o}>{o}</option>)}
                </select>
              </div>
              <div style={{ display:'flex', gap:10 }}>
                <button type="submit" style={s.addBtn}>Create Patient</button>
                <button type="button" style={s.cancelBtn} onClick={()=>setShowForm(false)}>Cancel</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

const s = {
  topbar:      { padding:'14px 24px', borderBottom:'1px solid #0f1f35', display:'flex', alignItems:'center', justifyContent:'space-between', background:'#050912', flexShrink:0 },
  pageTitle:   { fontSize:17, fontWeight:800, color:'#f1f5f9', letterSpacing:'-.4px' },
  pageSub:     { color:'#1e3a5f', fontSize:11, marginTop:2, fontWeight:500 },
  search:      { display:'flex', alignItems:'center', gap:8, background:'#0a1628', border:'1px solid #0f2d5c', borderRadius:8, padding:'7px 13px', width:190 },
  searchInput: { background:'none', border:'none', outline:'none', color:'#334155', fontSize:12, fontFamily:'Inter,sans-serif', width:'100%' },
  notifBtn:    { width:34, height:34, background:'#0a1628', border:'1px solid #0f1f35', borderRadius:8, display:'flex', alignItems:'center', justifyContent:'center', cursor:'pointer', position:'relative', fontSize:14 },
  notifDot:    { position:'absolute', top:7, right:7, width:7, height:7, background:'#ef4444', borderRadius:'50%', border:'2px solid #050912', boxShadow:'0 0 6px #ef4444' },
  addBtn:      { background:'linear-gradient(135deg,#2563eb,#4f46e5)', color:'#fff', border:'none', borderRadius:8, padding:'8px 16px', fontWeight:700, cursor:'pointer', fontSize:12, boxShadow:'0 0 20px #2563eb33', letterSpacing:'.01em' },
  stat:        { background:'#070e1a', border:'1px solid #0f1f35', borderRadius:12, padding:16, position:'relative', overflow:'hidden', cursor:'pointer' },
  section:     { background:'#070e1a', border:'1px solid #0f1f35', borderRadius:13, padding:16 },
  secHd:       { display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:14 },
  secTitle:    { fontSize:11, fontWeight:700, color:'#334155', textTransform:'uppercase', letterSpacing:'.07em' },
  secChip:     { background:'#0a1628', color:'#1e3a5f', border:'1px solid #0f1f35', borderRadius:20, padding:'2px 8px', fontSize:10, fontWeight:600 },
  patient:     { background:'#050912', border:'1px solid #0f1f35', borderRadius:10, padding:'11px 13px', marginBottom:8, display:'flex', alignItems:'center', gap:12, cursor:'pointer' },
  overlay:     { position:'fixed', inset:0, background:'rgba(0,0,0,.8)', display:'flex', alignItems:'center', justifyContent:'center', zIndex:100, backdropFilter:'blur(4px)' },
  modal:       { background:'#070e1a', border:'1px solid #0f1f35', borderRadius:18, padding:32, width:'100%', maxWidth:440, position:'relative', overflow:'hidden', boxShadow:'0 0 60px #0f1f3588' },
  modalGlow:   { position:'absolute', top:-40, left:-40, width:200, height:200, borderRadius:'50%', background:'#2563eb', opacity:.05, filter:'blur(60px)' },
  modalTitle:  { color:'#f1f5f9', fontSize:20, fontWeight:800, margin:'0 0 6px', letterSpacing:'-.4px' },
  formErr:     { background:'#1a0505', color:'#fca5a5', border:'1px solid #3d1010', borderRadius:8, padding:'10px 14px', marginBottom:16, fontSize:13 },
  label:       { display:'block', color:'#334155', fontSize:11, marginBottom:6, fontWeight:600, textTransform:'uppercase', letterSpacing:'.05em' },
  input:       { width:'100%', padding:'10px 12px', borderRadius:8, border:'1px solid #0f1f35', background:'#050912', color:'#f1f5f9', fontSize:13, boxSizing:'border-box', outline:'none', fontFamily:'Inter,sans-serif' },
  cancelBtn:   { background:'#0a1628', color:'#334155', border:'1px solid #0f1f35', borderRadius:8, padding:'8px 16px', fontWeight:700, cursor:'pointer', fontSize:12 },
};