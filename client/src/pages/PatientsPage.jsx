import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { getPatients, createPatient } from '../api';
import Sidebar from '../components/Sidebar';
import SeverityBadge from '../components/SeverityBadge';
import { trajectory } from '../theme';

export default function PatientsPage() {
  const navigate                = useNavigate();
  const [patients, setPatients] = useState([]);
  const [loading,  setLoading]  = useState(true);
  const [search,   setSearch]   = useState('');
  const [filter,   setFilter]   = useState('all');
  const [showForm, setShowForm] = useState(false);
  const [form,     setForm]     = useState({ caseCode:'', ageGroup:'adult', gender:'prefer_not_to_say', diagnosisCategory:'' });
  const [formErr,  setFormErr]  = useState('');

  useEffect(()=>{ getPatients().then(r=>setPatients(r.data.data)).finally(()=>setLoading(false)); },[]);

  const handleCreate = async (e) => {
    e.preventDefault(); setFormErr('');
    try {
      const res = await createPatient(form);
      setPatients([res.data.data,...patients]);
      setShowForm(false);
      setForm({ caseCode:'', ageGroup:'adult', gender:'prefer_not_to_say', diagnosisCategory:'' });
    } catch(err){ setFormErr(err.response?.data?.message||'Failed'); }
  };

  const filtered = patients.filter(p => {
    const matchSearch = p.caseCode?.toLowerCase().includes(search.toLowerCase()) ||
                        p.diagnosisCategory?.toLowerCase().includes(search.toLowerCase());
    const matchFilter = filter==='all' ? true :
                        filter==='crisis' ? p.currentSeverity==='Crisis' :
                        filter==='high'   ? p.currentSeverity==='High'   :
                        filter==='stable' ? ['Low','Unknown'].includes(p.currentSeverity) : true;
    return matchSearch && matchFilter;
  });

  return (
    <div style={{ display:'flex', minHeight:'100vh', background:'#050912', fontFamily:'Inter,sans-serif' }}>
      <Sidebar />
      <main style={{ flex:1, display:'flex', flexDirection:'column', overflow:'hidden' }}>
        <div style={s.topbar}>
          <div>
            <div style={s.title}>All Patients</div>
            <div style={s.sub}>{patients.length} registered cases</div>
          </div>
          <div style={{ display:'flex', gap:10 }}>
            <div style={s.search}>
              <span style={{ color:'#1e3a5f' }}>🔍</span>
              <input style={s.searchInput} placeholder="Search by case code or diagnosis..."
                value={search} onChange={e=>setSearch(e.target.value)} />
            </div>
            <button style={s.addBtn} onClick={()=>setShowForm(true)}>＋ New Patient</button>
          </div>
        </div>

        <div style={s.filterBar}>
          {[['all','All'],['crisis','Crisis'],['high','High Risk'],['stable','Stable']].map(([val,label])=>(
            <button key={val} style={{ ...s.filterBtn, ...(filter===val?s.filterActive:{}) }}
              onClick={()=>setFilter(val)}>{label}</button>
          ))}
        </div>

        <div style={{ flex:1, overflowY:'auto', padding:'20px 24px' }}>
          {loading ? <div style={s.empty}>Loading patients...</div> :
           filtered.length===0 ? (
            <div style={s.empty}>
              <div style={{ fontSize:32, marginBottom:12 }}>👤</div>
              <div style={{ color:'#f1f5f9', fontWeight:700, marginBottom:6 }}>No patients found</div>
              <div style={{ color:'#334155', fontSize:13 }}>Try a different search or filter.</div>
            </div>
          ) : (
            <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fill,minmax(340px,1fr))', gap:14 }}>
              {filtered.map(p => {
                const traj = trajectory[p.currentTrajectory]||trajectory.Unknown;
                return (
                  <div key={p._id} style={s.patientCard} onClick={()=>navigate(`/patient/${p._id}`)}>
                    <div style={{ position:'absolute', top:0, left:0, right:0, height:2, background:`linear-gradient(90deg,${traj.color}44,transparent)` }} />
                    <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', marginBottom:14 }}>
                      <div style={{ display:'flex', alignItems:'center', gap:10 }}>
                        <div style={{ width:40, height:40, borderRadius:10, background:'#0a1628', border:'1px solid #0f1f35', display:'flex', alignItems:'center', justifyContent:'center', fontSize:14, fontWeight:800, color:'#60a5fa' }}>
                          {p.caseCode?.split('-').pop()?.slice(-2)||'?'}
                        </div>
                        <div>
                          <div style={{ fontWeight:700, fontSize:14, color:'#f1f5f9' }}>{p.caseCode}</div>
                          <div style={{ color:'#334155', fontSize:11, textTransform:'capitalize' }}>{p.ageGroup} · {p.gender?.replace(/_/g,' ')}</div>
                        </div>
                      </div>
                      <SeverityBadge level={p.currentSeverity} />
                    </div>
                    <div style={{ color:'#94a3b8', fontSize:13, marginBottom:12, fontWeight:500 }}>
                      {p.diagnosisCategory||'No diagnosis specified'}
                    </div>
                    <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center' }}>
                      <div style={{ display:'flex', gap:14 }}>
                        <div style={{ textAlign:'center' }}>
                          <div style={{ color:'#f1f5f9', fontWeight:700, fontSize:18 }}>{p.totalSessions}</div>
                          <div style={{ color:'#334155', fontSize:10, fontWeight:600, textTransform:'uppercase', letterSpacing:'.05em' }}>Sessions</div>
                        </div>
                        <div style={{ textAlign:'center' }}>
                          <div style={{ color:'#f1f5f9', fontWeight:700, fontSize:18 }}>{p.missedSessionsLastMonth}</div>
                          <div style={{ color:'#334155', fontSize:10, fontWeight:600, textTransform:'uppercase', letterSpacing:'.05em' }}>Missed</div>
                        </div>
                      </div>
                      <span style={{ background:traj.bg, color:traj.color, borderRadius:6, padding:'3px 10px', fontSize:11, fontWeight:700 }}>{traj.label}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </main>

      {showForm && (
        <div style={s.overlay}>
          <div style={s.modal}>
            <h2 style={s.modalTitle}>Register New Patient</h2>
            <p style={{ color:'#334155', fontSize:12, marginBottom:22 }}>Case codes are de-identified — no full names stored.</p>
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
  topbar:      { padding:'14px 24px', borderBottom:'1px solid #0f1f35', background:'#050912', display:'flex', justifyContent:'space-between', alignItems:'center', flexShrink:0 },
  title:       { fontSize:17, fontWeight:800, color:'#f1f5f9', letterSpacing:'-.4px' },
  sub:         { color:'#1e3a5f', fontSize:11, marginTop:2, fontWeight:500 },
  search:      { display:'flex', alignItems:'center', gap:8, background:'#0a1628', border:'1px solid #0f2d5c', borderRadius:8, padding:'7px 13px', width:260 },
  searchInput: { background:'none', border:'none', outline:'none', color:'#334155', fontSize:12, fontFamily:'Inter,sans-serif', width:'100%' },
  addBtn:      { background:'linear-gradient(135deg,#2563eb,#4f46e5)', color:'#fff', border:'none', borderRadius:8, padding:'8px 16px', fontWeight:700, cursor:'pointer', fontSize:12, boxShadow:'0 0 20px #2563eb33' },
  filterBar:   { display:'flex', gap:4, padding:'12px 24px', borderBottom:'1px solid #0f1f35', background:'#070e1a' },
  filterBtn:   { background:'none', border:'1px solid #0f1f35', color:'#334155', borderRadius:7, padding:'6px 14px', cursor:'pointer', fontSize:12, fontWeight:600, fontFamily:'Inter,sans-serif' },
  filterActive:{ background:'#0a1f3d', color:'#60a5fa', borderColor:'#1e3a5f' },
  empty:       { textAlign:'center', padding:'60px 20px', color:'#334155', fontSize:13 },
  patientCard: { background:'#070e1a', border:'1px solid #0f1f35', borderRadius:12, padding:18, cursor:'pointer', position:'relative', overflow:'hidden', transition:'.15s' },
  overlay:     { position:'fixed', inset:0, background:'rgba(0,0,0,.8)', display:'flex', alignItems:'center', justifyContent:'center', zIndex:100, backdropFilter:'blur(4px)' },
  modal:       { background:'#070e1a', border:'1px solid #0f1f35', borderRadius:18, padding:32, width:'100%', maxWidth:440 },
  modalTitle:  { color:'#f1f5f9', fontSize:20, fontWeight:800, margin:'0 0 6px', letterSpacing:'-.4px' },
  formErr:     { background:'#1a0505', color:'#fca5a5', border:'1px solid #3d1010', borderRadius:8, padding:'10px 14px', marginBottom:16, fontSize:13 },
  label:       { display:'block', color:'#334155', fontSize:11, marginBottom:6, fontWeight:600, textTransform:'uppercase', letterSpacing:'.05em' },
  input:       { width:'100%', padding:'10px 12px', borderRadius:8, border:'1px solid #0f1f35', background:'#050912', color:'#f1f5f9', fontSize:13, boxSizing:'border-box', outline:'none', fontFamily:'Inter,sans-serif' },
  cancelBtn:   { background:'#0a1628', color:'#334155', border:'1px solid #0f1f35', borderRadius:8, padding:'8px 16px', fontWeight:700, cursor:'pointer', fontSize:12 },
};