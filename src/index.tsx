import { Hono } from 'hono'
import { cors } from 'hono/cors'

type Bindings = {
  DB: D1Database
}

const app = new Hono<{ Bindings: Bindings }>()

app.use('/api/*', cors())

// ==================== DATABASE INIT ====================
async function initDB(db: D1Database) {
  await db.exec(`
    CREATE TABLE IF NOT EXISTS clients (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      business_name TEXT NOT NULL,
      owner_name TEXT NOT NULL,
      email TEXT,
      phone TEXT,
      industry TEXT,
      employee_count INTEGER,
      website TEXT,
      tech_comfort_level TEXT DEFAULT 'unknown',
      status TEXT DEFAULT 'discovery',
      start_date TEXT DEFAULT (date('now')),
      target_end_date TEXT,
      notes TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS task_templates (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      phase INTEGER NOT NULL,
      task_number INTEGER NOT NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      phase_name TEXT NOT NULL,
      deliverables TEXT,
      checklist TEXT,
      ai_prompt_template TEXT,
      sort_order INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS client_tasks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      client_id INTEGER NOT NULL,
      task_template_id INTEGER NOT NULL,
      status TEXT DEFAULT 'not_started',
      assigned_to TEXT,
      due_date TEXT,
      completed_at TEXT,
      notes TEXT,
      form_data TEXT,
      ai_output TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE CASCADE,
      FOREIGN KEY (task_template_id) REFERENCES task_templates(id)
    );
    CREATE TABLE IF NOT EXISTS activity_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      client_id INTEGER NOT NULL,
      task_id INTEGER,
      action TEXT NOT NULL,
      details TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE CASCADE
    );
    CREATE TABLE IF NOT EXISTS business_processes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      client_id INTEGER NOT NULL,
      process_name TEXT NOT NULL,
      department TEXT,
      description TEXT,
      steps TEXT,
      pain_points TEXT,
      automation_potential TEXT DEFAULT 'low',
      ai_enhancement_potential TEXT DEFAULT 'low',
      current_tools TEXT,
      notes TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE CASCADE
    );
    CREATE TABLE IF NOT EXISTS ai_tools (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      client_id INTEGER NOT NULL,
      tool_name TEXT NOT NULL,
      category TEXT,
      use_case TEXT,
      monthly_cost REAL DEFAULT 0,
      setup_status TEXT DEFAULT 'recommended',
      integration_notes TEXT,
      priority TEXT DEFAULT 'medium',
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE CASCADE
    );
    CREATE TABLE IF NOT EXISTS roi_metrics (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      client_id INTEGER NOT NULL,
      metric_name TEXT NOT NULL,
      metric_type TEXT,
      baseline_value REAL,
      current_value REAL,
      target_value REAL,
      unit TEXT,
      measurement_date TEXT DEFAULT (date('now')),
      notes TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE CASCADE
    );
  `)
}

async function seedTaskTemplates(db: D1Database) {
  const count = await db.prepare('SELECT COUNT(*) as c FROM task_templates').first<{c:number}>()
  if (count && count.c > 0) return

  const tasks = [
    [1,1,'Initial Outreach / Intro Call','Introduce yourself and your services; briefly explain how AI can benefit small businesses without overwhelming the owner','First Contact & Business Discovery','Call notes, initial interest assessment','["Schedule intro call","Prepare elevator pitch","Send calendar invite","Complete call","Document key takeaways","Send follow-up email"]','Generate a professional introduction email for an AI consultant reaching out to a small business owner in the {{industry}} industry. Keep it friendly, non-technical, and focused on benefits.',1],
    [1,2,'Understand the Business','Ask foundational questions: What do you sell? Who are your customers? How many employees? What does a typical day look like?','First Contact & Business Discovery','Business profile document','["Business model clarified","Customer segments identified","Employee count & roles documented","Daily operations flow mapped","Revenue streams noted","Key challenges captured"]','Create a comprehensive business discovery questionnaire for a {{industry}} business with {{employee_count}} employees.',2],
    [1,3,'Identify Pain Points','Dig into where time is wasted, where mistakes happen, what tasks are repetitive, and what keeps the owner up at night','First Contact & Business Discovery','Pain points assessment document','["Time-wasting tasks identified","Error-prone processes flagged","Repetitive tasks listed","Owner stress points documented","Cost of each pain point estimated","Priority pain points ranked"]','Based on a {{industry}} business, generate a list of common pain points and probing questions to uncover hidden inefficiencies.',3],
    [1,4,'Assess Tech Comfort Level','Gauge the owner and team familiarity with technology; identify any resistance or fear around AI adoption','First Contact & Business Discovery','Tech readiness assessment','["Owner tech comfort rated","Team tech comfort rated","AI concerns documented","Previous tech adoption history","Training needs identified","Change resistance level assessed"]','Create a technology comfort assessment survey for a small business team.',4],
    [1,5,'Review Current Tools & Software','Inventory all existing software, apps, and platforms the business uses (POS, CRM, email, scheduling, accounting, etc.)','First Contact & Business Discovery','Technology stack inventory','["All software platforms listed","Subscription costs documented","Integration capabilities noted","Underutilized tools identified","Redundant tools flagged","API availability checked"]','Generate a comprehensive technology audit checklist for a small business organized by department.',5],
    [1,6,'Define Goals & Success Metrics','Establish what success looks like: time saved, revenue increased, errors reduced, customer satisfaction improved','First Contact & Business Discovery','Goals and KPI document','["Primary goals defined","Success metrics established","Baseline measurements taken","Target values set","Timeline for goals agreed","Measurement method confirmed"]','Help define SMART goals and success metrics for AI integration. Suggest specific KPIs for time savings, cost reduction, and revenue impact.',6],
    [1,7,'Sign Consulting Agreement / NDA','Execute a consulting services agreement and NDA to protect both parties before sharing sensitive business information','First Contact & Business Discovery','Signed agreement and NDA','["Agreement terms drafted","Scope of work defined","Payment terms agreed","NDA prepared","Both parties signed","Copies distributed"]','Generate an outline for an AI consulting services agreement for a small business engagement.',7],
    [2,1,'Map All Business Processes','Document every major workflow end-to-end: sales, customer service, operations, admin, marketing, and fulfillment','Business Audit & AI Opportunity Assessment','Process map documentation','["Sales process mapped","Customer service workflow documented","Operations workflow mapped","Admin processes documented","Marketing workflow captured","Fulfillment process mapped"]','Create a business process mapping template. For each department list typical workflows with steps, inputs, outputs, and responsible parties.',8],
    [2,2,'Identify Automation Opportunities','Flag repetitive, rule-based, or high-volume tasks that are strong candidates for AI or automation tools','Business Audit & AI Opportunity Assessment','Automation opportunity matrix','["Repetitive tasks flagged","Rule-based tasks identified","High-volume tasks noted","Automation feasibility assessed","Quick wins highlighted","Complexity ratings assigned"]','Analyze business processes and identify the top automation opportunities. Rate each by impact, ease of implementation, and estimated time savings.',9],
    [2,3,'Identify AI Enhancement Opportunities','Flag tasks requiring judgment, communication, or creativity where AI can assist (not fully automate) the human doing the work','Business Audit & AI Opportunity Assessment','AI enhancement opportunity list','["Judgment-based tasks identified","Communication tasks reviewed","Creative tasks assessed","AI assistance level defined","Human-AI collaboration model proposed","Enhancement priorities ranked"]','Identify tasks that require human judgment, creativity, or communication where AI can enhance the worker. Suggest specific AI tools.',10],
    [2,4,'Assess Data Availability & Quality','Determine what data the business has, where it lives, and whether it is clean enough to support AI tools and insights','Business Audit & AI Opportunity Assessment','Data assessment report','["Data sources inventoried","Data quality evaluated","Data gaps identified","Data cleaning needs noted","Data privacy compliance checked","Data integration requirements listed"]','Create a data readiness assessment checklist for AI implementation in a small business.',11],
    [2,5,'Evaluate Customer Touchpoints','Review how the business interacts with customers (inquiries, bookings, follow-ups, support) for AI communication opportunities','Business Audit & AI Opportunity Assessment','Customer touchpoint map','["All customer touchpoints listed","Response times measured","Communication channels documented","Follow-up processes reviewed","Support workflow analyzed","AI opportunity for each touchpoint rated"]','Map all customer touchpoints and identify where AI chatbots or automated responses could improve response times.',12],
    [2,6,'Review Marketing & Content Workflow','Assess how content is created: social posts, emails, ads, product descriptions — identify where AI writing tools can help','Business Audit & AI Opportunity Assessment','Content workflow assessment','["Content types inventoried","Creation process documented","Publishing schedule reviewed","Content gaps identified","AI content opportunities flagged","Tool recommendations prepared"]','Analyze the marketing and content workflow. Recommend where AI writing tools could streamline content creation.',13],
    [2,7,'Analyze Reporting & Decision-Making','Understand how the owner makes decisions; identify if AI-powered dashboards or analytics could improve visibility','Business Audit & AI Opportunity Assessment','Decision-making analysis','["Current reporting methods documented","Decision-making process mapped","Data blindspots identified","Dashboard requirements gathered","Analytics tool options listed","Reporting automation opportunities flagged"]','Assess the decision-making and reporting needs. Suggest AI-powered analytics dashboards and automated reporting tools.',14],
    [2,8,'Document the Audit Findings','Compile all findings into a structured report ranking opportunities by impact, ease of implementation, and cost','Business Audit & AI Opportunity Assessment','Complete audit report','["All findings compiled","Opportunities ranked by impact","Implementation ease assessed","Cost estimates included","Executive summary written","Presentation prepared"]','Create an executive summary template for an AI opportunity audit report.',15],
    [3,1,'Prioritize AI Use Cases','Rank identified opportunities using an impact vs. effort matrix; focus on quick wins first to build trust and momentum','Strategy & AI Roadmap Development','Prioritized use case matrix','["All opportunities listed","Impact scores assigned","Effort scores assigned","Matrix plotted","Quick wins identified","Priority order finalized"]','Create an impact vs. effort matrix for AI opportunities. Score each on a 1-5 scale for business impact and implementation effort.',16],
    [3,2,'Research & Select AI Tools','Identify the best-fit AI tools for each use case (ChatGPT, Zapier, Make, Jasper, HubSpot AI, etc.) within budget','Strategy & AI Roadmap Development','Tool recommendation report','["Use cases matched to tools","Tool features compared","Pricing analyzed","Integration compatibility verified","Free trials identified","Final tool list approved"]','Recommend the best AI tools for each use case. Compare options by features, pricing, ease of use, and integration capabilities.',17],
    [3,3,'Build a Phased Implementation Roadmap','Create a 30/60/90-day plan with milestones, responsible parties, and expected outcomes for each AI initiative','Strategy & AI Roadmap Development','30/60/90-day roadmap document','["30-day milestones set","60-day milestones set","90-day milestones set","Responsible parties assigned","Expected outcomes defined","Dependencies identified"]','Create a detailed 30/60/90-day AI implementation roadmap with milestones, responsible parties, dependencies, and expected outcomes.',18],
    [3,4,'Estimate Costs & ROI','Provide a clear breakdown of tool costs, consultant time, and projected return on investment for each phase','Strategy & AI Roadmap Development','Cost-benefit analysis document','["Tool costs calculated","Consultant time estimated","Implementation costs totaled","ROI projections made","Payback period calculated","Budget approval obtained"]','Generate a detailed cost-benefit analysis for AI implementation. Estimate monthly costs, setup fees, consultant hours, and projected ROI.',19],
    [3,5,'Present Strategy to Business Owner','Walk through the roadmap in a clear, non-technical presentation; address concerns, adjust priorities based on feedback','Strategy & AI Roadmap Development','Strategy presentation, meeting notes','["Presentation prepared","Non-technical language used","Demo/examples included","Concerns addressed","Feedback captured","Priorities adjusted if needed"]','Create a presentation outline for presenting an AI integration strategy to a non-technical small business owner.',20],
    [3,6,'Finalize Roadmap & Get Sign-Off','Document the agreed plan, timeline, budget, and responsibilities; get written approval to proceed','Strategy & AI Roadmap Development','Signed roadmap document','["Final roadmap documented","Timeline confirmed","Budget finalized","Responsibilities assigned","Approval obtained","Kickoff date scheduled"]','Generate a project sign-off document template for an AI integration engagement.',21],
    [4,1,'Set Up AI Accounts & Subscriptions','Create and configure accounts for approved AI tools; ensure billing, access, and security settings are properly configured','Tool Setup & AI Integration','Account setup documentation','["All accounts created","Billing configured","Admin access set up","Security settings reviewed","MFA enabled where possible","Access credentials documented securely"]','Create a setup checklist for configuring AI tools for a small business. Include account creation, billing, security, and admin access steps.',22],
    [4,2,'Connect AI Tools to Existing Systems','Integrate AI tools with current software via APIs, Zapier, Make, or native integrations','Tool Setup & AI Integration','Integration documentation','["Integration points mapped","API connections configured","Zapier/Make workflows created","Data flow tested","Error handling set up","Integration documentation completed"]','Design integration workflows connecting AI tools to existing business systems. Specify connection method for each.',23],
    [4,3,'Build Automation Workflows','Design and activate automated workflows: lead follow-up sequences, appointment reminders, invoice generation, data entry, etc.','Tool Setup & AI Integration','Workflow documentation','["Lead follow-up automation built","Appointment reminders configured","Invoice automation set up","Data entry automation created","Email sequences activated","All triggers tested"]','Design detailed automation workflows. For each workflow, specify trigger, conditions, actions, and expected outcomes.',24],
    [4,4,'Configure AI Communication Tools','Set up AI chatbots, email responders, or voice assistants trained on the business tone, FAQs, and product info','Tool Setup & AI Integration','Configured communication tools','["Chatbot configured","Business tone defined","FAQs loaded","Product info integrated","Response templates created","Escalation rules set"]','Create a configuration guide for setting up an AI chatbot. Include brand voice guidelines, FAQ database, escalation rules, and greeting scripts.',25],
    [4,5,'Implement AI Content Generation','Set up AI writing workflows for social media, email newsletters, product descriptions, and ad copy creation','Tool Setup & AI Integration','Content generation templates and workflows','["Social media templates created","Email templates configured","Product description prompts set","Ad copy workflows built","Brand voice guidelines loaded","Content calendar integrated"]','Create a complete AI content generation system. Include prompt templates for: social media, email, product descriptions, blog posts, and ad copy.',26],
    [4,6,'Set Up AI Analytics & Reporting','Configure dashboards, automated reports, or AI analytics tools to give the owner clearer business insights','Tool Setup & AI Integration','Analytics dashboards and automated reports','["Dashboard configured","Key metrics displayed","Automated reports scheduled","Data sources connected","Alerts set up","Owner trained on dashboard"]','Design an AI-powered analytics dashboard. Include data sources, visualization types, automated report schedule, and alert thresholds.',27],
    [4,7,'Test All Integrations Thoroughly','Run end-to-end tests of every workflow; confirm data flows correctly and AI outputs are accurate and on-brand','Tool Setup & AI Integration','Test results documentation','["Each workflow tested end-to-end","Data flow verified","AI output quality checked","Edge cases tested","Error scenarios tested","Test results documented"]','Create a comprehensive testing checklist for AI integrations. Include test scenarios, expected outcomes, edge cases, and acceptance criteria.',28],
    [4,8,'Fix Bugs & Refine Outputs','Iterate on prompt engineering, workflow logic, and integration settings until every tool performs as expected','Tool Setup & AI Integration','Refined and working system','["All bugs documented","Prompt engineering refined","Workflow logic adjusted","Integration settings tuned","Re-testing completed","Sign-off obtained"]','Troubleshooting guide for AI integration issues. Provide debugging approaches, common fixes, and prompt engineering improvements.',29],
    [5,1,'Assess Team Roles & AI Impact','Identify which employees will use AI tools directly and how their daily responsibilities will shift','Team Training & Change Management','Role impact assessment','["All affected roles identified","Current responsibilities documented","New AI-assisted workflows mapped","Time savings per role estimated","New skill requirements listed","Role transition plan created"]','Create a role impact assessment for AI integration. Map current tasks, AI-assisted changes, and new skill requirements for each role.',30],
    [5,2,'Develop Training Materials','Create simple, role-specific guides, cheat sheets, and video walkthroughs tailored to each AI tool being introduced','Team Training & Change Management','Training material package','["Role-specific guides created","Quick reference cheat sheets made","Video walkthrough scripts written","FAQ document compiled","Practice exercises prepared","Materials reviewed for clarity"]','Create training material outlines for AI tools. For each tool include: getting started guide, daily workflow cheat sheet, and troubleshooting tips.',31],
    [5,3,'Conduct Live Training Sessions','Lead hands-on training with staff; demonstrate tools in real scenarios relevant to their specific jobs','Team Training & Change Management','Training session records, attendance','["Training schedule set","Sessions conducted","Hands-on practice completed","Questions addressed","Competency verified","Follow-up support scheduled"]','Design a training session agenda. Include: warm-up activity, live demo, hands-on practice, real scenario exercises, Q&A, and next steps.',32],
    [5,4,'Address Fear & Resistance','Have open conversations about job security and the role of AI as an assistant, not a replacement; build psychological safety','Team Training & Change Management','Team sentiment documentation','["Team concerns gathered","Job security addressed","AI-as-assistant narrative shared","Success stories presented","Open Q&A conducted","Psychological safety established"]','Create talking points for addressing AI fears and resistance. Frame AI as an assistant that enhances work, include success stories.',33],
    [5,5,'Assign AI Champions','Identify one or two motivated employees to serve as internal go-to resources for AI questions and adoption support','Team Training & Change Management','AI champion program document','["Champion candidates identified","Champion roles defined","Additional training provided","Communication channels set up","Incentives established","Champion program launched"]','Design an AI Champions program. Define the champion role, selection criteria, training, responsibilities, and recognition structure.',34],
    [5,6,'Create a Feedback Loop','Establish a simple way for staff to report issues, suggest improvements, and share what is working well with AI tools','Team Training & Change Management','Feedback system documentation','["Feedback channel created","Reporting template provided","Review cadence established","Response process defined","Improvement tracking set up","First feedback review scheduled"]','Design a simple feedback system for AI tool adoption. Include: collection method, categorization, review schedule, and improvement tracking.',35],
    [6,1,'Monitor AI Tool Performance','Track key metrics for each AI implementation: time saved, error rates, response times, customer satisfaction scores','Monitoring, Optimization & Ongoing Support','Performance monitoring dashboard','["Key metrics defined per tool","Tracking mechanisms set up","Baseline measurements recorded","Monitoring schedule established","Alert thresholds configured","First performance review completed"]','Create a performance monitoring framework. Define KPIs, measurement methods, tracking frequency, and alert thresholds for each tool.',36],
    [6,2,'Review & Refine AI Prompts','Regularly audit and improve AI prompts, instructions, and workflow logic as the business needs evolve','Monitoring, Optimization & Ongoing Support','Updated prompt library','["All prompts inventoried","Output quality reviewed","Underperforming prompts identified","Prompt improvements made","A/B testing conducted","Updated prompt library documented"]','Audit and improve AI prompts. Analyze current output quality, identify improvement areas, and provide optimized versions.',37],
    [6,3,'Identify New Automation Opportunities','As the team gets comfortable, surface additional tasks that can now be automated or enhanced with AI','Monitoring, Optimization & Ongoing Support','New opportunities assessment','["Team comfort level reassessed","New pain points gathered","Additional automation candidates identified","Enhancement opportunities listed","Priority ranking updated","Next phase plan drafted"]','Identify the next wave of automation and AI enhancement opportunities. Consider team readiness and building on existing tools.',38],
    [6,4,'Produce Monthly Progress Reports','Deliver clear summaries showing ROI achieved, tasks automated, time saved, and upcoming optimization opportunities','Monitoring, Optimization & Ongoing Support','Monthly progress report','["Data collected from all tools","ROI calculated","Time savings quantified","Automated tasks counted","Satisfaction scores gathered","Report delivered to owner"]','Create a monthly AI integration progress report template. Sections: executive summary, ROI, tasks automated, time saved, and next month plan.',39],
    [6,5,'Stay Current on New AI Tools','Monitor the rapidly evolving AI landscape and proactively recommend new tools or upgrades that benefit the client','Monitoring, Optimization & Ongoing Support','AI landscape update brief','["Industry AI news reviewed","New tools evaluated","Relevant updates identified","Cost-benefit for upgrades assessed","Recommendation brief prepared","Client briefing scheduled"]','Compile a brief on the latest AI tools and updates. Highlight new tools, major updates, and cost-effective upgrades worth considering.',40],
    [6,6,'Quarterly Strategy Review','Meet with the owner quarterly to review progress against goals, reassess priorities, and plan the next phase of AI integration','Monitoring, Optimization & Ongoing Support','Quarterly review document','["Progress vs goals analyzed","ROI report prepared","New priorities identified","Next quarter plan drafted","Owner feedback gathered","Updated roadmap finalized"]','Create a quarterly AI strategy review agenda. Include: progress review, ROI analysis, team feedback summary, and next quarter priorities.',41],
    [6,7,'Final Engagement Summary & Handoff','Deliver a complete documentation package: all tools configured, workflows built, training materials, and support contacts','Monitoring, Optimization & Ongoing Support','Complete handoff package','["All documentation compiled","Tool configuration guide finalized","Workflow documentation complete","Training materials packaged","Support contacts provided","Handoff meeting conducted"]','Create a comprehensive engagement handoff document template. Include: executive summary, tools, workflows, training materials, and maintenance guide.',42]
  ]

  const stmt = db.prepare('INSERT INTO task_templates (phase, task_number, title, description, phase_name, deliverables, checklist, ai_prompt_template, sort_order) VALUES (?,?,?,?,?,?,?,?,?)')
  const batch = tasks.map(t => stmt.bind(...t))
  await db.batch(batch)
}

// ==================== API ROUTES ====================

// Init DB on first request
app.use('*', async (c, next) => {
  try {
    await initDB(c.env.DB)
    await seedTaskTemplates(c.env.DB)
  } catch(e) { /* already exists */ }
  await next()
})

// -- Clients --
app.get('/api/clients', async (c) => {
  const clients = await c.env.DB.prepare('SELECT * FROM clients ORDER BY created_at DESC').all()
  return c.json(clients.results)
})

app.get('/api/clients/:id', async (c) => {
  const id = c.req.param('id')
  const client = await c.env.DB.prepare('SELECT * FROM clients WHERE id = ?').bind(id).first()
  if (!client) return c.json({ error: 'Not found' }, 404)
  return c.json(client)
})

app.post('/api/clients', async (c) => {
  const body = await c.req.json()
  const result = await c.env.DB.prepare(
    'INSERT INTO clients (business_name, owner_name, email, phone, industry, employee_count, website, notes) VALUES (?,?,?,?,?,?,?,?)'
  ).bind(body.business_name, body.owner_name, body.email||null, body.phone||null, body.industry||null, body.employee_count||null, body.website||null, body.notes||null).run()
  
  const clientId = result.meta.last_row_id
  
  // Auto-create all tasks for the new client
  const templates = await c.env.DB.prepare('SELECT id FROM task_templates ORDER BY sort_order').all()
  const stmt = c.env.DB.prepare('INSERT INTO client_tasks (client_id, task_template_id) VALUES (?,?)')
  const batch = templates.results.map((t: any) => stmt.bind(clientId, t.id))
  await c.env.DB.batch(batch)
  
  // Log activity
  await c.env.DB.prepare('INSERT INTO activity_log (client_id, action, details) VALUES (?,?,?)').bind(clientId, 'client_created', `New client: ${body.business_name}`).run()
  
  return c.json({ id: clientId, ...body }, 201)
})

app.put('/api/clients/:id', async (c) => {
  const id = c.req.param('id')
  const body = await c.req.json()
  await c.env.DB.prepare(
    'UPDATE clients SET business_name=?, owner_name=?, email=?, phone=?, industry=?, employee_count=?, website=?, tech_comfort_level=?, status=?, target_end_date=?, notes=?, updated_at=datetime(\'now\') WHERE id=?'
  ).bind(body.business_name, body.owner_name, body.email||null, body.phone||null, body.industry||null, body.employee_count||null, body.website||null, body.tech_comfort_level||'unknown', body.status||'discovery', body.target_end_date||null, body.notes||null, id).run()
  return c.json({ success: true })
})

app.delete('/api/clients/:id', async (c) => {
  const id = c.req.param('id')
  await c.env.DB.prepare('DELETE FROM clients WHERE id=?').bind(id).run()
  return c.json({ success: true })
})

// -- Task Templates --
app.get('/api/templates', async (c) => {
  const templates = await c.env.DB.prepare('SELECT * FROM task_templates ORDER BY sort_order').all()
  return c.json(templates.results)
})

// -- Client Tasks --
app.get('/api/clients/:id/tasks', async (c) => {
  const id = c.req.param('id')
  const tasks = await c.env.DB.prepare(`
    SELECT ct.*, tt.phase, tt.task_number, tt.title, tt.description, tt.phase_name, 
           tt.deliverables, tt.checklist, tt.ai_prompt_template, tt.sort_order
    FROM client_tasks ct
    JOIN task_templates tt ON ct.task_template_id = tt.id
    WHERE ct.client_id = ?
    ORDER BY tt.sort_order
  `).bind(id).all()
  return c.json(tasks.results)
})

app.put('/api/tasks/:id', async (c) => {
  const id = c.req.param('id')
  const body = await c.req.json()
  
  let completedAt = null
  if (body.status === 'completed') completedAt = new Date().toISOString()
  
  await c.env.DB.prepare(
    'UPDATE client_tasks SET status=?, assigned_to=?, due_date=?, completed_at=?, notes=?, form_data=?, ai_output=?, updated_at=datetime(\'now\') WHERE id=?'
  ).bind(body.status||'not_started', body.assigned_to||null, body.due_date||null, completedAt, body.notes||null, body.form_data||null, body.ai_output||null, id).run()
  
  // Log activity
  const task = await c.env.DB.prepare('SELECT ct.client_id, tt.title FROM client_tasks ct JOIN task_templates tt ON ct.task_template_id=tt.id WHERE ct.id=?').bind(id).first<any>()
  if (task) {
    await c.env.DB.prepare('INSERT INTO activity_log (client_id, task_id, action, details) VALUES (?,?,?,?)')
      .bind(task.client_id, id, 'task_updated', `${task.title}: ${body.status}`).run()
  }
  
  return c.json({ success: true })
})

// -- Business Processes --
app.get('/api/clients/:id/processes', async (c) => {
  const id = c.req.param('id')
  const procs = await c.env.DB.prepare('SELECT * FROM business_processes WHERE client_id=? ORDER BY created_at').bind(id).all()
  return c.json(procs.results)
})

app.post('/api/clients/:id/processes', async (c) => {
  const id = c.req.param('id')
  const body = await c.req.json()
  const result = await c.env.DB.prepare(
    'INSERT INTO business_processes (client_id, process_name, department, description, steps, pain_points, automation_potential, ai_enhancement_potential, current_tools, notes) VALUES (?,?,?,?,?,?,?,?,?,?)'
  ).bind(id, body.process_name, body.department||null, body.description||null, body.steps||null, body.pain_points||null, body.automation_potential||'low', body.ai_enhancement_potential||'low', body.current_tools||null, body.notes||null).run()
  return c.json({ id: result.meta.last_row_id }, 201)
})

app.put('/api/processes/:id', async (c) => {
  const id = c.req.param('id')
  const body = await c.req.json()
  await c.env.DB.prepare(
    'UPDATE business_processes SET process_name=?, department=?, description=?, steps=?, pain_points=?, automation_potential=?, ai_enhancement_potential=?, current_tools=?, notes=? WHERE id=?'
  ).bind(body.process_name, body.department||null, body.description||null, body.steps||null, body.pain_points||null, body.automation_potential||'low', body.ai_enhancement_potential||'low', body.current_tools||null, body.notes||null, id).run()
  return c.json({ success: true })
})

app.delete('/api/processes/:id', async (c) => {
  const id = c.req.param('id')
  await c.env.DB.prepare('DELETE FROM business_processes WHERE id=?').bind(id).run()
  return c.json({ success: true })
})

// -- AI Tools --
app.get('/api/clients/:id/tools', async (c) => {
  const id = c.req.param('id')
  const tools = await c.env.DB.prepare('SELECT * FROM ai_tools WHERE client_id=? ORDER BY created_at').bind(id).all()
  return c.json(tools.results)
})

app.post('/api/clients/:id/tools', async (c) => {
  const id = c.req.param('id')
  const body = await c.req.json()
  const result = await c.env.DB.prepare(
    'INSERT INTO ai_tools (client_id, tool_name, category, use_case, monthly_cost, setup_status, integration_notes, priority) VALUES (?,?,?,?,?,?,?,?)'
  ).bind(id, body.tool_name, body.category||null, body.use_case||null, body.monthly_cost||0, body.setup_status||'recommended', body.integration_notes||null, body.priority||'medium').run()
  return c.json({ id: result.meta.last_row_id }, 201)
})

app.put('/api/tools/:id', async (c) => {
  const id = c.req.param('id')
  const body = await c.req.json()
  await c.env.DB.prepare(
    'UPDATE ai_tools SET tool_name=?, category=?, use_case=?, monthly_cost=?, setup_status=?, integration_notes=?, priority=? WHERE id=?'
  ).bind(body.tool_name, body.category||null, body.use_case||null, body.monthly_cost||0, body.setup_status||'recommended', body.integration_notes||null, body.priority||'medium', id).run()
  return c.json({ success: true })
})

app.delete('/api/tools/:id', async (c) => {
  const id = c.req.param('id')
  await c.env.DB.prepare('DELETE FROM ai_tools WHERE id=?').bind(id).run()
  return c.json({ success: true })
})

// -- ROI Metrics --
app.get('/api/clients/:id/metrics', async (c) => {
  const id = c.req.param('id')
  const metrics = await c.env.DB.prepare('SELECT * FROM roi_metrics WHERE client_id=? ORDER BY measurement_date DESC').bind(id).all()
  return c.json(metrics.results)
})

app.post('/api/clients/:id/metrics', async (c) => {
  const id = c.req.param('id')
  const body = await c.req.json()
  const result = await c.env.DB.prepare(
    'INSERT INTO roi_metrics (client_id, metric_name, metric_type, baseline_value, current_value, target_value, unit, notes) VALUES (?,?,?,?,?,?,?,?)'
  ).bind(id, body.metric_name, body.metric_type||null, body.baseline_value||null, body.current_value||null, body.target_value||null, body.unit||null, body.notes||null).run()
  return c.json({ id: result.meta.last_row_id }, 201)
})

app.put('/api/metrics/:id', async (c) => {
  const id = c.req.param('id')
  const body = await c.req.json()
  await c.env.DB.prepare(
    'UPDATE roi_metrics SET metric_name=?, metric_type=?, baseline_value=?, current_value=?, target_value=?, unit=?, measurement_date=?, notes=? WHERE id=?'
  ).bind(body.metric_name, body.metric_type||null, body.baseline_value||null, body.current_value||null, body.target_value||null, body.unit||null, body.measurement_date||null, body.notes||null, id).run()
  return c.json({ success: true })
})

app.delete('/api/metrics/:id', async (c) => {
  const id = c.req.param('id')
  await c.env.DB.prepare('DELETE FROM roi_metrics WHERE id=?').bind(id).run()
  return c.json({ success: true })
})

// -- Activity Log --
app.get('/api/clients/:id/activity', async (c) => {
  const id = c.req.param('id')
  const log = await c.env.DB.prepare('SELECT * FROM activity_log WHERE client_id=? ORDER BY created_at DESC LIMIT 50').bind(id).all()
  return c.json(log.results)
})

// -- Dashboard Stats --
app.get('/api/dashboard', async (c) => {
  const totalClients = await c.env.DB.prepare('SELECT COUNT(*) as count FROM clients').first<{count:number}>()
  const activeClients = await c.env.DB.prepare("SELECT COUNT(*) as count FROM clients WHERE status != 'completed'").first<{count:number}>()
  const completedTasks = await c.env.DB.prepare("SELECT COUNT(*) as count FROM client_tasks WHERE status = 'completed'").first<{count:number}>()
  const totalTasks = await c.env.DB.prepare('SELECT COUNT(*) as count FROM client_tasks').first<{count:number}>()
  const recentActivity = await c.env.DB.prepare('SELECT al.*, c.business_name FROM activity_log al JOIN clients c ON al.client_id=c.id ORDER BY al.created_at DESC LIMIT 10').all()
  
  const clientProgress = await c.env.DB.prepare(`
    SELECT c.id, c.business_name, c.status, c.industry,
      COUNT(ct.id) as total_tasks,
      SUM(CASE WHEN ct.status='completed' THEN 1 ELSE 0 END) as completed_tasks,
      SUM(CASE WHEN ct.status='in_progress' THEN 1 ELSE 0 END) as in_progress_tasks
    FROM clients c
    LEFT JOIN client_tasks ct ON c.id = ct.client_id
    GROUP BY c.id
    ORDER BY c.created_at DESC
  `).all()

  return c.json({
    total_clients: totalClients?.count || 0,
    active_clients: activeClients?.count || 0,
    completed_tasks: completedTasks?.count || 0,
    total_tasks: totalTasks?.count || 0,
    recent_activity: recentActivity.results,
    client_progress: clientProgress.results
  })
})

// ==================== FRONTEND ====================
app.get('/favicon.ico', (c) => {
  // Return a simple SVG favicon
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="6" fill="#6366f1"/><text x="16" y="23" text-anchor="middle" fill="white" font-size="20" font-family="sans-serif">AI</text></svg>`;
  return c.body(svg, 200, { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'public, max-age=86400' })
})

app.get('/', (c) => {
  return c.html(getHTML())
})

app.get('/client/:id', (c) => {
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
        brand: { 50:'#f0f7ff',100:'#e0efff',200:'#b9dfff',300:'#7cc5ff',400:'#36a9ff',500:'#0d8fff',600:'#006fdf',700:'#0058b4',800:'#004a95',900:'#003f7b',950:'#002851' },
        phase1: { bg:'#EEF2FF', text:'#4338CA', border:'#A5B4FC', accent:'#6366F1' },
        phase2: { bg:'#FEF3C7', text:'#92400E', border:'#FCD34D', accent:'#F59E0B' },
        phase3: { bg:'#ECFDF5', text:'#065F46', border:'#6EE7B7', accent:'#10B981' },
        phase4: { bg:'#FFF1F2', text:'#9F1239', border:'#FDA4AF', accent:'#F43F5E' },
        phase5: { bg:'#F5F3FF', text:'#5B21B6', border:'#C4B5FD', accent:'#8B5CF6' },
        phase6: { bg:'#FFF7ED', text:'#9A3412', border:'#FDBA74', accent:'#F97316' }
      }
    }
  }
}
</script>
<style>
@import url('https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800&display=swap');
*{font-family:'Inter',sans-serif}
.glass{background:rgba(255,255,255,.85);backdrop-filter:blur(12px);border:1px solid rgba(255,255,255,.3)}
.phase-card{transition:all .25s ease}
.phase-card:hover{transform:translateY(-2px);box-shadow:0 8px 25px rgba(0,0,0,.1)}
.task-row{transition:all .2s ease}
.task-row:hover{background:rgba(0,0,0,.02)}
.status-pill{font-size:.7rem;padding:2px 10px;border-radius:999px;font-weight:600;text-transform:uppercase;letter-spacing:.5px}
.checklist-item{transition:all .15s ease}
.checklist-item:hover{background:rgba(0,0,0,.03)}
.fade-in{animation:fadeIn .3s ease}
@keyframes fadeIn{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:translateY(0)}}
.modal-overlay{background:rgba(0,0,0,.5);backdrop-filter:blur(4px)}
.progress-ring{transition:stroke-dashoffset .6s ease}
::-webkit-scrollbar{width:6px}
::-webkit-scrollbar-track{background:#f1f5f9}
::-webkit-scrollbar-thumb{background:#94a3b8;border-radius:3px}
::-webkit-scrollbar-thumb:hover{background:#64748b}
.sidebar-link{transition:all .15s ease;border-left:3px solid transparent}
.sidebar-link:hover,.sidebar-link.active{background:rgba(13,143,255,.08);border-left-color:#0d8fff;color:#0d8fff}
</style>
</head>
<body class="bg-slate-50 min-h-screen">
<div id="app"></div>
<script>
// ========== STATE ==========
const state = {
  view: 'dashboard',
  clients: [],
  currentClient: null,
  clientTasks: [],
  templates: [],
  dashboard: null,
  processes: [],
  aiTools: [],
  metrics: [],
  activity: [],
  editingTask: null,
  showModal: null,
  selectedPhase: 0,
  loading: true
};

const PHASES = [
  { num:1, name:'First Contact & Business Discovery', icon:'fa-handshake', color:'phase1', tasks:7 },
  { num:2, name:'Business Audit & AI Opportunity Assessment', icon:'fa-magnifying-glass-chart', color:'phase2', tasks:8 },
  { num:3, name:'Strategy & AI Roadmap Development', icon:'fa-route', color:'phase3', tasks:6 },
  { num:4, name:'Tool Setup & AI Integration', icon:'fa-gears', color:'phase4', tasks:8 },
  { num:5, name:'Team Training & Change Management', icon:'fa-users-gear', color:'phase5', tasks:6 },
  { num:6, name:'Monitoring, Optimization & Ongoing Support', icon:'fa-chart-line', color:'phase6', tasks:7 }
];

const STATUS_MAP = {
  'not_started':{ label:'Not Started', class:'bg-slate-100 text-slate-600' },
  'in_progress':{ label:'In Progress', class:'bg-blue-100 text-blue-700' },
  'completed':{ label:'Completed', class:'bg-emerald-100 text-emerald-700' },
  'skipped':{ label:'Skipped', class:'bg-amber-100 text-amber-700' },
  'blocked':{ label:'Blocked', class:'bg-red-100 text-red-700' }
};

// ========== API ==========
const api = {
  async get(url) { const r = await fetch(url); return r.json() },
  async post(url, data) { const r = await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}); return r.json() },
  async put(url, data) { const r = await fetch(url,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}); return r.json() },
  async del(url) { const r = await fetch(url,{method:'DELETE'}); return r.json() }
};

// ========== RENDER ENGINE ==========
function render() {
  const app = document.getElementById('app');
  if (state.loading) {
    app.innerHTML = renderLoader();
    return;
  }
  if (state.view === 'dashboard') {
    app.innerHTML = renderLayout(renderDashboard());
  } else if (state.view === 'client') {
    app.innerHTML = renderLayout(renderClientView());
  } else if (state.view === 'new_client') {
    app.innerHTML = renderLayout(renderNewClientForm());
  }
  attachEvents();
}

function renderLoader() {
  return \`<div class="flex items-center justify-center h-screen">
    <div class="text-center"><div class="w-12 h-12 border-4 border-brand-500 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
    <p class="text-slate-500 font-medium">Loading AI Consultant Hub...</p></div></div>\`;
}

function renderLayout(content) {
  return \`<div class="flex h-screen overflow-hidden">
    <aside class="w-64 bg-white border-r border-slate-200 flex flex-col flex-shrink-0">
      <div class="p-5 border-b border-slate-100">
        <div class="flex items-center gap-3">
          <div class="w-10 h-10 bg-gradient-to-br from-brand-500 to-brand-700 rounded-xl flex items-center justify-center">
            <i class="fas fa-robot text-white text-lg"></i>
          </div>
          <div>
            <h1 class="font-bold text-slate-800 text-sm leading-tight">AI Consultant</h1>
            <p class="text-[10px] text-slate-400 font-medium tracking-wide uppercase">Integration Hub</p>
          </div>
        </div>
      </div>
      <nav class="flex-1 py-3 overflow-y-auto">
        <div class="px-3 mb-2">
          <button onclick="navigateTo('dashboard')" class="sidebar-link w-full text-left px-3 py-2.5 rounded-lg flex items-center gap-3 text-sm \${state.view==='dashboard'?'active':'text-slate-600'}">
            <i class="fas fa-th-large w-5 text-center"></i>Dashboard
          </button>
          <button onclick="navigateTo('new_client')" class="sidebar-link w-full text-left px-3 py-2.5 rounded-lg flex items-center gap-3 text-sm \${state.view==='new_client'?'active':'text-slate-600'}">
            <i class="fas fa-plus w-5 text-center"></i>New Client
          </button>
        </div>
        <div class="px-3 mt-4">
          <p class="text-[10px] font-semibold text-slate-400 uppercase tracking-wider px-3 mb-2">Clients</p>
          \${state.clients.map(c => \`
            <button onclick="loadClient(\${c.id})" class="sidebar-link w-full text-left px-3 py-2 rounded-lg flex items-center gap-3 text-sm \${state.currentClient?.id===c.id?'active':'text-slate-600'}">
              <div class="w-7 h-7 rounded-lg bg-gradient-to-br from-brand-100 to-brand-200 flex items-center justify-center flex-shrink-0">
                <span class="text-brand-700 text-xs font-bold">\${c.business_name.charAt(0)}</span>
              </div>
              <span class="truncate">\${c.business_name}</span>
            </button>
          \`).join('')}
          \${state.clients.length===0?'<p class="text-xs text-slate-400 px-3 py-2">No clients yet</p>':''}
        </div>
      </nav>
      <div class="p-4 border-t border-slate-100">
        <div class="bg-gradient-to-r from-brand-50 to-blue-50 rounded-xl p-3 text-center">
          <p class="text-xs font-semibold text-brand-700">6 Phases &bull; 42 Tasks</p>
          <p class="text-[10px] text-brand-500 mt-0.5">30-90 Day Rollout</p>
        </div>
      </div>
    </aside>
    <main class="flex-1 overflow-y-auto bg-slate-50">\${content}</main>
  </div>
  \${state.showModal ? renderModal() : ''}
  \${state.editingTask ? renderTaskModal() : ''}\`;
}

// ========== DASHBOARD ==========
function renderDashboard() {
  const d = state.dashboard || { total_clients:0, active_clients:0, completed_tasks:0, total_tasks:0, client_progress:[], recent_activity:[] };
  const pct = d.total_tasks > 0 ? Math.round((d.completed_tasks/d.total_tasks)*100) : 0;
  return \`<div class="p-6 lg:p-8 fade-in">
    <div class="mb-8">
      <h2 class="text-2xl font-bold text-slate-800">Dashboard</h2>
      <p class="text-slate-500 text-sm mt-1">Overview of all AI integration engagements</p>
    </div>
    <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
      <div class="glass rounded-2xl p-5">
        <div class="flex items-center justify-between mb-3">
          <div class="w-10 h-10 rounded-xl bg-brand-100 flex items-center justify-center"><i class="fas fa-building text-brand-600"></i></div>
          <span class="text-2xl font-bold text-slate-800">\${d.total_clients}</span>
        </div>
        <p class="text-sm font-medium text-slate-600">Total Clients</p>
      </div>
      <div class="glass rounded-2xl p-5">
        <div class="flex items-center justify-between mb-3">
          <div class="w-10 h-10 rounded-xl bg-emerald-100 flex items-center justify-center"><i class="fas fa-bolt text-emerald-600"></i></div>
          <span class="text-2xl font-bold text-slate-800">\${d.active_clients}</span>
        </div>
        <p class="text-sm font-medium text-slate-600">Active Engagements</p>
      </div>
      <div class="glass rounded-2xl p-5">
        <div class="flex items-center justify-between mb-3">
          <div class="w-10 h-10 rounded-xl bg-violet-100 flex items-center justify-center"><i class="fas fa-check-double text-violet-600"></i></div>
          <span class="text-2xl font-bold text-slate-800">\${d.completed_tasks}</span>
        </div>
        <p class="text-sm font-medium text-slate-600">Tasks Completed</p>
      </div>
      <div class="glass rounded-2xl p-5">
        <div class="flex items-center justify-between mb-3">
          <div class="w-10 h-10 rounded-xl bg-amber-100 flex items-center justify-center"><i class="fas fa-tasks text-amber-600"></i></div>
          <span class="text-2xl font-bold text-slate-800">\${pct}%</span>
        </div>
        <p class="text-sm font-medium text-slate-600">Overall Completion</p>
      </div>
    </div>
    
    <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <div class="lg:col-span-2">
        <div class="glass rounded-2xl p-6">
          <h3 class="font-semibold text-slate-800 mb-4">Client Progress</h3>
          \${d.client_progress.length===0 ? '<p class="text-slate-400 text-sm py-8 text-center">No clients yet. Add your first client to get started!</p>' :
          d.client_progress.map(cp => {
            const cpPct = cp.total_tasks > 0 ? Math.round((cp.completed_tasks/cp.total_tasks)*100) : 0;
            return \`<div class="flex items-center gap-4 py-3 border-b border-slate-100 last:border-0 cursor-pointer hover:bg-slate-50 rounded-lg px-2 -mx-2" onclick="loadClient(\${cp.id})">
              <div class="w-10 h-10 rounded-xl bg-gradient-to-br from-brand-400 to-brand-600 flex items-center justify-center flex-shrink-0">
                <span class="text-white font-bold text-sm">\${cp.business_name.charAt(0)}</span>
              </div>
              <div class="flex-1 min-w-0">
                <p class="font-medium text-slate-800 text-sm truncate">\${cp.business_name}</p>
                <p class="text-xs text-slate-400">\${cp.industry||'—'} &bull; \${cp.completed_tasks}/\${cp.total_tasks} tasks</p>
              </div>
              <div class="flex items-center gap-3 flex-shrink-0">
                <div class="w-24 h-2 bg-slate-100 rounded-full overflow-hidden">
                  <div class="h-full bg-gradient-to-r from-brand-400 to-emerald-400 rounded-full" style="width:\${cpPct}%"></div>
                </div>
                <span class="text-xs font-semibold text-slate-600 w-8 text-right">\${cpPct}%</span>
              </div>
            </div>\`;
          }).join('')}
        </div>
      </div>
      <div>
        <div class="glass rounded-2xl p-6">
          <h3 class="font-semibold text-slate-800 mb-4">Recent Activity</h3>
          \${d.recent_activity.length===0 ? '<p class="text-slate-400 text-sm py-4 text-center">No activity yet</p>' :
          d.recent_activity.slice(0,8).map(a => \`
            <div class="flex items-start gap-3 py-2 border-b border-slate-50 last:border-0">
              <div class="w-6 h-6 rounded-full bg-brand-100 flex items-center justify-center flex-shrink-0 mt-0.5">
                <i class="fas fa-\${a.action==='client_created'?'plus':'pen'} text-brand-600 text-[10px]"></i>
              </div>
              <div class="min-w-0">
                <p class="text-xs text-slate-700 leading-snug">\${a.details}</p>
                <p class="text-[10px] text-slate-400 mt-0.5">\${a.business_name} &bull; \${timeAgo(a.created_at)}</p>
              </div>
            </div>
          \`).join('')}
        </div>
      </div>
    </div>
  </div>\`;
}

// ========== NEW CLIENT FORM ==========
function renderNewClientForm() {
  return \`<div class="p-6 lg:p-8 fade-in max-w-2xl">
    <div class="mb-6">
      <h2 class="text-2xl font-bold text-slate-800">Add New Client</h2>
      <p class="text-slate-500 text-sm mt-1">Start a new AI integration engagement</p>
    </div>
    <form id="newClientForm" class="glass rounded-2xl p-6 space-y-4">
      <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label class="block text-sm font-medium text-slate-700 mb-1">Business Name *</label>
          <input name="business_name" required class="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-transparent" placeholder="Acme Corp">
        </div>
        <div>
          <label class="block text-sm font-medium text-slate-700 mb-1">Owner Name *</label>
          <input name="owner_name" required class="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-transparent" placeholder="Jane Smith">
        </div>
      </div>
      <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label class="block text-sm font-medium text-slate-700 mb-1">Email</label>
          <input name="email" type="email" class="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-transparent" placeholder="jane@acme.com">
        </div>
        <div>
          <label class="block text-sm font-medium text-slate-700 mb-1">Phone</label>
          <input name="phone" class="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-transparent" placeholder="(555) 123-4567">
        </div>
      </div>
      <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label class="block text-sm font-medium text-slate-700 mb-1">Industry</label>
          <select name="industry" class="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-transparent bg-white">
            <option value="">Select industry...</option>
            <option>Retail / E-commerce</option><option>Restaurant / Food Service</option>
            <option>Healthcare / Medical</option><option>Real Estate</option>
            <option>Professional Services</option><option>Construction / Trades</option>
            <option>Beauty / Wellness</option><option>Fitness / Sports</option>
            <option>Education / Training</option><option>Legal</option>
            <option>Accounting / Finance</option><option>Marketing / Agency</option>
            <option>Technology / SaaS</option><option>Manufacturing</option>
            <option>Automotive</option><option>Hospitality / Travel</option>
            <option>Non-Profit</option><option>Other</option>
          </select>
        </div>
        <div>
          <label class="block text-sm font-medium text-slate-700 mb-1">Number of Employees</label>
          <input name="employee_count" type="number" min="1" class="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-transparent" placeholder="10">
        </div>
      </div>
      <div>
        <label class="block text-sm font-medium text-slate-700 mb-1">Website</label>
        <input name="website" class="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-transparent" placeholder="https://acme.com">
      </div>
      <div>
        <label class="block text-sm font-medium text-slate-700 mb-1">Notes</label>
        <textarea name="notes" rows="3" class="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-transparent resize-none" placeholder="Initial notes about this engagement..."></textarea>
      </div>
      <div class="flex gap-3 pt-2">
        <button type="submit" class="px-6 py-2.5 bg-gradient-to-r from-brand-500 to-brand-600 text-white rounded-xl text-sm font-semibold hover:shadow-lg hover:shadow-brand-500/25 transition-all">
          <i class="fas fa-plus mr-2"></i>Create Client & Start Phase 1
        </button>
        <button type="button" onclick="navigateTo('dashboard')" class="px-5 py-2.5 bg-slate-100 text-slate-600 rounded-xl text-sm font-medium hover:bg-slate-200 transition-all">Cancel</button>
      </div>
    </form>
  </div>\`;
}

// ========== CLIENT VIEW ==========
function renderClientView() {
  const c = state.currentClient;
  if (!c) return '<div class="p-8"><p class="text-slate-400">Client not found</p></div>';
  
  const tasksByPhase = {};
  state.clientTasks.forEach(t => {
    if (!tasksByPhase[t.phase]) tasksByPhase[t.phase] = [];
    tasksByPhase[t.phase].push(t);
  });
  
  const totalTasks = state.clientTasks.length;
  const completedTasks = state.clientTasks.filter(t=>t.status==='completed').length;
  const inProgressTasks = state.clientTasks.filter(t=>t.status==='in_progress').length;
  const pct = totalTasks>0?Math.round((completedTasks/totalTasks)*100):0;

  return \`<div class="p-6 lg:p-8 fade-in">
    <!-- Client Header -->
    <div class="glass rounded-2xl p-6 mb-6">
      <div class="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div class="flex items-center gap-4">
          <div class="w-14 h-14 rounded-2xl bg-gradient-to-br from-brand-400 to-brand-600 flex items-center justify-center">
            <span class="text-white font-bold text-xl">\${c.business_name.charAt(0)}</span>
          </div>
          <div>
            <h2 class="text-xl font-bold text-slate-800">\${c.business_name}</h2>
            <p class="text-sm text-slate-500">\${c.owner_name} &bull; \${c.industry||'—'} &bull; \${c.employee_count||'?'} employees</p>
          </div>
        </div>
        <div class="flex items-center gap-3">
          <div class="text-right mr-2">
            <p class="text-2xl font-bold text-brand-600">\${pct}%</p>
            <p class="text-[10px] text-slate-400 uppercase tracking-wider">Complete</p>
          </div>
          <div class="w-32 h-3 bg-slate-100 rounded-full overflow-hidden">
            <div class="h-full bg-gradient-to-r from-brand-400 to-emerald-400 rounded-full transition-all duration-500" style="width:\${pct}%"></div>
          </div>
          <button onclick="showEditClient()" class="p-2 text-slate-400 hover:text-brand-600 rounded-lg hover:bg-brand-50 transition-all" title="Edit Client">
            <i class="fas fa-pen text-sm"></i>
          </button>
          <button onclick="deleteClient(\${c.id})" class="p-2 text-slate-400 hover:text-red-500 rounded-lg hover:bg-red-50 transition-all" title="Delete Client">
            <i class="fas fa-trash text-sm"></i>
          </button>
        </div>
      </div>
      <div class="flex gap-6 mt-4 pt-4 border-t border-slate-100 text-xs">
        <span class="text-slate-500"><i class="fas fa-tasks mr-1"></i>\${completedTasks}/\${totalTasks} tasks</span>
        <span class="text-blue-600"><i class="fas fa-spinner mr-1"></i>\${inProgressTasks} in progress</span>
        \${c.email?'<span class="text-slate-500"><i class="fas fa-envelope mr-1"></i>'+c.email+'</span>':''}
        \${c.phone?'<span class="text-slate-500"><i class="fas fa-phone mr-1"></i>'+c.phone+'</span>':''}
        \${c.website?'<a href="'+c.website+'" target="_blank" class="text-brand-500 hover:underline"><i class="fas fa-globe mr-1"></i>Website</a>':''}
      </div>
    </div>

    <!-- Phase Navigation Tabs -->
    <div class="flex gap-2 mb-6 overflow-x-auto pb-2">
      <button onclick="selectPhase(0)" class="px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all \${state.selectedPhase===0?'bg-slate-800 text-white':'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'}">
        <i class="fas fa-layer-group mr-1.5"></i>All Phases
      </button>
      \${PHASES.map(p => {
        const phaseTasks = tasksByPhase[p.num]||[];
        const done = phaseTasks.filter(t=>t.status==='completed').length;
        const total = phaseTasks.length;
        return \`<button onclick="selectPhase(\${p.num})" class="px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all \${state.selectedPhase===p.num?'bg-'+p.color+'-accent text-white shadow-md':'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'}">
          <i class="fas \${p.icon} mr-1.5"></i>P\${p.num} <span class="ml-1 opacity-75">\${done}/\${total}</span>
        </button>\`;
      }).join('')}
    </div>

    <!-- Phase Content -->
    \${PHASES.filter(p => state.selectedPhase===0 || state.selectedPhase===p.num).map(p => {
      const phaseTasks = tasksByPhase[p.num]||[];
      const done = phaseTasks.filter(t=>t.status==='completed').length;
      const total = phaseTasks.length;
      const pPct = total>0?Math.round((done/total)*100):0;
      return \`<div class="glass rounded-2xl mb-4 overflow-hidden phase-card">
        <div class="px-6 py-4 bg-\${p.color}-bg border-b border-\${p.color}-border/30 flex items-center justify-between">
          <div class="flex items-center gap-3">
            <div class="w-9 h-9 rounded-xl bg-white/70 flex items-center justify-center">
              <i class="fas \${p.icon} text-\${p.color}-accent"></i>
            </div>
            <div>
              <h3 class="font-semibold text-\${p.color}-text text-sm">Phase \${p.num}: \${p.name}</h3>
              <p class="text-xs text-\${p.color}-text/60">\${done}/\${total} tasks completed</p>
            </div>
          </div>
          <div class="flex items-center gap-2">
            <div class="w-20 h-2 bg-white/50 rounded-full overflow-hidden">
              <div class="h-full bg-\${p.color}-accent rounded-full" style="width:\${pPct}%"></div>
            </div>
            <span class="text-xs font-bold text-\${p.color}-text">\${pPct}%</span>
          </div>
        </div>
        <div class="divide-y divide-slate-100">
          \${phaseTasks.map(t => renderTaskRow(t, p)).join('')}
        </div>
      </div>\`;
    }).join('')}

    <!-- Supplementary Sections -->
    \${state.selectedPhase===0 || state.selectedPhase===2 ? renderProcessesSection() : ''}
    \${state.selectedPhase===0 || state.selectedPhase===3 || state.selectedPhase===4 ? renderToolsSection() : ''}
    \${state.selectedPhase===0 || state.selectedPhase===6 ? renderMetricsSection() : ''}
  </div>\`;
}

function renderTaskRow(t, p) {
  const st = STATUS_MAP[t.status] || STATUS_MAP['not_started'];
  const checklist = safeParseJSON(t.checklist, []);
  const formData = safeParseJSON(t.form_data, {});
  const checkedCount = checklist.filter((_,i) => formData['check_'+i]).length;
  
  return \`<div class="task-row px-6 py-3.5 flex items-center gap-4 cursor-pointer" onclick="openTask(\${t.id})">
    <div class="flex-shrink-0">
      <button onclick="event.stopPropagation();quickToggle(\${t.id},'\${t.status}')" class="w-7 h-7 rounded-lg border-2 flex items-center justify-center transition-all \${t.status==='completed'?'bg-emerald-500 border-emerald-500':'border-slate-300 hover:border-brand-400'}">
        \${t.status==='completed'?'<i class="fas fa-check text-white text-xs"></i>':''}
      </button>
    </div>
    <div class="flex-1 min-w-0">
      <div class="flex items-center gap-2">
        <span class="text-xs font-mono text-slate-400">P\${t.phase}.\${String(t.task_number).padStart(2,'0')}</span>
        <p class="text-sm font-medium text-slate-800 truncate \${t.status==='completed'?'line-through opacity-60':''}">\${t.title}</p>
      </div>
      <p class="text-xs text-slate-400 mt-0.5 truncate">\${t.description}</p>
    </div>
    <div class="flex items-center gap-3 flex-shrink-0">
      \${checklist.length>0?\`<span class="text-[10px] text-slate-400"><i class="fas fa-list-check mr-1"></i>\${checkedCount}/\${checklist.length}</span>\`:''}
      \${t.notes?'<i class="fas fa-sticky-note text-amber-400 text-xs" title="Has notes"></i>':''}
      \${t.ai_output?'<i class="fas fa-robot text-brand-400 text-xs" title="Has AI output"></i>':''}
      <span class="status-pill \${st.class}">\${st.label}</span>
      <i class="fas fa-chevron-right text-slate-300 text-xs"></i>
    </div>
  </div>\`;
}

// ========== TASK MODAL ==========
function renderTaskModal() {
  const t = state.editingTask;
  if (!t) return '';
  const st = STATUS_MAP[t.status] || STATUS_MAP['not_started'];
  const checklist = safeParseJSON(t.checklist, []);
  const formData = safeParseJSON(t.form_data, {});
  const checkedCount = checklist.filter((_,i) => formData['check_'+i]).length;

  return \`<div class="fixed inset-0 modal-overlay z-50 flex items-center justify-center p-4" onclick="closeTaskModal(event)">
    <div class="bg-white rounded-2xl shadow-2xl w-full max-w-3xl max-h-[90vh] overflow-hidden flex flex-col fade-in" onclick="event.stopPropagation()">
      <div class="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50">
        <div>
          <div class="flex items-center gap-2 mb-1">
            <span class="text-xs font-mono bg-slate-200 text-slate-600 px-2 py-0.5 rounded">P\${t.phase}.\${String(t.task_number).padStart(2,'0')}</span>
            <span class="status-pill \${st.class}">\${st.label}</span>
          </div>
          <h3 class="font-bold text-slate-800">\${t.title}</h3>
        </div>
        <button onclick="closeTaskModal()" class="w-8 h-8 rounded-lg hover:bg-slate-200 flex items-center justify-center transition-all">
          <i class="fas fa-times text-slate-400"></i>
        </button>
      </div>
      <div class="flex-1 overflow-y-auto p-6 space-y-6">
        <div>
          <p class="text-sm text-slate-600 leading-relaxed">\${t.description}</p>
          \${t.deliverables?\`<div class="mt-3 p-3 bg-blue-50 rounded-xl"><p class="text-xs font-semibold text-blue-700 mb-1"><i class="fas fa-box mr-1"></i>Deliverables</p><p class="text-xs text-blue-600">\${t.deliverables}</p></div>\`:''}
        </div>

        <!-- Status -->
        <div>
          <label class="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2 block">Status</label>
          <div class="flex flex-wrap gap-2">
            \${Object.entries(STATUS_MAP).map(([k,v]) => \`
              <button onclick="updateTaskStatus(\${t.id},'\${k}')" class="px-3 py-1.5 rounded-lg text-xs font-medium transition-all \${t.status===k?v.class+' ring-2 ring-offset-1 ring-current':'bg-slate-100 text-slate-500 hover:bg-slate-200'}">\${v.label}</button>
            \`).join('')}
          </div>
        </div>

        <!-- Checklist -->
        \${checklist.length>0?\`
        <div>
          <label class="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2 block">
            <i class="fas fa-list-check mr-1"></i>Checklist (\${checkedCount}/\${checklist.length})
          </label>
          <div class="space-y-1">
            \${checklist.map((item,i) => \`
              <label class="checklist-item flex items-center gap-3 p-2 rounded-lg cursor-pointer">
                <input type="checkbox" \${formData['check_'+i]?'checked':''} onchange="toggleChecklist(\${t.id},\${i})" class="w-4 h-4 rounded border-slate-300 text-brand-500 focus:ring-brand-500">
                <span class="text-sm \${formData['check_'+i]?'text-slate-400 line-through':'text-slate-700'}">\${item}</span>
              </label>
            \`).join('')}
          </div>
        </div>\`:''}

        <!-- Assigned To & Due Date -->
        <div class="grid grid-cols-2 gap-4">
          <div>
            <label class="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1 block">Assigned To</label>
            <input id="taskAssignedTo" value="\${t.assigned_to||''}" class="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-brand-500" placeholder="Team member name">
          </div>
          <div>
            <label class="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1 block">Due Date</label>
            <input id="taskDueDate" type="date" value="\${t.due_date||''}" class="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-brand-500">
          </div>
        </div>

        <!-- Notes -->
        <div>
          <label class="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1 block"><i class="fas fa-sticky-note mr-1"></i>Notes</label>
          <textarea id="taskNotes" rows="3" class="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 resize-none">\${t.notes||''}</textarea>
        </div>

        <!-- AI Assistant -->
        <div class="border border-brand-200 rounded-xl overflow-hidden">
          <div class="bg-gradient-to-r from-brand-50 to-blue-50 px-4 py-3 flex items-center justify-between">
            <div class="flex items-center gap-2">
              <i class="fas fa-robot text-brand-500"></i>
              <span class="text-sm font-semibold text-brand-700">AI Assistant</span>
            </div>
            <button onclick="generateAIOutput(\${t.id})" class="px-3 py-1.5 bg-brand-500 text-white rounded-lg text-xs font-semibold hover:bg-brand-600 transition-all">
              <i class="fas fa-wand-magic-sparkles mr-1"></i>Generate
            </button>
          </div>
          <div class="p-4">
            <p class="text-xs text-slate-500 mb-2"><strong>Prompt template:</strong> \${t.ai_prompt_template||'No template available'}</p>
            \${t.ai_output?\`<div class="mt-3 p-3 bg-slate-50 rounded-xl"><p class="text-xs font-semibold text-slate-500 mb-1">Generated Output:</p><div class="text-sm text-slate-700 whitespace-pre-wrap">\${t.ai_output}</div></div>\`:'<p class="text-xs text-slate-400 italic">Click Generate to create AI-assisted content for this task.</p>'}
          </div>
        </div>
      </div>
      <div class="px-6 py-4 border-t border-slate-100 bg-slate-50 flex justify-end gap-3">
        <button onclick="closeTaskModal()" class="px-4 py-2 text-sm text-slate-600 hover:bg-slate-200 rounded-xl transition-all">Cancel</button>
        <button onclick="saveTask(\${t.id})" class="px-5 py-2 bg-brand-500 text-white text-sm font-semibold rounded-xl hover:bg-brand-600 transition-all">
          <i class="fas fa-save mr-1.5"></i>Save Changes
        </button>
      </div>
    </div>
  </div>\`;
}

// ========== SUPPLEMENTARY SECTIONS ==========
function renderProcessesSection() {
  return \`<div class="glass rounded-2xl p-6 mb-4">
    <div class="flex items-center justify-between mb-4">
      <div class="flex items-center gap-2">
        <i class="fas fa-diagram-project text-amber-500"></i>
        <h3 class="font-semibold text-slate-800 text-sm">Business Processes</h3>
        <span class="text-xs text-slate-400">(\${state.processes.length})</span>
      </div>
      <button onclick="showAddProcess()" class="px-3 py-1.5 bg-amber-50 text-amber-600 rounded-lg text-xs font-semibold hover:bg-amber-100 transition-all">
        <i class="fas fa-plus mr-1"></i>Add Process
      </button>
    </div>
    \${state.processes.length===0?'<p class="text-sm text-slate-400 text-center py-4">No processes mapped yet. Map business processes during Phase 2.</p>':
    '<div class="grid grid-cols-1 md:grid-cols-2 gap-3">'+state.processes.map(p => \`
      <div class="border border-slate-200 rounded-xl p-4 hover:shadow-md transition-all">
        <div class="flex items-center justify-between mb-2">
          <h4 class="font-medium text-sm text-slate-800">\${p.process_name}</h4>
          <div class="flex gap-1">
            <button onclick="editProcess(\${p.id})" class="w-6 h-6 rounded hover:bg-slate-100 flex items-center justify-center"><i class="fas fa-pen text-slate-400 text-[10px]"></i></button>
            <button onclick="deleteProcess(\${p.id})" class="w-6 h-6 rounded hover:bg-red-50 flex items-center justify-center"><i class="fas fa-trash text-red-400 text-[10px]"></i></button>
          </div>
        </div>
        \${p.department?'<span class="text-[10px] font-semibold uppercase tracking-wider bg-slate-100 text-slate-500 px-2 py-0.5 rounded">'+p.department+'</span>':''}
        <p class="text-xs text-slate-500 mt-2">\${p.description||'No description'}</p>
        <div class="flex gap-2 mt-2">
          <span class="text-[10px] px-2 py-0.5 rounded-full \${p.automation_potential==='high'?'bg-emerald-100 text-emerald-700':p.automation_potential==='medium'?'bg-amber-100 text-amber-700':'bg-slate-100 text-slate-500'}">Auto: \${p.automation_potential}</span>
          <span class="text-[10px] px-2 py-0.5 rounded-full \${p.ai_enhancement_potential==='high'?'bg-blue-100 text-blue-700':p.ai_enhancement_potential==='medium'?'bg-amber-100 text-amber-700':'bg-slate-100 text-slate-500'}">AI: \${p.ai_enhancement_potential}</span>
        </div>
      </div>
    \`).join('')+'</div>'}
  </div>\`;
}

function renderToolsSection() {
  return \`<div class="glass rounded-2xl p-6 mb-4">
    <div class="flex items-center justify-between mb-4">
      <div class="flex items-center gap-2">
        <i class="fas fa-wrench text-rose-500"></i>
        <h3 class="font-semibold text-slate-800 text-sm">AI Tools</h3>
        <span class="text-xs text-slate-400">(\${state.aiTools.length})</span>
      </div>
      <button onclick="showAddTool()" class="px-3 py-1.5 bg-rose-50 text-rose-600 rounded-lg text-xs font-semibold hover:bg-rose-100 transition-all">
        <i class="fas fa-plus mr-1"></i>Add Tool
      </button>
    </div>
    \${state.aiTools.length===0?'<p class="text-sm text-slate-400 text-center py-4">No AI tools selected yet. Research tools during Phase 3.</p>':
    '<div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">'+state.aiTools.map(t => {
      const statusColors = {recommended:'bg-slate-100 text-slate-600',approved:'bg-blue-100 text-blue-600',setup:'bg-amber-100 text-amber-600',active:'bg-emerald-100 text-emerald-600',rejected:'bg-red-100 text-red-600'};
      return \`<div class="border border-slate-200 rounded-xl p-4 hover:shadow-md transition-all">
        <div class="flex items-center justify-between mb-2">
          <h4 class="font-medium text-sm text-slate-800">\${t.tool_name}</h4>
          <div class="flex gap-1">
            <button onclick="editTool(\${t.id})" class="w-6 h-6 rounded hover:bg-slate-100 flex items-center justify-center"><i class="fas fa-pen text-slate-400 text-[10px]"></i></button>
            <button onclick="deleteTool(\${t.id})" class="w-6 h-6 rounded hover:bg-red-50 flex items-center justify-center"><i class="fas fa-trash text-red-400 text-[10px]"></i></button>
          </div>
        </div>
        <span class="text-[10px] font-semibold uppercase px-2 py-0.5 rounded \${statusColors[t.setup_status]||statusColors.recommended}">\${t.setup_status}</span>
        \${t.category?'<span class="text-[10px] ml-1 bg-slate-100 text-slate-500 px-2 py-0.5 rounded">'+t.category+'</span>':''}
        <p class="text-xs text-slate-500 mt-2">\${t.use_case||'No use case defined'}</p>
        <p class="text-xs font-semibold text-slate-700 mt-1">$\${(t.monthly_cost||0).toFixed(0)}/mo</p>
      </div>\`;
    }).join('')+'</div>'}
  </div>\`;
}

function renderMetricsSection() {
  return \`<div class="glass rounded-2xl p-6 mb-4">
    <div class="flex items-center justify-between mb-4">
      <div class="flex items-center gap-2">
        <i class="fas fa-chart-pie text-orange-500"></i>
        <h3 class="font-semibold text-slate-800 text-sm">ROI Metrics</h3>
        <span class="text-xs text-slate-400">(\${state.metrics.length})</span>
      </div>
      <button onclick="showAddMetric()" class="px-3 py-1.5 bg-orange-50 text-orange-600 rounded-lg text-xs font-semibold hover:bg-orange-100 transition-all">
        <i class="fas fa-plus mr-1"></i>Add Metric
      </button>
    </div>
    \${state.metrics.length===0?'<p class="text-sm text-slate-400 text-center py-4">No metrics tracked yet. Set baselines during Phase 1 and track during Phase 6.</p>':
    '<div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">'+state.metrics.map(m => {
      const progress = m.target_value && m.baseline_value ? Math.min(100, Math.round(((m.current_value-m.baseline_value)/(m.target_value-m.baseline_value))*100)) : 0;
      return \`<div class="border border-slate-200 rounded-xl p-4">
        <div class="flex items-center justify-between mb-2">
          <h4 class="font-medium text-sm text-slate-800">\${m.metric_name}</h4>
          <button onclick="deleteMetric(\${m.id})" class="w-6 h-6 rounded hover:bg-red-50 flex items-center justify-center"><i class="fas fa-trash text-red-400 text-[10px]"></i></button>
        </div>
        <div class="flex items-end gap-2 mb-2">
          <span class="text-xl font-bold text-slate-800">\${m.current_value||0}</span>
          <span class="text-xs text-slate-400 mb-1">\${m.unit||''}</span>
        </div>
        <div class="w-full h-2 bg-slate-100 rounded-full overflow-hidden mb-1">
          <div class="h-full bg-gradient-to-r from-brand-400 to-emerald-400 rounded-full" style="width:\${Math.max(0,progress)}%"></div>
        </div>
        <div class="flex justify-between text-[10px] text-slate-400">
          <span>Baseline: \${m.baseline_value||'—'}</span>
          <span>Target: \${m.target_value||'—'}</span>
        </div>
      </div>\`;
    }).join('')+'</div>'}
  </div>\`;
}

// ========== GENERIC MODAL ==========
function renderModal() {
  const m = state.showModal;
  return \`<div class="fixed inset-0 modal-overlay z-50 flex items-center justify-center p-4" onclick="closeModal(event)">
    <div class="bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[85vh] overflow-y-auto fade-in" onclick="event.stopPropagation()">
      <div class="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
        <h3 class="font-bold text-slate-800">\${m.title}</h3>
        <button onclick="state.showModal=null;render()" class="w-8 h-8 rounded-lg hover:bg-slate-100 flex items-center justify-center"><i class="fas fa-times text-slate-400"></i></button>
      </div>
      <form id="modalForm" class="p-6 space-y-4" onsubmit="handleModalSubmit(event)">
        \${m.fields.map(f => \`
          <div>
            <label class="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1 block">\${f.label}</label>
            \${f.type==='select'?
              '<select name="'+f.name+'" class="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 bg-white"'+(f.required?' required':'')+'>'+f.options.map(o=>'<option value="'+o+'"'+(f.value===o?' selected':'')+'>'+o+'</option>').join('')+'</select>'
            :f.type==='textarea'?
              '<textarea name="'+f.name+'" rows="3" class="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 resize-none"'+(f.required?' required':'')+' placeholder="'+(f.placeholder||'')+'">'+( f.value||'')+'</textarea>'
            :
              '<input name="'+f.name+'" type="'+(f.type||'text')+'" class="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"'+(f.required?' required':'')+' value="'+(f.value||'')+'" placeholder="'+(f.placeholder||'')+'">'
            }
          </div>
        \`).join('')}
        <div class="flex justify-end gap-3 pt-2">
          <button type="button" onclick="state.showModal=null;render()" class="px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 rounded-xl">Cancel</button>
          <button type="submit" class="px-5 py-2 bg-brand-500 text-white text-sm font-semibold rounded-xl hover:bg-brand-600 transition-all">\${m.submitLabel||'Save'}</button>
        </div>
      </form>
    </div>
  </div>\`;
}

// ========== EVENT HANDLERS ==========
function attachEvents() {
  const form = document.getElementById('newClientForm');
  if (form) {
    form.onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(form);
      const data = Object.fromEntries(fd);
      data.employee_count = data.employee_count ? parseInt(data.employee_count) : null;
      const result = await api.post('/api/clients', data);
      await loadClient(result.id);
    };
  }
}

async function navigateTo(view) {
  state.view = view;
  state.currentClient = null;
  state.selectedPhase = 0;
  if (view === 'dashboard') {
    state.dashboard = await api.get('/api/dashboard');
    state.clients = await api.get('/api/clients');
  }
  render();
}

async function loadClient(id) {
  state.loading = true;
  render();
  state.currentClient = await api.get('/api/clients/'+id);
  state.clientTasks = await api.get('/api/clients/'+id+'/tasks');
  state.processes = await api.get('/api/clients/'+id+'/processes');
  state.aiTools = await api.get('/api/clients/'+id+'/tools');
  state.metrics = await api.get('/api/clients/'+id+'/metrics');
  state.activity = await api.get('/api/clients/'+id+'/activity');
  state.clients = await api.get('/api/clients');
  state.view = 'client';
  state.loading = false;
  render();
}

function selectPhase(n) {
  state.selectedPhase = n;
  render();
}

function openTask(taskId) {
  state.editingTask = state.clientTasks.find(t=>t.id===taskId);
  render();
}

function closeTaskModal(e) {
  if (e && e.target !== e.currentTarget) return;
  state.editingTask = null;
  render();
}

function closeModal(e) {
  if (e && e.target !== e.currentTarget) return;
  state.showModal = null;
  render();
}

async function quickToggle(taskId, current) {
  const next = current === 'completed' ? 'not_started' : 'completed';
  await api.put('/api/tasks/'+taskId, { status: next });
  state.clientTasks = await api.get('/api/clients/'+state.currentClient.id+'/tasks');
  render();
}

async function updateTaskStatus(taskId, status) {
  state.editingTask.status = status;
  render();
}

async function toggleChecklist(taskId, idx) {
  const t = state.editingTask;
  const formData = safeParseJSON(t.form_data, {});
  formData['check_'+idx] = !formData['check_'+idx];
  t.form_data = JSON.stringify(formData);
  state.editingTask = t;
  render();
}

async function saveTask(taskId) {
  const t = state.editingTask;
  const notes = document.getElementById('taskNotes')?.value || '';
  const assigned = document.getElementById('taskAssignedTo')?.value || '';
  const due = document.getElementById('taskDueDate')?.value || '';
  
  await api.put('/api/tasks/'+taskId, {
    status: t.status,
    notes: notes,
    assigned_to: assigned,
    due_date: due,
    form_data: t.form_data || null,
    ai_output: t.ai_output || null
  });
  
  state.editingTask = null;
  state.clientTasks = await api.get('/api/clients/'+state.currentClient.id+'/tasks');
  render();
}

async function generateAIOutput(taskId) {
  const t = state.editingTask;
  const c = state.currentClient;
  let prompt = t.ai_prompt_template || '';
  prompt = prompt.replace(/\\{\\{industry\\}\\}/g, c.industry || 'general');
  prompt = prompt.replace(/\\{\\{employee_count\\}\\}/g, c.employee_count || '?');
  prompt = prompt.replace(/\\{\\{business_description\\}\\}/g, c.notes || 'small business');
  
  // Generate a structured output based on the task context
  const output = generateSmartOutput(t, c);
  t.ai_output = output;
  state.editingTask = t;
  render();
}

function generateSmartOutput(task, client) {
  const ind = client.industry || 'small business';
  const name = client.business_name || 'the business';
  const emp = client.employee_count || 'a small team';
  
  const templates = {
    1: {
      1: \`--- INTRODUCTION EMAIL TEMPLATE ---\\n\\nSubject: Quick idea to save \${name} 10+ hours per week\\n\\nHi \${client.owner_name},\\n\\nI help \${ind} businesses like yours use AI tools to automate repetitive tasks, improve customer response times, and free up time for what matters most — growing your business.\\n\\nI am not talking about replacing your team. I am talking about giving them superpowers.\\n\\nHere is what that typically looks like:\\n- Automated follow-ups that never miss a lead\\n- AI-assisted content creation (social posts, emails) in minutes\\n- Smart scheduling and customer communication\\n- Data insights you can actually act on\\n\\nWould you be open to a 15-minute call this week? No pitch — just a quick conversation to see if AI could help \${name}.\\n\\nBest regards,\\n[Your Name]\\nAI Integration Consultant\`,
      2: \`--- BUSINESS DISCOVERY QUESTIONNAIRE ---\\n\\nBusiness Profile: \${name}\\nIndustry: \${ind}\\n\\n1. BUSINESS MODEL\\n   - What products/services do you offer?\\n   - What is your primary revenue model?\\n   - What is your annual revenue range?\\n\\n2. CUSTOMERS\\n   - Who is your ideal customer?\\n   - How do customers find you?\\n   - What is your customer retention rate?\\n   - Average customer lifetime value?\\n\\n3. TEAM & OPERATIONS\\n   - How many employees? (\${emp})\\n   - Key roles and responsibilities?\\n   - What does a typical day look like for the owner?\\n   - What does a typical day look like for staff?\\n\\n4. GROWTH & CHALLENGES\\n   - What are your top 3 business goals for the next year?\\n   - What is preventing you from reaching them?\\n   - Where do you spend the most time on tasks you wish you could delegate?\\n\\n5. TECHNOLOGY\\n   - Rate your team's comfort with technology (1-10):\\n   - What software do you currently use?\\n   - Have you tried any AI tools before?\`,
      3: \`--- PAIN POINTS ASSESSMENT ---\\n\\nCommon Pain Points for \${ind} businesses:\\n\\n1. TIME WASTERS\\n   - Manual data entry and record keeping\\n   - Repetitive email responses to common questions\\n   - Social media posting and content creation\\n   - Invoice creation and follow-up\\n   - Scheduling and appointment management\\n\\n2. ERROR-PRONE AREAS\\n   - Manual inventory tracking\\n   - Customer information management\\n   - Order processing and fulfillment\\n   - Financial reporting and reconciliation\\n\\n3. PROBING QUESTIONS\\n   - "What task do you dread doing every week?"\\n   - "If you had an extra 10 hours/week, what would you do?"\\n   - "What mistakes keep happening despite your best efforts?"\\n   - "Where do customers complain or drop off most?"\\n   - "What information do you wish you had at your fingertips?"\\n\\n4. COST ESTIMATION FRAMEWORK\\n   For each pain point, calculate:\\n   - Hours spent per week: ___\\n   - Hourly cost of person doing it: $___\\n   - Weekly cost: $___\\n   - Annual cost: $___\\n   - Error/rework cost: $___\`,
      4: \`--- TECH COMFORT ASSESSMENT ---\\n\\nFor \${name} (team of \${emp}):\\n\\nOWNER ASSESSMENT:\\n[ ] Uses smartphone daily for business\\n[ ] Comfortable with email and calendar apps\\n[ ] Uses at least one cloud-based tool\\n[ ] Has tried automation (auto-replies, scheduling tools)\\n[ ] Open to learning new software\\n[ ] Has heard of AI tools like ChatGPT\\n\\nTEAM ASSESSMENT:\\n[ ] All staff have email access\\n[ ] Team uses shared digital tools\\n[ ] Staff can learn new software within a week\\n[ ] No major resistance to technology changes\\n[ ] At least one "tech-savvy" team member exists\\n\\nCOMFORT LEVEL RATING:\\n1-3: Low — Need extensive hand-holding and simple tools\\n4-6: Medium — Can adopt with training and support\\n7-9: High — Ready for advanced AI tools\\n10: Expert — Can help drive adoption\\n\\nRESISTANCE INDICATORS:\\n- "We have always done it this way"\\n- "I do not trust computers to do this"\\n- "What if it makes mistakes?"\\n- "Will this replace my job?"\\n\\nMITIGATION STRATEGY: Frame AI as an assistant, start with low-risk wins\`,
      5: \`--- TECHNOLOGY STACK INVENTORY ---\\n\\nBusiness: \${name} | Industry: \${ind}\\n\\nCATEGORY | TOOL | COST/MO | USAGE | AI-READY?\\n\\n1. COMMUNICATION\\n   - Email: _______________ | $___/mo | Daily | [ ]\\n   - Phone/VoIP: _________ | $___/mo | Daily | [ ]\\n   - Team Chat: __________ | $___/mo | _____ | [ ]\\n\\n2. CUSTOMER MANAGEMENT\\n   - CRM: ________________ | $___/mo | _____ | [ ]\\n   - Email Marketing: _____ | $___/mo | _____ | [ ]\\n   - Support/Helpdesk: ____ | $___/mo | _____ | [ ]\\n\\n3. OPERATIONS\\n   - Scheduling: __________ | $___/mo | _____ | [ ]\\n   - Project Management: __ | $___/mo | _____ | [ ]\\n   - Inventory: ___________ | $___/mo | _____ | [ ]\\n\\n4. FINANCIAL\\n   - Accounting: __________ | $___/mo | _____ | [ ]\\n   - POS/Payments: _______ | $___/mo | _____ | [ ]\\n   - Invoicing: ___________ | $___/mo | _____ | [ ]\\n\\n5. MARKETING\\n   - Website Platform: ____ | $___/mo | _____ | [ ]\\n   - Social Media: ________ | $___/mo | _____ | [ ]\\n   - Analytics: ___________ | $___/mo | _____ | [ ]\\n\\nTOTAL MONTHLY SPEND: $______\\nUNDERUTILIZED TOOLS: \\nREDUNDANT TOOLS: \\nINTEGRATION GAPS:\`,
      6: \`--- GOALS & SUCCESS METRICS ---\\n\\nBusiness: \${name} | Industry: \${ind}\\n\\nSMART GOALS FOR AI INTEGRATION:\\n\\n1. TIME SAVINGS\\n   Goal: Reduce manual task time by ___% within 90 days\\n   Baseline: ___ hours/week on repetitive tasks\\n   Target: ___ hours/week after AI implementation\\n   KPI: Hours saved per week\\n\\n2. COST REDUCTION\\n   Goal: Reduce operational costs by $___/month\\n   Baseline: Current monthly operational cost $___\\n   Target: $___/month after automation\\n   KPI: Monthly cost savings\\n\\n3. REVENUE IMPACT\\n   Goal: Increase lead conversion by ___%\\n   Baseline: Current conversion rate ___%\\n   Target: ___% after AI-assisted follow-ups\\n   KPI: Conversion rate, revenue per lead\\n\\n4. CUSTOMER SATISFACTION\\n   Goal: Improve response time to under ___ hours\\n   Baseline: Current average response time: ___\\n   Target: Under ___ with AI assistance\\n   KPI: Average response time, CSAT score\\n\\n5. ERROR REDUCTION\\n   Goal: Reduce data entry errors by ___%\\n   Baseline: Current error rate ___%\\n   Target: Below ___%\\n   KPI: Error rate, rework hours\\n\\nMEASUREMENT SCHEDULE: Weekly check-ins, Monthly reviews\`,
      7: \`--- CONSULTING AGREEMENT OUTLINE ---\\n\\nAI INTEGRATION CONSULTING SERVICES AGREEMENT\\n\\nBetween: [Consultant Name] ("Consultant")\\nAnd: \${name} ("Client")\\nDate: [Date]\\n\\n1. SCOPE OF WORK\\n   - AI readiness assessment and audit\\n   - Strategy development and tool selection\\n   - Tool setup, configuration, and integration\\n   - Team training and change management\\n   - 90-day monitoring and optimization\\n\\n2. TIMELINE\\n   Phase 1 (Week 1-2): Discovery & Assessment\\n   Phase 2 (Week 2-3): Audit & Opportunities\\n   Phase 3 (Week 3-4): Strategy & Roadmap\\n   Phase 4 (Week 4-8): Implementation\\n   Phase 5 (Week 8-10): Training\\n   Phase 6 (Week 10-12): Monitoring & Handoff\\n\\n3. DELIVERABLES\\n   [List specific deliverables from each phase]\\n\\n4. INVESTMENT\\n   Consulting Fee: $______\\n   Payment Schedule: [Milestone-based recommended]\\n   Tool costs: Client responsibility (estimated $___/mo)\\n\\n5. CONFIDENTIALITY\\n   Both parties agree to protect proprietary information...\\n\\n6. TERMINATION\\n   Either party may terminate with 14 days written notice...\\n\\n[Requires legal review before use]\`
    },
    2: {
      1: \`--- BUSINESS PROCESS MAP ---\\n\\nBusiness: \${name} | Industry: \${ind}\\n\\nINSTRUCTIONS: Document every major workflow end-to-end.\\n\\n1. SALES PROCESS\\n   Trigger: ___\\n   Step 1: ___\\n   Step 2: ___\\n   Step 3: ___\\n   Outcome: ___\\n   Tools Used: ___\\n   Time Per Cycle: ___\\n   Bottleneck: ___\\n\\n2. CUSTOMER SERVICE\\n   Channels: [ ] Phone [ ] Email [ ] Chat [ ] Social [ ] In-Person\\n   Avg Response Time: ___\\n   Common Inquiries: ___\\n   Escalation Process: ___\\n\\n3. OPERATIONS & FULFILLMENT\\n   Order Entry: ___\\n   Processing Steps: ___\\n   Delivery/Completion: ___\\n   Quality Check: ___\\n\\n4. ADMIN & BACK-OFFICE\\n   Invoicing: ___\\n   Payroll: ___\\n   Reporting: ___\\n   Compliance: ___\\n\\n5. MARKETING\\n   Content Creation: ___\\n   Channels Used: ___\\n   Frequency: ___\\n   Performance Tracking: ___\\n\\nPROCESS DIAGRAM TIP: Use simple flowcharts — boxes for steps, diamonds for decisions, arrows for flow.\`,
      2: \`--- AUTOMATION OPPORTUNITY MATRIX ---\\n\\nBusiness: \${name} | Industry: \${ind}\\n\\nScore each task on a 1-5 scale:\\n\\nTASK | REPETITIVE? | RULE-BASED? | HIGH-VOLUME? | IMPACT | EASE | SCORE\\n\\nCommon Automation Candidates for \${ind}:\\n\\n1. EMAIL RESPONSES\\n   - FAQ auto-replies\\n   - Order confirmations\\n   - Appointment reminders\\n   Automation: AI chatbot + email templates\\n   Time Saved: ~5-10 hrs/week\\n\\n2. DATA ENTRY\\n   - Invoice processing\\n   - Customer info updates\\n   - Inventory logging\\n   Automation: OCR + form auto-fill\\n   Time Saved: ~3-8 hrs/week\\n\\n3. SCHEDULING\\n   - Appointment booking\\n   - Staff scheduling\\n   - Meeting coordination\\n   Automation: Calendly + AI scheduling\\n   Time Saved: ~2-5 hrs/week\\n\\n4. SOCIAL MEDIA\\n   - Post creation\\n   - Content scheduling\\n   - Engagement responses\\n   Automation: AI writing + Buffer/Hootsuite\\n   Time Saved: ~3-6 hrs/week\\n\\n5. REPORTING\\n   - Daily/weekly reports\\n   - KPI dashboards\\n   - Financial summaries\\n   Automation: AI dashboards + auto-reports\\n   Time Saved: ~2-4 hrs/week\\n\\nQUICK WINS (do first): Tasks scoring 4+ on all criteria\`,
      3: \`--- AI ENHANCEMENT OPPORTUNITIES ---\\n\\nBusiness: \${name} | Industry: \${ind}\\n\\nThese are tasks where AI ASSISTS humans (not replaces them):\\n\\n1. CUSTOMER COMMUNICATION\\n   Current: Staff writes all emails manually\\n   Enhanced: AI drafts responses, human reviews and sends\\n   Tool: ChatGPT / Claude\\n   Benefit: 3x faster responses, consistent tone\\n\\n2. CONTENT CREATION\\n   Current: Owner/staff creates all marketing content\\n   Enhanced: AI generates drafts, human edits and approves\\n   Tool: Jasper / ChatGPT / Canva AI\\n   Benefit: 5x more content output\\n\\n3. DECISION SUPPORT\\n   Current: Decisions based on gut feeling\\n   Enhanced: AI analyzes data and presents insights\\n   Tool: AI dashboards / Google Analytics\\n   Benefit: Data-driven decisions\\n\\n4. SALES ASSISTANCE\\n   Current: Manual lead qualification\\n   Enhanced: AI scores leads and suggests follow-up timing\\n   Tool: HubSpot AI / Salesforce Einstein\\n   Benefit: 2x lead conversion\\n\\n5. TRAINING & ONBOARDING\\n   Current: Manual training for new hires\\n   Enhanced: AI creates training materials, answers questions\\n   Tool: Custom AI assistant / Notion AI\\n   Benefit: 50% faster onboarding\\n\\nKEY PRINCIPLE: AI handles the 80% routine work, humans focus on the 20% that needs judgment and creativity.\`,
      4: \`--- DATA READINESS ASSESSMENT ---\\n\\nBusiness: \${name} | Industry: \${ind}\\n\\nDATA SOURCE INVENTORY:\\n\\nSource | Format | Location | Quality | Volume | Accessible?\\n\\n1. CUSTOMER DATA\\n   [ ] Contact information — Quality: ___/5\\n   [ ] Purchase history — Quality: ___/5\\n   [ ] Communication logs — Quality: ___/5\\n   [ ] Feedback/reviews — Quality: ___/5\\n   Storage: ___\\n\\n2. FINANCIAL DATA\\n   [ ] Revenue records — Quality: ___/5\\n   [ ] Expense tracking — Quality: ___/5\\n   [ ] Invoice history — Quality: ___/5\\n   Storage: ___\\n\\n3. OPERATIONAL DATA\\n   [ ] Inventory levels — Quality: ___/5\\n   [ ] Order records — Quality: ___/5\\n   [ ] Staff schedules — Quality: ___/5\\n   Storage: ___\\n\\n4. MARKETING DATA\\n   [ ] Website analytics — Quality: ___/5\\n   [ ] Social media stats — Quality: ___/5\\n   [ ] Email campaign data — Quality: ___/5\\n   Storage: ___\\n\\nDATA QUALITY ISSUES:\\n[ ] Duplicate records\\n[ ] Missing fields\\n[ ] Outdated information\\n[ ] Inconsistent formats\\n[ ] No single source of truth\\n\\nDATA CLEANING NEEDED BEFORE AI:\\n1. ___\\n2. ___\\n3. ___\\n\\nPRIVACY/COMPLIANCE: [ ] GDPR [ ] CCPA [ ] HIPAA [ ] Other: ___\`,
      5: \`--- CUSTOMER TOUCHPOINT MAP ---\\n\\nBusiness: \${name} | Industry: \${ind}\\n\\nTOUCHPOINT | CHANNEL | RESPONSE TIME | AI OPPORTUNITY\\n\\n1. FIRST CONTACT / DISCOVERY\\n   - Website visit: Auto-chat? [ ] Yes [ ] No\\n   - Phone inquiry: Avg wait: ___ | AI: Voice assistant\\n   - Social media DM: Response: ___ | AI: Auto-reply\\n   - Walk-in: N/A\\n   - Referral: Follow-up time: ___\\n\\n2. SALES / BOOKING\\n   - Quote request: Response: ___ | AI: Instant quote bot\\n   - Appointment booking: Manual? | AI: Self-service scheduling\\n   - Proposal/estimate: Time: ___ | AI: Template generation\\n\\n3. DURING SERVICE\\n   - Status updates: How? ___ | AI: Automated notifications\\n   - Questions/changes: Channel: ___ | AI: FAQ bot\\n   - Issue resolution: Time: ___ | AI: Ticket routing\\n\\n4. POST-SERVICE\\n   - Thank you/follow-up: [ ] Manual [ ] Auto [ ] None\\n   - Review request: [ ] Manual [ ] Auto [ ] None\\n   - Re-engagement: [ ] Manual [ ] Auto [ ] None\\n\\n5. ONGOING RELATIONSHIP\\n   - Newsletter: [ ] Yes [ ] No\\n   - Loyalty program: [ ] Yes [ ] No\\n   - Birthday/anniversary: [ ] Yes [ ] No\\n\\nBIGGEST AI IMPACT: Touchpoints with longest response times and highest volume.\`,
      6: \`--- MARKETING & CONTENT WORKFLOW ASSESSMENT ---\\n\\nBusiness: \${name} | Industry: \${ind}\\n\\nCURRENT CONTENT INVENTORY:\\n\\nContent Type | Frequency | Creator | Time Spent | Quality\\n\\n[ ] Social media posts — ___/week — ___ — ___hrs — ___/5\\n[ ] Email newsletters — ___/month — ___ — ___hrs — ___/5\\n[ ] Blog/articles — ___/month — ___ — ___hrs — ___/5\\n[ ] Product descriptions — as needed — ___ — ___hrs — ___/5\\n[ ] Ad copy — ___/month — ___ — ___hrs — ___/5\\n[ ] Website updates — ___/month — ___ — ___hrs — ___/5\\n[ ] Video content — ___/month — ___ — ___hrs — ___/5\\n\\nAI CONTENT RECOMMENDATIONS:\\n\\n1. Social Media (QUICK WIN)\\n   Tool: ChatGPT + Canva AI\\n   Workflow: AI generates 5 post ideas → Human selects & edits → Schedule via Buffer\\n   Time Saved: 70-80%\\n\\n2. Email Marketing\\n   Tool: Mailchimp AI / ChatGPT\\n   Workflow: AI writes drafts → Human personalizes → Auto-send\\n   Time Saved: 50-60%\\n\\n3. Product Descriptions\\n   Tool: Jasper / ChatGPT\\n   Workflow: Input product specs → AI generates description → Human reviews\\n   Time Saved: 80-90%\\n\\n4. Ad Copy\\n   Tool: ChatGPT / Copy.ai\\n   Workflow: AI generates 10 variations → A/B test → Scale winners\\n   Time Saved: 60-70%\\n\\nBRAND VOICE GUIDE (fill in):\\n- Tone: [ ] Professional [ ] Friendly [ ] Casual [ ] Authoritative\\n- Keywords to use: ___\\n- Keywords to avoid: ___\`,
      7: \`--- REPORTING & DECISION-MAKING ANALYSIS ---\\n\\nBusiness: \${name} | Industry: \${ind}\\n\\nCURRENT DECISION-MAKING:\\n\\n1. How does the owner currently get business insights?\\n   [ ] Gut feeling / experience\\n   [ ] Manual spreadsheets\\n   [ ] Software reports\\n   [ ] Accountant/bookkeeper reports\\n   [ ] Real-time dashboards\\n\\n2. What decisions are made regularly?\\n   - Inventory ordering: Based on ___ | Frequency: ___\\n   - Pricing changes: Based on ___ | Frequency: ___\\n   - Staffing levels: Based on ___ | Frequency: ___\\n   - Marketing spend: Based on ___ | Frequency: ___\\n   - New products/services: Based on ___ | Frequency: ___\\n\\n3. What data is MISSING for better decisions?\\n   [ ] Real-time sales data\\n   [ ] Customer behavior patterns\\n   [ ] Staff productivity metrics\\n   [ ] Marketing ROI by channel\\n   [ ] Competitive pricing data\\n   [ ] Demand forecasting\\n\\nAI DASHBOARD RECOMMENDATIONS:\\n\\n- Google Looker Studio (Free) — Pull from multiple data sources\\n- Klipfolio — AI-powered small business dashboards\\n- Zoho Analytics — Built-in AI insights\\n- Custom ChatGPT analysis — Weekly data analysis prompts\\n\\nSUGGESTED DASHBOARD SECTIONS:\\n1. Revenue & Sales (daily/weekly/monthly)\\n2. Customer Metrics (new, returning, satisfaction)\\n3. Operational Efficiency (turnaround time, error rate)\\n4. Marketing Performance (leads, conversion, ROI)\\n5. Financial Health (cash flow, margins, expenses)\`,
      8: \`--- AUDIT FINDINGS REPORT TEMPLATE ---\\n\\nBusiness: \${name} | Industry: \${ind}\\nDate: [Date] | Consultant: [Name]\\n\\nEXECUTIVE SUMMARY\\n___ is a \${ind} business with \${emp} employees. After a thorough audit of all business processes, we identified [X] automation opportunities and [Y] AI enhancement opportunities.\\n\\nKEY FINDINGS:\\n1. [Top finding]\\n2. [Second finding]\\n3. [Third finding]\\n\\nTOP OPPORTUNITIES (Ranked by Impact):\\n\\nRank | Opportunity | Impact (1-5) | Effort (1-5) | Est. Time Saved | Est. Cost\\n1.   | ___         | ___          | ___          | ___hrs/week     | $___/mo\\n2.   | ___         | ___          | ___          | ___hrs/week     | $___/mo\\n3.   | ___         | ___          | ___          | ___hrs/week     | $___/mo\\n4.   | ___         | ___          | ___          | ___hrs/week     | $___/mo\\n5.   | ___         | ___          | ___          | ___hrs/week     | $___/mo\\n\\nQUICK WINS (High Impact, Low Effort):\\n1. ___\\n2. ___\\n3. ___\\n\\nESTIMATED TOTAL IMPACT:\\n- Hours saved per week: ___\\n- Monthly cost savings: $___\\n- Annual ROI potential: $___\\n\\nRECOMMENDED NEXT STEPS:\\n1. Proceed to Phase 3: Strategy Development\\n2. Prioritize quick wins for immediate results\\n3. Begin tool research for top opportunities\\n\\n[Attach detailed process maps, data assessment, and touchpoint analysis as appendices]\`
    },
    3: {
      1: \`--- PRIORITIZATION MATRIX ---\\n\\nBusiness: \${name} | Industry: \${ind}\\n\\nIMPACT vs EFFORT MATRIX:\\n\\n                    HIGH IMPACT\\n                        |\\n   QUICK WINS           |    MAJOR PROJECTS\\n   (Do First!)          |    (Plan Carefully)\\n   High Impact +        |    High Impact +\\n   Low Effort           |    High Effort\\n   ________________________|_________________________\\n                        |\\n   LOW PRIORITY         |    AVOID / DEFER\\n   (Nice to Have)       |    (Not Worth It Now)\\n   Low Impact +         |    Low Impact +\\n   Low Effort           |    High Effort\\n                        |\\n                    LOW IMPACT\\n      LOW EFFORT                 HIGH EFFORT\\n\\nSCORING EACH OPPORTUNITY:\\n\\nOpportunity | Impact (1-5) | Effort (1-5) | Quadrant | Priority\\n____________|______________|______________|__________|_________\\n            |              |              |          |\\n            |              |              |          |\\n            |              |              |          |\\n            |              |              |          |\\n            |              |              |          |\\n\\nIMPACT CRITERIA:\\n5 = Saves 10+ hrs/week or $2000+/mo\\n4 = Saves 5-10 hrs/week or $1000-2000/mo\\n3 = Saves 2-5 hrs/week or $500-1000/mo\\n2 = Saves 1-2 hrs/week or $200-500/mo\\n1 = Minimal measurable impact\\n\\nEFFORT CRITERIA:\\n1 = Set up in 1 day, no training needed\\n2 = Set up in 1 week, minimal training\\n3 = 2-4 weeks to implement\\n4 = 1-2 months, significant change\\n5 = 3+ months, major overhaul\\n\\nRECOMMENDED ORDER FOR \${name}:\\n1. [Quick Win 1]\\n2. [Quick Win 2]\\n3. [Quick Win 3]\\n4. [Major Project 1]\`,
      2: \`--- AI TOOL SELECTION GUIDE ---\\n\\nBusiness: \${name} | Industry: \${ind}\\n\\nRECOMMENDED AI TOOL STACK:\\n\\n1. AI WRITING & COMMUNICATION\\n   ChatGPT Plus — $20/mo — General AI assistant\\n   Claude Pro — $20/mo — Long-form content, analysis\\n   Jasper — $39/mo — Marketing-specific content\\n   PICK: ___\\n\\n2. AUTOMATION PLATFORM\\n   Zapier — $20-50/mo — 5000+ integrations, easy setup\\n   Make (Integromat) — $9-29/mo — More complex workflows\\n   n8n — Free/self-hosted — Maximum flexibility\\n   PICK: ___\\n\\n3. CRM + AI\\n   HubSpot Free + AI — $0-50/mo — Great for SMBs\\n   Salesforce Starter — $25/user/mo — Enterprise features\\n   GoHighLevel — $97/mo — All-in-one for agencies\\n   PICK: ___\\n\\n4. EMAIL MARKETING + AI\\n   Mailchimp — $13-20/mo — AI subject lines, content\\n   ActiveCampaign — $29/mo — Advanced automation\\n   Brevo (Sendinblue) — $25/mo — Good value\\n   PICK: ___\\n\\n5. SOCIAL MEDIA + AI\\n   Buffer — $6-12/mo — AI post generation\\n   Hootsuite — $99/mo — Comprehensive\\n   Later — $25/mo — Visual planning\\n   PICK: ___\\n\\n6. SCHEDULING + AI\\n   Calendly — $10/mo — Appointment booking\\n   Motion — $19/mo — AI schedule optimization\\n   Cal.com — Free — Open source alternative\\n   PICK: ___\\n\\n7. AI CHATBOT\\n   Tidio — $29/mo — Website chat + AI\\n   Intercom — $74/mo — Premium\\n   ChatBot.com — $52/mo — No-code builder\\n   PICK: ___\\n\\nTOTAL ESTIMATED MONTHLY BUDGET: $___\\nBUDGET APPROVED BY CLIENT: $___\`,
      3: \`--- 30/60/90 DAY IMPLEMENTATION ROADMAP ---\\n\\nBusiness: \${name} | Industry: \${ind}\\n\\n========= DAYS 1-30: FOUNDATION & QUICK WINS =========\\n\\nWeek 1-2: Setup\\n[ ] Set up core AI tools (ChatGPT, automation platform)\\n[ ] Connect tools to existing systems\\n[ ] Create initial AI content templates\\n[ ] Configure basic automations\\n\\nWeek 3-4: Quick Wins\\n[ ] Launch AI email auto-responses\\n[ ] Activate appointment scheduling automation\\n[ ] Begin AI-assisted social media posting\\n[ ] Set up first automated workflow\\n\\nMilestone: First measurable time savings demonstrated\\nExpected Outcome: 5-10 hrs/week saved\\n\\n========= DAYS 31-60: CORE INTEGRATION =========\\n\\nWeek 5-6: Deeper Integration\\n[ ] Deploy AI chatbot on website\\n[ ] Set up CRM automation workflows\\n[ ] Implement AI content generation pipeline\\n[ ] Configure lead scoring/nurturing\\n\\nWeek 7-8: Team Adoption\\n[ ] Conduct team training sessions\\n[ ] Assign AI champions\\n[ ] Launch feedback collection\\n[ ] Monitor and adjust workflows\\n\\nMilestone: All core AI tools active and team using them\\nExpected Outcome: 10-15 hrs/week saved\\n\\n========= DAYS 61-90: OPTIMIZATION & SCALE =========\\n\\nWeek 9-10: Optimize\\n[ ] Review AI output quality\\n[ ] Refine prompts and workflows\\n[ ] Address team feedback\\n[ ] Identify additional automation opportunities\\n\\nWeek 11-12: Scale & Report\\n[ ] Deploy advanced features\\n[ ] Generate ROI report\\n[ ] Plan next phase\\n[ ] Handoff documentation\\n\\nMilestone: Full AI integration operational\\nExpected Outcome: 15-20 hrs/week saved, measurable ROI\`,
      4: \`--- COST & ROI ANALYSIS ---\\n\\nBusiness: \${name} | Industry: \${ind}\\n\\nMONTHLY TOOL COSTS:\\n\\nTool | Monthly Cost | Annual Cost\\n_____|_____________|____________\\n     | $           | $\\n     | $           | $\\n     | $           | $\\n     | $           | $\\n     | $           | $\\nTOTAL| $___/mo     | $___/year\\n\\nCONSULTANT COSTS:\\n- Discovery & Audit (Phases 1-2): $___\\n- Strategy (Phase 3): $___\\n- Implementation (Phase 4): $___\\n- Training (Phase 5): $___\\n- Monitoring (Phase 6): $___\\nTOTAL CONSULTING: $___\\n\\nPROJECTED SAVINGS:\\n\\nArea | Hours Saved/Week | Hourly Rate | Weekly Savings | Annual Savings\\n_____|__________________|_____________|________________|_______________\\n     |                  | $           | $              | $\\n     |                  | $           | $              | $\\n     |                  | $           | $              | $\\nTOTAL|     hrs/week     |             | $___/week      | $___/year\\n\\nREVENUE IMPACT:\\n- Increased lead conversion: +$___/month\\n- Better customer retention: +$___/month\\n- New capacity from time saved: +$___/month\\nTOTAL REVENUE IMPACT: +$___/month\\n\\nROI CALCULATION:\\n- Total Annual Investment: $___\\n- Total Annual Return: $___\\n- NET ROI: ____%\\n- Payback Period: ___ months\\n\\nBREAK-EVEN ANALYSIS:\\nThe investment pays for itself after ___ months.\`,
      5: \`--- STRATEGY PRESENTATION OUTLINE ---\\n\\nBusiness: \${name} | Industry: \${ind}\\n\\nSLIDE 1: TITLE\\n"AI Integration Strategy for \${name}"\\nPrepared by: [Your Name]\\nDate: [Date]\\n\\nSLIDE 2: WHAT WE FOUND (Audit Summary)\\n- [Key finding 1 — use a visual/icon]\\n- [Key finding 2]\\n- [Key finding 3]\\n- Total time wasted on manual tasks: ___ hrs/week\\n\\nSLIDE 3: THE OPPORTUNITY\\n- ___ hours/week can be saved\\n- $___ annual savings potential\\n- ___% improvement in customer response time\\n[Use a simple graphic showing before vs after]\\n\\nSLIDE 4: OUR RECOMMENDED APPROACH\\n- Phase 1: Quick Wins (Days 1-30)\\n- Phase 2: Core Integration (Days 31-60)\\n- Phase 3: Optimization (Days 61-90)\\n[Show timeline graphic]\\n\\nSLIDE 5: TOOLS WE RECOMMEND\\n[Show logos and one-line descriptions]\\n- Tool 1: Does ___\\n- Tool 2: Does ___\\n- Tool 3: Does ___\\nTotal monthly cost: $___\\n\\nSLIDE 6: INVESTMENT & RETURNS\\n- Total investment: $___\\n- Expected annual savings: $___\\n- Payback period: ___ months\\n- ROI: ___%\\n\\nSLIDE 7: WHAT YOUR TEAM WILL EXPERIENCE\\n- AI handles the repetitive stuff\\n- Your team focuses on what they do best\\n- Training and support included\\n- No one loses their job — everyone levels up\\n\\nSLIDE 8: NEXT STEPS\\n1. Approve the roadmap\\n2. We start next week\\n3. First results within 30 days\\n\\nTIP: Keep it visual, non-technical, and benefit-focused. Use real numbers from the audit.\`,
      6: \`--- ROADMAP SIGN-OFF DOCUMENT ---\\n\\nAI INTEGRATION ROADMAP — FINAL APPROVAL\\n\\nClient: \${name}\\nConsultant: [Name]\\nDate: [Date]\\n\\nAPPROVED SCOPE:\\n[ ] Phase 1: Quick Wins — Days 1-30\\n    Deliverables: ___\\n    Expected Outcome: ___\\n\\n[ ] Phase 2: Core Integration — Days 31-60\\n    Deliverables: ___\\n    Expected Outcome: ___\\n\\n[ ] Phase 3: Optimization — Days 61-90\\n    Deliverables: ___\\n    Expected Outcome: ___\\n\\nAPPROVED TOOLS & BUDGET:\\nTool | Monthly Cost | Approved By\\n_____|_____________|___________\\n     | $           |\\n     | $           |\\nTotal| $___/mo     |\\n\\nAPPROVED TIMELINE:\\n- Start Date: ___\\n- 30-Day Review: ___\\n- 60-Day Review: ___\\n- 90-Day Final Review: ___\\n\\nRESPONSIBILITIES:\\n- Consultant: Tool setup, integration, training, monitoring\\n- Client: Access to systems, staff availability, timely feedback\\n\\nSUCCESS CRITERIA:\\n1. ___\\n2. ___\\n3. ___\\n\\nSIGNATURES:\\nConsultant: _______________ Date: ___\\nClient: _______________ Date: ___\\n\\n[Both parties retain a signed copy]\`
    },
    4: {
      1: \`--- AI TOOL ACCOUNT SETUP GUIDE ---\\n\\nBusiness: \${name} | Industry: \${ind}\\n\\nFOR EACH APPROVED TOOL, COMPLETE:\\n\\nTOOL: _______________\\n[ ] Account created with business email\\n[ ] Business plan/subscription activated\\n[ ] Billing configured (business card on file)\\n[ ] Admin account created for owner\\n[ ] Staff accounts created with proper roles\\n[ ] Two-factor authentication enabled\\n[ ] API keys generated (if needed)\\n[ ] Privacy/data settings configured\\n[ ] Notification preferences set\\n[ ] Credentials stored securely\\n\\nSECURITY CHECKLIST:\\n[ ] All passwords use 16+ characters\\n[ ] Password manager set up (1Password, LastPass)\\n[ ] MFA enabled on all critical accounts\\n[ ] Admin access limited to necessary personnel\\n[ ] Data sharing settings reviewed\\n[ ] Backup/export options configured\\n\\nACCOUNT INVENTORY:\\nTool | Login Email | Admin | MFA? | Plan | Monthly Cost\\n_____|_____________|_______|______|______|____________\\n     |             |       |      |      | $\\n     |             |       |      |      | $\\n     |             |       |      |      | $\\n     |             |       |      |      | $\\n\\nIMPORTANT: Store all credentials in a password manager, NOT in emails or spreadsheets.\`,
      2: \`--- INTEGRATION MAP ---\\n\\nBusiness: \${name} | Industry: \${ind}\\n\\nSYSTEM CONNECTIONS TO BUILD:\\n\\nConnection | From | To | Method | Status\\n___________|______|____|________|________\\n           |      |    | API    | [ ]\\n           |      |    | Zapier | [ ]\\n           |      |    | Native | [ ]\\n           |      |    | Make   | [ ]\\n\\nCOMMON INTEGRATION PATTERNS:\\n\\n1. WEBSITE → CRM\\n   Trigger: Form submission\\n   Action: Create/update contact\\n   Method: Zapier or native integration\\n\\n2. CRM → EMAIL MARKETING\\n   Trigger: New contact tagged\\n   Action: Add to email sequence\\n   Method: Native integration\\n\\n3. CALENDAR → CRM → EMAIL\\n   Trigger: Appointment booked\\n   Action: Update CRM + send confirmation\\n   Method: Zapier multi-step\\n\\n4. CHATBOT → CRM → NOTIFICATION\\n   Trigger: New chat lead\\n   Action: Create contact + notify sales\\n   Method: Webhook + Zapier\\n\\n5. SOCIAL MEDIA → ANALYTICS\\n   Trigger: Post published\\n   Action: Track engagement metrics\\n   Method: Native + analytics tool\\n\\nTESTING PROTOCOL:\\nFor each integration:\\n[ ] Send test data through\\n[ ] Verify data arrives correctly\\n[ ] Check for duplicate handling\\n[ ] Test error scenarios\\n[ ] Confirm notification delivery\\n[ ] Document the workflow\`,
      3: \`--- AUTOMATION WORKFLOW DESIGNS ---\\n\\nBusiness: \${name} | Industry: \${ind}\\n\\nWORKFLOW 1: LEAD FOLLOW-UP SEQUENCE\\nTrigger: New lead captured (form, chat, call)\\n→ Immediately: Send welcome email\\n→ +1 hour: Create CRM contact + assign to sales\\n→ +24 hours: Send helpful resource email\\n→ +3 days: Follow-up email if no response\\n→ +7 days: Final follow-up\\n→ +14 days: Move to nurture sequence\\n\\nWORKFLOW 2: APPOINTMENT REMINDERS\\nTrigger: Appointment booked\\n→ Immediately: Send confirmation email + calendar invite\\n→ -24 hours: Send reminder email\\n→ -2 hours: Send SMS reminder\\n→ After appointment: Send thank-you + review request\\n\\nWORKFLOW 3: INVOICE AUTOMATION\\nTrigger: Service completed / product delivered\\n→ Generate invoice from template\\n→ Send to customer via email\\n→ +7 days: Payment reminder if unpaid\\n→ +14 days: Second reminder\\n→ +30 days: Escalation notification to owner\\n\\nWORKFLOW 4: CONTENT PUBLISHING\\nTrigger: Weekly schedule (e.g., Monday 9am)\\n→ AI generates 5 social post ideas\\n→ Human reviews and selects (Slack notification)\\n→ Approved posts scheduled in Buffer/Hootsuite\\n→ Auto-post at optimal times\\n\\nWORKFLOW 5: CUSTOMER FEEDBACK\\nTrigger: Service completed + 48 hours\\n→ Send satisfaction survey\\n→ If score >= 4: Ask for public review\\n→ If score < 4: Alert manager for follow-up\\n\\nBUILD PRIORITY ORDER: Start with highest impact, lowest complexity.\`,
      4: \`--- AI COMMUNICATION TOOLS SETUP ---\\n\\nBusiness: \${name} | Industry: \${ind}\\n\\nAI CHATBOT CONFIGURATION:\\n\\n1. BRAND VOICE SETTINGS\\n   Tone: [ ] Professional [ ] Friendly [ ] Casual\\n   Personality: ___\\n   Name: ___ (e.g., "AI Assistant" or custom name)\\n   Language: [ ] English [ ] Multilingual\\n\\n2. GREETING SCRIPT\\n   "Hi! Welcome to \${name}. I am here to help you with:\\n   - [Service 1]\\n   - [Service 2]\\n   - Booking appointments\\n   - Answering questions\\n   How can I help you today?"\\n\\n3. FAQ DATABASE (load these into chatbot):\\n   Q: What are your hours?\\n   A: ___\\n\\n   Q: What services do you offer?\\n   A: ___\\n\\n   Q: How much does ___ cost?\\n   A: ___\\n\\n   Q: How do I book an appointment?\\n   A: ___\\n\\n   Q: What is your return/refund policy?\\n   A: ___\\n\\n   [Add 10-20 most common questions]\\n\\n4. ESCALATION RULES\\n   → If customer says "speak to human": Transfer immediately\\n   → If question not in FAQ: "Let me connect you with our team"\\n   → If complaint detected: Alert manager + empathize\\n   → After hours: Collect info + promise callback\\n\\n5. EMAIL AUTO-RESPONDER\\n   Subject: "Thanks for reaching out to \${name}!"\\n   Body: Acknowledge receipt, set expectations, provide helpful links\\n   Response time promise: ___\`,
      5: \`--- AI CONTENT GENERATION SYSTEM ---\\n\\nBusiness: \${name} | Industry: \${ind}\\n\\nCONTENT TEMPLATES TO CREATE:\\n\\n1. SOCIAL MEDIA PROMPT TEMPLATE:\\n   "Write a [platform] post for \${name}, a \${ind} business.\\n   Topic: [topic]\\n   Tone: [brand voice]\\n   Include: Call to action\\n   Length: [short/medium]\\n   Hashtags: Yes, 3-5 relevant\\n   Avoid: [banned words/topics]"\\n\\n2. EMAIL NEWSLETTER TEMPLATE:\\n   "Write a monthly newsletter for \${name}.\\n   Audience: [customer type]\\n   Sections: Welcome, News, Tips, Promotion, CTA\\n   Tone: [brand voice]\\n   Length: 300-500 words"\\n\\n3. PRODUCT/SERVICE DESCRIPTION:\\n   "Write a compelling description for [product/service].\\n   Target customer: [profile]\\n   Key benefits: [list]\\n   Differentiator: [what makes it unique]\\n   Length: 100-200 words\\n   Include: Price point mention, CTA"\\n\\n4. AD COPY TEMPLATE:\\n   "Write [platform] ad copy for \${name}.\\n   Objective: [awareness/leads/sales]\\n   Target: [audience]\\n   Hook: [pain point or desire]\\n   CTA: [specific action]\\n   Variations: Generate 3 versions"\\n\\n5. BLOG POST TEMPLATE:\\n   "Write a blog post about [topic] for \${name}.\\n   Audience: [reader profile]\\n   Length: [500-1000 words]\\n   Include: Introduction, 3-5 sections, conclusion, CTA\\n   SEO keywords: [list]"\\n\\nCONTENT CALENDAR AUTOMATION:\\n- Monday: Generate weekly content batch\\n- Tuesday: Review and edit\\n- Wednesday-Friday: Schedule and publish\\n- Weekly: Review performance metrics\`,
      6: \`--- AI ANALYTICS & REPORTING SETUP ---\\n\\nBusiness: \${name} | Industry: \${ind}\\n\\nDASHBOARD CONFIGURATION:\\n\\nSECTION 1: REVENUE & SALES\\n- Daily/weekly/monthly revenue\\n- Sales by product/service\\n- Average transaction value\\n- Sales conversion rate\\n- Revenue trend (30/60/90 days)\\nData Source: POS / Accounting software\\n\\nSECTION 2: CUSTOMERS\\n- New customers this period\\n- Returning customer rate\\n- Customer acquisition cost\\n- Lifetime value\\n- Satisfaction score\\nData Source: CRM / Survey tool\\n\\nSECTION 3: MARKETING\\n- Website traffic\\n- Lead generation\\n- Email open/click rates\\n- Social media engagement\\n- Ad spend vs. return\\nData Source: Analytics / Ad platforms\\n\\nSECTION 4: OPERATIONS\\n- Average service time\\n- Task completion rate\\n- Error/issue count\\n- Staff utilization\\n- Inventory levels\\nData Source: Project management / Operations tools\\n\\nAUTOMATED REPORTS:\\n[ ] Daily snapshot — emailed to owner at 8am\\n[ ] Weekly summary — emailed Monday morning\\n[ ] Monthly deep-dive — PDF report, first of month\\n\\nALERTS TO SET UP:\\n[ ] Revenue drops below $___/day\\n[ ] Customer satisfaction below ___/5\\n[ ] Inventory below ___ units\\n[ ] Response time exceeds ___ hours\\n[ ] Error rate exceeds ___%\`,
      7: \`--- INTEGRATION TESTING PLAN ---\\n\\nBusiness: \${name} | Industry: \${ind}\\n\\nTEST EACH WORKFLOW END-TO-END:\\n\\nWORKFLOW: _____________________\\n\\nTest Case | Input | Expected Output | Actual Output | Pass/Fail\\n__________|_______|_________________|_______________|__________\\nHappy path|       |                 |               | [ ]\\nEdge case |       |                 |               | [ ]\\nError case|       |                 |               | [ ]\\nEmpty data|       |                 |               | [ ]\\nDuplicate |       |                 |               | [ ]\\n\\nCHECKLIST FOR EACH INTEGRATION:\\n\\n[ ] Data flows from source to destination correctly\\n[ ] All fields map properly (no missing data)\\n[ ] Duplicate detection works\\n[ ] Error handling catches failures gracefully\\n[ ] Notifications trigger at right times\\n[ ] AI outputs are accurate and on-brand\\n[ ] Response times are acceptable\\n[ ] Mobile experience works (if applicable)\\n[ ] Edge cases handled (empty fields, special characters)\\n[ ] Volume testing — works with real daily volume\\n\\nAI OUTPUT QUALITY CHECK:\\n[ ] Tone matches brand voice\\n[ ] No hallucinations or incorrect information\\n[ ] Grammar and spelling correct\\n[ ] Appropriate for audience\\n[ ] CTA is clear and actionable\\n\\nBUG LOG:\\nBug # | Description | Severity | Status | Resolution\\n______|_____________|__________|________|___________\\n      |             |          |        |\\n      |             |          |        |\`,
      8: \`--- BUG FIXES & REFINEMENT LOG ---\\n\\nBusiness: \${name} | Industry: \${ind}\\n\\nCOMMON ISSUES & FIXES:\\n\\n1. AI OUTPUT QUALITY\\n   Problem: Generic or off-brand responses\\n   Fix: Improve prompt specificity\\n   - Add context: "You are a \${ind} business assistant"\\n   - Add constraints: "Always mention [brand value]"\\n   - Add examples: "Here is an ideal response: ..."\\n   - Add tone: "Be friendly but professional"\\n\\n2. WORKFLOW FAILURES\\n   Problem: Automation stops or skips steps\\n   Fix: Check each step individually\\n   - Verify trigger conditions\\n   - Check filter/condition logic\\n   - Ensure API connections are active\\n   - Add error handling / retry logic\\n\\n3. DATA SYNC ISSUES\\n   Problem: Data not flowing between systems\\n   Fix: Debug the connection\\n   - Re-authenticate API connections\\n   - Check field mapping\\n   - Verify data formats match\\n   - Test with simple data first\\n\\n4. TIMING ISSUES\\n   Problem: Emails/notifications sent at wrong times\\n   Fix: Check timezone settings\\n   - Verify timezone in all tools\\n   - Adjust delay/schedule settings\\n   - Test with specific timestamps\\n\\nPROMPT ENGINEERING REFINEMENT:\\n\\nOriginal Prompt → Issue → Refined Prompt\\n________________|_______|________________\\n                |       |\\n                |       |\\n\\nRE-TESTING AFTER FIXES:\\n[ ] All critical bugs resolved\\n[ ] AI output quality acceptable\\n[ ] Workflow completion rate > 95%\\n[ ] Owner approval obtained\\n[ ] Ready for team training\`
    },
    5: {
      1: \`--- TEAM ROLE & AI IMPACT ASSESSMENT ---\\n\\nBusiness: \${name} | Industry: \${ind} | Team Size: \${emp}\\n\\nFOR EACH TEAM MEMBER:\\n\\nName: _______________\\nRole: _______________\\nTech Comfort: ___/10\\n\\nCurrent Daily Tasks:\\n1. ___ — ___ hrs — AI Impact: [ ] Automated [ ] Enhanced [ ] No change\\n2. ___ — ___ hrs — AI Impact: [ ] Automated [ ] Enhanced [ ] No change\\n3. ___ — ___ hrs — AI Impact: [ ] Automated [ ] Enhanced [ ] No change\\n4. ___ — ___ hrs — AI Impact: [ ] Automated [ ] Enhanced [ ] No change\\n\\nTime Freed Up: ___ hrs/day\\nNew Responsibilities With Free Time:\\n- ___\\n- ___\\n\\nAI Tools This Person Will Use:\\n- Tool: ___ | Daily Use: ___ | Training Need: [ ] Low [ ] Med [ ] High\\n- Tool: ___ | Daily Use: ___ | Training Need: [ ] Low [ ] Med [ ] High\\n\\nSkill Gaps to Address:\\n- ___\\n- ___\\n\\nSUMMARY TABLE:\\nRole | Current Hrs on Routine | After AI | Time Saved | New Focus\\n_____|________________________|__________|____________|__________\\n     |                        |          |            |\\n     |                        |          |            |\\n     |                        |          |            |\\n\\nKEY MESSAGE TO TEAM: AI handles the routine so you can focus on what makes you valuable — relationships, creativity, problem-solving.\`,
      2: \`--- TRAINING MATERIALS PACKAGE ---\\n\\nBusiness: \${name} | Industry: \${ind}\\n\\nFOR EACH AI TOOL, CREATE:\\n\\n1. QUICK START GUIDE (1-pager)\\n   Tool Name: ___\\n   What it does: [One sentence]\\n   How to access: [URL/app + login]\\n   Daily workflow:\\n   Step 1: ___\\n   Step 2: ___\\n   Step 3: ___\\n   Common mistake: ___\\n   Who to ask for help: ___\\n\\n2. CHEAT SHEET (laminated desk card)\\n   [Tool Name] Quick Reference\\n   - Login: ___\\n   - Do this first: ___\\n   - Common tasks:\\n     To do X → Click Y → Result Z\\n     To do A → Click B → Result C\\n   - Keyboard shortcuts: ___\\n   - Troubleshooting: ___\\n\\n3. VIDEO WALKTHROUGH SCRIPT\\n   Duration: 5-10 minutes\\n   Intro: "Hi team, this video shows you how to use [tool] in your daily work"\\n   Demo 1: Most common task\\n   Demo 2: Second most common task\\n   Demo 3: How to handle errors\\n   Outro: "Questions? Ask [AI Champion name]"\\n\\n4. FAQ DOCUMENT\\n   Q: What if the AI gives a wrong answer?\\n   A: Review and edit before sending. The AI is a draft assistant, not a final answer.\\n\\n   Q: Will this replace my job?\\n   A: No. AI handles routine tasks so you can focus on higher-value work.\\n\\n   Q: What if the tool is down?\\n   A: Use the manual process as backup. Report the issue to [contact].\\n\\n5. PRACTICE EXERCISES\\n   Exercise 1: [Real scenario from their daily work]\\n   Exercise 2: [Common customer interaction]\\n   Exercise 3: [Error handling scenario]\`,
      3: \`--- LIVE TRAINING SESSION AGENDA ---\\n\\nBusiness: \${name} | Industry: \${ind}\\n\\nSESSION DETAILS:\\nDate: ___\\nTime: ___ (during work hours)\\nLocation: ___\\nAttendees: ___\\nDuration: 90 minutes\\n\\nMATERIALS NEEDED:\\n[ ] Laptop/device for each attendee\\n[ ] Login credentials printed\\n[ ] Quick start guides printed\\n[ ] Projector/screen for demos\\n[ ] Practice scenario handouts\\n\\nAGENDA:\\n\\n0:00-0:10 — WELCOME & CONTEXT (10 min)\\n- Why we are doing this\\n- What AI means for \${name}\\n- What it means for YOUR role (positive framing!)\\n\\n0:10-0:30 — LIVE DEMO (20 min)\\n- Show each tool in action\\n- Use REAL examples from their daily work\\n- Show before (manual) vs after (AI-assisted)\\n- "Wow moment" — demonstrate time savings\\n\\n0:30-0:60 — HANDS-ON PRACTICE (30 min)\\n- Everyone logs in\\n- Guided exercise 1: [Common daily task]\\n- Guided exercise 2: [Customer interaction]\\n- Free practice with support\\n\\n0:60-0:75 — Q&A & CONCERNS (15 min)\\n- Open floor for questions\\n- Address any fears directly\\n- Show error correction process\\n- "There are no stupid questions"\\n\\n0:75-0:90 — NEXT STEPS & SUPPORT (15 min)\\n- What happens tomorrow (your new workflow)\\n- Who to ask for help (AI Champions)\\n- How to give feedback\\n- Schedule follow-up session\\n\\nPOST-SESSION:\\n[ ] Send recording/summary email\\n[ ] Distribute training materials\\n[ ] Schedule 1-week check-in\\n[ ] Collect initial feedback\`,
      4: \`--- ADDRESSING AI FEAR & RESISTANCE ---\\n\\nBusiness: \${name} | Industry: \${ind}\\n\\nCOMMON FEARS AND RESPONSES:\\n\\n1. "Will AI replace my job?"\\n   Response: "No. AI handles the boring, repetitive parts of your job so you can focus on what actually matters — the parts that need a human touch. Think of AI as a really fast assistant that never calls in sick."\\n\\n2. "I am not good with technology."\\n   Response: "If you can send a text message, you can use these tools. We have designed everything to be as simple as possible, and we will be right here to help you learn."\\n\\n3. "What if the AI makes a mistake?"\\n   Response: "AI is a draft tool, not a final answer. You always review before anything goes out. Think of it like spell-check — it helps, but you still read the email before sending."\\n\\n4. "This is just another thing to learn."\\n   Response: "I get it. But this one actually saves you time. Within a week, you will wonder how you ever worked without it. And we will be here every step of the way."\\n\\n5. "We have always done it this way."\\n   Response: "And that way has worked! But imagine doing the same great work in half the time. That is what this is about — working smarter, not harder."\\n\\nACTION PLAN:\\n[ ] Hold an open Q&A session (not training — just talking)\\n[ ] Share success stories from similar businesses\\n[ ] Let team try tools in a no-pressure environment\\n[ ] Celebrate early adopters\\n[ ] Address concerns individually if needed\\n[ ] Revisit concerns at 2-week mark\\n\\nSUCCESS STORY TO SHARE:\\n"A \${ind} business like yours had the same concerns. After 30 days, their team was saving ___ hours/week and actually said they wished they had started sooner."\`,
      5: \`--- AI CHAMPIONS PROGRAM ---\\n\\nBusiness: \${name} | Industry: \${ind}\\n\\nWHAT IS AN AI CHAMPION?\\nA motivated team member who becomes the go-to person for AI questions, helps colleagues adopt tools, and provides feedback to the consultant.\\n\\nSELECTION CRITERIA:\\n[ ] Shows genuine interest in AI tools\\n[ ] Comfortable with technology (7+/10)\\n[ ] Good communicator\\n[ ] Respected by peers\\n[ ] Patient with teaching others\\n[ ] Available for extra training\\n\\nCANDIDATES:\\n1. Name: ___ | Role: ___ | Tech Comfort: ___/10 | Interest: ___/10\\n2. Name: ___ | Role: ___ | Tech Comfort: ___/10 | Interest: ___/10\\n\\nCHAMPION RESPONSIBILITIES:\\n- Answer basic "how do I..." questions from teammates\\n- Escalate technical issues to consultant\\n- Collect feedback weekly\\n- Lead 5-minute daily AI tip sharing\\n- Test new features before rollout\\n- Report adoption metrics monthly\\n\\nADDITIONAL TRAINING FOR CHAMPIONS:\\n[ ] Advanced features of each tool\\n[ ] Troubleshooting common issues\\n[ ] Basic prompt engineering\\n[ ] How to teach others effectively\\n[ ] When to escalate vs. troubleshoot\\n\\nINCENTIVES:\\n[ ] Title: "AI Champion" (recognition)\\n[ ] Small bonus or gift card\\n[ ] First access to new tools\\n[ ] Input on future AI decisions\\n[ ] Certificate of completion\\n\\nCOMMUNICATION CHANNEL:\\n- Slack channel: #ai-help\\n- Or: Shared group chat\\n- Or: Weekly 15-min standup\`,
      6: \`--- FEEDBACK SYSTEM SETUP ---\\n\\nBusiness: \${name} | Industry: \${ind}\\n\\nFEEDBACK COLLECTION METHOD:\\n[ ] Google Form (simple, free)\\n[ ] Slack channel (#ai-feedback)\\n[ ] Weekly email survey\\n[ ] Suggestion box (physical or digital)\\n[ ] 1-on-1 check-ins\\n\\nFEEDBACK FORM TEMPLATE:\\n\\n1. Which AI tool is this about? [dropdown]\\n2. What happened? [text]\\n3. Category: [ ] Bug [ ] Suggestion [ ] Praise [ ] Question\\n4. How urgent is this? [ ] Low [ ] Medium [ ] High\\n5. How are you feeling about AI tools overall? (1-5 stars)\\n\\nFEEDBACK REVIEW SCHEDULE:\\n- Daily: AI Champions check for urgent items\\n- Weekly: Consultant reviews all feedback\\n- Monthly: Full feedback review with owner\\n\\nRESPONSE PROCESS:\\n- Urgent bugs: Fix within 24 hours\\n- Suggestions: Acknowledge within 48 hours, evaluate weekly\\n- Praise: Share with team (celebrate wins!)\\n- Questions: Answer within 24 hours\\n\\nFEEDBACK TRACKING:\\n\\nDate | From | Category | Description | Status | Resolution\\n_____|______|__________|_____________|________|___________\\n     |      |          |             |        |\\n     |      |          |             |        |\\n\\nMONTHLY FEEDBACK SUMMARY:\\n- Total feedback items: ___\\n- Bugs found and fixed: ___\\n- Suggestions implemented: ___\\n- Overall team sentiment: ___/5\\n- Adoption rate: ___%\\n\\nKEY INSIGHT: The feedback loop is not just for fixing problems — it is your early warning system for adoption issues and your source of improvement ideas.\`
    },
    6: {
      1: \`--- PERFORMANCE MONITORING FRAMEWORK ---\\n\\nBusiness: \${name} | Industry: \${ind}\\n\\nKPI DASHBOARD:\\n\\nTool | KPI | Baseline | Current | Target | Status\\n_____|_____|__________|_________|________|_______\\n     | Time saved/week | ___ hrs | ___ hrs | ___ hrs | [ ]\\n     | Response time   | ___ hrs | ___ hrs | ___ hrs | [ ]\\n     | Error rate      | ___% | ___% | ___% | [ ]\\n     | Usage rate      | ___% | ___% | 90%+ | [ ]\\n     | CSAT score      | ___/5 | ___/5 | ___/5 | [ ]\\n\\nMONITORING SCHEDULE:\\n- DAILY: Check tool uptime, error alerts\\n- WEEKLY: Review usage metrics, time savings\\n- MONTHLY: Full KPI review, ROI calculation\\n- QUARTERLY: Strategic review with owner\\n\\nALERT THRESHOLDS:\\n- Tool downtime > 1 hour → Notify immediately\\n- Usage drop > 20% from previous week → Investigate\\n- Error rate > 5% → Debug and fix\\n- CSAT drop below 3.5/5 → Review AI outputs\\n- Cost exceeds budget by > 10% → Alert owner\\n\\nHEALTH CHECK TEMPLATE:\\n\\n[TOOL NAME] — Week of [Date]\\nUptime: ___%\\nUsage: ___ interactions\\nErrors: ___\\nUser Satisfaction: ___/5\\nTime Saved: ___ hours\\nStatus: [ ] Healthy [ ] Warning [ ] Critical\\nAction Items: ___\`,
      2: \`--- PROMPT OPTIMIZATION LOG ---\\n\\nBusiness: \${name} | Industry: \${ind}\\n\\nPROMPT AUDIT CHECKLIST:\\n\\nFor each AI prompt currently in use:\\n\\nPrompt ID: ___\\nTool: ___\\nPurpose: ___\\nCurrent Version: ___\\n\\nOUTPUT QUALITY REVIEW:\\n[ ] Accuracy: Are responses factually correct?\\n[ ] Tone: Does it match brand voice?\\n[ ] Relevance: Are responses useful?\\n[ ] Length: Appropriate for context?\\n[ ] Actionable: Clear next steps for user?\\n\\nCOMMON PROMPT IMPROVEMENTS:\\n\\n1. ADD CONTEXT\\n   Before: "Write a social media post"\\n   After: "Write a social media post for \${name}, a \${ind} business targeting [audience]. Tone: friendly and professional."\\n\\n2. ADD CONSTRAINTS\\n   Before: "Reply to this customer email"\\n   After: "Reply to this customer email. Keep under 100 words. Include a clear next step. Maintain empathetic tone."\\n\\n3. ADD EXAMPLES\\n   Before: "Generate a product description"\\n   After: "Generate a product description. Here is an example of our preferred style: [example]"\\n\\n4. ADD ROLE\\n   Before: "Answer this question"\\n   After: "You are a friendly customer service representative at \${name}. Answer this question helpfully."\\n\\nA/B TESTING LOG:\\nPrompt A | Prompt B | Metric | Winner | Applied?\\n_________|_________|________|________|________\\n         |         |        |        | [ ]\\n         |         |        |        | [ ]\\n\\nUPDATED PROMPT LIBRARY:\\n[Document all final approved prompts with version numbers]\`,
      3: \`--- NEW AUTOMATION OPPORTUNITY SCAN ---\\n\\nBusiness: \${name} | Industry: \${ind}\\n\\nNow that the team is comfortable with AI, look for the NEXT wave:\\n\\nCURRENT AI MATURITY: [ ] Basic [ ] Intermediate [ ] Advanced\\n\\nNEW OPPORTUNITIES TO EXPLORE:\\n\\n1. ADVANCED ANALYTICS\\n   - Predictive sales forecasting\\n   - Customer churn prediction\\n   - Inventory demand forecasting\\n   - Optimal pricing analysis\\n   Readiness: [ ] Ready [ ] Needs prep [ ] Future\\n\\n2. PERSONALIZATION\\n   - AI-personalized email campaigns\\n   - Dynamic website content\\n   - Personalized product recommendations\\n   - Customer segment-specific messaging\\n   Readiness: [ ] Ready [ ] Needs prep [ ] Future\\n\\n3. VOICE & VIDEO AI\\n   - AI call transcription and analysis\\n   - Video content generation\\n   - Voice assistant for phone inquiries\\n   - Meeting summary automation\\n   Readiness: [ ] Ready [ ] Needs prep [ ] Future\\n\\n4. CUSTOM AI SOLUTIONS\\n   - Fine-tuned model for industry-specific tasks\\n   - Custom chatbot trained on company data\\n   - AI-powered document generation\\n   - Workflow AI that learns from patterns\\n   Readiness: [ ] Ready [ ] Needs prep [ ] Future\\n\\nPRIORITIZATION:\\nNew Opportunity | Impact | Effort | Dependencies | Priority\\n________________|________|________|______________|________\\n                |        |        |              |\\n                |        |        |              |\\n\\nRECOMMENDED NEXT PHASE FOCUS:\\n1. ___\\n2. ___\\n3. ___\`,
      4: \`--- MONTHLY PROGRESS REPORT ---\\n\\nBusiness: \${name} | Industry: \${ind}\\nPeriod: [Month/Year]\\nPrepared by: [Consultant Name]\\n\\n========================================\\n           EXECUTIVE SUMMARY\\n========================================\\n\\nOverall Status: [ ] On Track [ ] Needs Attention [ ] At Risk\\n\\nKey Highlights This Month:\\n1. ___\\n2. ___\\n3. ___\\n\\n========================================\\n              ROI ACHIEVED\\n========================================\\n\\nTime Savings:\\n- This month: ___ hours saved\\n- Cumulative: ___ hours saved\\n- Value: $___ (at $___/hr)\\n\\nCost Savings:\\n- Tool costs: $___/month\\n- Labor savings: $___/month\\n- Net savings: $___/month\\n\\nRevenue Impact:\\n- Lead conversion improvement: +___%\\n- New revenue attributed to AI: $___\\n- Customer retention improvement: +___%\\n\\n========================================\\n            TASK AUTOMATION\\n========================================\\n\\nProcesses Automated: ___\\nAutomation Success Rate: ___%\\nTeam Adoption Rate: ___%\\nCustomer Satisfaction: ___/5\\n\\n========================================\\n        CHALLENGES & SOLUTIONS\\n========================================\\n\\n1. Challenge: ___\\n   Solution: ___\\n   Status: [ ] Resolved [ ] In Progress\\n\\n========================================\\n           NEXT MONTH PLAN\\n========================================\\n\\n1. ___\\n2. ___\\n3. ___\\n\\nBudget Status: $___/___ used (___%)\`,
      5: \`--- AI LANDSCAPE UPDATE BRIEF ---\\n\\nBusiness: \${name} | Industry: \${ind}\\nDate: [Date]\\n\\nNEW AI TOOLS & UPDATES RELEVANT TO \${name}:\\n\\n1. NEW TOOL: ___\\n   What it does: ___\\n   Why it matters for \${name}: ___\\n   Cost: $___/mo\\n   Recommendation: [ ] Evaluate [ ] Adopt [ ] Watch [ ] Ignore\\n\\n2. UPDATE TO EXISTING TOOL: ___\\n   What changed: ___\\n   Impact on current workflow: ___\\n   Action needed: [ ] Update [ ] Retrain [ ] None\\n\\n3. INDUSTRY TREND: ___\\n   How \${ind} businesses are using AI: ___\\n   Competitive advantage opportunity: ___\\n   Timeline to consider: ___\\n\\nCURRENT STACK REVIEW:\\n\\nTool | Version | Latest? | Update Available? | Action\\n_____|_________|_________|___________________|_______\\n     |         | [ ]     | [ ]               |\\n     |         | [ ]     | [ ]               |\\n\\nCOST OPTIMIZATION OPPORTUNITIES:\\n[ ] Downgrade underused plans\\n[ ] Switch to better-value alternatives\\n[ ] Consolidate overlapping tools\\n[ ] Negotiate annual pricing\\n\\nSUGGESTED ACTIONS:\\nPriority | Action | Cost Impact | Deadline\\n_________|________|_____________|________\\n         |        | $           |\\n         |        | $           |\\n\\nNEXT REVIEW: [Date]\`,
      6: \`--- QUARTERLY STRATEGY REVIEW ---\\n\\nBusiness: \${name} | Industry: \${ind}\\nQuarter: Q___ [Year]\\nAttendees: Owner + Consultant\\n\\nAGENDA (60 minutes):\\n\\n0:00-0:10 — PROGRESS vs. ORIGINAL GOALS\\n\\nOriginal Goal | Target | Actual | Status\\n______________|________|________|_______\\n              |        |        | [ ]\\n              |        |        | [ ]\\n              |        |        | [ ]\\n\\n0:10-0:25 — ROI DEEP DIVE\\n\\n- Total invested to date: $___\\n- Total return to date: $___\\n- Net ROI: ___%\\n- Time saved: ___ hours total\\n- Revenue impact: +$___\\n- Customer satisfaction change: ___ → ___\\n\\n0:25-0:40 — TEAM FEEDBACK SUMMARY\\n\\n- Overall adoption: ___%\\n- Biggest win: ___\\n- Biggest challenge: ___\\n- Team requests: ___\\n\\n0:40-0:50 — NEXT QUARTER PRIORITIES\\n\\n1. ___\\n2. ___\\n3. ___\\n\\nBudget for next quarter: $___\\n\\n0:50-0:60 — ACTION ITEMS & NEXT STEPS\\n\\n[ ] ___\\n[ ] ___\\n[ ] ___\\n\\nNext quarterly review: [Date]\`,
      7: \`--- FINAL ENGAGEMENT HANDOFF PACKAGE ---\\n\\nBusiness: \${name} | Industry: \${ind}\\nEngagement Duration: ___ weeks/months\\nConsultant: [Name]\\n\\n========================================\\n        HANDOFF DOCUMENT INDEX\\n========================================\\n\\n1. EXECUTIVE SUMMARY\\n   - Engagement overview\\n   - Key achievements\\n   - Final ROI numbers\\n\\n2. AI TOOL DOCUMENTATION\\n   For each tool:\\n   - Account details (stored securely)\\n   - Configuration settings\\n   - Subscription/billing info\\n   - Admin access instructions\\n   - Integration connections\\n\\n3. WORKFLOW DOCUMENTATION\\n   For each automation:\\n   - Trigger and actions\\n   - Logic/conditions\\n   - Error handling\\n   - How to modify\\n   - How to pause/restart\\n\\n4. PROMPT LIBRARY\\n   - All AI prompts used\\n   - Version history\\n   - Best practices notes\\n   - How to modify prompts\\n\\n5. TRAINING MATERIALS\\n   - Quick start guides\\n   - Cheat sheets\\n   - Video recordings\\n   - FAQ documents\\n\\n6. MAINTENANCE GUIDE\\n   - Weekly tasks (5 min)\\n   - Monthly tasks (30 min)\\n   - Quarterly tasks (2 hrs)\\n   - Annual tasks (1 day)\\n\\n7. TROUBLESHOOTING GUIDE\\n   - Common issues + fixes\\n   - Escalation contacts\\n   - Vendor support links\\n\\n8. FUTURE ROADMAP\\n   - Recommended next steps\\n   - Future AI opportunities\\n   - Budget projections\\n\\n9. SUPPORT CONTACTS\\n   - Consultant: [email, phone]\\n   - Tool vendors: [list]\\n   - AI Champions: [names]\\n\\n========================================\\n     FINAL ROI SUMMARY\\n========================================\\n\\nTotal Investment: $___\\nTotal Return: $___\\nNet ROI: ___%\\nTime Saved: ___ hrs/week ongoing\\nProcesses Automated: ___\\nTeam Satisfaction: ___/5\\n\\n"It has been a pleasure working with \${name}. Your team is now equipped with AI tools that will continue delivering value for years to come."\\n\\n— [Consultant Name]\`
    }
  };

  // Look up in phase-specific templates
  const phaseTemplates = templates[task.phase];
  if (phaseTemplates && phaseTemplates[task.task_number]) {
    return phaseTemplates[task.task_number];
  }

  // Fallback for any tasks not explicitly templated
  return \`--- AI-GENERATED GUIDE: \${task.title} ---\\n\\nBusiness: \${name}\\nIndustry: \${ind}\\nPhase: \${task.phase} - \${task.phase_name}\\n\\nOBJECTIVE:\\n\${task.description}\\n\\nDELIVERABLES:\\n\${task.deliverables || 'See task description'}\\n\\nSTEP-BY-STEP APPROACH:\\n\\n1. PREPARATION\\n   - Review all prior phase documentation\\n   - Gather necessary materials and access\\n   - Schedule time blocks for focused work\\n\\n2. EXECUTION\\n   - Follow the checklist items systematically\\n   - Document findings and decisions as you go\\n   - Take screenshots and save relevant data\\n\\n3. DOCUMENTATION\\n   - Compile all findings into a structured format\\n   - Include specific data points and evidence\\n   - Note any blockers or dependencies\\n\\n4. REVIEW & NEXT STEPS\\n   - Review with stakeholders\\n   - Get feedback and sign-off\\n   - Update project timeline if needed\\n\\nKEY CONSIDERATIONS FOR \${ind.toUpperCase()}:\\n- Industry-specific regulations and compliance\\n- Common tools used in this sector\\n- Typical customer expectations\\n- Competitive landscape for AI adoption\\n\\nRECOMMENDED TOOLS:\\n- Documentation: Google Docs, Notion\\n- Communication: Slack, Email\\n- Project tracking: This app!\\n\\n[Customize this output based on your specific client context]\`;
}

async function deleteClient(id) {
  if (!confirm('Delete this client and all associated data?')) return;
  await api.del('/api/clients/'+id);
  navigateTo('dashboard');
}

function showEditClient() {
  const c = state.currentClient;
  state.showModal = {
    title: 'Edit Client',
    onSubmit: 'editClient',
    submitLabel: 'Update Client',
    fields: [
      {name:'business_name',label:'Business Name',value:c.business_name,required:true},
      {name:'owner_name',label:'Owner Name',value:c.owner_name,required:true},
      {name:'email',label:'Email',type:'email',value:c.email},
      {name:'phone',label:'Phone',value:c.phone},
      {name:'industry',label:'Industry',value:c.industry},
      {name:'employee_count',label:'Employees',type:'number',value:c.employee_count},
      {name:'website',label:'Website',value:c.website},
      {name:'tech_comfort_level',label:'Tech Comfort',type:'select',value:c.tech_comfort_level||'unknown',options:['unknown','low','medium','high','expert']},
      {name:'status',label:'Status',type:'select',value:c.status||'discovery',options:['discovery','audit','strategy','integration','training','monitoring','completed']},
      {name:'notes',label:'Notes',type:'textarea',value:c.notes}
    ]
  };
  render();
}

function showAddProcess() {
  state.showModal = {
    title: 'Add Business Process',
    onSubmit: 'addProcess',
    submitLabel: 'Add Process',
    fields: [
      {name:'process_name',label:'Process Name',required:true,placeholder:'e.g. Customer Onboarding'},
      {name:'department',label:'Department',type:'select',options:['','Sales','Marketing','Operations','Customer Service','Admin','Finance','HR','Fulfillment']},
      {name:'description',label:'Description',type:'textarea',placeholder:'Describe the process...'},
      {name:'pain_points',label:'Pain Points',type:'textarea',placeholder:'What problems exist?'},
      {name:'current_tools',label:'Current Tools',placeholder:'Tools currently used'},
      {name:'automation_potential',label:'Automation Potential',type:'select',options:['low','medium','high']},
      {name:'ai_enhancement_potential',label:'AI Enhancement Potential',type:'select',options:['low','medium','high']}
    ]
  };
  render();
}

function showAddTool() {
  state.showModal = {
    title: 'Add AI Tool',
    onSubmit: 'addTool',
    submitLabel: 'Add Tool',
    fields: [
      {name:'tool_name',label:'Tool Name',required:true,placeholder:'e.g. ChatGPT, Zapier, HubSpot AI'},
      {name:'category',label:'Category',type:'select',options:['','Chatbot','Content Generation','Automation','Analytics','CRM','Email Marketing','Voice AI','Other']},
      {name:'use_case',label:'Use Case',type:'textarea',placeholder:'What will this tool be used for?'},
      {name:'monthly_cost',label:'Monthly Cost ($)',type:'number',placeholder:'0'},
      {name:'setup_status',label:'Status',type:'select',options:['recommended','approved','setup','active','rejected']},
      {name:'priority',label:'Priority',type:'select',options:['low','medium','high','critical']},
      {name:'integration_notes',label:'Integration Notes',type:'textarea',placeholder:'How will this integrate?'}
    ]
  };
  render();
}

function showAddMetric() {
  state.showModal = {
    title: 'Add ROI Metric',
    onSubmit: 'addMetric',
    submitLabel: 'Add Metric',
    fields: [
      {name:'metric_name',label:'Metric Name',required:true,placeholder:'e.g. Hours Saved per Week'},
      {name:'metric_type',label:'Type',type:'select',options:['time_saved','cost_saved','revenue_increase','error_reduction','satisfaction','custom']},
      {name:'baseline_value',label:'Baseline Value',type:'number',placeholder:'Current value'},
      {name:'current_value',label:'Current Value',type:'number',placeholder:'Current measurement'},
      {name:'target_value',label:'Target Value',type:'number',placeholder:'Goal value'},
      {name:'unit',label:'Unit',placeholder:'e.g. hours, dollars, percent'},
      {name:'notes',label:'Notes',type:'textarea'}
    ]
  };
  render();
}

async function handleModalSubmit(e) {
  e.preventDefault();
  const fd = new FormData(e.target);
  const data = Object.fromEntries(fd);
  const action = state.showModal.onSubmit;
  const cid = state.currentClient?.id;
  
  if (action === 'editClient') {
    data.employee_count = data.employee_count ? parseInt(data.employee_count) : null;
    await api.put('/api/clients/'+cid, data);
  } else if (action === 'addProcess') {
    await api.post('/api/clients/'+cid+'/processes', data);
  } else if (action === 'addTool') {
    data.monthly_cost = data.monthly_cost ? parseFloat(data.monthly_cost) : 0;
    await api.post('/api/clients/'+cid+'/tools', data);
  } else if (action === 'addMetric') {
    data.baseline_value = data.baseline_value ? parseFloat(data.baseline_value) : null;
    data.current_value = data.current_value ? parseFloat(data.current_value) : null;
    data.target_value = data.target_value ? parseFloat(data.target_value) : null;
    await api.post('/api/clients/'+cid+'/metrics', data);
  }
  
  state.showModal = null;
  if (cid) await loadClient(cid);
  else { navigateTo('dashboard'); }
}

async function deleteProcess(id) {
  if (!confirm('Delete this process?')) return;
  await api.del('/api/processes/'+id);
  state.processes = await api.get('/api/clients/'+state.currentClient.id+'/processes');
  render();
}

async function deleteTool(id) {
  if (!confirm('Delete this tool?')) return;
  await api.del('/api/tools/'+id);
  state.aiTools = await api.get('/api/clients/'+state.currentClient.id+'/tools');
  render();
}

async function deleteMetric(id) {
  if (!confirm('Delete this metric?')) return;
  await api.del('/api/metrics/'+id);
  state.metrics = await api.get('/api/clients/'+state.currentClient.id+'/metrics');
  render();
}

// ========== UTILITIES ==========
function safeParseJSON(str, fallback) {
  try { return JSON.parse(str) || fallback; } catch(e) { return fallback; }
}

function timeAgo(dateStr) {
  if (!dateStr) return '';
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff/60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return mins+'m ago';
  const hrs = Math.floor(mins/60);
  if (hrs < 24) return hrs+'h ago';
  const days = Math.floor(hrs/24);
  return days+'d ago';
}

// ========== INIT ==========
async function init() {
  state.clients = await api.get('/api/clients');
  state.dashboard = await api.get('/api/dashboard');
  state.loading = false;
  render();
}

init();
</script>
</body>
</html>`
}

export default app
