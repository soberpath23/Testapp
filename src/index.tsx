import { Hono } from 'hono'
import { cors } from 'hono/cors'

type Bindings = { DB: D1Database }
type App = { Bindings: Bindings }

const app = new Hono<App>()
app.use('/api/*', cors())

// ============ API ROUTES ============

// --- Seed database on first run ---
app.post('/api/seed', async (c) => {
  const db = c.env.DB
  try {
    // Check if templates exist
    const check = await db.prepare('SELECT COUNT(*) as cnt FROM task_templates').first<{cnt:number}>()
    if (check && check.cnt > 0) return c.json({ message: 'Already seeded', count: check.cnt })
  } catch(e) {
    // Table doesn't exist yet
  }
  return c.json({ message: 'Use migrations to seed data' })
})

// --- CLIENTS ---
app.get('/api/clients', async (c) => {
  const db = c.env.DB
  const clients = await db.prepare(`
    SELECT c.*, 
      (SELECT COUNT(*) FROM client_tasks ct WHERE ct.client_id = c.id AND ct.status = 'completed') as completed_tasks,
      (SELECT COUNT(*) FROM client_tasks ct WHERE ct.client_id = c.id) as total_tasks
    FROM clients c ORDER BY c.updated_at DESC
  `).all()
  return c.json(clients.results)
})

app.post('/api/clients', async (c) => {
  const db = c.env.DB
  const body = await c.req.json()
  const { business_name, owner_name, email, phone, industry, employee_count, website, notes } = body
  
  const result = await db.prepare(`
    INSERT INTO clients (business_name, owner_name, email, phone, industry, employee_count, website, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).bind(business_name, owner_name, email || null, phone || null, industry || null, employee_count || null, website || null, notes || null).run()
  
  const clientId = result.meta.last_row_id
  
  // Create all tasks for this client from templates
  const templates = await db.prepare('SELECT id FROM task_templates ORDER BY sort_order').all()
  const stmts = templates.results.map((t: any) => 
    db.prepare('INSERT INTO client_tasks (client_id, task_template_id) VALUES (?, ?)').bind(clientId, t.id)
  )
  await db.batch(stmts)
  
  // Log activity
  await db.prepare('INSERT INTO activity_log (client_id, action, details) VALUES (?, ?, ?)').bind(clientId, 'client_created', `New client: ${business_name}`).run()
  
  return c.json({ id: clientId, message: 'Client created with all tasks' }, 201)
})

app.get('/api/clients/:id', async (c) => {
  const db = c.env.DB
  const id = c.req.param('id')
  const client = await db.prepare('SELECT * FROM clients WHERE id = ?').bind(id).first()
  if (!client) return c.json({ error: 'Not found' }, 404)
  return c.json(client)
})

app.put('/api/clients/:id', async (c) => {
  const db = c.env.DB
  const id = c.req.param('id')
  const body = await c.req.json()
  const fields = ['business_name','owner_name','email','phone','industry','employee_count','website','tech_comfort_level','status','target_end_date','notes']
  const updates: string[] = []
  const values: any[] = []
  for (const f of fields) {
    if (body[f] !== undefined) { updates.push(`${f} = ?`); values.push(body[f]) }
  }
  if (updates.length === 0) return c.json({ error: 'No fields to update' }, 400)
  updates.push("updated_at = datetime('now')")
  values.push(id)
  await db.prepare(`UPDATE clients SET ${updates.join(', ')} WHERE id = ?`).bind(...values).run()
  return c.json({ message: 'Updated' })
})

app.delete('/api/clients/:id', async (c) => {
  const db = c.env.DB
  const id = c.req.param('id')
  await db.prepare('DELETE FROM clients WHERE id = ?').bind(id).run()
  return c.json({ message: 'Deleted' })
})

// --- TASK TEMPLATES ---
app.get('/api/templates', async (c) => {
  const db = c.env.DB
  const templates = await db.prepare('SELECT * FROM task_templates ORDER BY sort_order').all()
  return c.json(templates.results)
})

// --- CLIENT TASKS ---
app.get('/api/clients/:id/tasks', async (c) => {
  const db = c.env.DB
  const clientId = c.req.param('id')
  const phase = c.req.query('phase')
  
  let query = `
    SELECT ct.*, tt.phase, tt.task_number, tt.title, tt.description, tt.phase_name, 
           tt.deliverables, tt.checklist, tt.ai_prompt_template, tt.sort_order
    FROM client_tasks ct
    JOIN task_templates tt ON ct.task_template_id = tt.id
    WHERE ct.client_id = ?
  `
  const binds: any[] = [clientId]
  if (phase) { query += ' AND tt.phase = ?'; binds.push(phase) }
  query += ' ORDER BY tt.sort_order'
  
  const tasks = await db.prepare(query).bind(...binds).all()
  return c.json(tasks.results)
})

app.put('/api/tasks/:id', async (c) => {
  const db = c.env.DB
  const id = c.req.param('id')
  const body = await c.req.json()
  const fields = ['status','assigned_to','due_date','notes','form_data','ai_output']
  const updates: string[] = []
  const values: any[] = []
  for (const f of fields) {
    if (body[f] !== undefined) { updates.push(`${f} = ?`); values.push(body[f]) }
  }
  if (body.status === 'completed') { updates.push("completed_at = datetime('now')") }
  updates.push("updated_at = datetime('now')")
  values.push(id)
  await db.prepare(`UPDATE client_tasks SET ${updates.join(', ')} WHERE id = ?`).bind(...values).run()
  
  // Log activity
  const task = await db.prepare(`
    SELECT ct.client_id, tt.title FROM client_tasks ct JOIN task_templates tt ON ct.task_template_id = tt.id WHERE ct.id = ?
  `).bind(id).first<{client_id:number, title:string}>()
  if (task) {
    await db.prepare('INSERT INTO activity_log (client_id, task_id, action, details) VALUES (?, ?, ?, ?)')
      .bind(task.client_id, id, 'task_updated', `${task.title}: ${body.status || 'updated'}`).run()
  }
  
  return c.json({ message: 'Task updated' })
})

// --- BUSINESS PROCESSES ---
app.get('/api/clients/:id/processes', async (c) => {
  const db = c.env.DB
  const clientId = c.req.param('id')
  const procs = await db.prepare('SELECT * FROM business_processes WHERE client_id = ? ORDER BY created_at DESC').bind(clientId).all()
  return c.json(procs.results)
})

app.post('/api/clients/:id/processes', async (c) => {
  const db = c.env.DB
  const clientId = c.req.param('id')
  const body = await c.req.json()
  await db.prepare(`
    INSERT INTO business_processes (client_id, process_name, department, description, steps, pain_points, automation_potential, ai_enhancement_potential, current_tools, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).bind(clientId, body.process_name, body.department||null, body.description||null, body.steps||null, body.pain_points||null, body.automation_potential||'low', body.ai_enhancement_potential||'low', body.current_tools||null, body.notes||null).run()
  return c.json({ message: 'Process added' }, 201)
})

app.put('/api/processes/:id', async (c) => {
  const db = c.env.DB
  const id = c.req.param('id')
  const body = await c.req.json()
  const fields = ['process_name','department','description','steps','pain_points','automation_potential','ai_enhancement_potential','current_tools','notes']
  const updates: string[] = []
  const values: any[] = []
  for (const f of fields) {
    if (body[f] !== undefined) { updates.push(`${f} = ?`); values.push(body[f]) }
  }
  values.push(id)
  await db.prepare(`UPDATE business_processes SET ${updates.join(', ')} WHERE id = ?`).bind(...values).run()
  return c.json({ message: 'Updated' })
})

app.delete('/api/processes/:id', async (c) => {
  const db = c.env.DB
  const id = c.req.param('id')
  await db.prepare('DELETE FROM business_processes WHERE id = ?').bind(id).run()
  return c.json({ message: 'Deleted' })
})

// --- AI TOOLS ---
app.get('/api/clients/:id/tools', async (c) => {
  const db = c.env.DB
  const clientId = c.req.param('id')
  const tools = await db.prepare('SELECT * FROM ai_tools WHERE client_id = ? ORDER BY priority DESC, created_at DESC').bind(clientId).all()
  return c.json(tools.results)
})

app.post('/api/clients/:id/tools', async (c) => {
  const db = c.env.DB
  const clientId = c.req.param('id')
  const body = await c.req.json()
  await db.prepare(`
    INSERT INTO ai_tools (client_id, tool_name, category, use_case, monthly_cost, setup_status, integration_notes, priority)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).bind(clientId, body.tool_name, body.category||null, body.use_case||null, body.monthly_cost||0, body.setup_status||'recommended', body.integration_notes||null, body.priority||'medium').run()
  return c.json({ message: 'Tool added' }, 201)
})

app.put('/api/tools/:id', async (c) => {
  const db = c.env.DB
  const id = c.req.param('id')
  const body = await c.req.json()
  const fields = ['tool_name','category','use_case','monthly_cost','setup_status','integration_notes','priority']
  const updates: string[] = []
  const values: any[] = []
  for (const f of fields) {
    if (body[f] !== undefined) { updates.push(`${f} = ?`); values.push(body[f]) }
  }
  values.push(id)
  await db.prepare(`UPDATE ai_tools SET ${updates.join(', ')} WHERE id = ?`).bind(...values).run()
  return c.json({ message: 'Updated' })
})

app.delete('/api/tools/:id', async (c) => {
  const db = c.env.DB
  const id = c.req.param('id')
  await db.prepare('DELETE FROM ai_tools WHERE id = ?').bind(id).run()
  return c.json({ message: 'Deleted' })
})

// --- ROI METRICS ---
app.get('/api/clients/:id/metrics', async (c) => {
  const db = c.env.DB
  const clientId = c.req.param('id')
  const metrics = await db.prepare('SELECT * FROM roi_metrics WHERE client_id = ? ORDER BY measurement_date DESC').bind(clientId).all()
  return c.json(metrics.results)
})

app.post('/api/clients/:id/metrics', async (c) => {
  const db = c.env.DB
  const clientId = c.req.param('id')
  const body = await c.req.json()
  await db.prepare(`
    INSERT INTO roi_metrics (client_id, metric_name, metric_type, baseline_value, current_value, target_value, unit, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).bind(clientId, body.metric_name, body.metric_type||'custom', body.baseline_value||null, body.current_value||null, body.target_value||null, body.unit||null, body.notes||null).run()
  return c.json({ message: 'Metric added' }, 201)
})

app.put('/api/metrics/:id', async (c) => {
  const db = c.env.DB
  const id = c.req.param('id')
  const body = await c.req.json()
  const fields = ['metric_name','metric_type','baseline_value','current_value','target_value','unit','measurement_date','notes']
  const updates: string[] = []
  const values: any[] = []
  for (const f of fields) {
    if (body[f] !== undefined) { updates.push(`${f} = ?`); values.push(body[f]) }
  }
  values.push(id)
  await db.prepare(`UPDATE roi_metrics SET ${updates.join(', ')} WHERE id = ?`).bind(...values).run()
  return c.json({ message: 'Updated' })
})

// --- ACTIVITY LOG ---
app.get('/api/clients/:id/activity', async (c) => {
  const db = c.env.DB
  const clientId = c.req.param('id')
  const limit = c.req.query('limit') || '50'
  const activity = await db.prepare('SELECT * FROM activity_log WHERE client_id = ? ORDER BY created_at DESC LIMIT ?').bind(clientId, parseInt(limit)).all()
  return c.json(activity.results)
})

// --- DASHBOARD STATS ---
app.get('/api/dashboard', async (c) => {
  const db = c.env.DB
  const totalClients = await db.prepare('SELECT COUNT(*) as cnt FROM clients').first<{cnt:number}>()
  const activeClients = await db.prepare("SELECT COUNT(*) as cnt FROM clients WHERE status != 'completed'").first<{cnt:number}>()
  const completedTasks = await db.prepare("SELECT COUNT(*) as cnt FROM client_tasks WHERE status = 'completed'").first<{cnt:number}>()
  const totalTasks = await db.prepare('SELECT COUNT(*) as cnt FROM client_tasks').first<{cnt:number}>()
  const inProgressTasks = await db.prepare("SELECT COUNT(*) as cnt FROM client_tasks WHERE status = 'in_progress'").first<{cnt:number}>()
  
  const phaseBreakdown = await db.prepare(`
    SELECT tt.phase, tt.phase_name,
      COUNT(*) as total,
      SUM(CASE WHEN ct.status = 'completed' THEN 1 ELSE 0 END) as completed,
      SUM(CASE WHEN ct.status = 'in_progress' THEN 1 ELSE 0 END) as in_progress
    FROM client_tasks ct
    JOIN task_templates tt ON ct.task_template_id = tt.id
    GROUP BY tt.phase, tt.phase_name
    ORDER BY tt.phase
  `).all()
  
  const recentActivity = await db.prepare(`
    SELECT al.*, c.business_name 
    FROM activity_log al 
    JOIN clients c ON al.client_id = c.id 
    ORDER BY al.created_at DESC LIMIT 10
  `).all()
  
  return c.json({
    totalClients: totalClients?.cnt || 0,
    activeClients: activeClients?.cnt || 0,
    completedTasks: completedTasks?.cnt || 0,
    totalTasks: totalTasks?.cnt || 0,
    inProgressTasks: inProgressTasks?.cnt || 0,
    phaseBreakdown: phaseBreakdown.results,
    recentActivity: recentActivity.results
  })
})

// ============ FRONTEND ============
app.get('*', (c) => {
  return c.html(getHTML())
})

function getHTML() {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>AI Consultant Hub - Small Business AI Integration</title>
<script src="https://cdn.tailwindcss.com"></script>
<link href="https://cdn.jsdelivr.net/npm/@fortawesome/fontawesome-free@6.4.0/css/all.min.css" rel="stylesheet">
<script src="https://cdn.jsdelivr.net/npm/chart.js@4.4.0/dist/chart.umd.min.js"></script>
<script>
tailwind.config = {
  theme: {
    extend: {
      colors: {
        primary: { 50:'#eff6ff',100:'#dbeafe',200:'#bfdbfe',300:'#93c5fd',400:'#60a5fa',500:'#3b82f6',600:'#2563eb',700:'#1d4ed8',800:'#1e40af',900:'#1e3a8a' },
        accent: { 50:'#f0fdf4',100:'#dcfce7',200:'#bbf7d0',300:'#86efac',400:'#4ade80',500:'#22c55e',600:'#16a34a',700:'#15803d' },
        dark: { 800:'#1e293b',900:'#0f172a',950:'#020617' }
      }
    }
  }
}
</script>
<style>
@import url('https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800&display=swap');
* { font-family: 'Inter', sans-serif; }
.fade-in { animation: fadeIn 0.3s ease-in; }
@keyframes fadeIn { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: translateY(0); } }
.glass { background: rgba(255,255,255,0.05); backdrop-filter: blur(12px); border: 1px solid rgba(255,255,255,0.1); }
.phase-glow:hover { box-shadow: 0 0 30px rgba(59,130,246,0.2); }
::-webkit-scrollbar { width: 6px; } ::-webkit-scrollbar-track { background: #0f172a; } ::-webkit-scrollbar-thumb { background: #334155; border-radius: 3px; }
.stat-card { transition: all 0.3s ease; } .stat-card:hover { transform: translateY(-2px); }
.task-card { transition: all 0.2s ease; } .task-card:hover { background: rgba(255,255,255,0.08); }
.modal-backdrop { background: rgba(0,0,0,0.7); backdrop-filter: blur(4px); }
.checklist-item { transition: all 0.2s ease; }
.progress-ring { transition: stroke-dashoffset 0.5s ease; }
</style>
</head>
<body class="bg-dark-950 text-gray-200 min-h-screen">

<div id="app">
  <!-- SIDEBAR -->
  <aside id="sidebar" class="fixed left-0 top-0 h-full w-64 bg-dark-900 border-r border-gray-800 z-40 flex flex-col transition-transform duration-300">
    <div class="p-5 border-b border-gray-800">
      <div class="flex items-center gap-3">
        <div class="w-10 h-10 rounded-xl bg-gradient-to-br from-primary-500 to-accent-500 flex items-center justify-center">
          <i class="fas fa-robot text-white text-lg"></i>
        </div>
        <div>
          <h1 class="text-lg font-bold text-white">AI Consultant</h1>
          <p class="text-xs text-gray-400">Integration Hub</p>
        </div>
      </div>
    </div>
    <nav class="flex-1 p-3 space-y-1 overflow-y-auto">
      <button onclick="showPage('dashboard')" class="nav-btn w-full flex items-center gap-3 px-4 py-2.5 rounded-lg text-sm hover:bg-gray-800 transition" data-page="dashboard">
        <i class="fas fa-chart-line w-5 text-center"></i> Dashboard
      </button>
      <button onclick="showPage('clients')" class="nav-btn w-full flex items-center gap-3 px-4 py-2.5 rounded-lg text-sm hover:bg-gray-800 transition" data-page="clients">
        <i class="fas fa-building w-5 text-center"></i> Clients
      </button>
      <div class="pt-3 pb-2 px-4">
        <p class="text-xs font-semibold text-gray-500 uppercase tracking-wider">Phases</p>
      </div>
      <button onclick="showPhase(1)" class="nav-btn w-full flex items-center gap-3 px-4 py-2.5 rounded-lg text-sm hover:bg-gray-800 transition" data-page="phase-1">
        <span class="w-5 h-5 rounded-full bg-blue-500/20 text-blue-400 text-xs flex items-center justify-center font-bold">1</span> Discovery
      </button>
      <button onclick="showPhase(2)" class="nav-btn w-full flex items-center gap-3 px-4 py-2.5 rounded-lg text-sm hover:bg-gray-800 transition" data-page="phase-2">
        <span class="w-5 h-5 rounded-full bg-purple-500/20 text-purple-400 text-xs flex items-center justify-center font-bold">2</span> Audit
      </button>
      <button onclick="showPhase(3)" class="nav-btn w-full flex items-center gap-3 px-4 py-2.5 rounded-lg text-sm hover:bg-gray-800 transition" data-page="phase-3">
        <span class="w-5 h-5 rounded-full bg-amber-500/20 text-amber-400 text-xs flex items-center justify-center font-bold">3</span> Strategy
      </button>
      <button onclick="showPhase(4)" class="nav-btn w-full flex items-center gap-3 px-4 py-2.5 rounded-lg text-sm hover:bg-gray-800 transition" data-page="phase-4">
        <span class="w-5 h-5 rounded-full bg-green-500/20 text-green-400 text-xs flex items-center justify-center font-bold">4</span> Integration
      </button>
      <button onclick="showPhase(5)" class="nav-btn w-full flex items-center gap-3 px-4 py-2.5 rounded-lg text-sm hover:bg-gray-800 transition" data-page="phase-5">
        <span class="w-5 h-5 rounded-full bg-pink-500/20 text-pink-400 text-xs flex items-center justify-center font-bold">5</span> Training
      </button>
      <button onclick="showPhase(6)" class="nav-btn w-full flex items-center gap-3 px-4 py-2.5 rounded-lg text-sm hover:bg-gray-800 transition" data-page="phase-6">
        <span class="w-5 h-5 rounded-full bg-cyan-500/20 text-cyan-400 text-xs flex items-center justify-center font-bold">6</span> Monitoring
      </button>
    </nav>
    <div class="p-4 border-t border-gray-800">
      <div class="text-xs text-gray-500 text-center">6 Phases &middot; 42 Tasks &middot; 30-90 Days</div>
    </div>
  </aside>

  <!-- MAIN CONTENT -->
  <main class="ml-64 min-h-screen">
    <!-- Top bar -->
    <header class="sticky top-0 z-30 bg-dark-950/80 backdrop-blur-xl border-b border-gray-800 px-6 py-3 flex items-center justify-between">
      <div class="flex items-center gap-4">
        <button onclick="toggleSidebar()" class="lg:hidden p-2 hover:bg-gray-800 rounded-lg"><i class="fas fa-bars"></i></button>
        <div id="breadcrumb" class="text-sm text-gray-400">
          <i class="fas fa-home mr-1"></i> Dashboard
        </div>
      </div>
      <div class="flex items-center gap-3">
        <select id="clientSelector" onchange="selectClient(this.value)" class="bg-dark-900 border border-gray-700 rounded-lg px-3 py-1.5 text-sm focus:border-primary-500 outline-none">
          <option value="">Select Client...</option>
        </select>
        <button onclick="openNewClientModal()" class="bg-primary-600 hover:bg-primary-700 text-white px-4 py-1.5 rounded-lg text-sm font-medium transition">
          <i class="fas fa-plus mr-1"></i> New Client
        </button>
      </div>
    </header>

    <!-- Page content -->
    <div id="pageContent" class="p-6 fade-in"></div>
  </main>
</div>

<!-- MODALS -->
<div id="modalOverlay" class="fixed inset-0 modal-backdrop z-50 hidden flex items-center justify-center p-4">
  <div id="modalContent" class="bg-dark-900 rounded-2xl border border-gray-700 max-w-2xl w-full max-h-[85vh] overflow-y-auto shadow-2xl"></div>
</div>

<script>
// ============ STATE ============
let state = {
  currentPage: 'dashboard',
  currentPhase: null,
  selectedClient: null,
  clients: [],
  tasks: [],
  templates: [],
  dashboard: null
};

const PHASE_COLORS = {
  1: { bg:'bg-blue-500/10', text:'text-blue-400', border:'border-blue-500/30', ring:'#3b82f6' },
  2: { bg:'bg-purple-500/10', text:'text-purple-400', border:'border-purple-500/30', ring:'#a855f7' },
  3: { bg:'bg-amber-500/10', text:'text-amber-400', border:'border-amber-500/30', ring:'#f59e0b' },
  4: { bg:'bg-green-500/10', text:'text-green-400', border:'border-green-500/30', ring:'#22c55e' },
  5: { bg:'bg-pink-500/10', text:'text-pink-400', border:'border-pink-500/30', ring:'#ec4899' },
  6: { bg:'bg-cyan-500/10', text:'text-cyan-400', border:'border-cyan-500/30', ring:'#06b6d4' }
};

const PHASE_NAMES = {
  1: 'First Contact & Business Discovery',
  2: 'Business Audit & AI Opportunity Assessment',
  3: 'Strategy & AI Roadmap Development',
  4: 'Tool Setup & AI Integration',
  5: 'Team Training & Change Management',
  6: 'Monitoring, Optimization & Ongoing Support'
};

const PHASE_ICONS = { 1:'fa-handshake', 2:'fa-magnifying-glass-chart', 3:'fa-route', 4:'fa-cogs', 5:'fa-users-gear', 6:'fa-chart-pie' };

const STATUS_BADGES = {
  not_started: '<span class="px-2 py-0.5 rounded-full text-xs bg-gray-700 text-gray-300">Not Started</span>',
  in_progress: '<span class="px-2 py-0.5 rounded-full text-xs bg-amber-500/20 text-amber-400">In Progress</span>',
  completed: '<span class="px-2 py-0.5 rounded-full text-xs bg-green-500/20 text-green-400">Completed</span>',
  skipped: '<span class="px-2 py-0.5 rounded-full text-xs bg-gray-600/20 text-gray-500">Skipped</span>',
  blocked: '<span class="px-2 py-0.5 rounded-full text-xs bg-red-500/20 text-red-400">Blocked</span>'
};

// ============ API ============
async function api(path, method='GET', body=null) {
  const opts = { method, headers: { 'Content-Type': 'application/json' } };
  if (body) opts.body = JSON.stringify(body);
  const res = await fetch('/api' + path, opts);
  return res.json();
}

// ============ INIT ============
async function init() {
  await loadClients();
  showPage('dashboard');
}

async function loadClients() {
  state.clients = await api('/clients');
  renderClientSelector();
}

function renderClientSelector() {
  const sel = document.getElementById('clientSelector');
  sel.innerHTML = '<option value="">Select Client...</option>' + 
    state.clients.map(c => 
      '<option value="'+c.id+'" '+(state.selectedClient?.id==c.id?'selected':'')+'>'+esc(c.business_name)+'</option>'
    ).join('');
}

async function selectClient(id) {
  if (!id) { state.selectedClient = null; refreshPage(); return; }
  state.selectedClient = await api('/clients/' + id);
  refreshPage();
}

// ============ NAVIGATION ============
function showPage(page) {
  state.currentPage = page;
  state.currentPhase = null;
  document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('bg-gray-800','text-white'));
  const activeBtn = document.querySelector('[data-page="'+page+'"]');
  if (activeBtn) activeBtn.classList.add('bg-gray-800','text-white');
  refreshPage();
}

function showPhase(phase) {
  if (!state.selectedClient) { alert('Please select a client first'); return; }
  state.currentPage = 'phase';
  state.currentPhase = phase;
  document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('bg-gray-800','text-white'));
  const activeBtn = document.querySelector('[data-page="phase-'+phase+'"]');
  if (activeBtn) activeBtn.classList.add('bg-gray-800','text-white');
  refreshPage();
}

function refreshPage() {
  const content = document.getElementById('pageContent');
  content.classList.remove('fade-in');
  void content.offsetWidth;
  content.classList.add('fade-in');
  
  if (state.currentPage === 'dashboard') renderDashboard();
  else if (state.currentPage === 'clients') renderClients();
  else if (state.currentPage === 'phase') renderPhase(state.currentPhase);
  
  updateBreadcrumb();
}

function updateBreadcrumb() {
  const bc = document.getElementById('breadcrumb');
  let text = '<i class="fas fa-home mr-1"></i> ';
  if (state.currentPage === 'dashboard') text += 'Dashboard';
  else if (state.currentPage === 'clients') text += 'Clients';
  else if (state.currentPage === 'phase') {
    text += (state.selectedClient ? esc(state.selectedClient.business_name) + ' / ' : '') + 'Phase ' + state.currentPhase + ': ' + PHASE_NAMES[state.currentPhase];
  }
  bc.innerHTML = text;
}

// ============ DASHBOARD ============
async function renderDashboard() {
  const content = document.getElementById('pageContent');
  
  if (state.clients.length === 0) {
    content.innerHTML = renderEmptyState();
    return;
  }

  const stats = await api('/dashboard');
  const completionPct = stats.totalTasks > 0 ? Math.round((stats.completedTasks / stats.totalTasks) * 100) : 0;
  
  content.innerHTML = \`
    <div class="mb-8">
      <h2 class="text-2xl font-bold text-white mb-1">Dashboard</h2>
      <p class="text-gray-400">Overview of all client AI integration progress</p>
    </div>

    <!-- Stats Cards -->
    <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
      <div class="stat-card glass rounded-xl p-5">
        <div class="flex items-center justify-between mb-3">
          <span class="text-gray-400 text-sm">Total Clients</span>
          <div class="w-10 h-10 rounded-lg bg-primary-500/20 flex items-center justify-center"><i class="fas fa-building text-primary-400"></i></div>
        </div>
        <div class="text-3xl font-bold text-white">\${stats.totalClients}</div>
        <div class="text-xs text-gray-500 mt-1">\${stats.activeClients} active</div>
      </div>
      <div class="stat-card glass rounded-xl p-5">
        <div class="flex items-center justify-between mb-3">
          <span class="text-gray-400 text-sm">Tasks Completed</span>
          <div class="w-10 h-10 rounded-lg bg-green-500/20 flex items-center justify-center"><i class="fas fa-check-circle text-green-400"></i></div>
        </div>
        <div class="text-3xl font-bold text-white">\${stats.completedTasks}</div>
        <div class="text-xs text-gray-500 mt-1">of \${stats.totalTasks} total</div>
      </div>
      <div class="stat-card glass rounded-xl p-5">
        <div class="flex items-center justify-between mb-3">
          <span class="text-gray-400 text-sm">In Progress</span>
          <div class="w-10 h-10 rounded-lg bg-amber-500/20 flex items-center justify-center"><i class="fas fa-spinner text-amber-400"></i></div>
        </div>
        <div class="text-3xl font-bold text-white">\${stats.inProgressTasks}</div>
        <div class="text-xs text-gray-500 mt-1">tasks being worked on</div>
      </div>
      <div class="stat-card glass rounded-xl p-5">
        <div class="flex items-center justify-between mb-3">
          <span class="text-gray-400 text-sm">Completion</span>
          <div class="w-10 h-10 rounded-lg bg-cyan-500/20 flex items-center justify-center"><i class="fas fa-percentage text-cyan-400"></i></div>
        </div>
        <div class="text-3xl font-bold text-white">\${completionPct}%</div>
        <div class="w-full bg-gray-700 rounded-full h-2 mt-2"><div class="bg-gradient-to-r from-primary-500 to-accent-500 h-2 rounded-full" style="width:\${completionPct}%"></div></div>
      </div>
    </div>

    <!-- Phase Breakdown & Activity -->
    <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <div class="lg:col-span-2 glass rounded-xl p-6">
        <h3 class="text-lg font-semibold text-white mb-4"><i class="fas fa-layer-group mr-2 text-primary-400"></i>Phase Progress</h3>
        <div class="space-y-3">
          \${(stats.phaseBreakdown||[]).map(p => {
            const pct = p.total > 0 ? Math.round((p.completed/p.total)*100) : 0;
            const colors = PHASE_COLORS[p.phase];
            return \`<div class="flex items-center gap-4">
              <div class="w-8 h-8 rounded-lg \${colors.bg} flex items-center justify-center \${colors.text} text-sm font-bold">\${p.phase}</div>
              <div class="flex-1">
                <div class="flex items-center justify-between mb-1">
                  <span class="text-sm text-gray-300">\${p.phase_name}</span>
                  <span class="text-xs text-gray-500">\${p.completed}/\${p.total}</span>
                </div>
                <div class="w-full bg-gray-700 rounded-full h-1.5">
                  <div class="h-1.5 rounded-full" style="width:\${pct}%;background:\${colors.ring}"></div>
                </div>
              </div>
              <span class="text-sm font-medium \${colors.text} w-12 text-right">\${pct}%</span>
            </div>\`;
          }).join('')}
        </div>
      </div>

      <div class="glass rounded-xl p-6">
        <h3 class="text-lg font-semibold text-white mb-4"><i class="fas fa-clock-rotate-left mr-2 text-purple-400"></i>Recent Activity</h3>
        <div class="space-y-3">
          \${(stats.recentActivity||[]).map(a => \`
            <div class="flex items-start gap-3 text-sm">
              <div class="w-2 h-2 rounded-full bg-primary-400 mt-1.5 shrink-0"></div>
              <div>
                <p class="text-gray-300">\${esc(a.details || a.action)}</p>
                <p class="text-xs text-gray-500">\${esc(a.business_name)} &middot; \${timeAgo(a.created_at)}</p>
              </div>
            </div>
          \`).join('') || '<p class="text-gray-500 text-sm">No activity yet</p>'}
        </div>
      </div>
    </div>

    <!-- Client Cards -->
    <div class="mt-8">
      <h3 class="text-lg font-semibold text-white mb-4"><i class="fas fa-briefcase mr-2 text-amber-400"></i>Client Overview</h3>
      <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        \${state.clients.map(c => {
          const pct = c.total_tasks > 0 ? Math.round((c.completed_tasks/c.total_tasks)*100) : 0;
          return \`<div class="glass rounded-xl p-5 cursor-pointer phase-glow transition" onclick="selectClient(\${c.id});document.getElementById('clientSelector').value=\${c.id}">
            <div class="flex items-center justify-between mb-3">
              <h4 class="font-semibold text-white">\${esc(c.business_name)}</h4>
              <span class="text-xs px-2 py-0.5 rounded-full \${c.status==='completed'?'bg-green-500/20 text-green-400':'bg-primary-500/20 text-primary-400'}">\${c.status}</span>
            </div>
            <p class="text-sm text-gray-400 mb-3">\${esc(c.owner_name)} \${c.industry ? '&middot; '+esc(c.industry) : ''}</p>
            <div class="flex items-center gap-2">
              <div class="flex-1 bg-gray-700 rounded-full h-1.5"><div class="bg-gradient-to-r from-primary-500 to-accent-500 h-1.5 rounded-full" style="width:\${pct}%"></div></div>
              <span class="text-xs text-gray-400">\${pct}%</span>
            </div>
            <p class="text-xs text-gray-500 mt-2">\${c.completed_tasks}/\${c.total_tasks} tasks complete</p>
          </div>\`;
        }).join('')}
      </div>
    </div>
  \`;
}

function renderEmptyState() {
  return \`
    <div class="flex flex-col items-center justify-center min-h-[60vh] text-center">
      <div class="w-24 h-24 rounded-2xl bg-gradient-to-br from-primary-500/20 to-accent-500/20 flex items-center justify-center mb-6">
        <i class="fas fa-robot text-4xl text-primary-400"></i>
      </div>
      <h2 class="text-2xl font-bold text-white mb-2">Welcome to AI Consultant Hub</h2>
      <p class="text-gray-400 max-w-md mb-8">Your complete toolkit for managing AI integration projects for small businesses. Start by adding your first client.</p>
      <button onclick="openNewClientModal()" class="bg-gradient-to-r from-primary-600 to-primary-500 hover:from-primary-700 hover:to-primary-600 text-white px-6 py-3 rounded-xl font-medium transition shadow-lg shadow-primary-500/25">
        <i class="fas fa-plus mr-2"></i> Add Your First Client
      </button>
      <div class="mt-12 grid grid-cols-1 md:grid-cols-3 gap-6 max-w-3xl">
        <div class="glass rounded-xl p-5 text-left">
          <div class="w-10 h-10 rounded-lg bg-blue-500/20 flex items-center justify-center mb-3"><i class="fas fa-handshake text-blue-400"></i></div>
          <h3 class="font-semibold text-white text-sm mb-1">Phases 1-2</h3>
          <p class="text-xs text-gray-400">Discovery & audit every aspect of the business</p>
        </div>
        <div class="glass rounded-xl p-5 text-left">
          <div class="w-10 h-10 rounded-lg bg-amber-500/20 flex items-center justify-center mb-3"><i class="fas fa-route text-amber-400"></i></div>
          <h3 class="font-semibold text-white text-sm mb-1">Phases 3-4</h3>
          <p class="text-xs text-gray-400">Strategy, tool selection & full integration</p>
        </div>
        <div class="glass rounded-xl p-5 text-left">
          <div class="w-10 h-10 rounded-lg bg-green-500/20 flex items-center justify-center mb-3"><i class="fas fa-chart-pie text-green-400"></i></div>
          <h3 class="font-semibold text-white text-sm mb-1">Phases 5-6</h3>
          <p class="text-xs text-gray-400">Training, monitoring & continuous optimization</p>
        </div>
      </div>
    </div>
  \`;
}

// ============ CLIENTS PAGE ============
function renderClients() {
  const content = document.getElementById('pageContent');
  content.innerHTML = \`
    <div class="flex items-center justify-between mb-8">
      <div>
        <h2 class="text-2xl font-bold text-white mb-1">Clients</h2>
        <p class="text-gray-400">Manage your AI integration clients</p>
      </div>
      <button onclick="openNewClientModal()" class="bg-primary-600 hover:bg-primary-700 text-white px-4 py-2 rounded-lg text-sm font-medium transition">
        <i class="fas fa-plus mr-1"></i> Add Client
      </button>
    </div>
    <div class="space-y-3">
      \${state.clients.length === 0 ? '<p class="text-gray-500 text-center py-12">No clients yet. Add your first client to get started.</p>' :
        state.clients.map(c => {
          const pct = c.total_tasks > 0 ? Math.round((c.completed_tasks/c.total_tasks)*100) : 0;
          return \`<div class="glass rounded-xl p-5 phase-glow transition">
            <div class="flex items-center justify-between">
              <div class="flex items-center gap-4">
                <div class="w-12 h-12 rounded-xl bg-gradient-to-br from-primary-500/30 to-accent-500/30 flex items-center justify-center text-white font-bold text-lg">
                  \${esc(c.business_name.charAt(0))}
                </div>
                <div>
                  <h3 class="font-semibold text-white">\${esc(c.business_name)}</h3>
                  <p class="text-sm text-gray-400">\${esc(c.owner_name)} \${c.industry ? '&middot; '+esc(c.industry) : ''} \${c.employee_count ? '&middot; '+c.employee_count+' employees' : ''}</p>
                </div>
              </div>
              <div class="flex items-center gap-4">
                <div class="text-right">
                  <div class="text-sm font-medium text-white">\${pct}%</div>
                  <div class="w-32 bg-gray-700 rounded-full h-1.5 mt-1"><div class="bg-gradient-to-r from-primary-500 to-accent-500 h-1.5 rounded-full" style="width:\${pct}%"></div></div>
                </div>
                <button onclick="selectClient(\${c.id});document.getElementById('clientSelector').value=\${c.id};showPhase(1)" class="bg-gray-800 hover:bg-gray-700 text-gray-300 px-3 py-1.5 rounded-lg text-xs transition">
                  <i class="fas fa-arrow-right mr-1"></i> Open
                </button>
                <button onclick="openEditClientModal(\${c.id})" class="text-gray-500 hover:text-gray-300 p-1.5"><i class="fas fa-pen text-xs"></i></button>
                <button onclick="deleteClient(\${c.id})" class="text-gray-500 hover:text-red-400 p-1.5"><i class="fas fa-trash text-xs"></i></button>
              </div>
            </div>
          </div>\`;
        }).join('')
      }
    </div>
  \`;
}

// ============ PHASE PAGE ============
async function renderPhase(phase) {
  const content = document.getElementById('pageContent');
  if (!state.selectedClient) {
    content.innerHTML = '<div class="text-center py-20"><p class="text-gray-400">Please select a client first to view phase tasks.</p></div>';
    return;
  }

  const tasks = await api('/clients/' + state.selectedClient.id + '/tasks?phase=' + phase);
  state.tasks = tasks;
  const colors = PHASE_COLORS[phase];
  const completed = tasks.filter(t => t.status === 'completed').length;
  const total = tasks.length;
  const pct = total > 0 ? Math.round((completed/total)*100) : 0;

  content.innerHTML = \`
    <div class="mb-6">
      <div class="flex items-center gap-3 mb-2">
        <div class="w-10 h-10 rounded-xl \${colors.bg} flex items-center justify-center">
          <i class="fas \${PHASE_ICONS[phase]} \${colors.text}"></i>
        </div>
        <div>
          <h2 class="text-2xl font-bold text-white">Phase \${phase}: \${PHASE_NAMES[phase]}</h2>
          <p class="text-gray-400 text-sm">\${esc(state.selectedClient.business_name)} &middot; \${completed}/\${total} tasks complete</p>
        </div>
      </div>
      <div class="w-full bg-gray-700 rounded-full h-2 mt-3"><div class="h-2 rounded-full transition-all" style="width:\${pct}%;background:\${colors.ring}"></div></div>
    </div>

    <!-- Phase quick actions -->
    <div class="flex gap-2 mb-6 flex-wrap">
      <button onclick="markAllPhase(\${phase},'in_progress')" class="text-xs bg-amber-500/10 text-amber-400 border border-amber-500/30 px-3 py-1.5 rounded-lg hover:bg-amber-500/20 transition">
        <i class="fas fa-play mr-1"></i> Start All
      </button>
      <button onclick="markAllPhase(\${phase},'completed')" class="text-xs bg-green-500/10 text-green-400 border border-green-500/30 px-3 py-1.5 rounded-lg hover:bg-green-500/20 transition">
        <i class="fas fa-check mr-1"></i> Complete All
      </button>
      \${phase < 6 ? \`<button onclick="showPhase(\${phase+1})" class="text-xs bg-gray-700 text-gray-300 px-3 py-1.5 rounded-lg hover:bg-gray-600 transition ml-auto">
        Next Phase <i class="fas fa-arrow-right ml-1"></i>
      </button>\` : ''}
    </div>

    <!-- Tasks List -->
    <div class="space-y-3">
      \${tasks.map((t,i) => renderTaskCard(t, i)).join('')}
    </div>
  \`;
}

function renderTaskCard(task, index) {
  const colors = PHASE_COLORS[task.phase];
  const checklist = safeParseJSON(task.checklist, []);
  const formData = safeParseJSON(task.form_data, {});
  const checkedItems = formData.checklist || [];
  const checkProgress = checklist.length > 0 ? Math.round((checkedItems.filter(Boolean).length / checklist.length)*100) : 0;

  return \`
    <div class="task-card glass rounded-xl p-5 border \${task.status==='completed' ? 'border-green-500/30' : task.status==='in_progress' ? 'border-amber-500/30' : 'border-gray-700/50'}">
      <div class="flex items-start justify-between gap-4">
        <div class="flex items-start gap-3 flex-1">
          <div class="w-8 h-8 rounded-lg \${colors.bg} flex items-center justify-center \${colors.text} text-sm font-bold shrink-0 mt-0.5">
            \${task.task_number}
          </div>
          <div class="flex-1">
            <div class="flex items-center gap-2 mb-1">
              <h4 class="font-semibold text-white">\${esc(task.title)}</h4>
              \${STATUS_BADGES[task.status]}
            </div>
            <p class="text-sm text-gray-400 mb-3">\${esc(task.description)}</p>
            
            \${task.deliverables ? \`<div class="text-xs text-gray-500 mb-2"><i class="fas fa-file-lines mr-1"></i> Deliverables: \${esc(task.deliverables)}</div>\` : ''}
            
            <!-- Checklist -->
            \${checklist.length > 0 ? \`
              <div class="mt-3 mb-3">
                <div class="flex items-center justify-between mb-2">
                  <span class="text-xs text-gray-500"><i class="fas fa-list-check mr-1"></i> Checklist</span>
                  <span class="text-xs text-gray-500">\${checkedItems.filter(Boolean).length}/\${checklist.length}</span>
                </div>
                <div class="w-full bg-gray-700 rounded-full h-1 mb-2"><div class="bg-accent-500 h-1 rounded-full transition-all" style="width:\${checkProgress}%"></div></div>
                <div class="space-y-1.5" id="checklist-\${task.id}">
                  \${checklist.map((item, ci) => \`
                    <label class="checklist-item flex items-center gap-2 text-sm cursor-pointer hover:bg-gray-800/50 rounded px-2 py-1 -mx-2">
                      <input type="checkbox" \${checkedItems[ci] ? 'checked' : ''} onchange="toggleChecklistItem(\${task.id}, \${ci}, this.checked)" class="rounded border-gray-600 bg-gray-800 text-primary-500 focus:ring-primary-500">
                      <span class="\${checkedItems[ci] ? 'text-gray-500 line-through' : 'text-gray-300'}">\${esc(item)}</span>
                    </label>
                  \`).join('')}
                </div>
              </div>
            \` : ''}

            <!-- Notes -->
            \${task.notes ? \`<div class="mt-2 p-3 bg-gray-800/50 rounded-lg text-sm text-gray-300"><i class="fas fa-sticky-note mr-1 text-amber-400"></i> \${esc(task.notes)}</div>\` : ''}
            
            <!-- AI Output -->
            \${task.ai_output ? \`<div class="mt-2 p-3 bg-primary-500/5 border border-primary-500/20 rounded-lg text-sm text-gray-300 max-h-40 overflow-y-auto"><i class="fas fa-robot mr-1 text-primary-400"></i> \${formatAIOutput(task.ai_output)}</div>\` : ''}
          </div>
        </div>
        <div class="flex flex-col gap-1.5 shrink-0">
          <select onchange="updateTaskStatus(\${task.id}, this.value)" class="bg-dark-900 border border-gray-700 rounded-lg px-2 py-1 text-xs focus:border-primary-500 outline-none">
            <option value="not_started" \${task.status==='not_started'?'selected':''}>Not Started</option>
            <option value="in_progress" \${task.status==='in_progress'?'selected':''}>In Progress</option>
            <option value="completed" \${task.status==='completed'?'selected':''}>Completed</option>
            <option value="skipped" \${task.status==='skipped'?'selected':''}>Skipped</option>
            <option value="blocked" \${task.status==='blocked'?'selected':''}>Blocked</option>
          </select>
          <button onclick="openTaskModal(\${task.id})" class="text-xs bg-gray-800 hover:bg-gray-700 text-gray-300 px-2 py-1 rounded-lg transition">
            <i class="fas fa-expand mr-1"></i> Open
          </button>
          <button onclick="generateAIAssist(\${task.id})" class="text-xs bg-primary-500/10 hover:bg-primary-500/20 text-primary-400 border border-primary-500/30 px-2 py-1 rounded-lg transition">
            <i class="fas fa-wand-magic-sparkles mr-1"></i> AI
          </button>
        </div>
      </div>
    </div>
  \`;
}

// ============ TASK ACTIONS ============
async function updateTaskStatus(taskId, status) {
  await api('/tasks/' + taskId, 'PUT', { status });
  if (state.currentPage === 'phase') renderPhase(state.currentPhase);
  else refreshPage();
}

async function toggleChecklistItem(taskId, index, checked) {
  const task = state.tasks.find(t => t.id === taskId);
  if (!task) return;
  const formData = safeParseJSON(task.form_data, {});
  const checklist = safeParseJSON(task.checklist, []);
  if (!formData.checklist) formData.checklist = new Array(checklist.length).fill(false);
  formData.checklist[index] = checked;
  await api('/tasks/' + taskId, 'PUT', { form_data: JSON.stringify(formData) });
  task.form_data = JSON.stringify(formData);
  // Auto-complete if all checked
  const allChecked = formData.checklist.every(Boolean);
  if (allChecked && task.status !== 'completed') {
    await updateTaskStatus(taskId, 'completed');
  }
}

async function markAllPhase(phase, status) {
  const tasks = state.tasks.filter(t => t.phase === phase);
  for (const t of tasks) {
    if (t.status !== status) await api('/tasks/' + t.id, 'PUT', { status });
  }
  renderPhase(phase);
}

async function generateAIAssist(taskId) {
  const task = state.tasks.find(t => t.id === taskId);
  if (!task) return;
  
  let prompt = task.ai_prompt_template || '';
  const client = state.selectedClient;
  if (client) {
    prompt = prompt.replace(/\\{\\{industry\\}\\}/g, client.industry || 'general');
    prompt = prompt.replace(/\\{\\{employee_count\\}\\}/g, client.employee_count || 'small');
    prompt = prompt.replace(/\\{\\{business_description\\}\\}/g, client.notes || client.business_name);
    prompt = prompt.replace(/\\{\\{.*?\\}\\}/g, '[to be filled]');
  }
  
  // Generate helpful content based on the task
  const aiOutput = generateLocalAIContent(task, client);
  await api('/tasks/' + taskId, 'PUT', { ai_output: aiOutput });
  task.ai_output = aiOutput;
  renderPhase(state.currentPhase);
}

function generateLocalAIContent(task, client) {
  const biz = client?.business_name || 'the business';
  const industry = client?.industry || 'general';
  const owner = client?.owner_name || 'the owner';
  
  const templates = {
    1: {
      1: \`**Introduction Email Template for \${biz}**\\n\\nSubject: Quick Question About Saving Time at \${biz}\\n\\nHi \${owner},\\n\\nI help small businesses in the \${industry} industry save 10-20 hours per week using simple AI tools. No complex tech - just practical solutions.\\n\\nWould you have 15 minutes this week for a quick chat? I'd love to learn about \${biz} and share some ideas that might help.\\n\\nBest regards,\\n[Your Name]\\n\\n**Call Script:**\\n1. Introduction (2 min) - Who you are, what you do\\n2. Their business (5 min) - What they do, current challenges\\n3. AI overview (3 min) - Simple examples relevant to them\\n4. Next steps (2 min) - Schedule discovery session\\n\\n**Key talking points:**\\n- AI is an assistant, not a replacement\\n- Start small, see results fast\\n- Other \${industry} businesses are already using it\`,
      2: \`**Business Discovery Questionnaire for \${biz}**\\n\\n**Company Overview:**\\n- Business name: \${biz}\\n- Industry: \${industry}\\n- Years in business: ___\\n- Annual revenue range: ___\\n- Number of employees: \${client?.employee_count || '___'}\\n\\n**Products/Services:**\\n- Main products/services offered: ___\\n- Best-selling items: ___\\n- Profit margins: ___\\n\\n**Customers:**\\n- Target customer profile: ___\\n- How customers find you: ___\\n- Average customer lifetime value: ___\\n- Customer retention rate: ___\\n\\n**Daily Operations:**\\n- What does a typical day look like? ___\\n- Peak hours/seasons: ___\\n- Most time-consuming tasks: ___\\n\\n**Growth Goals:**\\n- Where do you want to be in 1 year? ___\\n- Biggest obstacle to growth: ___\\n- Budget for new tools/technology: ___\`,
      3: \`**Pain Points Assessment for \${biz}**\\n\\n**Time Wasters (Rate 1-5 severity):**\\n[ ] Manual data entry\\n[ ] Repetitive email responses\\n[ ] Scheduling/booking management\\n[ ] Inventory tracking\\n[ ] Report generation\\n[ ] Social media management\\n[ ] Invoice processing\\n[ ] Customer follow-ups\\n\\n**Error-Prone Areas:**\\n[ ] Order processing mistakes\\n[ ] Billing errors\\n[ ] Miscommunication with customers\\n[ ] Inventory discrepancies\\n[ ] Scheduling conflicts\\n\\n**Probing Questions:**\\n1. What task do you wish you could eliminate?\\n2. What keeps you working late?\\n3. Where do balls get dropped most often?\\n4. What would you do with 10 extra hours/week?\\n5. What has a customer complained about recently?\\n\\n**Cost Estimation:**\\nFor each pain point, estimate:\\n- Hours wasted per week: ___\\n- Cost per error: ___\\n- Revenue lost: ___\`,
      4: \`**Tech Comfort Assessment for \${biz}**\\n\\n**Owner Assessment:**\\n- Smartphone usage: [ ] Basic [ ] Moderate [ ] Advanced\\n- Computer skills: [ ] Basic [ ] Moderate [ ] Advanced\\n- Social media: [ ] None [ ] Personal [ ] Business use\\n- Current apps used daily: ___\\n- Attitude toward new tech: [ ] Resistant [ ] Cautious [ ] Open [ ] Eager\\n\\n**Team Assessment (per employee):**\\nName: ___ | Role: ___ | Tech Level: [ ]1 [ ]2 [ ]3 [ ]4 [ ]5\\n\\n**AI Perception Check:**\\n- Has heard of ChatGPT: [ ] Yes [ ] No\\n- Concerns about AI: ___\\n- Excitement about AI: ___\\n- Previous automation experience: ___\\n\\n**Training Needs:**\\n- Preferred learning style: [ ] Written [ ] Video [ ] Hands-on [ ] One-on-one\\n- Available time for training: ___\\n- Biggest tech frustration: ___\`,
      5: \`**Current Technology Inventory for \${biz}**\\n\\n**Category | Tool | Monthly Cost | Usage Level | Integration Ready**\\n\\n**Point of Sale / Payments:**\\n- [ ] Square | Shopify | Stripe | Other: ___\\n\\n**CRM / Customer Management:**\\n- [ ] HubSpot | Salesforce | None | Other: ___\\n\\n**Email / Communication:**\\n- [ ] Gmail | Outlook | Other: ___\\n- [ ] Mailchimp | Constant Contact | None\\n\\n**Accounting / Finance:**\\n- [ ] QuickBooks | Xero | FreshBooks | Other: ___\\n\\n**Scheduling / Booking:**\\n- [ ] Calendly | Acuity | None | Other: ___\\n\\n**Social Media:**\\n- [ ] Buffer | Hootsuite | Manual | Other: ___\\n\\n**Project Management:**\\n- [ ] Trello | Asana | Monday | None | Other: ___\\n\\n**Website:**\\n- Platform: [ ] WordPress | Wix | Squarespace | Custom\\n- Analytics: [ ] Yes [ ] No\\n\\n**Notes on underutilized tools:** ___\\n**Notes on tools they want to replace:** ___\`,
      6: \`**Goals & Success Metrics for \${biz}**\\n\\n**Primary Goals (select top 3):**\\n[ ] Save time on repetitive tasks\\n[ ] Increase revenue\\n[ ] Reduce errors/mistakes\\n[ ] Improve customer satisfaction\\n[ ] Scale without hiring\\n[ ] Better data-driven decisions\\n[ ] Improve marketing ROI\\n[ ] Reduce operational costs\\n\\n**SMART Goal Templates:**\\n\\n1. Time Savings:\\n   Goal: Save ___ hours per week by automating ___\\n   Baseline: Currently spending ___ hours/week\\n   Target: ___ hours/week\\n   By: ___ (date)\\n\\n2. Revenue Impact:\\n   Goal: Increase revenue by ___% through ___\\n   Baseline: Current monthly revenue $___\\n   Target: $___/month\\n   By: ___ (date)\\n\\n3. Error Reduction:\\n   Goal: Reduce ___ errors by ___%\\n   Baseline: ___ errors per month\\n   Target: ___ errors per month\\n   By: ___ (date)\\n\\n**How will we measure success?**\\n- Weekly check-ins: [ ] Yes [ ] No\\n- Monthly reports: [ ] Yes [ ] No\\n- Dashboard tracking: [ ] Yes [ ] No\`,
      7: \`**Consulting Agreement Outline for \${biz}**\\n\\n**AGREEMENT CHECKLIST:**\\n\\n[ ] **Scope of Work**\\n    - AI opportunity assessment\\n    - Tool selection & implementation\\n    - Team training\\n    - 30/60/90-day support\\n\\n[ ] **Timeline**\\n    - Start date: ___\\n    - Phase 1-2 (Discovery & Audit): Weeks 1-2\\n    - Phase 3 (Strategy): Week 3\\n    - Phase 4 (Integration): Weeks 4-6\\n    - Phase 5 (Training): Weeks 7-8\\n    - Phase 6 (Monitoring): Weeks 9-12\\n\\n[ ] **Deliverables**\\n    - Business audit report\\n    - AI integration roadmap\\n    - Configured AI tools\\n    - Training materials\\n    - Monthly progress reports\\n    - Handoff documentation\\n\\n[ ] **Payment Terms**\\n    - Total engagement fee: $___\\n    - Payment schedule: ___\\n    - Expenses policy: ___\\n\\n[ ] **NDA Key Points**\\n    - Business data protection\\n    - Customer information security\\n    - Tool credential handling\\n    - Duration: ___ months after engagement\\n\\n[ ] **Signatures**\\n    - Consultant: _______________ Date: ___\\n    - Client: _______________ Date: ___\`
    }
  };

  // Generate phase-specific content
  const phaseTemplates = templates[task.phase];
  if (phaseTemplates && phaseTemplates[task.task_number]) {
    return phaseTemplates[task.phase === 1 ? task.task_number : task.task_number];
  }

  // Generic template for other phases
  return generateGenericTemplate(task, client);
}

function generateGenericTemplate(task, client) {
  const biz = client?.business_name || 'the business';
  const industry = client?.industry || 'general';
  
  const phaseContent = {
    2: \`**\${task.title} - \${biz}**\\n\\n**Purpose:** \${task.description}\\n\\n**Deliverables:** \${task.deliverables || 'See task description'}\\n\\n**Approach:**\\n1. Schedule time with \${client?.owner_name || 'the owner'} and key staff\\n2. Use structured questionnaire / interview\\n3. Document findings systematically\\n4. Rate opportunities by impact and effort\\n\\n**Key Questions to Ask:**\\n- How is this process currently handled?\\n- How much time does it take?\\n- What are the common errors or bottlenecks?\\n- What would the ideal process look like?\\n- What tools are currently used?\\n\\n**Rating Matrix:**\\n| Area | Impact (1-5) | Effort (1-5) | Priority |\\n|------|-------------|-------------|----------|\\n| [Area 1] | ___ | ___ | ___ |\\n| [Area 2] | ___ | ___ | ___ |\\n| [Area 3] | ___ | ___ | ___ |\\n\\n**Notes:** ___\`,
    3: \`**\${task.title} - \${biz}**\\n\\n**Purpose:** \${task.description}\\n\\n**Deliverables:** \${task.deliverables || 'See task description'}\\n\\n**Recommended Framework:**\\n\\n**Impact vs. Effort Matrix:**\\n\\n         HIGH IMPACT\\n              |\\n  Quick Wins  |  Major Projects\\n  (DO FIRST)  |  (PLAN CAREFULLY)\\n-------------|---------------\\n  Fill-ins    |  Time Sinks\\n  (DELEGATE)  |  (AVOID/DEFER)\\n              |\\n         LOW IMPACT\\n    LOW EFFORT    HIGH EFFORT\\n\\n**Recommended AI Tools for \${industry}:**\\n- ChatGPT / Claude - Content & communication\\n- Zapier / Make - Workflow automation\\n- HubSpot AI - CRM & marketing\\n- Jasper - Marketing content\\n- Motion - Scheduling & planning\\n\\n**30/60/90 Day Template:**\\n- Days 1-30: Quick wins, basic setup\\n- Days 31-60: Core integrations, training\\n- Days 61-90: Optimization, expansion\\n\\n**Budget Estimate:**\\n| Item | Monthly Cost | One-Time | Notes |\\n|------|-------------|----------|-------|\\n| [Tool 1] | $__ | $__ | ___ |\\n| [Tool 2] | $__ | $__ | ___ |\\n| Consultant | $__ | $__ | ___ |\\n| **Total** | **$__** | **$__** | ___ |\`,
    4: \`**\${task.title} - \${biz}**\\n\\n**Purpose:** \${task.description}\\n\\n**Deliverables:** \${task.deliverables || 'See task description'}\\n\\n**Setup Checklist:**\\n\\n[ ] **Pre-Setup:**\\n    - Confirm tool selections\\n    - Gather all login credentials\\n    - Backup existing data\\n    - Notify affected team members\\n\\n[ ] **Account Setup:**\\n    - Create accounts with business email\\n    - Configure billing (use business card)\\n    - Set up MFA / 2FA\\n    - Add team members with appropriate roles\\n\\n[ ] **Integration:**\\n    - Map data flows between systems\\n    - Configure API connections\\n    - Set up Zapier/Make workflows\\n    - Test data sync\\n\\n[ ] **Configuration:**\\n    - Customize for \${biz} branding\\n    - Import existing data\\n    - Set up templates\\n    - Configure notifications/alerts\\n\\n[ ] **Testing:**\\n    - End-to-end workflow test\\n    - Edge case testing\\n    - Performance check\\n    - User acceptance test\\n\\n**Rollback Plan:**\\nIf issues arise: ___\`,
    5: \`**\${task.title} - \${biz}**\\n\\n**Purpose:** \${task.description}\\n\\n**Deliverables:** \${task.deliverables || 'See task description'}\\n\\n**Training Plan:**\\n\\n**Session 1: Introduction (30 min)**\\n- What is AI and what it means for \${biz}\\n- Demo of tools in action\\n- Q&A to address concerns\\n- AI is your assistant, not replacement\\n\\n**Session 2: Hands-On (60 min)**\\n- Tool walkthrough per role\\n- Practice with real scenarios\\n- Common tips & tricks\\n- Troubleshooting basics\\n\\n**Session 3: Advanced (30 min)**\\n- Power user features\\n- Custom workflows\\n- Best practices\\n- Ongoing learning resources\\n\\n**Training Materials Needed:**\\n[ ] Quick-start guide (1-pager)\\n[ ] Step-by-step screenshots\\n[ ] Video recordings\\n[ ] FAQ document\\n[ ] Feedback form\\n\\n**Change Management:**\\n- Address fears openly\\n- Celebrate early wins\\n- Identify AI champions\\n- Create safe space for questions\`,
    6: \`**\${task.title} - \${biz}**\\n\\n**Purpose:** \${task.description}\\n\\n**Deliverables:** \${task.deliverables || 'See task description'}\\n\\n**Monitoring Framework:**\\n\\n**Weekly Checks:**\\n- AI tool uptime & performance\\n- User adoption rates\\n- Error/issue count\\n- Quick feedback from team\\n\\n**Monthly Report Template:**\\n\\n**Executive Summary**\\n- Overall health: [ ] Green [ ] Yellow [ ] Red\\n- Tasks automated this month: ___\\n- Hours saved: ___\\n- Cost savings: $___\\n\\n**KPI Dashboard:**\\n| Metric | Baseline | Current | Target | Status |\\n|--------|----------|---------|--------|--------|\\n| Time saved/week | ___hrs | ___hrs | ___hrs | ___ |\\n| Error rate | ___% | ___% | ___% | ___ |\\n| Customer satisfaction | ___/10 | ___/10 | ___/10 | ___ |\\n| Revenue impact | $___ | $___ | $___ | ___ |\\n\\n**Optimization Opportunities:**\\n1. ___\\n2. ___\\n3. ___\\n\\n**Next Steps:**\\n- ___\`
  };

  return phaseContent[task.phase] || \`**\${task.title}**\\n\\n\${task.description}\\n\\n**Deliverables:** \${task.deliverables}\\n\\nUse the checklist to track progress on this task. Click each item as you complete it.\`;
}

// ============ TASK MODAL ============
async function openTaskModal(taskId) {
  const task = state.tasks.find(t => t.id === taskId);
  if (!task) return;
  const colors = PHASE_COLORS[task.phase];
  const checklist = safeParseJSON(task.checklist, []);
  const formData = safeParseJSON(task.form_data, {});

  document.getElementById('modalContent').innerHTML = \`
    <div class="p-6">
      <div class="flex items-center justify-between mb-6">
        <div class="flex items-center gap-3">
          <div class="w-10 h-10 rounded-xl \${colors.bg} flex items-center justify-center \${colors.text} font-bold">\${task.task_number}</div>
          <div>
            <h3 class="text-lg font-bold text-white">\${esc(task.title)}</h3>
            <p class="text-sm text-gray-400">Phase \${task.phase}: \${esc(task.phase_name)}</p>
          </div>
        </div>
        <button onclick="closeModal()" class="text-gray-500 hover:text-gray-300 p-2"><i class="fas fa-times text-lg"></i></button>
      </div>

      <div class="space-y-6">
        <!-- Status & Assignment -->
        <div class="grid grid-cols-2 gap-4">
          <div>
            <label class="text-xs text-gray-500 block mb-1">Status</label>
            <select id="modal-status" class="w-full bg-dark-950 border border-gray-700 rounded-lg px-3 py-2 text-sm">
              <option value="not_started" \${task.status==='not_started'?'selected':''}>Not Started</option>
              <option value="in_progress" \${task.status==='in_progress'?'selected':''}>In Progress</option>
              <option value="completed" \${task.status==='completed'?'selected':''}>Completed</option>
              <option value="skipped" \${task.status==='skipped'?'selected':''}>Skipped</option>
              <option value="blocked" \${task.status==='blocked'?'selected':''}>Blocked</option>
            </select>
          </div>
          <div>
            <label class="text-xs text-gray-500 block mb-1">Due Date</label>
            <input type="date" id="modal-duedate" value="\${task.due_date||''}" class="w-full bg-dark-950 border border-gray-700 rounded-lg px-3 py-2 text-sm">
          </div>
        </div>

        <!-- Description -->
        <div>
          <label class="text-xs text-gray-500 block mb-1">Description</label>
          <div class="bg-dark-950 rounded-lg p-3 text-sm text-gray-300">\${esc(task.description)}</div>
        </div>

        <!-- Deliverables -->
        \${task.deliverables ? \`<div>
          <label class="text-xs text-gray-500 block mb-1"><i class="fas fa-file-lines mr-1"></i> Deliverables</label>
          <div class="bg-dark-950 rounded-lg p-3 text-sm text-gray-300">\${esc(task.deliverables)}</div>
        </div>\` : ''}

        <!-- Notes -->
        <div>
          <label class="text-xs text-gray-500 block mb-1"><i class="fas fa-sticky-note mr-1"></i> Notes</label>
          <textarea id="modal-notes" rows="3" class="w-full bg-dark-950 border border-gray-700 rounded-lg px-3 py-2 text-sm resize-none" placeholder="Add notes for this task...">\${task.notes||''}</textarea>
        </div>

        <!-- AI Assist -->
        <div>
          <div class="flex items-center justify-between mb-2">
            <label class="text-xs text-gray-500"><i class="fas fa-robot mr-1"></i> AI Assistant Output</label>
            <button onclick="generateAIAssist(\${task.id});openTaskModal(\${task.id})" class="text-xs bg-primary-500/10 hover:bg-primary-500/20 text-primary-400 border border-primary-500/30 px-3 py-1 rounded-lg transition">
              <i class="fas fa-wand-magic-sparkles mr-1"></i> Generate
            </button>
          </div>
          <div class="bg-dark-950 rounded-lg p-3 text-sm text-gray-300 max-h-60 overflow-y-auto whitespace-pre-wrap">\${task.ai_output ? formatAIOutput(task.ai_output) : '<span class="text-gray-500">Click Generate to create AI-assisted content for this task</span>'}</div>
        </div>

        <!-- Actions -->
        <div class="flex justify-end gap-3 pt-4 border-t border-gray-700">
          <button onclick="closeModal()" class="px-4 py-2 rounded-lg text-sm text-gray-400 hover:bg-gray-800 transition">Cancel</button>
          <button onclick="saveTaskModal(\${task.id})" class="bg-primary-600 hover:bg-primary-700 text-white px-4 py-2 rounded-lg text-sm font-medium transition">
            <i class="fas fa-save mr-1"></i> Save Changes
          </button>
        </div>
      </div>
    </div>
  \`;
  document.getElementById('modalOverlay').classList.remove('hidden');
}

async function saveTaskModal(taskId) {
  const status = document.getElementById('modal-status').value;
  const due_date = document.getElementById('modal-duedate').value;
  const notes = document.getElementById('modal-notes').value;
  await api('/tasks/' + taskId, 'PUT', { status, due_date: due_date || null, notes: notes || null });
  closeModal();
  renderPhase(state.currentPhase);
}

// ============ CLIENT MODALS ============
function openNewClientModal() {
  document.getElementById('modalContent').innerHTML = \`
    <div class="p-6">
      <div class="flex items-center justify-between mb-6">
        <h3 class="text-lg font-bold text-white"><i class="fas fa-building mr-2 text-primary-400"></i>New Client</h3>
        <button onclick="closeModal()" class="text-gray-500 hover:text-gray-300 p-2"><i class="fas fa-times text-lg"></i></button>
      </div>
      <div class="space-y-4">
        <div class="grid grid-cols-2 gap-4">
          <div>
            <label class="text-xs text-gray-500 block mb-1">Business Name *</label>
            <input type="text" id="nc-name" class="w-full bg-dark-950 border border-gray-700 rounded-lg px-3 py-2 text-sm" placeholder="Acme Corp">
          </div>
          <div>
            <label class="text-xs text-gray-500 block mb-1">Owner Name *</label>
            <input type="text" id="nc-owner" class="w-full bg-dark-950 border border-gray-700 rounded-lg px-3 py-2 text-sm" placeholder="John Smith">
          </div>
        </div>
        <div class="grid grid-cols-2 gap-4">
          <div>
            <label class="text-xs text-gray-500 block mb-1">Email</label>
            <input type="email" id="nc-email" class="w-full bg-dark-950 border border-gray-700 rounded-lg px-3 py-2 text-sm" placeholder="john@acme.com">
          </div>
          <div>
            <label class="text-xs text-gray-500 block mb-1">Phone</label>
            <input type="tel" id="nc-phone" class="w-full bg-dark-950 border border-gray-700 rounded-lg px-3 py-2 text-sm" placeholder="+1 555-0123">
          </div>
        </div>
        <div class="grid grid-cols-2 gap-4">
          <div>
            <label class="text-xs text-gray-500 block mb-1">Industry</label>
            <select id="nc-industry" class="w-full bg-dark-950 border border-gray-700 rounded-lg px-3 py-2 text-sm">
              <option value="">Select...</option>
              <option>Retail</option><option>Restaurant / Food</option><option>Healthcare</option><option>Legal</option>
              <option>Real Estate</option><option>Construction</option><option>Professional Services</option><option>E-commerce</option>
              <option>Education</option><option>Fitness / Wellness</option><option>Beauty / Salon</option><option>Automotive</option>
              <option>Manufacturing</option><option>Technology</option><option>Marketing / Agency</option><option>Other</option>
            </select>
          </div>
          <div>
            <label class="text-xs text-gray-500 block mb-1">Employees</label>
            <input type="number" id="nc-employees" class="w-full bg-dark-950 border border-gray-700 rounded-lg px-3 py-2 text-sm" placeholder="10">
          </div>
        </div>
        <div>
          <label class="text-xs text-gray-500 block mb-1">Website</label>
          <input type="url" id="nc-website" class="w-full bg-dark-950 border border-gray-700 rounded-lg px-3 py-2 text-sm" placeholder="https://acme.com">
        </div>
        <div>
          <label class="text-xs text-gray-500 block mb-1">Notes</label>
          <textarea id="nc-notes" rows="3" class="w-full bg-dark-950 border border-gray-700 rounded-lg px-3 py-2 text-sm resize-none" placeholder="Initial notes about the client..."></textarea>
        </div>
        <div class="flex justify-end gap-3 pt-4 border-t border-gray-700">
          <button onclick="closeModal()" class="px-4 py-2 rounded-lg text-sm text-gray-400 hover:bg-gray-800 transition">Cancel</button>
          <button onclick="saveNewClient()" class="bg-primary-600 hover:bg-primary-700 text-white px-4 py-2 rounded-lg text-sm font-medium transition">
            <i class="fas fa-plus mr-1"></i> Create Client
          </button>
        </div>
      </div>
    </div>
  \`;
  document.getElementById('modalOverlay').classList.remove('hidden');
}

async function saveNewClient() {
  const data = {
    business_name: document.getElementById('nc-name').value,
    owner_name: document.getElementById('nc-owner').value,
    email: document.getElementById('nc-email').value,
    phone: document.getElementById('nc-phone').value,
    industry: document.getElementById('nc-industry').value,
    employee_count: parseInt(document.getElementById('nc-employees').value) || null,
    website: document.getElementById('nc-website').value,
    notes: document.getElementById('nc-notes').value
  };
  if (!data.business_name || !data.owner_name) { alert('Business name and owner name are required'); return; }
  const result = await api('/clients', 'POST', data);
  closeModal();
  await loadClients();
  await selectClient(result.id);
  document.getElementById('clientSelector').value = result.id;
  showPage('dashboard');
}

async function openEditClientModal(clientId) {
  const client = await api('/clients/' + clientId);
  document.getElementById('modalContent').innerHTML = \`
    <div class="p-6">
      <div class="flex items-center justify-between mb-6">
        <h3 class="text-lg font-bold text-white"><i class="fas fa-pen mr-2 text-primary-400"></i>Edit Client</h3>
        <button onclick="closeModal()" class="text-gray-500 hover:text-gray-300 p-2"><i class="fas fa-times text-lg"></i></button>
      </div>
      <div class="space-y-4">
        <div class="grid grid-cols-2 gap-4">
          <div>
            <label class="text-xs text-gray-500 block mb-1">Business Name</label>
            <input type="text" id="ec-name" value="\${esc(client.business_name)}" class="w-full bg-dark-950 border border-gray-700 rounded-lg px-3 py-2 text-sm">
          </div>
          <div>
            <label class="text-xs text-gray-500 block mb-1">Owner Name</label>
            <input type="text" id="ec-owner" value="\${esc(client.owner_name)}" class="w-full bg-dark-950 border border-gray-700 rounded-lg px-3 py-2 text-sm">
          </div>
        </div>
        <div class="grid grid-cols-2 gap-4">
          <div>
            <label class="text-xs text-gray-500 block mb-1">Email</label>
            <input type="email" id="ec-email" value="\${esc(client.email||'')}" class="w-full bg-dark-950 border border-gray-700 rounded-lg px-3 py-2 text-sm">
          </div>
          <div>
            <label class="text-xs text-gray-500 block mb-1">Phone</label>
            <input type="tel" id="ec-phone" value="\${esc(client.phone||'')}" class="w-full bg-dark-950 border border-gray-700 rounded-lg px-3 py-2 text-sm">
          </div>
        </div>
        <div class="grid grid-cols-2 gap-4">
          <div>
            <label class="text-xs text-gray-500 block mb-1">Industry</label>
            <input type="text" id="ec-industry" value="\${esc(client.industry||'')}" class="w-full bg-dark-950 border border-gray-700 rounded-lg px-3 py-2 text-sm">
          </div>
          <div>
            <label class="text-xs text-gray-500 block mb-1">Employees</label>
            <input type="number" id="ec-employees" value="\${client.employee_count||''}" class="w-full bg-dark-950 border border-gray-700 rounded-lg px-3 py-2 text-sm">
          </div>
        </div>
        <div>
          <label class="text-xs text-gray-500 block mb-1">Status</label>
          <select id="ec-status" class="w-full bg-dark-950 border border-gray-700 rounded-lg px-3 py-2 text-sm">
            \${['discovery','audit','strategy','integration','training','monitoring','completed'].map(s => 
              '<option value="'+s+'" '+(client.status===s?'selected':'')+'>'+s.charAt(0).toUpperCase()+s.slice(1)+'</option>'
            ).join('')}
          </select>
        </div>
        <div>
          <label class="text-xs text-gray-500 block mb-1">Notes</label>
          <textarea id="ec-notes" rows="3" class="w-full bg-dark-950 border border-gray-700 rounded-lg px-3 py-2 text-sm resize-none">\${client.notes||''}</textarea>
        </div>
        <div class="flex justify-end gap-3 pt-4 border-t border-gray-700">
          <button onclick="closeModal()" class="px-4 py-2 rounded-lg text-sm text-gray-400 hover:bg-gray-800 transition">Cancel</button>
          <button onclick="saveEditClient(\${client.id})" class="bg-primary-600 hover:bg-primary-700 text-white px-4 py-2 rounded-lg text-sm font-medium transition">
            <i class="fas fa-save mr-1"></i> Save
          </button>
        </div>
      </div>
    </div>
  \`;
  document.getElementById('modalOverlay').classList.remove('hidden');
}

async function saveEditClient(clientId) {
  const data = {
    business_name: document.getElementById('ec-name').value,
    owner_name: document.getElementById('ec-owner').value,
    email: document.getElementById('ec-email').value,
    phone: document.getElementById('ec-phone').value,
    industry: document.getElementById('ec-industry').value,
    employee_count: parseInt(document.getElementById('ec-employees').value) || null,
    status: document.getElementById('ec-status').value,
    notes: document.getElementById('ec-notes').value
  };
  await api('/clients/' + clientId, 'PUT', data);
  closeModal();
  await loadClients();
  if (state.selectedClient?.id === clientId) await selectClient(clientId);
  refreshPage();
}

async function deleteClient(id) {
  if (!confirm('Delete this client and all their data? This cannot be undone.')) return;
  await api('/clients/' + id, 'DELETE');
  if (state.selectedClient?.id === id) state.selectedClient = null;
  await loadClients();
  refreshPage();
}

// ============ UTILITIES ============
function closeModal() { document.getElementById('modalOverlay').classList.add('hidden'); }
function esc(str) { if (!str) return ''; const d = document.createElement('div'); d.textContent = str; return d.innerHTML; }
function safeParseJSON(str, fallback) { try { return typeof str === 'string' ? JSON.parse(str) : (str || fallback); } catch(e) { return fallback; } }

function formatAIOutput(text) {
  if (!text) return '';
  return esc(text)
    .replace(/\\*\\*(.*?)\\*\\*/g, '<strong class="text-white">$1</strong>')
    .replace(/\\n/g, '<br>')
    .replace(/\\[ \\]/g, '<span class="text-gray-500">&#9744;</span>')
    .replace(/\\[x\\]/g, '<span class="text-green-400">&#9745;</span>');
}

function timeAgo(dateStr) {
  if (!dateStr) return '';
  const now = new Date();
  const date = new Date(dateStr);
  const diff = Math.floor((now - date) / 1000);
  if (diff < 60) return 'just now';
  if (diff < 3600) return Math.floor(diff/60) + 'm ago';
  if (diff < 86400) return Math.floor(diff/3600) + 'h ago';
  return Math.floor(diff/86400) + 'd ago';
}

function toggleSidebar() {
  const sb = document.getElementById('sidebar');
  sb.classList.toggle('-translate-x-full');
}

// Close modal on backdrop click
document.getElementById('modalOverlay').addEventListener('click', (e) => {
  if (e.target === document.getElementById('modalOverlay')) closeModal();
});

// Init
init();
</script>
</body>
</html>`
}

export default app
