import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { getPatient, getPatientSessions } from '../api';
import Sidebar from '../components/Sidebar';
import SeverityBadge from '../components/SeverityBadge';
import MoodTimeline from '../components/MoodTimeline';
import RAGChat from './RAGChat';
import { trajectory, severity } from '../theme';

const TABS = [
  { id:'overview',  icon:'📊', label:'Overview'  },
  { id:'sessions',  icon:'📝', label:'Sessions'  },
  { id:'rag-chat',  icon:'🤖', label:'Ask AI'    },
];

export default function PatientProfile() {
  const { id }                    = useParams();
  const navigate                  = useNavigate();
  const [patient,  setPatient]    = useState(null);
  const [sessions, setSessions]   = useState([]);
  const [loading,  setLoading]    = useState(true);
  const [tab,      setTab]        = useState('overview');

  useEffect(()=>{
    Promise.all([getPatient(id), getPatientSessions(id)])
      .then(([p,s])=>{ setPatient(p.data.data); setSessions(s.data.data); })
      .finally(()=>setLoading(false));
  },[id]);

  if (loading) return <div style={{ color:'#334155', padding:40, background:'#050912', minHeight:'100vh', fontFamily:'Inter,sans-serif' }}>Loading...</div>;
  if (!patient) return <div style={{ color:'#334155', padding:40, background:'#050912', minHeight:'100vh', fontFamily:'Inter,sans-serif' }}>Patient not found.</div>;

  const sev  = severity[patient.currentSeverity]   || severity.Unknown;
  const traj = trajectory[patient.currentTrajectory] || trajectory.Unknown;

  return (
    <div style={{ display:'flex', minHeight:'100vh', background:'#050912', fontFamily:'Inter,sans-serif' }}>
      <Sidebar />
      <main style={{ flex:1, display:'flex', flexDirection:'column', overflow:'hidden' }}>

        {/* Header */}
        <div style={s.topbar}>
          <button style={s.back} onClick={()=>navigate('/dashboard')}>← Dashboard</button>
          <div style={s.patientHd}>
            <div style={{ display:'flex', alignItems:'center', gap:14 }}>
              <div style={{ width:46, height:46, borderRadius:12, background:sev.bg, border:`1px solid ${sev.border}`, display:'flex', alignItems:'center', justifyContent:'center', fontSize:18, fontWeight:800, color:sev.color, boxShadow:sev.glow?`0 0 12px ${sev.dot}44`:'' }}>
                {patient.caseCode?.split('-').pop()?.slice(-2)||'?'}
              </div>
              <div>
                <h1 style={s.caseCode}>{patient.caseCode}</h1>
                <div style={s.caseMeta}>{patient.ageGroup} · {patient.diagnosisCategory||'No diagnosis'} · {patient.totalSessions} sessions</div>
              </div>
            </div>
            <div style={{ display:'flex', gap:10, alignItems:'center' }}>
              <SeverityBadge level={patient.currentSeverity} large />
              <span style={{ background:traj.bg, color:traj.color, borderRadius:7, padding:'5px 12px', fontSize:12, fontWeight:700 }}>{traj.label}</span>
              <button style={s.logBtn} onClick={()=>navigate(`/patient/${id}/new-session`)}>+ Log Session</button>
            </div>
          </div>
        </div>

        {/* Tabs */}
        <div style={s.tabs}>
          {TABS.map(t=>(
            <button key={t.id} style={{ ...s.tab, ...(tab===t.id?s.tabActive:{}) }} onClick={()=>setTab(t.id)}>
              {t.icon} {t.label}
            </button>
          ))}
        </div>

        {/* Content */}
        <div style={{ flex:1, overflowY:'auto', padding:'24px 28px' }}>

          {tab==='overview' && (
            <div>
              <div style={{ display:'grid', gridTemplateColumns:'repeat(3,1fr)', gap:12, marginBottom:20 }}>
                {[
                  ['Age Group',      patient.ageGroup],
                  ['Gender',         patient.gender],
                  ['Diagnosis',      patient.diagnosisCategory||'Not specified'],
                  ['Total Sessions', patient.totalSessions],
                  ['Missed (month)', patient.missedSessionsLastMonth],
                  ['Severity',       patient.currentSeverity],
                ].map(([l,v])=>(
                  <div key={l} style={s.infoCard}>
                    <div style={s.infoLabel}>{l}</div>
                    <div style={s.infoVal}>{v}</div>
                  </div>
                ))}
              </div>
              <div style={s.card}>
                <div style={s.cardTitle}>Mood Trajectory</div>
                <MoodTimeline sessions={sessions} />
              </div>
            </div>
          )}

          {tab==='sessions' && (
            <div>
              {sessions.length===0
                ? <div style={s.empty}>No sessions yet. <button style={s.linkBtn} onClick={()=>navigate(`/patient/${id}/new-session`)}>Log the first session →</button></div>
                : [...sessions].reverse().map(sess=>{
                  const st = trajectory[sess.trajectoryState]||trajectory.Unknown;
                  return (
                    <div key={sess._id} style={s.sessCard}>
                      <div style={{ position:'absolute', top:0, left:0, bottom:0, width:3, background:st.color, borderRadius:'3px 0 0 3px' }} />
                      <div style={{ display:'flex', alignItems:'center', gap:12, marginBottom:10 }}>
                        <span style={{ fontWeight:700, fontSize:14, color:'#f1f5f9' }}>Session {sess.sessionNumber}</span>
                        <span style={{ color:'#1e3a5f', fontSize:12, flex:1 }}>{new Date(sess.sessionDate).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'})}</span>
                        <SeverityBadge level={sess.severityResult?.severityLevel||'Unknown'} />
                        <span style={{ background:st.bg, color:st.color, borderRadius:5, padding:'2px 8px', fontSize:10, fontWeight:700 }}>{st.label}</span>
                      </div>
                      <p style={{ color:'#334155', fontSize:13, lineHeight:1.6, marginBottom:10 }}>{sess.note?.slice(0,220)}...</p>
                      <div style={{ display:'flex', gap:20, fontSize:12, color:'#1e3a5f', fontWeight:500 }}>
                        <span>Emotion: <strong style={{ color:'#94a3b8', textTransform:'capitalize' }}>{sess.nlpResult?.dominantEmotion||'—'}</strong></span>
                        <span>Risk KW: <strong style={{ color: (sess.nlpResult?.riskKeywordCount||0)>0?'#f87171':'#4ade80' }}>{sess.nlpResult?.riskKeywordCount??'—'}</strong></span>
                        <span>Hopelessness: <strong style={{ color:'#94a3b8' }}>{sess.nlpResult?.hopelessnessScore!=null?(sess.nlpResult.hopelessnessScore*100).toFixed(0)+'%':'—'}</strong></span>
                      </div>
                      {sess.nlpResult?.cognitiveDistortionTags?.length>0 && (
                        <div style={{ display:'flex', flexWrap:'wrap', gap:5, marginTop:10 }}>
                          {sess.nlpResult.cognitiveDistortionTags.map(d=>(
                            <span key={d} style={{ background:'#1a1040', color:'#a5b4fc', border:'1px solid #312e81', borderRadius:20, padding:'2px 9px', fontSize:10, fontWeight:600 }}>{d.replace(/_/g,' ')}</span>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })
              }
            </div>
          )}

          {tab==='rag-chat' && <RAGChat patientId={id} />}
        </div>
      </main>
    </div>
  );
}

const s = {
  topbar:    { background:'#070e1a', borderBottom:'1px solid #0f1f35', padding:'14px 24px' },
  back:      { background:'none', border:'none', color:'#3b82f6', cursor:'pointer', fontSize:12, padding:0, marginBottom:10, fontFamily:'Inter,sans-serif', fontWeight:500 },
  patientHd: { display:'flex', justifyContent:'space-between', alignItems:'center' },
  caseCode:  { fontSize:20, fontWeight:800, color:'#f1f5f9', letterSpacing:'-.4px', margin:'0 0 3px' },
  caseMeta:  { color:'#1e3a5f', fontSize:12, fontWeight:500, textTransform:'capitalize' },
  logBtn:    { background:'linear-gradient(135deg,#2563eb,#4f46e5)', color:'#fff', border:'none', borderRadius:8, padding:'8px 16px', fontWeight:700, cursor:'pointer', fontSize:12, boxShadow:'0 0 16px #2563eb33' },
  tabs:      { borderBottom:'1px solid #0f1f35', padding:'0 24px', display:'flex', gap:4, background:'#070e1a' },
  tab:       { background:'none', border:'none', color:'#1e3a5f', padding:'13px 14px', cursor:'pointer', fontSize:13, fontWeight:600, borderBottom:'2px solid transparent', fontFamily:'Inter,sans-serif', transition:'.15s' },
  tabActive: { color:'#60a5fa', borderBottom:'2px solid #3b82f6' },
  infoCard:  { background:'#070e1a', border:'1px solid #0f1f35', borderRadius:10, padding:16 },
  infoLabel: { color:'#1e3a5f', fontSize:10, marginBottom:6, textTransform:'uppercase', letterSpacing:'.06em', fontWeight:600 },
  infoVal:   { color:'#f1f5f9', fontSize:16, fontWeight:700, textTransform:'capitalize' },
  card:      { background:'#070e1a', border:'1px solid #0f1f35', borderRadius:12, padding:22 },
  cardTitle: { fontSize:12, fontWeight:700, color:'#334155', textTransform:'uppercase', letterSpacing:'.07em', margin:'0 0 18px' },
  empty:     { color:'#1e3a5f', textAlign:'center', padding:40, fontSize:14, fontWeight:500 },
  linkBtn:   { background:'none', border:'none', color:'#3b82f6', cursor:'pointer', fontSize:14, fontWeight:600, fontFamily:'Inter,sans-serif' },
  sessCard:  { background:'#070e1a', border:'1px solid #0f1f35', borderRadius:10, padding:'14px 16px 14px 20px', marginBottom:10, position:'relative', overflow:'hidden' },
};