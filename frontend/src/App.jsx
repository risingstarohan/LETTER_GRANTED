import React, { useEffect, useState } from 'react'

const API = import.meta.env.VITE_API_URL || 'http://localhost:8080'
const blank = { letterId: '', recipientName: '', title: '', designation: '', body: '' }

function App() {
  const [page, setPage] = useState(location.pathname.startsWith('/admin') ? 'admin' : 'lookup')
  const [letterId, setLetterId] = useState('')
  const [letter, setLetter] = useState(null)
  const [error, setError] = useState('')
  const [token, setToken] = useState(sessionStorage.getItem('adminToken') || '')
  const [username, setUsername] = useState('admin')
  const [password, setPassword] = useState('')
  const [letters, setLetters] = useState([])
  const [form, setForm] = useState(blank)
  const [pdf, setPdf] = useState(null)
  const [mode, setMode] = useState('generate')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    const onPop = () => setPage(location.pathname.startsWith('/admin') ? 'admin' : 'lookup')
    addEventListener('popstate', onPop)
    return () => removeEventListener('popstate', onPop)
  }, [])

  function navigate(next) {
    history.pushState({}, '', next === 'admin' ? '/admin' : '/')
    setPage(next); setError(''); setNotice('')
  }
  async function request(path, options = {}, auth = false) {
    const headers = { ...(options.headers || {}) }
    if (auth && token) headers.Authorization = `Bearer ${token}`
    const response = await fetch(`${API}${path}`, { ...options, headers })
    if (!response.ok) {
      let message = 'Something went wrong'
      try { const body = await response.json(); message = body.detail || body.message || body.error || message } catch {}
      throw new Error(message)
    }
    if (response.status === 204) return null
    const type = response.headers.get('content-type') || ''
    return type.includes('application/pdf') ? response.blob() : response.json()
  }
  async function lookup(e) {
    e?.preventDefault(); setError(''); setLetter(null)
    if (!letterId.trim()) return setError('Please enter your letter ID.')
    try { setLetter(await request(`/api/public/letters/${encodeURIComponent(letterId.trim())}`)) }
    catch (err) { setError(err.message || 'No letter found for this ID.') }
  }
  async function login(e) {
    e.preventDefault(); setError('')
    try {
      const result = await request('/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username, password }) })
      sessionStorage.setItem('adminToken', result.token); setToken(result.token); setPassword(''); setNotice('Signed in successfully.')
    } catch (err) { setError(err.message) }
  }
  async function loadLetters() {
    try { setLetters(await request('/api/admin/letters', {}, true)) }
    catch (err) { setError(err.message); if (err.message.toLowerCase().includes('token')) logout() }
  }
  useEffect(() => { if (page === 'admin' && token) loadLetters() }, [page, token])
  function logout() { sessionStorage.removeItem('adminToken'); setToken(''); setLetters([]); setNotice('You have signed out.') }
  async function saveLetter(e) {
    e.preventDefault(); setError(''); setNotice('')
    try {
      if (mode === 'upload') {
        if (!pdf) throw new Error('Choose a PDF file first.')
        const data = new FormData()
        Object.entries({ letterId: form.letterId, recipientName: form.recipientName, title: form.title, designation: form.designation, description: form.body }).forEach(([k,v]) => data.append(k, v))
        data.append('file', pdf)
        await request('/api/admin/letters/upload', { method: 'POST', body: data }, true)
      } else {
        await request('/api/admin/letters/generate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(form) }, true)
      }
      setNotice(`Letter ${form.letterId} registered successfully.`); setForm(blank); setPdf(null); await loadLetters()
    } catch (err) { setError(err.message) }
  }
  async function removeLetter(item) {
    if (!confirm(`Delete letter ${item.letterId}? This cannot be undone.`)) return
    try { await request(`/api/admin/letters/${item.id}`, { method: 'DELETE' }, true); setNotice(`${item.letterId} deleted.`); await loadLetters() }
    catch (err) { setError(err.message) }
  }
  const pdfUrl = (id, download = false) => `${API}/api/public/letters/${encodeURIComponent(id)}/pdf${download ? '?download=true' : ''}`

  return <div className="app-shell">
    <header className="topbar"><button className="brand" onClick={() => navigate('lookup')}><span className="brand-icon">L</span><span>Letter<span className="brand-light">Vault</span><small>OFFICIAL DOCUMENT PORTAL</small></span></button><nav><button className={page === 'lookup' ? 'nav-active' : ''} onClick={() => navigate('lookup')}>Find a letter</button><button className={page === 'admin' ? 'nav-active' : ''} onClick={() => navigate('admin')}>Admin panel</button></nav></header>
    <main>
      {page === 'lookup' ? <section className="lookup-page">
        <div className="eyebrow"><span className="dot"/> SECURE DOCUMENT ACCESS</div>
        <h1>Your letter.<br/><span>One unique ID.</span></h1>
        <p className="hero-copy">Enter the letter ID provided to you to find, view, and download your official document.</p>
        <form className="lookup-card" onSubmit={lookup}>
          <label htmlFor="letter-id">LETTER IDENTIFICATION NUMBER</label>
          <div className="search-row"><span className="search-symbol">⌕</span><input id="letter-id" placeholder="e.g. ECO-2026-001" value={letterId} onChange={e => setLetterId(e.target.value)} autoComplete="off"/><button className="primary" type="submit">Find letter <span>→</span></button></div>
          <div className="hint"><span>ⓘ</span> IDs are assigned by the issuing administrator. Check your ID carefully.</div>
          {error && <div className="alert">{error}</div>}
        </form>
        {letter && <section className="result-card"><div className="result-head"><div className="success-icon">✓</div><div><strong>Letter found</strong><p>Your document is registered and available.</p></div><span className="status">REGISTERED</span></div><div className="result-details"><div><small>LETTER ID</small><strong>{letter.letterId}</strong></div><div><small>RECIPIENT</small><strong>{letter.recipientName}</strong></div><div><small>DOCUMENT</small><strong>{letter.title}</strong></div>{letter.designation && <div><small>DESIGNATION</small><strong>{letter.designation}</strong></div>}</div><div className="result-actions"><a className="primary link-button" href={pdfUrl(letter.letterId)} target="_blank" rel="noreferrer">View PDF ↗</a><a className="secondary link-button" href={pdfUrl(letter.letterId, true)}>↓ Download letter</a></div></section>}
        <div className="trust-row"><div><span>▣</span><strong>Official documents</strong><small>Registered by administrator</small></div><div><span>⌑</span><strong>Unique ID lookup</strong><small>One ID per letter</small></div><div><span>↓</span><strong>Instant access</strong><small>View or download PDF</small></div></div>
      </section> : <section className="admin-page">
        {!token ? <form className="login-card" onSubmit={login}><div className="eyebrow"><span className="dot"/> ADMINISTRATOR ACCESS</div><h1>Welcome back.</h1><p>Sign in to register and manage official letters.</p><label>USERNAME</label><input value={username} onChange={e => setUsername(e.target.value)} required/><label>PASSWORD</label><input type="password" value={password} onChange={e => setPassword(e.target.value)} required/><button className="primary full" type="submit">Sign in →</button>{error && <div className="alert">{error}</div>}<small className="login-note">Use the administrator credentials configured on your server.</small></form> :
        <><div className="admin-heading"><div><div className="eyebrow"><span className="dot"/> ADMIN WORKSPACE</div><h1>Letter dashboard</h1><p>Register unique IDs, create letters, and manage your documents.</p></div><button className="secondary" onClick={logout}>Sign out</button></div>
        <div className="stats"><div><small>TOTAL REGISTERED</small><strong>{letters.length}</strong></div><div><small>PDF DOCUMENTS</small><strong>{letters.length}</strong></div><div><small>REGISTRATION</small><strong className="stat-live">● Active</strong></div></div>
        <section className="admin-card"><div className="section-title"><div><h2>Register a letter</h2><p>Enter your chosen ID and upload a PDF or generate one.</p></div><div className="mode-toggle"><button className={mode === 'generate' ? 'chosen' : ''} onClick={() => setMode('generate')} type="button">Generate PDF</button><button className={mode === 'upload' ? 'chosen' : ''} onClick={() => setMode('upload')} type="button">Upload PDF</button></div></div>
        <form className="letter-form" onSubmit={saveLetter}><div className="field"><label>UNIQUE LETTER ID *</label><input placeholder="ECO-2026-001" value={form.letterId} onChange={e => setForm({...form, letterId:e.target.value})} required pattern="[A-Za-z0-9_-]{3,80}"/><small>3–80 letters, numbers, hyphens or underscores.</small></div><div className="field"><label>RECIPIENT NAME *</label><input placeholder="Full name" value={form.recipientName} onChange={e => setForm({...form, recipientName:e.target.value})} required/></div><div className="field"><label>LETTER TITLE *</label><input placeholder="Official Membership Letter" value={form.title} onChange={e => setForm({...form, title:e.target.value})} required/></div><div className="field"><label>DESIGNATION / ROLE</label><input placeholder="Eco Club Member" value={form.designation} onChange={e => setForm({...form, designation:e.target.value})}/></div><div className="field wide"><label>{mode === 'upload' ? 'PDF FILE *' : 'LETTER BODY *'}</label>{mode === 'upload' ? <input type="file" accept="application/pdf,.pdf" onChange={e => setPdf(e.target.files?.[0] || null)} required/> : <textarea placeholder="Write the letter text here…" value={form.body} onChange={e => setForm({...form, body:e.target.value})} rows="5" required/>}</div><div className="form-footer"><span>🔒 Only signed-in administrators can register letters.</span><button className="primary" type="submit">Register letter <span>→</span></button></div></form></section>
        <section className="admin-card"><div className="section-title"><div><h2>Registered letters</h2><p>Every ID is unique and points to one PDF.</p></div><button className="secondary" onClick={loadLetters}>↻ Refresh</button></div>{letters.length === 0 ? <div className="empty">No letters registered yet. Add your first letter above.</div> : <div className="table-wrap"><table><thead><tr><th>LETTER ID</th><th>RECIPIENT</th><th>TITLE</th><th>REGISTERED</th><th>ACTIONS</th></tr></thead><tbody>{letters.map(item => <tr key={item.id}><td><code>{item.letterId}</code></td><td>{item.recipientName}</td><td>{item.title}</td><td>{new Date(item.createdAt).toLocaleDateString()}</td><td className="actions"><a href={pdfUrl(item.letterId)} target="_blank" rel="noreferrer">View</a><button onClick={() => removeLetter(item)}>Delete</button></td></tr>)}</tbody></table></div>}</section></>}
        {notice && <div className="notice">{notice}</div>}{error && <div className="alert">{error}</div>}
      </section>}
    </main>
    <footer><span>© {new Date().getFullYear()} LetterVault</span><span>Official document access portal <b>•</b> Secure by design</span></footer>
  </div>
}
export default App
