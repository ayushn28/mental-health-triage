import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { register as registerApi } from '../api';
import { useAuth } from '../context/AuthContext';

export default function Register() {
  const [form,    setForm]    = useState({ name:'', email:'', password:'', confirmPassword:'', role:'counselor', organization:'' });
  const [error,   setError]   = useState('');
  const [loading, setLoading] = useState(false);
  const { login }             = useAuth();
  const navigate              = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (form.password !== form.confirmPassword) {
      setError('Passwords do not match'); return;
    }
    if (form.password.length < 6) {
      setError('Password must be at least 6 characters'); return;
    }
    setLoading(true);
    try {
      const res = await registerApi({
        name:         form.name,
        email:        form.email,
        password:     form.password,
        role:         form.role,
        organization: form.organization,
      });
      login(res.data.token, res.data.data);
      navigate('/dashboard');
    } catch(err) {
      setError(err.response?.data?.message || 'Registration failed');
    } finally { setLoading(false); }
  };

  return (
    <div style={s.page}>
      <div style={s.glowBlue} />
      <div style={s.glowPurple} />

      <div style={s.card}>
        <div style={s.logo}>🧠</div>
        <h1 style={s.title}>Create Account</h1>
        <p style={s.subtitle}>MindBridge Clinical Triage Assistant</p>

        {error && <div style={s.error}>{error}</div>}

        <form onSubmit={handleSubmit}>
          {/* Name */}
          <label style={s.label}>Full Name</label>
          <input style={s.input} type="text" placeholder="Dr. Priya Sharma"
            value={form.name} onChange={e=>setForm({...form,name:e.target.value})} required />

          {/* Email */}
          <label style={s.label}>Email Address</label>
          <input style={s.input} type="email" placeholder="you@ngo.org"
            value={form.email} onChange={e=>setForm({...form,email:e.target.value})} required />

          {/* Organization */}
          <label style={s.label}>Organization</label>
          <input style={s.input} type="text" placeholder="MindBridge NGO"
            value={form.organization} onChange={e=>setForm({...form,organization:e.target.value})} />

          {/* Role */}
          <label style={s.label}>Role</label>
          <div style={s.roleGrid}>
            {[
              { val:'counselor',  icon:'👤', label:'Counselor',  desc:'Manage own patients & sessions' },
              { val:'supervisor', icon:'🔍', label:'Supervisor', desc:'View all cases, receive alerts'  },
            ].map(r=>(
              <div key={r.val}
                style={{ ...s.roleCard, ...(form.role===r.val ? s.roleActive : {}) }}
                onClick={()=>setForm({...form,role:r.val})}>
                <div style={s.roleIcon}>{r.icon}</div>
                <div style={{ ...s.roleLabel, color: form.role===r.val?'#60a5fa':'#94a3b8' }}>{r.label}</div>
                <div style={s.roleDesc}>{r.desc}</div>
              </div>
            ))}
          </div>

          {/* Password */}
          <label style={s.label}>Password</label>
          <input style={s.input} type="password" placeholder="Min. 6 characters"
            value={form.password} onChange={e=>setForm({...form,password:e.target.value})} required />

          {/* Confirm Password */}
          <label style={s.label}>Confirm Password</label>
          <input style={{ ...s.input, marginBottom:24 }} type="password" placeholder="Re-enter password"
            value={form.confirmPassword} onChange={e=>setForm({...form,confirmPassword:e.target.value})} required />

          <button style={{ ...s.btn, opacity:loading?.7:1 }} type="submit" disabled={loading}>
            {loading ? 'Creating account...' : 'Create Account →'}
          </button>
        </form>

        <div style={s.footer}>
          Already have an account?{' '}
          <Link to="/" style={{ color:'#3b82f6', fontWeight:600, textDecoration:'none' }}>Sign In</Link>
        </div>
      </div>
    </div>
  );
}

const s = {
  page:       { minHeight:'100vh', background:'#050912', display:'flex', alignItems:'center', justifyContent:'center', position:'relative', overflow:'hidden', padding:'24px 16px' },
  glowBlue:   { position:'absolute', width:500, height:500, borderRadius:'50%', background:'#1d4ed8', opacity:.06, filter:'blur(100px)', top:'-20%', left:'-10%' },
  glowPurple: { position:'absolute', width:400, height:400, borderRadius:'50%', background:'#7c3aed', opacity:.06, filter:'blur(100px)', bottom:'-10%', right:'-5%' },
  card:       { background:'#070e1a', border:'1px solid #0f1f35', borderRadius:18, padding:'40px 36px', width:'100%', maxWidth:460, position:'relative', zIndex:1, boxShadow:'0 0 60px #0f1f3588' },
  logo:       { width:48, height:48, background:'linear-gradient(135deg,#2563eb,#7c3aed)', borderRadius:12, display:'flex', alignItems:'center', justifyContent:'center', fontSize:22, margin:'0 auto 14px', boxShadow:'0 0 20px #2563eb55' },
  title:      { color:'#f1f5f9', fontSize:22, fontWeight:800, margin:'0 0 4px', letterSpacing:'-.4px', textAlign:'center' },
  subtitle:   { color:'#334155', fontSize:13, marginBottom:26, fontWeight:500, textAlign:'center' },
  error:      { background:'#1a0505', color:'#fca5a5', border:'1px solid #3d1010', borderRadius:9, padding:'10px 14px', marginBottom:18, fontSize:13 },
  label:      { display:'block', color:'#334155', fontSize:11, marginBottom:6, fontWeight:600, textTransform:'uppercase', letterSpacing:'.05em' },
  input:      { width:'100%', padding:'10px 14px', borderRadius:9, border:'1px solid #0f1f35', background:'#050912', color:'#f1f5f9', fontSize:13, marginBottom:14, outline:'none', boxSizing:'border-box', fontFamily:'Inter,sans-serif' },
  roleGrid:   { display:'grid', gridTemplateColumns:'1fr 1fr', gap:8, marginBottom:14 },
  roleCard:   { background:'#050912', border:'1px solid #0f1f35', borderRadius:9, padding:'12px 10px', cursor:'pointer', textAlign:'center', transition:'.15s' },
  roleActive: { background:'#0a1f3d', border:'1px solid #1e3a5f', boxShadow:'0 0 12px #1d4ed822' },
  roleIcon:   { fontSize:20, marginBottom:5 },
  roleLabel:  { fontWeight:700, fontSize:13, marginBottom:3 },
  roleDesc:   { color:'#1e3a5f', fontSize:10, fontWeight:500, lineHeight:1.4 },
  btn:        { width:'100%', padding:13, background:'linear-gradient(135deg,#2563eb,#4f46e5)', color:'#fff', fontWeight:700, fontSize:14, border:'none', borderRadius:9, cursor:'pointer', boxShadow:'0 0 24px #2563eb44', letterSpacing:'.01em', fontFamily:'Inter,sans-serif' },
  footer:     { color:'#334155', fontSize:13, marginTop:20, textAlign:'center', fontWeight:500 },
};