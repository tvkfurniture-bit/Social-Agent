/** AgentConfig.gs - models, prices and limits. Edit here, not in agent code. */
var AGENT_CONFIG = {
  MODELS: { writer: 'claude-haiku-5-5', reviewer: 'claude-sonnet-5-6' },
  // USD per million tokens. Confirm on the official pricing page before relying on cost figures.
  PRICES: { 'claude-haiku-5-5': { input: 0.10, output: 0.50 }, 'claude-sonnet-5-6': { input: 2, output: 10 } },
  MAX_TOKENS: 6000,
  DEFAULT_MONTHLY_CAP_USD: 5,
  PASS_SCORE: 90,
  MAX_VERSIONS: 3,
  MAX_ATTEMPTS: 4,
  BACKOFF_MINUTES: [5, 20, 60],
  LEASE_MINUTES: 8,
  RUN_BUDGET_MS: 240000,
  MAX_TASKS_PER_RUN: 10,
  // System caps. Check each platform's current limits before publishing is built.
  PLATFORMS: {
    FB: { maxChars: 5000, maxTags: 5, style: 'conversational, one clear call to action' },
    IG: { maxChars: 2200, maxTags: 8, style: 'strong first line, short paragraphs', needsAsset: true },
    LI: { maxChars: 3000, maxTags: 4, style: 'professional insight, no hype' },
    X: { maxChars: 280, maxTags: 2, style: 'one sharp idea' },
    YT: { maxChars: 4000, maxTags: 5, style: 'short vertical video script with scene lines', needsAsset: true },
    PIN: { maxChars: 500, maxTags: 5, style: 'searchable description', needsAsset: true }
  }
};
