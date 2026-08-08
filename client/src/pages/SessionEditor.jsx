import { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { createSession } from '../api';
import SeverityBadge from '../components/SeverityBadge';
import Sidebar from '../components/Sidebar';

const RATING_LABELS = ['','Crisis','High Risk','Moderate','Stable','Very Stable'];

export default function SessionEditor() {
  const { id }   = useParams();
  const navigate = useNavigate();
  const [note,    setNote]    = useState('');
  const [rating,  setRating]  = useState(3);
  const [loading, setLoading] = useState(false);
  const [error,   setError]   = useState('');
  const [result,  setResult]  = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault(); setError(''); setLoading(true);
    try {
      const res = await createSession({ patientId:id, note, counselorRating:rating });
      // Backend returns { success, data: { session, trajectory, alertsGenerated } }
      const sessionData = res.data?.data?.session || res.data?.data || res.data;
      setResult(sessionData);
    } catch(err){
      setError(err.response?.data?.message || 'Failed to submit session');
    } finally { setLoading(false); }
  };

  const sev  = result?.severityResult || {};
  const nlp  = result?.nlpResult      || {};

  return (
    <div style={{ display:'flex', minHeight:'100vh', background:'#050912', fontFamily:'Inter,sans-serif' }}>
      <Sidebar />
      <main style={{ flex:1, overflowY:'auto' }}>
        <div style={s.topbar}>
          <button style={s.back} onClick={()=>navigate(`/patient/${id}`)}>← Back to Patient</button>
          <h1 style={s.title}>Log Session Note</h1>
          <p style={s.sub}>Submit a session note to trigger ML analysis, severity classification and trajectory tracking.</p>
        </div>

        <div style={{ maxWidth:760, margin:'0 auto', padding:'28px 24px' }}>
          {!result ? (
            <div style={s.card}>
              <div style={s.cardGlow} />
              {error && <div style={s.error}>{error}</div>}
              <form onSubmit={handleSubmit}>
                <label style={s.label}>Session Note</label>
                <textarea style={s.textarea} rows={10}
                  placeholder="Describe the session — patient's mood, key themes, risk indicators, interventions tried, homework assigned..."
                  value={note} onChange={e=>setNote(e.target.value)} required minLength={10} />

                <label style={s.label}>Your Clinical Severity Rating</label>
                <div style={{ display:'flex', gap:8, marginBottom:8 }}>
                  {[1,2,3,4,5].map(r=>(
                    <button key={r} type="button"
                      style={{ ...s.ratingBtn, ...(rating===r?{background:'linear-gradient(135deg,#2563eb,#4f46e5)',color:'#fff',border:'1px solid #3b82f6',boxShadow:'0 0 12px #2563eb44'}:{}) }}
                      onClick={()=>setRating(r)}>{r}</button>
                  ))}
                </div>
                <div style={{ color:'#334155', fontSize:12, marginBottom:28, fontWeight:500 }}>{RATING_LABELS[rating]}</div>

                <button style={{ ...s.submitBtn, opacity:loading||note.length<10?.6:1 }}
                  type="submit" disabled={loading||note.length<10}>
                  {loading ? '🔄 Analysing with ML pipeline...' : '⚡ Submit & Analyse'}
                </button>
              </form>
            </div>
          ) : (
            <div>
              <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:20 }}>
                <div>
                  <h2 style={{ color:'#f1f5f9', fontSize:18, fontWeight:800, marginBottom:4 }}>✅ Session Analysed</h2>
                  <p style={{ color:'#334155', fontSize:12 }}>ML pipeline completed — results below</p>
                </div>
                <div style={{ display:'flex', gap:10 }}>
                  <button style={s.btnSecondary} onClick={()=>{ setResult(null); setNote(''); setRating(3); }}>Log Another</button>
                  <button style={s.btnPrimary} onClick={()=>navigate(`/patient/${id}`)}>View Profile →</button>
                </div>
              </div>

              {/* Severity */}
              <div style={s.card}>
                <div style={s.cardGlow} />
                <div style={s.cardTitle}>Severity Assessment</div>
                <div style={{ display:'flex', alignItems:'center', gap:28, marginBottom: sev.alertTriggered?16:0 }}>
                  <SeverityBadge level={sev.severityLevel || 'Unknown'} large />
                  {[
                    ['Severity Score', sev.severityScore != null ? (sev.severityScore*100).toFixed(0)+'%' : '—'],
                    ['Confidence',     sev.confidence    != null ? (sev.confidence*100).toFixed(0)+'%'    : '—'],
                    ['Trajectory',     result.trajectoryState || 'Unknown'],
                  ].map(([l,v])=>(
                    <div key={l}>
                      <div style={s.metaLabel}>{l}</div>
                      <div style={{ color:'#f1f5f9', fontSize:22, fontWeight:800 }}>{v}</div>
                    </div>
                  ))}
                </div>
                {sev.alertTriggered && (
                  <div style={s.alertBanner}>🚨 Alert generated — supervisor has been notified automatically</div>
                )}
              </div>

              {/* SHAP */}
              <div style={s.card}>
                <div style={s.cardTitle}>
                  Why this severity?&nbsp;
                  <span style={{ color:'#334155', fontWeight:500, fontSize:12 }}>Top SHAP feature contributions</span>
                </div>
                {(sev.topSHAPFeatures||[]).map((f,i)=>(
                  <div key={i} style={{ display:'flex', alignItems:'center', gap:12, marginBottom:10 }}>
                    <span style={{ color:'#334155', fontSize:12, fontWeight:500, width:190, textTransform:'capitalize' }}>
                      {f.feature.replace(/_/g,' ')}
                    </span>
                    <div style={{ flex:1, height:7, background:'#0f1f35', borderRadius:4, overflow:'hidden' }}>
                      <div style={{ height:'100%', background:'linear-gradient(90deg,#2563eb,#7c3aed)', borderRadius:4, width:`${Math.min(100,f.impact*600)}%` }} />
                    </div>
                    <span style={{ color:'#1e3a5f', fontSize:11, width:40, textAlign:'right' }}>{f.value.toFixed(2)}</span>
                  </div>
                ))}
              </div>

              {/* NLP */}
              <div style={s.card}>
                <div style={s.cardTitle}>NLP Analysis</div>
                <div style={{ display:'grid', gridTemplateColumns:'repeat(3,1fr)', gap:14, marginBottom:16 }}>
                  {[
                    ['Dominant Emotion', nlp.dominantEmotion || '—',  '#f1f5f9'],
                    ['Risk Keywords',    nlp.riskKeywordCount ?? '—',  (nlp.riskKeywordCount||0)>0?'#f87171':'#4ade80'],
                    ['Hopelessness',     nlp.hopelessnessScore != null ? (nlp.hopelessnessScore*100).toFixed(0)+'%' : '—', '#f1f5f9'],
                  ].map(([l,v,c])=>(
                    <div key={l} style={{ background:'#050912', border:'1px solid #0f1f35', borderRadius:9, padding:14 }}>
                      <div style={s.metaLabel}>{l}</div>
                      <div style={{ color:c, fontSize:20, fontWeight:800, textTransform:'capitalize' }}>{v}</div>
                    </div>
                  ))}
                </div>
                {(nlp.cognitiveDistortionTags||[]).length>0 && (
                  <div>
                    <div style={s.metaLabel}>Cognitive Distortions</div>
                    <div style={{ display:'flex', flexWrap:'wrap', gap:6, marginTop:8 }}>
                      {nlp.cognitiveDistortionTags.map(d=>(
                        <span key={d} style={{ background:'#1a1040', color:'#a5b4fc', border:'1px solid #312e81', borderRadius:20, padding:'3px 11px', fontSize:11, fontWeight:600 }}>
                          {d.replace(/_/g,' ')}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

const s = {
  topbar:      { background:'#070e1a', borderBottom:'1px solid #0f1f35', padding:'16px 24px' },
  back:        { background:'none', border:'none', color:'#3b82f6', cursor:'pointer', fontSize:13, padding:0, marginBottom:10, fontFamily:'Inter,sans-serif' },
  title:       { fontSize:20, fontWeight:800, color:'#f1f5f9', letterSpacing:'-.4px', marginBottom:4 },
  sub:         { color:'#1e3a5f', fontSize:12, fontWeight:500 },
  card:        { background:'#070e1a', border:'1px solid #0f1f35', borderRadius:14, padding:24, marginBottom:16, position:'relative', overflow:'hidden' },
  cardGlow:    { position:'absolute', top:-40, right:-40, width:180, height:180, borderRadius:'50%', background:'#2563eb', opacity:.04, filter:'blur(50px)' },
  cardTitle:   { fontSize:13, fontWeight:700, color:'#f1f5f9', marginBottom:16, textTransform:'uppercase', letterSpacing:'.05em' },
  error:       { background:'#1a0505', color:'#fca5a5', border:'1px solid #3d1010', borderRadius:9, padding:'10px 14px', marginBottom:16, fontSize:13 },
  label:       { display:'block', color:'#334155', fontSize:11, marginBottom:8, fontWeight:600, textTransform:'uppercase', letterSpacing:'.05em' },
  textarea:    { width:'100%', padding:14, borderRadius:9, border:'1px solid #0f1f35', background:'#050912', color:'#f1f5f9', fontSize:13, resize:'vertical', boxSizing:'border-box', outline:'none', lineHeight:1.7, marginBottom:22, fontFamily:'Inter,sans-serif' },
  ratingBtn:   { width:44, height:44, borderRadius:8, border:'1px solid #0f1f35', background:'#050912', color:'#334155', fontSize:15, fontWeight:700, cursor:'pointer' },
  submitBtn:   { width:'100%', padding:14, background:'linear-gradient(135deg,#2563eb,#4f46e5)', color:'#fff', border:'none', borderRadius:9, fontWeight:700, fontSize:14, cursor:'pointer', boxShadow:'0 0 24px #2563eb33', letterSpacing:'.01em' },
  metaLabel:   { color:'#334155', fontSize:11, fontWeight:600, textTransform:'uppercase', letterSpacing:'.05em', marginBottom:4 },
  alertBanner: { background:'#1a0505', color:'#fca5a5', border:'1px solid #3d1010', borderRadius:8, padding:'10px 14px', fontSize:13, fontWeight:500 },
  btnPrimary:  { background:'linear-gradient(135deg,#2563eb,#4f46e5)', color:'#fff', border:'none', borderRadius:8, padding:'9px 18px', fontWeight:700, cursor:'pointer', fontSize:13 },
  btnSecondary:{ background:'#0a1628', color:'#334155', border:'1px solid #0f1f35', borderRadius:8, padding:'9px 18px', fontWeight:700, cursor:'pointer', fontSize:13 },
};