import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { getPatients, getPatientSessions } from '../api';
import Sidebar from '../components/Sidebar';
import SeverityBadge from '../components/SeverityBadge';

export default function SessionsPage() {
  const navigate               = useNavigate();
  const [sessions, setSessions] = useState([]);
  const [loading,  setLoading]  = useState(true);

  useEffect(()=>{
    getPatients().then(async r => {
      const patients = r.data.data;
      const all = await Promise.all(
        patients.map(p => getPatientSessions(p._id).then(s => s.data.data.map(sess => ({ ...sess, patient:p }))))
      );
      const flat = all.flat().sort((a,b) => new Date(b.sessionDate) - new Date(a.sessionDate));
      setSessions(flat);
    }).finally(()=>setLoading(false));
  },[]);

  return (
    <div style={{ display:'flex', minHeight:'100vh', background:'#050912', fontFamily:'Inter,sans-serif' }}>
      <Sidebar />
      <main style={{ flex:1, display:'flex', flexDirection:'column', overflow:'hidden' }}>
        <div style={s.topbar}>
          <div>
            <div style={s.title}>All Sessions</div>
            <div style={s.sub}>{sessions.length} sessions across all patients</div>
          </div>
        </div>
        <div style={{ flex:1, overflowY:'auto', padding:'20px 24px' }}>
          {loading ? <div style={s.empty}>Loading sessions...</div> :
           sessions.length===0 ? (
            <div style={s.empty}>
              <div style={{ fontSize:32, marginBottom:12 }}>📝</div>
              <div style={{ color:'#f1f5f9', fontWeight:700, marginBottom:6 }}>No sessions yet</div>
              <div style={{ color:'#334155', fontSize:13 }}>Sessions will appear here after counselors log them.</div>
            </div>
          ) : (
            <div style={{ maxWidth:800, margin:'0 auto' }}>
              {sessions.map(sess => (
                <div key={sess._id} style={s.card} onClick={()=>navigate(`/patient/${sess.patient?._id}`)}>
                  <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', marginBottom:10 }}>
                    <div style={{ display:'flex', alignItems:'center', gap:12 }}>
                      <div style={s.sessionNum}>S{sess.sessionNumber}</div>
                      <div>
                        <div style={{ fontWeight:700, fontSize:14, color:'#f1f5f9' }}>{sess.patient?.caseCode||'Unknown'}</div>
                        <div style={{ color:'#334155', fontSize:11 }}>{new Date(sess.sessionDate).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'})}</div>
                      </div>
                    </div>
                    <div style={{ display:'flex', gap:8, alignItems:'center' }}>
                      <SeverityBadge level={sess.severityResult?.severityLevel||'Unknown'} />
                      {sess.alertGenerated && <span style={{ background:'#1a0505', color:'#fca5a5', border:'1px solid #3d1010', borderRadius:20, padding:'2px 8px', fontSize:10, fontWeight:700 }}>🚨 Alert</span>}
                    </div>
                  </div>
                  <p style={{ color:'#475569', fontSize:13, lineHeight:1.6, marginBottom:10 }}>{sess.note?.slice(0,180)}...</p>
                  <div style={{ display:'flex', gap:20, fontSize:12, color:'#1e3a5f', fontWeight:500 }}>
                    <span>Emotion: <strong style={{ color:'#94a3b8', textTransform:'capitalize' }}>{sess.nlpResult?.dominantEmotion||'—'}</strong></span>
                    <span>Risk KW: <strong style={{ color:(sess.nlpResult?.riskKeywordCount||0)>0?'#f87171':'#4ade80' }}>{sess.nlpResult?.riskKeywordCount??'—'}</strong></span>
                    <span>Hopelessness: <strong style={{ color:'#94a3b8' }}>{sess.nlpResult?.hopelessnessScore!=null?(sess.nlpResult.hopelessnessScore*100).toFixed(0)+'%':'—'}</strong></span>
                    <span>Trajectory: <strong style={{ color:'#94a3b8' }}>{sess.trajectoryState||'—'}</strong></span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

const s = {
  topbar:     { padding:'14px 24px', borderBottom:'1px solid #0f1f35', background:'#050912', flexShrink:0 },
  title:      { fontSize:17, fontWeight:800, color:'#f1f5f9', letterSpacing:'-.4px' },
  sub:        { color:'#1e3a5f', fontSize:11, marginTop:2, fontWeight:500 },
  empty:      { textAlign:'center', padding:'60px 20px', color:'#334155', fontSize:13 },
  card:       { background:'#070e1a', border:'1px solid #0f1f35', borderRadius:12, padding:18, marginBottom:10, cursor:'pointer', position:'relative', overflow:'hidden' },
  sessionNum: { width:36, height:36, borderRadius:8, background:'#0a1f3d', border:'1px solid #1e3a5f', display:'flex', alignItems:'center', justifyContent:'center', fontSize:12, fontWeight:800, color:'#60a5fa', flexShrink:0 },
};