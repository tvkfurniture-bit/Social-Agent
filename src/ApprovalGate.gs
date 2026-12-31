/** ApprovalGate.gs - human decisions and publishing preparation. No model is used here. */
function requireApprover_() {
  var user = dbGet('Users', currentUserId_());
  if (user.role !== 'OWNER' && user.role !== 'APPROVER') throw appError_('FORBIDDEN', 'Approver role required.');
  return user;
}

/** decision: APPROVE, REJECT or CHANGES */
function decideDraft_(brandId, draftId, decision, comment) {
  return withLock_(function () {
    var o = { brandId: brandId };
    var user = requireApprover_();
    if (user.brand_scope !== '*' && user.brand_scope.split(',').indexOf(brandId) < 0) {
      throw appError_('FORBIDDEN', 'You cannot approve for this brand.');
    }
    var draft = dbGet('Content_Drafts', draftId, o);
    if (draft.state !== 'PENDING') throw appError_('CONFLICT', 'This draft is not waiting for approval.');
    if (['APPROVE', 'REJECT', 'CHANGES'].indexOf(decision) < 0) throw appError_('VALIDATION', 'Unknown decision.');
    if (decision === 'CHANGES' && !comment) throw appError_('VALIDATION', 'Say what to change.');
    if (decision === 'APPROVE') {
      var rules = ruleProblems_(brandId, draft, buildBrandContext_(brandId));
      if (rules.block.length) throw appError_('FORBIDDEN', 'Blocked: ' + rules.block.join('; '));
    }
    var approval = dbInsert('Content_Approvals', {
      draft_id: draftId, user_id: user.user_id, decision: decision,
      approved_hash: draftHash_(draft.body, draft.hashtags), comment: comment || '', decided_at: new Date().toISOString()
    }, o);
    dbUpdate('Content_Drafts', draftId, { state: decision === 'APPROVE' ? 'APPROVED' : 'REJECTED' }, o);
    allRows_('Agent_Tasks').filter(function (t) {
      return t.brand_id === brandId && t.state === 'WAITING_HUMAN' && t.result_ref === draftId;
    }).forEach(function (t) {
      dbUpdate('Agent_Tasks', t.task_id, { state: 'DONE', completed_at: new Date().toISOString() });
    });
    if (decision === 'CHANGES') {
      enqueueTask_({
        brandId: brandId, type: 'CONTENT_GENERATION',
        payload: { item_id: draft.item_id, platform: draft.platform, version: draft.version + 1, feedback: comment },
        dedupeKey: [brandId, 'WRITE', draft.item_id, draft.platform, 'v' + (draft.version + 1)].join(':')
      });
    }
    return approval;
  });
}

/** Puts an approved draft in the queue. It does not publish: that code does not exist yet. */
function queueApproved_(brandId, draftId, accountId, runAt) {
  return withLock_(function () {
    var o = { brandId: brandId };
    var draft = dbGet('Content_Drafts', draftId, o);
    var account = dbGet('Social_Accounts', accountId);
    if (account.brand_id !== brandId) throw appError_('FORBIDDEN', 'Account belongs to another brand.');
    if (account.platform !== draft.platform) throw appError_('VALIDATION', 'Account platform does not match.');
    if (account.mode === 'OFF' || account.health === 'BROKEN') throw appError_('VALIDATION', 'Account is off or broken.');
    var hash = draftHash_(draft.body, draft.hashtags);
    var approval = allRows_('Content_Approvals', brandId).filter(function (a) { return a.draft_id === draftId; }).pop();
    if (draft.state !== 'APPROVED' || !approval || approval.decision !== 'APPROVE' || approval.approved_hash !== hash) {
      throw appError_('FORBIDDEN', 'No valid approval for the current text.');
    }
    if (AGENT_CONFIG.PLATFORMS[draft.platform].needsAsset &&
        !allRows_('Creative_Assets', brandId).some(function (a) { return a.draft_id === draftId; })) {
      throw appError_('VALIDATION', draft.platform + ' needs an image or video.');
    }
    var when = Date.parse(runAt);
    if (!isFinite(when) || when <= Date.now()) throw appError_('VALIDATION', 'Publishing time must be in the future.');
    var live = allRows_('Publishing_Queue', brandId).some(function (j) {
      return j.draft_id === draftId && j.account_id === accountId && j.state !== 'CANCELLED';
    });
    if (live) throw appError_('DUPLICATE', 'This draft is already queued for this account.');
    return dbInsert('Publishing_Queue', {
      job_key: [brandId, accountId, draftId, new Date(when).toISOString()].join('|'),
      draft_id: draftId, account_id: accountId, approval_id: approval.approval_id, run_at: runAt,
      state: account.mode === 'API' ? 'SCHEDULED' : 'MANUAL', attempts: 0
    }, o);
  });
}
