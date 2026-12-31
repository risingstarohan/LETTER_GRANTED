import React, { useEffect, useState } from 'react'

const API = 'https://lettergranted-production.up.railway.app'
const blank = { letterId: '', recipientName: '', title: '', designation: '', domain: '', body: '', category: 'CLUB_MEMBERSHIP' }

function ActionButton({ loading = false, disabled = false, children, ...props }) {
  return <button {...props} disabled={disabled || loading} aria-busy={loading || undefined}>
    {loading && <span className="loading-spinner" aria-hidden="true"/>}{children}
  </button>
}

function App() {
  const [page, setPage] = useState(location.pathname.startsWith('/admin') ? 'admin' : 'lookup')
  const [letterId, setLetterId] = useState('')
  const [letter, setLetter] = useState(null)
  const [error, setError] = useState('')
  const [token, setToken] = useState(sessionStorage.getItem('adminToken') || '')
  const [username, setUsername] = useState(sessionStorage.getItem('adminUsername') || 'admin')
  const [password, setPassword] = useState('')
  const [letters, setLetters] = useState([])
  const [loadingActions, setLoadingActions] = useState({})
  const [categories, setCategories] = useState([])
  const [categoryFilter, setCategoryFilter] = useState('CLUB_MEMBERSHIP')
  const [newCategoryName, setNewCategoryName] = useState('')
  const [form, setForm] = useState(blank)
  const [pdf, setPdf] = useState(null)
  const [mode, setMode] = useState('generate')
  const [notice, setNotice] = useState('')
  const [editing, setEditing] = useState(null)
  const [editPdf, setEditPdf] = useState(null)
  const [credentials, setCredentials] = useState({ currentPassword: '', username: sessionStorage.getItem('adminUsername') || 'admin', newPassword: '', confirmPassword: '' })

  useEffect(() => {
    const onPop = () => setPage(location.pathname.startsWith('/admin') ? 'admin' : 'lookup')
    addEventListener('popstate', onPop)
    return () => removeEventListener('popstate', onPop)
  }, [])

  function navigate(next) {
    history.pushState({}, '', next === 'admin' ? '/admin' : '/')
    setPage(next); setError(''); setNotice('')
  }
  async function withLoading(key, action) {
    if (loadingActions[key]) return
    setLoadingActions(current => ({ ...current, [key]: true }))
    try { return await action() }
    finally {
      setLoadingActions(current => {
        const next = { ...current }
        delete next[key]
        return next
      })
    }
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
    if (!letterId.trim()) return setError('Please enter your document ID.')
    return withLoading('lookup', async () => {
      try { setLetter(await request(`/api/public/letters/${encodeURIComponent(letterId.trim())}`)) }
      catch (err) { setError(err.message || 'No document found for this ID.') }
    })
  }
  async function login(e) {
    e.preventDefault(); setError('')
    return withLoading('login', async () => {
      try {
        const result = await request('/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username, password }) })
        sessionStorage.setItem('adminToken', result.token); sessionStorage.setItem('adminUsername', result.username); setToken(result.token); setUsername(result.username); setPassword(''); setCredentials(current => ({ ...current, username: result.username })); setNotice('Signed in successfully.')
      } catch (err) { setError(err.message) }
    })
  }
  async function updateCredentials(e) {
    e.preventDefault(); setError(''); setNotice('')
    if (credentials.newPassword && credentials.newPassword.length < 8) return setError('New password must be at least 8 characters.')
    if (credentials.newPassword !== credentials.confirmPassword) return setError('New passwords do not match.')
    return withLoading('credentials', async () => {
      try {
        const result = await request('/api/auth/credentials', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ currentPassword: credentials.currentPassword, username: credentials.username, newPassword: credentials.newPassword })
        }, true)
        sessionStorage.setItem('adminToken', result.token); sessionStorage.setItem('adminUsername', result.username)
        setToken(result.token); setUsername(result.username)
        setCredentials({ currentPassword: '', username: result.username, newPassword: '', confirmPassword: '' })
        setNotice('Admin credentials updated.')
      } catch (err) { setError(err.message) }
    })
  }
  async function loadLetters() {
    try {
      const [records, options] = await Promise.all([
        request('/api/admin/letters', {}, true),
        request('/api/admin/categories', {}, true)
      ])
      setLetters(records)
      setCategories(options)
    }
    catch (err) { setError(err.message); if (err.message.toLowerCase().includes('token')) logout() }
  }
  useEffect(() => { if (page === 'admin' && token) loadLetters() }, [page, token])
  function logout() { sessionStorage.removeItem('adminToken'); sessionStorage.removeItem('adminUsername'); setToken(''); setLetters([]); setNotice('You have signed out.') }
  async function saveLetter(e) {
    e.preventDefault(); setError(''); setNotice('')
    return withLoading('register', async () => {
      try {
        if (mode === 'upload') {
          if (!pdf) throw new Error('Choose a PDF file first.')
          const data = new FormData()
          Object.entries({ letterId: form.letterId, recipientName: form.recipientName, title: form.title, designation: form.designation, domain: form.domain, category: form.category, description: form.body }).forEach(([k,v]) => data.append(k, v))
          data.append('file', pdf)
          await request('/api/admin/letters/upload', { method: 'POST', body: data }, true)
        } else {
          await request('/api/admin/letters/generate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(form) }, true)
        }
        setNotice(`Document ${form.letterId} registered successfully.`); setCategoryFilter(form.category); setForm(blank); setPdf(null); await loadLetters()
      } catch (err) { setError(err.message) }
    })
  }
  function startEdit(item) {
    setEditing({ ...item, category: item.category || 'CLUB_MEMBERSHIP', body: item.description || '' })
    setEditPdf(null)
    setError(''); setNotice('')
  }
  async function updateLetter(e) {
    e.preventDefault(); setError(''); setNotice('')
    return withLoading('updateLetter', async () => {
      try {
        const data = new FormData()
        Object.entries({ letterId: editing.letterId, recipientName: editing.recipientName, title: editing.title, designation: editing.designation || '', domain: editing.domain || '', category: editing.category || 'CLUB_MEMBERSHIP', description: editing.body || '' }).forEach(([k,v]) => data.append(k, v))
        if (editPdf) data.append('file', editPdf)
        await request(`/api/admin/letters/${editing.id}`, { method: 'PUT', body: data }, true)
        setEditing(null); setEditPdf(null); setNotice(`Document ${editing.letterId} updated successfully.`); await loadLetters()
      } catch (err) { setError(err.message) }
    })
  }
  async function removeLetter(item) {
    if (!confirm(`Delete document ${item.letterId}? This cannot be undone.`)) return
    return withLoading(`deleteLetter-${item.id}`, async () => {
      try { await request(`/api/admin/letters/${item.id}`, { method: 'DELETE' }, true); setNotice(`${item.letterId} deleted.`); await loadLetters() }
      catch (err) { setError(err.message) }
    })
  }
  async function addCategory(e) {
    e.preventDefault(); setError(''); setNotice('')
    return withLoading('addCategory', async () => {
      try {
        const category = await request('/api/admin/categories', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: newCategoryName })
        }, true)
        setNewCategoryName(''); setCategoryFilter(category.key)
        setForm(current => ({ ...current, category: category.key }))
        setNotice(`Category ${category.name} added.`); await loadLetters()
      } catch (err) { setError(err.message) }
    })
  }
  async function removeCategory(category) {
    if (!confirm(`Remove the ${category.name} category? Documents will not be deleted.`)) return
    setError(''); setNotice('')
    return withLoading(`removeCategory-${category.key}`, async () => {
      try {
        await request(`/api/admin/categories/${encodeURIComponent(category.key)}`, { method: 'DELETE' }, true)
        if (categoryFilter === category.key) setCategoryFilter('CLUB_MEMBERSHIP')
        if (form.category === category.key) setForm(current => ({ ...current, category: 'CLUB_MEMBERSHIP' }))
        setNotice(`Category ${category.name} removed.`); await loadLetters()
      } catch (err) { setError(err.message) }
    })
  }
  const pdfUrl = (id, download = false) => `${API}/api/public/letters/${encodeURIComponent(id)}/pdf${download ? '?download=true' : ''}`
  const visibleLetters = letters.filter(item => (item.category || 'CLUB_MEMBERSHIP') === categoryFilter)
  const categoryLabel = category => categories.find(option => option.key === category)?.name || category

  return <div className="app-shell">
    <header className="topbar"><button className="brand" onClick={() => navigate('lookup')}><span className="brand-icon"><img src="/eco-club-logo.png" alt="Eco Club ABES logo"/></span><span>ECO CLUB <span className="brand-light">DOCX</span><small>OFFICIAL DOCUMENT PORTAL</small></span></button><nav><button className={page === 'lookup' ? 'nav-active' : ''} onClick={() => navigate('lookup')}>Find a document</button><button className={page === 'admin' ? 'nav-active' : ''} onClick={() => navigate('admin')}>Admin panel</button></nav></header>
    <main>
      {page === 'lookup' ? <section className="lookup-page">
        <div className="eyebrow"><span className="dot"/> SECURE DOCUMENT ACCESS</div>
        <h1>Your document.<br/><span>One unique ID.</span></h1>
        <p className="hero-copy">Enter the document ID provided to you to find, view, and download your official document.</p>
        <form className="lookup-card" onSubmit={lookup}>
          <label htmlFor="letter-id">DOCUMENT IDENTIFICATION NUMBER</label>
          <div className="search-row"><span className="search-symbol">⌕</span><input id="letter-id" placeholder="e.g. ECO-2026-001" value={letterId} onChange={e => setLetterId(e.target.value)} autoComplete="off"/><ActionButton className="primary" type="submit" loading={loadingActions.lookup}>Find document <span>→</span></ActionButton></div>
          <div className="hint"><span>ⓘ</span> IDs are assigned by the issuing administrator. Check your ID carefully.</div>
          {error && <div className="alert">{error}</div>}
        </form>
        {letter && <section className="result-card"><div className="result-head"><div className="success-icon">✓</div><div><strong>Document found</strong><p>Your document is registered and available.</p></div><span className="status">REGISTERED</span></div><div className="result-details"><div><small>DOCUMENT ID</small><strong>{letter.letterId}</strong></div><div><small>RECIPIENT</small><strong>{letter.recipientName}</strong></div><div><small>DOCUMENT</small><strong>{letter.title}</strong></div>{letter.designation && <div><small>DESIGNATION</small><strong>{letter.designation}</strong></div>}{letter.domain && <div><small>CLUB DOMAIN</small><strong>{letter.domain}</strong></div>}</div><div className="result-actions"><a className="primary link-button" href={pdfUrl(letter.letterId)} target="_blank" rel="noreferrer">View PDF ↗</a><a className="secondary link-button" href={pdfUrl(letter.letterId, true)}>↓ Download document</a></div></section>}
        <div className="trust-row"><div><span>▣</span><strong>Official documents</strong><small>Registered by administrator</small></div><div><span>⌑</span><strong>Unique ID lookup</strong><small>One ID per document</small></div><div><span>↓</span><strong>Instant access</strong><small>View or download PDF</small></div></div>
      </section> : <section className="admin-page">
        {!token ? <form className="login-card" onSubmit={login}><div className="eyebrow"><span className="dot"/> ADMINISTRATOR ACCESS</div><h1>Welcome back.</h1><p>Sign in to register and manage official documents.</p><label>USERNAME</label><input value={username} onChange={e => setUsername(e.target.value)} required/><label>PASSWORD</label><input type="password" value={password} onChange={e => setPassword(e.target.value)} required/><ActionButton className="primary full" type="submit" loading={loadingActions.login}>Sign in →</ActionButton>{error && <div className="alert">{error}</div>}<small className="login-note">Use the administrator credentials configured on your server.</small></form> :
        <><div className="admin-heading"><div><div className="eyebrow"><span className="dot"/> ECO CLUB WORKSPACE</div><h1>ECO CLUB DOCX</h1><p>Register unique IDs, create documents, and manage your documents.</p></div><button className="secondary" onClick={logout}>Sign out</button></div>
        <div className="stats"><div><small>CLUB MEMBERS</small><strong>{letters.filter(item => (item.category || 'CLUB_MEMBERSHIP') === 'CLUB_MEMBERSHIP').length}</strong></div><div><small>EVENT CERTIFICATES</small><strong>{letters.filter(item => item.category === 'EVENT_CERTIFICATE').length}</strong></div><div><small>TOTAL DOCUMENTS</small><strong>{letters.length}</strong></div></div>
        <section className="admin-card"><div className="section-title"><div><h2>Register a document</h2><p>Enter your chosen ID and upload a PDF or generate one.</p></div><div className="mode-toggle"><button className={mode === 'generate' ? 'chosen' : ''} onClick={() => setMode('generate')} type="button">Generate PDF</button><button className={mode === 'upload' ? 'chosen' : ''} onClick={() => setMode('upload')} type="button">Upload PDF</button></div></div>
        <form className="letter-form" onSubmit={saveLetter}><div className="field"><label>UNIQUE DOCUMENT ID *</label><input placeholder="ECO-2026-001" value={form.letterId} onChange={e => setForm({...form, letterId:e.target.value})} required pattern="[A-Za-z0-9_-]{1,80}"/><small>1-80 letters, numbers, hyphens or underscores.</small></div><div className="field"><label>RECIPIENT NAME *</label><input placeholder="Full name" value={form.recipientName} onChange={e => setForm({...form, recipientName:e.target.value})} required/></div><div className="field"><label>DOCUMENT TITLE *</label><input placeholder="Official Membership Document" value={form.title} onChange={e => setForm({...form, title:e.target.value})} required/></div>
        <div className="field"><label>DOCUMENT CATEGORY</label><select value={form.category} onChange={e => setForm({...form, category:e.target.value})}>{categories.map(category => <option key={category.key} value={category.key}>{category.name}</option>)}</select></div><div className="field"><label>DESIGNATION / ROLE</label><input placeholder="Eco Club Member" value={form.designation} onChange={e => setForm({...form, designation:e.target.value})}/></div><div className="field"><label>CLUB DOMAIN</label><input placeholder="Environment, Technology, Arts…" value={form.domain} onChange={e => setForm({...form, domain:e.target.value})}/></div><div className="field wide"><label>{mode === 'upload' ? 'PDF FILE *' : 'DOCUMENT DETAILS *'}</label>{mode === 'upload' ? <input type="file" accept="application/pdf,.pdf" onChange={e => setPdf(e.target.files?.[0] || null)} required/> : <textarea placeholder="Write the document text here…" value={form.body} onChange={e => setForm({...form, body:e.target.value})} rows="5" required/>}</div><div className="form-footer"><span>🔒 Only signed-in administrators can register documents.</span><ActionButton className="primary" type="submit" loading={loadingActions.register}>Register document <span>→</span></ActionButton></div></form></section>
        <section className="admin-card"><div className="section-title"><div><h2>Document categories</h2><p>Add categories for new document types. Used categories cannot be removed.</p></div></div><form className="letter-form" onSubmit={addCategory}><div className="field"><label>NEW CATEGORY NAME</label><input placeholder="e.g. Workshop Certificate" value={newCategoryName} onChange={e => setNewCategoryName(e.target.value)} maxLength="80" required/></div><div className="form-footer"><ActionButton className="primary" type="submit" loading={loadingActions.addCategory}>Add category</ActionButton></div></form><div className="table-wrap"><table><thead><tr><th>CATEGORY</th><th>DOCUMENTS</th><th>ACTIONS</th></tr></thead><tbody>{categories.map(category => <tr key={category.key}><td>{category.name}</td><td>{category.documentCount}</td><td className="actions"><ActionButton disabled={category.key === 'CLUB_MEMBERSHIP' || category.documentCount > 0} loading={loadingActions[`removeCategory-${category.key}`]} title={category.documentCount > 0 ? 'Move documents to another category before removing this one' : ''} onClick={() => removeCategory(category)}>Remove</ActionButton></td></tr>)}</tbody></table></div></section>
        <section className="admin-card"><div className="section-title"><div><h2>Registered documents</h2><p>Every ID is unique and points to one PDF.</p></div><ActionButton className="secondary" loading={loadingActions.refresh} onClick={() => withLoading('refresh', loadLetters)}>↻ Refresh</ActionButton></div><div className="mode-toggle">{categories.map(category => <button key={category.key} className={categoryFilter === category.key ? 'chosen' : ''} onClick={() => setCategoryFilter(category.key)} type="button">{category.name} ({letters.filter(item => (item.category || 'CLUB_MEMBERSHIP') === category.key).length})</button>)}</div>{visibleLetters.length === 0 ? <div className="empty">No documents in this category yet.</div> : <div className="table-wrap"><table><thead><tr><th>DOCUMENT ID</th><th>RECIPIENT</th><th>CATEGORY</th><th>TITLE</th><th>REGISTERED</th><th>ACTIONS</th></tr></thead><tbody>{visibleLetters.map(item => <tr key={item.id}><td><code>{item.letterId}</code></td><td>{item.recipientName}</td><td>{categoryLabel(item.category || 'CLUB_MEMBERSHIP')}</td><td>{item.title}</td><td>{new Date(item.createdAt).toLocaleDateString()}</td><td className="actions"><a href={pdfUrl(item.letterId)} target="_blank" rel="noreferrer">View</a><ActionButton loading={loadingActions.updateLetter} onClick={() => startEdit(item)}>Edit</ActionButton><ActionButton loading={loadingActions[`deleteLetter-${item.id}`]} onClick={() => removeLetter(item)}>Delete</ActionButton></td></tr>)}</tbody></table></div>}</section></>}
        {editing && <div className="modal-backdrop" role="presentation" onMouseDown={e => { if (e.target === e.currentTarget) setEditing(null) }}><form className="edit-modal" onSubmit={updateLetter}><div className="section-title"><div><h2>Edit document</h2><p>Update every registered detail.</p></div><button type="button" className="icon-button" onClick={() => setEditing(null)}>×</button></div><div className="letter-form"><div className="field"><label>UNIQUE DOCUMENT ID *</label><input value={editing.letterId} onChange={e => setEditing({...editing, letterId:e.target.value})} required pattern="[A-Za-z0-9_-]{1,80}"/></div><div className="field"><label>RECIPIENT NAME *</label><input value={editing.recipientName} onChange={e => setEditing({...editing, recipientName:e.target.value})} required/></div><div className="field"><label>DOCUMENT TITLE *</label><input value={editing.title} onChange={e => setEditing({...editing, title:e.target.value})} required/></div><div className="field"><label>DOCUMENT CATEGORY</label><select value={editing.category || 'CLUB_MEMBERSHIP'} onChange={e => setEditing({...editing, category:e.target.value})}>{categories.map(category => <option key={category.key} value={category.key}>{category.name}</option>)}</select></div><div className="field"><label>DESIGNATION / ROLE</label><input value={editing.designation || ''} onChange={e => setEditing({...editing, designation:e.target.value})}/></div><div className="field"><label>CLUB DOMAIN</label><input value={editing.domain || ''} onChange={e => setEditing({...editing, domain:e.target.value})}/></div><div className="field"><label>REPLACE PDF</label><input type="file" accept="application/pdf,.pdf" onChange={e => setEditPdf(e.target.files?.[0] || null)}/></div><div className="field wide"><label>DOCUMENT DETAILS / BODY</label><textarea value={editing.body} onChange={e => setEditing({...editing, body:e.target.value})} rows="5"/></div></div><div className="form-footer"><button type="button" className="secondary" onClick={() => setEditing(null)}>Cancel</button><ActionButton className="primary" type="submit" loading={loadingActions.updateLetter}>Save changes <span>→</span></ActionButton></div></form></div>}
        {notice && <div className="notice">{notice}</div>}{error && <div className="alert">{error}</div>}
        {token && <section className="admin-card"><div className="section-title"><div><h2>Admin credentials</h2><p>Update your sign-in username or password.</p></div></div>
          <form className="letter-form" onSubmit={updateCredentials}>
            <div className="field"><label>CURRENT PASSWORD *</label><input type="password" autoComplete="current-password" value={credentials.currentPassword} onChange={e => setCredentials({ ...credentials, currentPassword: e.target.value })} required/></div>
            <div className="field"><label>USERNAME *</label><input value={credentials.username} onChange={e => setCredentials({ ...credentials, username: e.target.value })} minLength="3" maxLength="80" required/></div>
            <div className="field"><label>NEW PASSWORD</label><input type="password" autoComplete="new-password" value={credentials.newPassword} onChange={e => setCredentials({ ...credentials, newPassword: e.target.value })} minLength="8" maxLength="72"/><small>Leave blank to keep your current password.</small></div>
            <div className="field"><label>CONFIRM NEW PASSWORD</label><input type="password" autoComplete="new-password" value={credentials.confirmPassword} onChange={e => setCredentials({ ...credentials, confirmPassword: e.target.value })} minLength="8" maxLength="72"/></div>
            <div className="form-footer"><span>All other active admin sessions will be signed out.</span><ActionButton className="primary" type="submit" loading={loadingActions.credentials}>Update credentials</ActionButton></div>
          </form>
        </section>}
      </section>}
    </main>
    <footer><span>© {new Date().getFullYear()} ECO CLUB DOCX</span><span>Official document access portal <b>•</b> Secure by design</span></footer>
  </div>
}
export default App
