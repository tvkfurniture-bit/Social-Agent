/** LlmGateway.gs - the only file that calls a model. Models get one output tool and nothing else. */
var LLM_MOCK_ = null;           // set only by tests
var USAGE_ = null;              // usage of the running task

function monthSpendUsd_() {
  var month = new Date().toISOString().slice(0, 7);
  return readRows_(openTable_('Agent_Execution_Logs').sheet).reduce(function (sum, r) {
    return String(r.data.started_at).slice(0, 7) === month ? sum + Number(r.data.cost_usd || 0) : sum;
  }, 0);
}

function monthlyCapUsd_() {
  var row = dbList('System_Configuration', { where: { key: 'AI_MONTHLY_CAP_USD' } }).items[0];
  var cap = row ? Number(row.value) : AGENT_CONFIG.DEFAULT_MONTHLY_CAP_USD;
  return isFinite(cap) && cap >= 0 ? cap : 0;
}

function costUsd_(model, tokensIn, tokensOut) {
  var price = AGENT_CONFIG.PRICES[model];
  if (!price) throw appError_('CONFIG_MISSING', 'No price set for model ' + model);
  return (tokensIn * price.input + tokensOut * price.output) / 1e6;
}

/** request = {role, system, user, toolName, schema}. Returns the tool input object. */
function callLlm_(request) {
  var spent = monthSpendUsd_() + (USAGE_ ? USAGE_.cost : 0);
  if (spent >= monthlyCapUsd_()) throw appError_('BUDGET', 'Monthly AI cap reached.');
  var model = AGENT_CONFIG.MODELS[request.role];
  var res = LLM_MOCK_ ? LLM_MOCK_(request, model) : anthropicCall_(request, model);
  if (USAGE_) {
    USAGE_.tokensIn += res.tokensIn;
    USAGE_.tokensOut += res.tokensOut;
    USAGE_.cost += costUsd_(model, res.tokensIn, res.tokensOut);
  }
  if (!res.input || typeof res.input !== 'object') {
    throw appError_('BAD_OUTPUT', 'The model did not return the required tool call' +
      (res.stopReason ? ' (stop: ' + res.stopReason + ').' : '.'));
  }
  return res.input;
}

function anthropicCall_(request, model) {
  var key = PropertiesService.getScriptProperties().getProperty('ANTHROPIC_API_KEY');
  if (!key) throw appError_('CONFIG_MISSING', 'Set the ANTHROPIC_API_KEY script property.');
  var res = UrlFetchApp.fetch('https://api.anthropic.com/v1/messages', {
    method: 'post',
    contentType: 'application/json',
    headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01' },
    muteHttpExceptions: true,
    payload: JSON.stringify({
      model: model,
      max_tokens: AGENT_CONFIG.MAX_TOKENS,
      output_config: { effort: 'low' },
      system: request.system + ' You must answer by calling the ' + request.toolName + ' tool.',
      messages: [{ role: 'user', content: request.user }],
      tools: [{ name: request.toolName, description: 'Submit your result.', strict: true, input_schema: request.schema }],
      tool_choice: { type: 'auto' } // forced tool use is rejected by some current models
    })
  });
  var status = res.getResponseCode();
  if (status !== 200) {
    var transient = status === 429 || status >= 500;
    var detail = '';
    try { detail = JSON.parse(res.getContentText()).error.message; } catch (e) {}
    throw appError_(transient ? 'LLM_TRANSIENT' : 'LLM_REJECTED', 'AI request failed (' + status + '). ' + detail);
  }
  var body = JSON.parse(res.getContentText());
  var call = (body.content || []).filter(function (b) { return b.type === 'tool_use' && b.name === request.toolName; })[0];
  return {
    input: body.stop_reason === 'max_tokens' ? null : call && call.input,
    stopReason: body.stop_reason,
    tokensIn: (body.usage && body.usage.input_tokens) || 0,
    tokensOut: (body.usage && body.usage.output_tokens) || 0
  };
}
