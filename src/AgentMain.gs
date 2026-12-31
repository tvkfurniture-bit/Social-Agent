/** AgentMain.gs - functions you run from the editor, and dashboard data. */
function setupAgents() {
  return show_(respond_(function () {
    initialiseDatabase_();
    allRows_('Brands').filter(function (b) { return b.spreadsheet_id; })
      .forEach(function (b) { provisionBrandStore_(b.brand_id); }); // adds new tables and columns
    if (!dbList('System_Configuration', { where: { key: 'AI_MONTHLY_CAP_USD' } }).total) {
      dbInsert('System_Configuration', { key: 'AI_MONTHLY_CAP_USD', value: String(AGENT_CONFIG.DEFAULT_MONTHLY_CAP_USD) });
    }
    return 'Agents ready. System paused: ' + isSystemPaused_();
  }));
}

function runAgentQueue() {
  return show_(respond_(function () { return runQueue_(); }));
}

function agentDashboard_() {
  var tasks = allRows_('Agent_Tasks'), logs = allRows_('Agent_Execution_Logs');
  var states = {};
  tasks.forEach(function (t) { states[t.state] = (states[t.state] || 0) + 1; });
  var byType = {};
  logs.forEach(function (l) {
    var task = tasks.filter(function (t) { return t.task_id === l.task_id; })[0];
    var type = task ? task.type : 'UNKNOWN';
    var a = byType[type] = byType[type] || { runs: 0, ok: 0, retry: 0, fail: 0, tokensIn: 0, tokensOut: 0, costUsd: 0 };
    a.runs++; a[l.result.toLowerCase()]++;
    a.tokensIn += l.tokens_in || 0; a.tokensOut += l.tokens_out || 0; a.costUsd += l.cost_usd || 0;
  });
  return {
    agents: Object.keys(handlers_()).length, paused: isSystemPaused_(), tasksByState: states, byAgent: byType,
    monthSpendUsd: monthSpendUsd_(), monthCapUsd: monthlyCapUsd_(),
    awaitingApproval: states.WAITING_HUMAN || 0, recent: logs.slice(-10).reverse()
  };
}
