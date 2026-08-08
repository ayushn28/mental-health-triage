import { useState } from 'react';
import { ragQuery } from '../api';

const EXAMPLES = [
  'What CBT technique works for an adolescent with panic attacks who hasn\'t responded to breathing exercises?',
  'What are the signs I should escalate this patient to a psychiatrist?',
  'What DBT skills help with emotional dysregulation in this case?',
  'How should I approach safety planning given the current risk level?',
];

export default function RAGChat({ patientId }) {
  const [query,    setQuery]    = useState('');
  const [messages, setMessages] = useState([]);
  const [loading,  setLoading]  = useState(false);
  const [error,    setError]    = useState('');

  const send = async (q) => {
    const question = q || query;
    if (!question.trim()) return;
    setError(''); setQuery('');
    setMessages(p=>[...p,{role:'counselor',text:question}]);
    setLoading(true);
    try {
      const res = await ragQuery(patientId, question);
      setMessages(p=>[...p,{ role:'ai', text:res.data.answer, chunks:res.data.retrieved_chunks, model:res.data.model_used }]);
    } catch(err){
      setError(err.response?.data?.detail||'RAG service unavailable. Ensure it\'s running on port 8001.');
    } finally { setLoading(false); }
  };

  return (
    <div style={s.container}>
      <div style={s.header}>
        <div style={s.headerLeft}>
          <div style={s.aiIcon}>🤖</div>
          <div>
            <div style={s.headerTitle}>Clinical Decision Support</div>
            <div style={s.headerSub}>Answers grounded in this patient's history + DSM-5 / CBT literature via Groq LLaMA3</div>
          </div>
        </div>
      </div>

      {messages.length===0 && (
        <div style={s.examples}>
          <div style={s.examplesTitle}>Try asking:</div>
          <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:8 }}>
            {EXAMPLES.map((q,i)=>(
              <button key={i} style={s.exampleBtn} onClick={()=>send(q)}>{q}</button>
            ))}
          </div>
        </div>
      )}

      <div style={s.messages}>
        {messages.map((m,i)=>(
          <div key={i} style={m.role==='counselor'?s.userMsg:s.aiMsg}>
            <div style={s.msgRole}>{m.role==='counselor'?'👤 You':'🤖 AI Assistant'}</div>
            <div style={s.msgText}>{m.text}</div>
            {m.chunks?.length>0 && (
              <details style={{ marginTop:12 }}>
                <summary style={{ color:'#1e3a5f', fontSize:11, cursor:'pointer', fontWeight:600 }}>
                  📚 Retrieved knowledge chunks ({m.chunks.length})
                </summary>
                <div style={{ marginTop:8 }}>
                  {m.chunks.map((c,ci)=>(
                    <div key={ci} style={{ background:'#070e1a', border:'1px solid #0f1f35', borderRadius:7, padding:'8px 10px', fontSize:11, color:'#334155', marginBottom:6, lineHeight:1.6 }}>{c}</div>
                  ))}
                </div>
              </details>
            )}
            {m.model && <div style={{ color:'#0f1f35', fontSize:10, marginTop:8, fontWeight:500 }}>via {m.model}</div>}
          </div>
        ))}
        {loading && (
          <div style={s.aiMsg}>
            <div style={s.msgRole}>🤖 AI Assistant</div>
            <div style={{ display:'flex', gap:5, padding:'4px 0' }}>
              {[0,1,2].map(i=><span key={i} style={{ width:7, height:7, background:'#2563eb', borderRadius:'50%', display:'inline-block' }} />)}
            </div>
          </div>
        )}
      </div>

      {error && <div style={s.error}>{error}</div>}

      <div style={s.inputRow}>
        <textarea style={s.input} rows={2}
          placeholder="Ask a clinical question about this patient..."
          value={query} onChange={e=>setQuery(e.target.value)}
          onKeyDown={e=>{ if(e.key==='Enter'&&!e.shiftKey){ e.preventDefault(); send(); } }} />
        <button style={{ ...s.sendBtn, opacity:(!query.trim()||loading)?.5:1 }}
          onClick={()=>send()} disabled={!query.trim()||loading}>Send</button>
      </div>
      <div style={{ color:'#0f1f35', fontSize:11, marginTop:6, fontWeight:500 }}>Press Enter to send · Shift+Enter for new line</div>
    </div>
  );
}

const s = {
  container:    { background:'#070e1a', border:'1px solid #0f1f35', borderRadius:14, padding:24 },
  header:       { display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:22, paddingBottom:16, borderBottom:'1px solid #0f1f35' },
  headerLeft:   { display:'flex', alignItems:'center', gap:12 },
  aiIcon:       { width:40, height:40, borderRadius:10, background:'linear-gradient(135deg,#2563eb,#7c3aed)', display:'flex', alignItems:'center', justifyContent:'center', fontSize:20, boxShadow:'0 0 16px #2563eb44' },
  headerTitle:  { fontSize:15, fontWeight:800, color:'#f1f5f9', letterSpacing:'-.3px' },
  headerSub:    { color:'#334155', fontSize:11, fontWeight:500, marginTop:2 },
  examples:     { marginBottom:22 },
  examplesTitle:{ color:'#1e3a5f', fontSize:11, fontWeight:600, textTransform:'uppercase', letterSpacing:'.07em', marginBottom:10 },
  exampleBtn:   { background:'#050912', border:'1px solid #0f1f35', color:'#334155', borderRadius:9, padding:'10px 12px', fontSize:12, cursor:'pointer', textAlign:'left', lineHeight:1.5, fontWeight:500, fontFamily:'Inter,sans-serif' },
  messages:     { marginBottom:18, maxHeight:420, overflowY:'auto' },
  userMsg:      { background:'linear-gradient(135deg,#0f2d5c,#1e3a5f)', border:'1px solid #1e3a5f', borderRadius:10, padding:'12px 16px', marginBottom:10 },
  aiMsg:        { background:'#050912', border:'1px solid #0f1f35', borderRadius:10, padding:'12px 16px', marginBottom:10 },
  msgRole:      { fontSize:11, color:'#334155', marginBottom:6, fontWeight:700, textTransform:'uppercase', letterSpacing:'.05em' },
  msgText:      { color:'#e2e8f0', fontSize:13, lineHeight:1.75, whiteSpace:'pre-wrap' },
  error:        { background:'#1a0505', color:'#fca5a5', border:'1px solid #3d1010', borderRadius:8, padding:'10px 14px', marginBottom:12, fontSize:13 },
  inputRow:     { display:'flex', gap:10 },
  input:        { flex:1, padding:'10px 14px', borderRadius:9, border:'1px solid #0f1f35', background:'#050912', color:'#f1f5f9', fontSize:13, resize:'none', outline:'none', boxSizing:'border-box', fontFamily:'Inter,sans-serif', lineHeight:1.6 },
  sendBtn:      { background:'linear-gradient(135deg,#2563eb,#4f46e5)', color:'#fff', border:'none', borderRadius:9, padding:'0 20px', fontWeight:700, cursor:'pointer', fontSize:13, boxShadow:'0 0 16px #2563eb33' },
};