import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const NAV = [
  { label:'Overview', items:[
    { icon:'▦', text:'Dashboard',    path:'/dashboard'  },
    { icon:'👤', text:'Patients',     path:'/patients'   },
    { icon:'📝', text:'Sessions',     path:'/sessions'   },
  ]},
  { label:'Monitoring', items:[
    { icon:'🔔', text:'Alerts',       path:'/alerts',  badge:true },
    { icon:'📈', text:'Reports',      path:'/reports'    },
  ]},
  { label:'Tools', items:[
    { icon:'🤖', text:'Ask AI (RAG)', path:'/rag'         },
    { icon:'⚙️', text:'Settings',    path:'/settings'   },
  ]},
];

export default function Sidebar({ alertCount = 0 }) {
  const { user, logout } = useAuth();
  const navigate         = useNavigate();
  const location         = useLocation();
  const initials = user?.name?.split(' ').map(w=>w[0]).join('').slice(0,2).toUpperCase()||'U';

  return (
    <aside style={s.sb}>
      <div style={s.brand}>
        <div style={s.logo}>🧠</div>
        <div>
          <div style={s.appName}>MindBridge</div>
          <div style={s.tagline}>Clinical Triage Assistant</div>
        </div>
      </div>
      <nav style={s.nav}>
        {NAV.map(group=>(
          <div key={group.label}>
            <div style={s.groupLabel}>{group.label}</div>
            {group.items.map(item=>{
              const active = location.pathname===item.path ||
                (item.path!=='/dashboard' && location.pathname.startsWith(item.path));
              return (
                <div key={item.path}
                  style={{ ...s.item, ...(active?s.itemActive:{}) }}
                  onClick={()=>navigate(item.path)}>
                  <span style={s.ico}>{item.icon}</span>
                  {item.text}
                  {item.badge && alertCount>0 && <span style={s.badge}>{alertCount}</span>}
                  {active && <span style={s.activeLine}/>}
                </div>
              );
            })}
          </div>
        ))}
      </nav>
      <div style={s.user}>
        <div style={s.avatar}>{initials}</div>
        <div style={{ flex:1, minWidth:0 }}>
          <div style={s.uname}>{user?.name}</div>
          <div style={s.urole}>{user?.role} · {user?.organization||'NGO'}</div>
        </div>
        <div style={s.onlineDot} title="Online"/>
      </div>
    </aside>
  );
}

const s = {
  sb:         { width:218, background:'#050912', borderRight:'1px solid #0f1f35', display:'flex', flexDirection:'column', flexShrink:0 },
  brand:      { padding:'20px 16px 18px', display:'flex', alignItems:'center', gap:11, borderBottom:'1px solid #0f1f35' },
  logo:       { width:34, height:34, background:'linear-gradient(135deg,#2563eb,#7c3aed)', borderRadius:9, display:'flex', alignItems:'center', justifyContent:'center', fontSize:18, boxShadow:'0 0 18px #2563eb44', flexShrink:0 },
  appName:    { fontSize:15, fontWeight:800, color:'#f1f5f9', letterSpacing:'-.4px' },
  tagline:    { fontSize:10, color:'#334155', marginTop:1, fontWeight:500 },
  nav:        { flex:1, padding:'14px 10px', overflowY:'auto' },
  groupLabel: { fontSize:9, fontWeight:700, color:'#1e3a5f', letterSpacing:'.1em', textTransform:'uppercase', padding:'0 8px', margin:'14px 0 5px' },
  item:       { display:'flex', alignItems:'center', gap:9, padding:'9px 10px', borderRadius:8, color:'#334155', fontSize:12.5, fontWeight:500, marginBottom:2, cursor:'pointer', position:'relative', transition:'all .15s' },
  itemActive: { background:'linear-gradient(90deg,#0f2d5c,#0d1827)', color:'#60a5fa', border:'1px solid #1e3a5f' },
  activeLine: { position:'absolute', left:-1, top:'20%', height:'60%', width:3, background:'#3b82f6', borderRadius:'0 3px 3px 0' },
  ico:        { fontSize:15, width:20, textAlign:'center', flexShrink:0 },
  badge:      { marginLeft:'auto', background:'#ef4444', color:'#fff', borderRadius:10, padding:'1px 6px', fontSize:9, fontWeight:800, boxShadow:'0 0 8px #ef444466' },
  user:       { padding:'12px 14px', borderTop:'1px solid #0f1f35', display:'flex', alignItems:'center', gap:10 },
  avatar:     { width:34, height:34, borderRadius:'50%', background:'linear-gradient(135deg,#1d4ed8,#7c3aed)', display:'flex', alignItems:'center', justifyContent:'center', fontSize:12, fontWeight:800, color:'#fff', flexShrink:0, boxShadow:'0 0 12px #1d4ed855' },
  uname:      { color:'#cbd5e1', fontWeight:600, fontSize:12, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' },
  urole:      { color:'#334155', fontSize:10, fontWeight:500, marginTop:1, textTransform:'capitalize' },
  onlineDot:  { width:7, height:7, background:'#22c55e', borderRadius:'50%', boxShadow:'0 0 6px #22c55e', flexShrink:0 },
};