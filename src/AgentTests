/** AgentTests.gs - sandbox tests with a scripted stand-in for the model. No API calls, no cost. */
function testKit_() {
  var kit = { results: [] };
  kit.check = function (name, fn) {
    try { fn(); kit.results.push({ name: name, pass: true }); }
    catch (e) { kit.results.push({ name: name, pass: false, error: redact_(e.message) }); }
  };
  kit.assert = function (c, m) { if (!c) throw new Error(m || 'assertion failed'); };
  kit.throwsCode = function (code, fn) {
    try { fn(); } catch (e) { kit.assert(e.appCode === code, 'expected ' + code + ', got ' + (e.appCode || e.message)); return; }
    throw new Error('expected ' + code);
  };
  kit.finish = function () {
    var failed = kit.results.filter(function (r) { return !r.pass; }).length;
    kit.results.forEach(function (r) { console.log((r.pass ? 'PASS ' : 'FAIL ') + r.name + (r.pass ? '' : ' -> ' + r.error)); });
    console.log((kit.results.length - failed) + '/' + kit.results.length + ' passed');
    return { passed: kit.results.length - failed, failed: failed, results: kit.results };
  };
  return kit;
}

function sampleBrand_(name, voice, audience, product, price) {
  var b = dbInsert('Brands', { name: name, status: 'ACTIVE', timezone: 'Asia/Kolkata', auto_publish: false });
  b = provisionBrandStore_(b.brand_id);
  var o = { brandId: b.brand_id };
  dbInsert('Brand_Identity', { positioning: name + ' positioning', voice: voice, languages: 'en', version: 1 }, o);
  dbInsert('Target_Audiences', { name: audience, pain_points: audience + ' needs' }, o);
  var p = dbInsert('Products_Services', { name: product, description: product + ' description', price_text: price, status: 'ACTIVE' }, o);
  dbInsert('Brand_Guidelines', { rule_type: 'BANNED_CLAIM', value: 'guaranteed results', severity: 'BLOCK' }, o);
  return { id: b.brand_id, product: p.product_id };
}

function sampleItem_(brand, platforms) {
  return dbInsert('Content_Calendar', { product_id: brand.product, planned_at: '2030-01-01T18:00:00+05:30',
    platforms: platforms, status: 'PLANNED' }, { brandId: brand.id }).item_id;
}

/** Scripted model. opts.scores = list of review totals used in order; opts.body = fixed text. */
function scriptedModel_(opts, seen) {
  var n = 0;
  return function (request) {
    seen.push(request.user);
    var data = JSON.parse(request.user);
    var usage = { tokensIn: 1000, tokensOut: 500 };
    if (opts.fail) throw appError_(opts.fail, 'scripted failure');
    if (request.toolName === 'submit_drafts') {
      usage.input = { drafts: data.PLATFORMS.map(function (p) {
        n++;
        return { platform: p.platform, body: opts.body || ('Post ' + n + ' for ' + data.BRAND.brand + ' on ' + p.platform), hashtags: '#sample' };
      }) };
    } else {
      var total = opts.scores && opts.scores.length ? opts.scores.shift() : 95;
      var left = total, input = { issues: [], fix_instructions: 'Improve it' };
      Object.keys(REVIEW_WEIGHTS).forEach(function (k) { input[k] = Math.min(left, REVIEW_WEIGHTS[k]); left -= input[k]; });
      usage.input = input;
    }
    return usage;
  };
}

function withSandbox_(body) {
  ENV_PREFIX = 'TEST_';
  var kit = testKit_();
  try {
    cleanupTest_();
    initialiseDatabase_();
    setGlobalPause_(false);
    body(kit);
  } catch (e) {
    kit.results.push({ name: 'sandbox', pass: false, error: redact_(e.message) });
  } finally {
    LLM_MOCK_ = null;
    cleanupTest_();
    ENV_PREFIX = '';
  }
  return kit.finish();
}

function drafts_(brand, state) {
  return allRows_('Content_Drafts', brand.id).filter(function (d) { return !state || d.state === state; });
}

/** Part A: two brands, isolation, handoffs, approval, queue, cost. */
function runAgentTestsA() {
  return withSandbox_(function (kit) {
    var seen = [], a, b;
    LLM_MOCK_ = scriptedModel_({}, seen);
    a = sampleBrand_('Alpha Crafts', 'warm', 'Gift buyers', 'Nameplate', 'Rs 500');
    b = sampleBrand_('Beta Tutors', 'calm', 'Parents', 'Maths tuition', 'Ask us');

    kit.check('A1 writer hands over to reviewer for two brands', function () {
      startContentProduction_(a.id, sampleItem_(a, 'IG,FB'));
      startContentProduction_(b.id, sampleItem_(b, 'LI'));
      runQueue_(20);
      kit.assert(drafts_(a, 'PENDING').length === 2 && drafts_(b, 'PENDING').length === 1, 'drafts not pending');
    });
    kit.check('A2 no brand knowledge crosses over', function () {
      kit.assert(seen.length === 5, 'calls ' + seen.length);
      seen.forEach(function (s) {
        var alpha = s.indexOf('Alpha Crafts') >= 0 || s.indexOf('Nameplate') >= 0;
        var beta = s.indexOf('Beta Tutors') >= 0 || s.indexOf('Maths tuition') >= 0;
        kit.assert(alpha !== beta, 'mixed or empty prompt');
      });
    });
    kit.check('A3 duplicate start creates one task', function () {
      var item = drafts_(b)[0].item_id;
      var first = startContentProduction_(b.id, item), second = startContentProduction_(b.id, item);
      kit.assert(first.task_id === second.task_id);
    });
    kit.check('A4 nothing is queued without approval', function () {
      var acc = dbInsert('Social_Accounts', { brand_id: a.id, platform: 'FB', external_id: '1', display_name: 'a', mode: 'API', health: 'OK' });
      var fb = drafts_(a).filter(function (d) { return d.platform === 'FB'; })[0];
      kit.throwsCode('FORBIDDEN', function () { queueApproved_(a.id, fb.draft_id, acc.account_id, '2030-01-01T18:00:00+05:30'); });
      decideDraft_(a.id, fb.draft_id, 'APPROVE', '');
      var job = queueApproved_(a.id, fb.draft_id, acc.account_id, '2030-01-01T18:00:00+05:30');
      kit.assert(job.state === 'SCHEDULED');
      kit.throwsCode('DUPLICATE', function () { queueApproved_(a.id, fb.draft_id, acc.account_id, '2030-01-02T18:00:00+05:30'); });
    });
    kit.check('A5 editing approved text voids the approval', function () {
      var ig = drafts_(a).filter(function (d) { return d.platform === 'IG'; })[0];
      var acc = dbInsert('Social_Accounts', { brand_id: a.id, platform: 'IG', external_id: '2', display_name: 'a', mode: 'MANUAL', health: 'OK' });
      decideDraft_(a.id, ig.draft_id, 'APPROVE', '');
      dbUpdate('Content_Drafts', ig.draft_id, { body: 'Changed after approval' }, { brandId: a.id });
      kit.throwsCode('FORBIDDEN', function () { queueApproved_(a.id, ig.draft_id, acc.account_id, '2030-01-01T18:00:00+05:30'); });
    });
    kit.check('A6 tokens and cost are recorded', function () {
      var d = agentDashboard_();
      var runs = d.byAgent.CONTENT_GENERATION.runs + d.byAgent.CONTENT_REVIEW.runs;
      kit.assert(runs === 5, 'runs ' + runs);
      var expected = 2 * costUsd_('claude-haiku-5-5', 1000, 500) + 3 * costUsd_('claude-sonnet-5-6', 1000, 500);
      kit.assert(Math.abs(d.monthSpendUsd - expected) < 0.00001, 'cost ' + d.monthSpendUsd);
    });
  });
}

/** Part B: revision, rules, failures, recovery, budget, pause. */
function runAgentTestsB() {
  return withSandbox_(function (kit) {
    var seen = [];
    var a = sampleBrand_('Alpha Crafts', 'warm', 'Gift buyers', 'Nameplate', 'Rs 500');
    var run = function (opts) {
      LLM_MOCK_ = scriptedModel_(opts, seen);
      var task = startContentProduction_(a.id, sampleItem_(a, 'FB'));
      runQueue_(20);
      return task;
    };
    var itemDrafts = function (task) {
      return drafts_(a).filter(function (d) { return d.item_id === task.payload_json.item_id; });
    };
    var reload = function (task) { return dbGet('Agent_Tasks', task.task_id); };

    kit.check('B1 a low score causes a revision that then passes', function () {
      var t = run({ scores: [70, 93] }), d = itemDrafts(t);
      kit.assert(d.length === 2 && d[0].state === 'SUPERSEDED' && d[1].version === 2 && d[1].qc_result === 'PASS');
    });
    kit.check('B2 revision limit sends the draft to a person', function () {
      var d = itemDrafts(run({ scores: [50, 50, 50] }));
      kit.assert(d.length === 3 && d[2].qc_result === 'HUMAN' && d[2].state === 'PENDING');
    });
    kit.check('B3 a banned claim fails even with a top score and cannot be approved', function () {
      var d = itemDrafts(run({ body: 'Guaranteed results for all', scores: [100, 100, 100] }));
      var last = d[d.length - 1];
      kit.assert(last.qc_result === 'HUMAN');
      kit.throwsCode('FORBIDDEN', function () { decideDraft_(a.id, last.draft_id, 'APPROVE', ''); });
    });
    kit.check('B4 an invented price is blocked', function () {
      var d = itemDrafts(run({ body: 'Now only Rs 199', scores: [100, 100, 100] }));
      kit.assert(d[d.length - 1].qc_notes.indexOf('Price not in product records') >= 0);
    });
    kit.check('B5 temporary failures retry, then stop', function () {
      var t = run({ fail: 'LLM_TRANSIENT' });
      for (var i = 0; i < AGENT_CONFIG.MAX_ATTEMPTS; i++) {
        if (reload(t).state !== 'QUEUED') break;
        kit.assert(Date.parse(reload(t).not_before) > Date.now(), 'no backoff');
        dbUpdate('Agent_Tasks', t.task_id, { not_before: new Date(Date.now() - 1000).toISOString() });
        runQueue_(1);
      }
      kit.assert(reload(t).state === 'DEAD' && reload(t).attempts === AGENT_CONFIG.MAX_ATTEMPTS, reload(t).state);
    });
    kit.check('B6 a rejected request is not retried', function () {
      var t = run({ fail: 'LLM_REJECTED' });
      kit.assert(reload(t).state === 'FAILED' && reload(t).attempts === 1);
    });
    kit.check('B7 a task abandoned by a dead run is recovered', function () {
      LLM_MOCK_ = scriptedModel_({}, seen);
      var t = startContentProduction_(a.id, sampleItem_(a, 'FB'));
      claimNextTask_();
      dbUpdate('Agent_Tasks', t.task_id, { lease_until: new Date(Date.now() - 1000).toISOString() });
      runQueue_(20);
      kit.assert(reload(t).state === 'DONE' && itemDrafts(t).length === 1, reload(t).state);
    });
    kit.check('B8 pause stops all work', function () {
      setGlobalPause_(true);
      var before = seen.length, t = run({});
      kit.assert(reload(t).state === 'QUEUED' && seen.length === before);
      setGlobalPause_(false);
      runQueue_(20);
    });
    kit.check('B9 budget cap holds tasks without calling the model', function () {
      dbInsert('System_Configuration', { key: 'AI_MONTHLY_CAP_USD', value: '0' });
      var before = seen.length, t = run({});
      kit.assert(reload(t).state === 'QUEUED' && reload(t).attempts === 0 && seen.length === before);
    });
  });
}

/** Calls the REAL models once, in the sandbox. Costs a few US cents. Needs ANTHROPIC_API_KEY. */
function liveAiSmokeTest() {
  return withSandbox_(function (kit) {
    var brand = sampleBrand_('Sample Gift Studio', 'warm and plain', 'Gift buyers', 'Engraved wooden nameplate', 'Ask for a quote');
    var task = startContentProduction_(brand.id, sampleItem_(brand, 'IG,FB'));
    runQueue_(8);
    kit.check('LIVE drafts were written and reviewed', function () {
      drafts_(brand).forEach(function (d) {
        console.log(d.platform + ' v' + d.version + ' ' + d.state + ' score=' + d.qc_score + '\n' + d.body + '\n' + d.hashtags + '\n' + d.qc_notes);
      });
      var d = agentDashboard_();
      console.log('Task states: ' + JSON.stringify(d.tasksByState) + ' | spend USD ' + d.monthSpendUsd.toFixed(4));
      var errors = allRows_('Agent_Tasks').map(function (t) { return t.error_details; }).filter(String);
      if (errors.length) console.log('Errors: ' + errors.join(' | '));
      kit.assert(dbGet('Agent_Tasks', task.task_id).state === 'DONE', 'writer task not done');
      kit.assert(drafts_(brand, 'PENDING').length > 0, 'nothing reached approval; send me this log');
    });
  });
}
