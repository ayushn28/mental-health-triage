import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { login as loginApi } from '../api';
import { useAuth } from '../context/AuthContext';

export default function Login() {
  const [form,    setForm]    = useState({ email:'', password:'' });
  const [error,   setError]   = useState('');
  const [loading, setLoading] = useState(false);
  const { login }             = useAuth();
  const navigate              = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault(); setError(''); setLoading(true);
    try {
      const res = await loginApi(form);
      login(res.data.token, res.data.data);
      navigate('/dashboard');
    } catch(err) {
      setError(err.response?.data?.message || 'Invalid credentials');
    } finally { setLoading(false); }
  };

  return (
    <div style={s.page}>
      <div style={s.glowBlue} />
      <div style={s.glowPurple} />
      <div style={s.card}>
        <div style={s.logo}>🧠</div>
        <h1 style={s.title}>MindBridge</h1>
        <p style={s.subtitle}>Clinical Triage Assistant</p>
        {error && <div style={s.error}>{error}</div>}
        <form onSubmit={handleSubmit}>
          <label style={s.label}>Email Address</label>
          <input style={s.input} type="email" placeholder="you@ngo.org"
            value={form.email} onChange={e=>setForm({...form,email:e.target.value})} required />
          <label style={s.label}>Password</label>
          <input style={s.input} type="password" placeholder="••••••••"
            value={form.password} onChange={e=>setForm({...form,password:e.target.value})} required />
          <button style={{ ...s.btn, opacity:loading?.7:1 }} type="submit" disabled={loading}>
            {loading ? 'Signing in...' : 'Sign In →'}
          </button>
        </form>
        <div style={s.footer}>
          New counselor?{' '}
          <Link to="/register" style={{ color:'#3b82f6', fontWeight:600, textDecoration:'none' }}>Create an account</Link>
        </div>
        <div style={s.secNote}>Secure · NGO use only · Data is private</div>
      </div>
    </div>
  );
}

const s = {
  page:       { minHeight:'100vh', background:'#050912', display:'flex', alignItems:'center', justifyContent:'center', position:'relative', overflow:'hidden' },
  glowBlue:   { position:'absolute', width:500, height:500, borderRadius:'50%', background:'#1d4ed8', opacity:.06, filter:'blur(100px)', top:'-20%', left:'-10%' },
  glowPurple: { position:'absolute', width:400, height:400, borderRadius:'50%', background:'#7c3aed', opacity:.06, filter:'blur(100px)', bottom:'-10%', right:'-5%' },
  card:       { background:'#070e1a', border:'1px solid #0f1f35', borderRadius:18, padding:'44px 40px', width:'100%', maxWidth:400, textAlign:'center', position:'relative', zIndex:1, boxShadow:'0 0 60px #0f1f3588' },
  logo:       { width:56, height:56, background:'linear-gradient(135deg,#2563eb,#7c3aed)', borderRadius:14, display:'flex', alignItems:'center', justifyContent:'center', fontSize:26, margin:'0 auto 16px', boxShadow:'0 0 24px #2563eb55' },
  title:      { color:'#f1f5f9', fontSize:26, fontWeight:800, margin:'0 0 4px', letterSpacing:'-.5px' },
  subtitle:   { color:'#334155', fontSize:13, marginBottom:32, fontWeight:500 },
  error:      { background:'#1a0505', color:'#fca5a5', border:'1px solid #3d1010', borderRadius:9, padding:'10px 14px', marginBottom:18, fontSize:13, textAlign:'left' },
  label:      { display:'block', color:'#334155', fontSize:11, marginBottom:6, fontWeight:600, textAlign:'left', textTransform:'uppercase', letterSpacing:'.05em' },
  input:      { width:'100%', padding:'11px 14px', borderRadius:9, border:'1px solid #0f1f35', background:'#050912', color:'#f1f5f9', fontSize:14, marginBottom:16, outline:'none', boxSizing:'border-box', fontFamily:'Inter,sans-serif' },
  btn:        { width:'100%', padding:13, background:'linear-gradient(135deg,#2563eb,#4f46e5)', color:'#fff', fontWeight:700, fontSize:15, border:'none', borderRadius:9, cursor:'pointer', marginTop:4, boxShadow:'0 0 24px #2563eb44', letterSpacing:'.01em', fontFamily:'Inter,sans-serif' },
  footer:     { color:'#334155', fontSize:13, marginTop:20, fontWeight:500 },
  secNote:    { color:'#1e3a5f', fontSize:11, marginTop:14, fontWeight:500 },
};