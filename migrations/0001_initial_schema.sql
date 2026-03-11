-- Clients table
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
  status TEXT DEFAULT 'discovery' CHECK(status IN ('discovery','audit','strategy','integration','training','monitoring','completed')),
  start_date TEXT DEFAULT (date('now')),
  target_end_date TEXT,
  notes TEXT,
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now'))
);

-- All 42 tasks from the 6-phase methodology (pre-seeded)
CREATE TABLE IF NOT EXISTS task_templates (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  phase INTEGER NOT NULL CHECK(phase BETWEEN 1 AND 6),
  task_number INTEGER NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  phase_name TEXT NOT NULL,
  deliverables TEXT,
  checklist TEXT,
  ai_prompt_template TEXT,
  sort_order INTEGER NOT NULL
);

-- Client-specific task progress
CREATE TABLE IF NOT EXISTS client_tasks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  client_id INTEGER NOT NULL,
  task_template_id INTEGER NOT NULL,
  status TEXT DEFAULT 'not_started' CHECK(status IN ('not_started','in_progress','completed','skipped','blocked')),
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

-- Notes / activity log
CREATE TABLE IF NOT EXISTS activity_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  client_id INTEGER NOT NULL,
  task_id INTEGER,
  action TEXT NOT NULL,
  details TEXT,
  created_at TEXT DEFAULT (datetime('now')),
  FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE CASCADE
);

-- Business process mapping (Phase 2)
CREATE TABLE IF NOT EXISTS business_processes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  client_id INTEGER NOT NULL,
  process_name TEXT NOT NULL,
  department TEXT,
  description TEXT,
  steps TEXT,
  pain_points TEXT,
  automation_potential TEXT DEFAULT 'low' CHECK(automation_potential IN ('low','medium','high')),
  ai_enhancement_potential TEXT DEFAULT 'low' CHECK(ai_enhancement_potential IN ('low','medium','high')),
  current_tools TEXT,
  notes TEXT,
  created_at TEXT DEFAULT (datetime('now')),
  FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE CASCADE
);

-- AI tool recommendations (Phase 3-4)
CREATE TABLE IF NOT EXISTS ai_tools (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  client_id INTEGER NOT NULL,
  tool_name TEXT NOT NULL,
  category TEXT,
  use_case TEXT,
  monthly_cost REAL DEFAULT 0,
  setup_status TEXT DEFAULT 'recommended' CHECK(setup_status IN ('recommended','approved','setup','active','rejected')),
  integration_notes TEXT,
  priority TEXT DEFAULT 'medium' CHECK(priority IN ('low','medium','high','critical')),
  created_at TEXT DEFAULT (datetime('now')),
  FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE CASCADE
);

-- ROI tracking (Phase 6)
CREATE TABLE IF NOT EXISTS roi_metrics (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  client_id INTEGER NOT NULL,
  metric_name TEXT NOT NULL,
  metric_type TEXT CHECK(metric_type IN ('time_saved','cost_saved','revenue_increase','error_reduction','satisfaction','custom')),
  baseline_value REAL,
  current_value REAL,
  target_value REAL,
  unit TEXT,
  measurement_date TEXT DEFAULT (date('now')),
  notes TEXT,
  created_at TEXT DEFAULT (datetime('now')),
  FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE CASCADE
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_client_tasks_client ON client_tasks(client_id);
CREATE INDEX IF NOT EXISTS idx_client_tasks_template ON client_tasks(task_template_id);
CREATE INDEX IF NOT EXISTS idx_activity_log_client ON activity_log(client_id);
CREATE INDEX IF NOT EXISTS idx_business_processes_client ON business_processes(client_id);
CREATE INDEX IF NOT EXISTS idx_ai_tools_client ON ai_tools(client_id);
CREATE INDEX IF NOT EXISTS idx_roi_metrics_client ON roi_metrics(client_id);
