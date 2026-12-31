/** Orchestrator.gs - task queue, claiming, retries, leases, logging. No AI decides the flow. */
function handlers_() {
  return { CONTENT_GENERATION: writerHandle_, CONTENT_REVIEW: qualityHandle_ };
}

function enqueueTask_(spec) {
  return withLock_(function () {
    var existing = dbList('Agent_Tasks', { where: { dedupe_key: spec.dedupeKey } }).items[0];
    if (existing) return existing;
    return dbInsert('Agent_Tasks', {
      brand_id: spec.brandId, type: spec.type, payload_json: spec.payload, dedupe_key: spec.dedupeKey,
      state: 'QUEUED', priority: spec.priority || 5, not_before: new Date().toISOString(),
      attempts: 0, parent_task_id: spec.parentId || ''
    });
  });
}

function minutesFromNow_(m) { return new Date(Date.now() + m * 60000).toISOString(); }

function claimNextTask_() {
  return withLock_(function () {
    var now = Date.now();
    var tasks = allRows_('Agent_Tasks');
    tasks.filter(function (t) { return t.state === 'RUNNING' && Date.parse(t.lease_until) < now; })
      .forEach(function (t) { // a run died: recover its task
        var dead = t.attempts >= AGENT_CONFIG.MAX_ATTEMPTS;
        Object.assign(t, dbUpdate('Agent_Tasks', t.task_id, {
          state: dead ? 'DEAD' : 'QUEUED', lease_until: '', error_details: 'Lease expired'
        }));
      });
    var next = tasks.filter(function (t) {
      return t.state === 'QUEUED' && Date.parse(t.not_before) <= now && handlers_()[t.type];
    }).sort(function (a, b) {
      return a.priority - b.priority || Date.parse(a.not_before) - Date.parse(b.not_before);
    })[0];
    if (!next) return null;
    return dbUpdate('Agent_Tasks', next.task_id, {
      state: 'RUNNING', attempts: next.attempts + 1,
      lease_until: minutesFromNow_(AGENT_CONFIG.LEASE_MINUTES), started_at: new Date().toISOString()
    });
  });
}

var PERMANENT_ERRORS_ = ['VALIDATION', 'NOT_FOUND', 'FORBIDDEN', 'FK_VIOLATION', 'CONFIG_MISSING',
  'SCHEMA', 'LLM_REJECTED', 'KNOWLEDGE_MISSING', 'BRAND_PAUSED'];

function runTask_(task) {
  var started = Date.now();
  var result = 'OK';
  USAGE_ = { tokensIn: 0, tokensOut: 0, cost: 0 };
  try {
    var out = handlers_()[task.type](task);
    (out.next || []).forEach(function (spec) { spec.parentId = task.task_id; enqueueTask_(spec); });
    dbUpdate('Agent_Tasks', task.task_id, {
      state: out.waitHuman ? 'WAITING_HUMAN' : 'DONE', lease_until: '', error_details: '',
      result_ref: out.resultRef || '', completed_at: new Date().toISOString()
    });
  } catch (e) {
    var code = e.appCode || 'INTERNAL';
    var patch = { lease_until: '', error_details: code + ': ' + redact_(e.message).slice(0, 500) };
    if (code === 'BUDGET') { // wait without using up an attempt
      patch.state = 'QUEUED'; patch.attempts = task.attempts - 1; patch.not_before = minutesFromNow_(360);
      result = 'RETRY';
    } else if (PERMANENT_ERRORS_.indexOf(code) >= 0) {
      patch.state = 'FAILED'; result = 'FAIL';
    } else if (task.attempts >= AGENT_CONFIG.MAX_ATTEMPTS) {
      patch.state = 'DEAD'; result = 'FAIL';
    } else {
      patch.state = 'QUEUED'; result = 'RETRY';
      patch.not_before = minutesFromNow_(AGENT_CONFIG.BACKOFF_MINUTES[Math.min(task.attempts, 3) - 1]);
    }
    dbUpdate('Agent_Tasks', task.task_id, patch);
    if (result === 'FAIL') logError_(code, 'Task ' + task.task_id + ': ' + e.message);
  } finally {
    dbInsert('Agent_Execution_Logs', {
      task_id: task.task_id, started_at: new Date(started).toISOString(), duration_ms: Date.now() - started,
      result: result, tokens_in: USAGE_.tokensIn, tokens_out: USAGE_.tokensOut, cost_usd: USAGE_.cost.toFixed(6)
    });
    USAGE_ = null;
  }
  return result;
}

/** Processes due tasks within one Apps Script run. Does nothing while paused. */
function runQueue_(maxTasks) {
  var started = Date.now(), done = 0;
  var limit = maxTasks || AGENT_CONFIG.MAX_TASKS_PER_RUN;
  while (done < limit && Date.now() - started < AGENT_CONFIG.RUN_BUDGET_MS) {
    if (isSystemPaused_()) break;
    var task = claimNextTask_();
    if (!task) break;
    runTask_(task);
    done++;
  }
  return { processed: done, paused: isSystemPaused_() };
}
