import { useAuth } from '../context/AuthContext';
import Sidebar from '../components/Sidebar';
import { useNavigate } from 'react-router-dom';

export default function SettingsPage() {
  const { user, logout } = useAuth();
  const navigate         = useNavigate();

  return (
    <div style={{ display:'flex', minHeight:'100vh', background:'#050912', fontFamily:'Inter,sans-serif' }}>
      <Sidebar />
      <main style={{ flex:1, overflowY:'auto' }}>
        <div style={s.topbar}>
          <div style={s.title}>Settings</div>
          <div style={s.sub}>Manage your account and system configuration</div>
        </div>
        <div style={{ maxWidth:640, margin:'0 auto', padding:'28px 24px' }}>

          {/* Profile */}
          <div style={s.card}>
            <div style={s.cardTitle}>Account Profile</div>
            <div style={{ display:'flex', alignItems:'center', gap:16, marginBottom:20 }}>
              <div style={s.avatar}>{user?.name?.split(' ').map(w=>w[0]).join('').slice(0,2).toUpperCase()}</div>
              <div>
                <div style={{ color:'#f1f5f9', fontWeight:700, fontSize:16 }}>{user?.name}</div>
                <div style={{ color:'#334155', fontSize:13 }}>{user?.email}</div>
                <div style={{ color:'#60a5fa', fontSize:12, fontWeight:600, textTransform:'capitalize', marginTop:2 }}>{user?.role} · {user?.organization}</div>
              </div>
            </div>
          </div>

          {/* Services status */}
          <div style={s.card}>
            <div style={s.cardTitle}>Service Status</div>
            {[
              { name:'MERN Backend',    port:5000, color:'#22c55e' },
              { name:'ML Service',      port:8000, color:'#22c55e' },
              { name:'RAG Agent',       port:8001, color:'#22c55e' },
              { name:'MongoDB',         port:27017,color:'#22c55e' },
            ].map(svc=>(
              <div key={svc.name} style={{ display:'flex', justifyContent:'space-between', alignItems:'center', padding:'12px 0', borderBottom:'1px solid #0f1f35' }}>
                <div>
                  <div style={{ color:'#f1f5f9', fontWeight:600, fontSize:13 }}>{svc.name}</div>
                  <div style={{ color:'#334155', fontSize:11 }}>localhost:{svc.port}</div>
                </div>
                <div style={{ display:'flex', alignItems:'center', gap:6, background:'#031408', border:'1px solid #0a3318', borderRadius:20, padding:'3px 10px' }}>
                  <div style={{ width:6, height:6, borderRadius:'50%', background:svc.color, boxShadow:`0 0 6px ${svc.color}` }} />
                  <span style={{ color:'#4ade80', fontSize:11, fontWeight:700 }}>Running</span>
                </div>
              </div>
            ))}
          </div>

          {/* Groq model */}
          <div style={s.card}>
            <div style={s.cardTitle}>AI Configuration</div>
            <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', padding:'12px 0' }}>
              <div>
                <div style={{ color:'#f1f5f9', fontWeight:600, fontSize:13 }}>LLM Model</div>
                <div style={{ color:'#334155', fontSize:11 }}>Used for RAG clinical decision support</div>
              </div>
              <div style={{ background:'#0a1f3d', border:'1px solid #1e3a5f', borderRadius:7, padding:'4px 12px', color:'#60a5fa', fontSize:12, fontWeight:600 }}>
                llama-3.3-70b-versatile
              </div>
            </div>
            <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', padding:'12px 0', borderTop:'1px solid #0f1f35' }}>
              <div>
                <div style={{ color:'#f1f5f9', fontWeight:600, fontSize:13 }}>Vector Store</div>
                <div style={{ color:'#334155', fontSize:11 }}>Clinical knowledge base index</div>
              </div>
              <div style={{ background:'#031408', border:'1px solid #0a3318', borderRadius:7, padding:'4px 12px', color:'#4ade80', fontSize:12, fontWeight:600 }}>
                FAISS · 24 chunks
              </div>
            </div>
          </div>

          {/* Sign out */}
          <button style={s.signOutBtn} onClick={()=>{ logout(); navigate('/'); }}>
            Sign Out
          </button>
        </div>
      </main>
    </div>
  );
}

const s = {
  topbar:     { padding:'14px 24px', borderBottom:'1px solid #0f1f35', background:'#050912' },
  title:      { fontSize:17, fontWeight:800, color:'#f1f5f9', letterSpacing:'-.4px' },
  sub:        { color:'#1e3a5f', fontSize:11, marginTop:2, fontWeight:500 },
  card:       { background:'#070e1a', border:'1px solid #0f1f35', borderRadius:14, padding:22, marginBottom:16 },
  cardTitle:  { fontSize:11, fontWeight:700, color:'#334155', textTransform:'uppercase', letterSpacing:'.07em', marginBottom:16 },
  avatar:     { width:52, height:52, borderRadius:'50%', background:'linear-gradient(135deg,#1d4ed8,#7c3aed)', display:'flex', alignItems:'center', justifyContent:'center', fontSize:18, fontWeight:800, color:'#fff', boxShadow:'0 0 16px #1d4ed855', flexShrink:0 },
  signOutBtn: { width:'100%', padding:12, background:'#1a0505', color:'#fca5a5', border:'1px solid #3d1010', borderRadius:9, fontWeight:700, cursor:'pointer', fontSize:14, fontFamily:'Inter,sans-serif' },
};