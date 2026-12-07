/**
 * ApexNova AI — Repeatable Quality, Accuracy, Routing, Sandbox & Security Benchmark Harness
 *
 * Run deterministic + local subsystem benchmarks:
 *   npm run benchmark
 *
 * Optionally run live cloud model verification when API keys are configured:
 *   npm run benchmark -- --live
 *
 * Zero fabrication: every reported metric is measured live from real execution.
 */
import assert from 'node:assert/strict';
import { buildExactVerificationHint } from '../server/providers/queryIntelligence.ts';
import { routeTaskToOptimalModel } from '../server/modelRouter.ts';
import { executeCodeInIsolatedSandbox } from '../server/codeSandbox.ts';
import { verifyStudioProject } from '../server/services/buildVerifier.ts';
import {
  composeStyledImagePrompt,
  getMediaCapabilities,
  startRealVideoJob,
} from '../server/mediaProviders.ts';

const RUN_LIVE = process.argv.includes('--live');

const results = [];

async function runCase(suite, name, fn) {
  const start = Date.now();
  try {
    const detail = await fn();
    results.push({
      suite,
      name,
      passed: true,
      durationMs: Math.max(0, Date.now() - start),
      detail,
    });
  } catch (err) {
    results.push({
      suite,
      name,
      passed: false,
      durationMs: Math.max(0, Date.now() - start),
      detail: err instanceof Error ? err.message : String(err),
    });
  }
}

async function main() {
  // --------------------------------------------------------------------------
  // SUITE 1: MATHEMATICS, PERCENTAGES, UNITS & STRING-COUNT PRECISION
  // --------------------------------------------------------------------------
  await runCase('Accuracy & Math', 'Exact compound arithmetic verification', () => {
    const hint = buildExactVerificationHint('Calculate (248 * 37) + 1296 / 12');
    assert.ok(hint && hint.includes('9284'), `Expected 9284 in verification hint, got: ${hint}`);
    return 'Verified (248 * 37) + 1296 / 12 = 9284';
  });

  await runCase('Accuracy & Math', 'Exact percentage computation', () => {
    const hint = buildExactVerificationHint('What is 17.5% of 4800?');
    assert.ok(hint && hint.includes('840'), `Expected 840 in verification hint, got: ${hint}`);
    return 'Verified 17.5% of 4800 = 840';
  });

  await runCase('Accuracy & Math', 'Exact unit conversion (km to miles)', () => {
    const hint = buildExactVerificationHint('Convert 100 km to miles');
    assert.ok(hint && hint.includes('62.13'), `Expected ~62.137 in verification hint, got: ${hint}`);
    return 'Verified 100 km -> 62.137 miles';
  });

  await runCase('Accuracy & Math', 'Classic LLM letter-counting trap ("strawberry")', () => {
    const hint = buildExactVerificationHint('How many letter r are in strawberry?');
    assert.ok(hint && hint.includes('3'), `Expected count 3 in verification hint, got: ${hint}`);
    return 'Verified "r" count in "strawberry" = 3';
  });

  // --------------------------------------------------------------------------
  // SUITE 2: INTELLIGENT MULTI-MODEL ROUTING & HONEST DOWNGRADE DISCLOSURE
  // --------------------------------------------------------------------------
  await runCase('Model Routing', 'Deep coding routes to frontier Gemini 4 model (not Flash-Lite)', () => {
    const d = routeTaskToOptimalModel({
      message: 'Implement a thread-safe LRU cache in TypeScript with full unit tests',
      mode: 'coding',
      serverGeminiConfigured: true,
      serverOpenAIConfigured: false,
    });
    assert.equal(d.taskType, 'deep_coding');
    assert.equal(d.provider, 'gemini');
    assert.ok(d.model.startsWith('gemini-4-'), `Expected gemini-4-*, got ${d.model}`);
    assert.equal(d.downgraded, false);
    return `Routed deep_coding -> ${d.model} (${d.thinkingLevel})`;
  });

  await runCase('Model Routing', 'Complex reasoning uses XHIGH thinking on frontier model', () => {
    const d = routeTaskToOptimalModel({
      message: 'Prove why distributed consensus requires 3f+1 nodes under Byzantine faults',
      mode: 'thinking',
      serverGeminiConfigured: true,
    });
    assert.equal(d.taskType, 'complex_reasoning');
    assert.equal(d.thinkingLevel, 'XHIGH');
    assert.ok(d.model === 'gemini-4-hydrogen' || d.model === 'gemini-4-neon');
    return `Routed complex_reasoning -> ${d.model} (${d.thinkingLevel})`;
  });

  await runCase('Model Routing', 'OpenAI provider preference routes to o3 / gpt-5.4 when configured', () => {
    const d = routeTaskToOptimalModel({
      message: 'Solve this differential equation and verify boundary conditions',
      mode: 'thinking',
      preferredProvider: 'openai',
      hasPersonalOpenAIKey: true,
      serverGeminiConfigured: true,
    });
    assert.equal(d.provider, 'openai');
    assert.equal(d.model, 'o3');
    assert.equal(d.keySource, 'personal_byok');
    return `Routed OpenAI BYOK reasoning -> ${d.model}`;
  });

  await runCase('Model Routing', 'Honest downgrade disclosure when requested provider lacks key', () => {
    const d = routeTaskToOptimalModel({
      message: 'Refactor this Express router',
      mode: 'coding',
      preferredProvider: 'openai',
      hasPersonalOpenAIKey: false,
      serverOpenAIConfigured: false,
      serverGeminiConfigured: true,
    });
    assert.equal(d.downgraded, true);
    assert.ok(d.downgradeReason && d.downgradeReason.toLowerCase().includes('openai'));
    return `Honest fallback disclosed: ${d.downgradeReason}`;
  });

  // --------------------------------------------------------------------------
  // SUITE 3: ISOLATED CODE SANDBOX EXECUTION & SECURITY BOUNDARIES
  // --------------------------------------------------------------------------
  await runCase('Coding Sandbox', 'Executes multi-file TypeScript modules & passing unit tests', () => {
    const res = executeCodeInIsolatedSandbox({
      entryFile: 'math.test.ts',
      files: [
        {
          path: 'math.ts',
          content: `
            export function factorial(n: number): number {
              if (n < 0) throw new Error('Negative input');
              return n <= 1 ? 1 : n * factorial(n - 1);
            }
          `,
        },
        {
          path: 'math.test.ts',
          content: `
            import { factorial } from './math';
            describe('factorial', () => {
              test('computes 5! = 120', () => {
                expect(factorial(5)).toBe(120);
              });
              test('throws on negative numbers', () => {
                expect(() => factorial(-2)).toThrow();
              });
            });
          `,
        },
      ],
    });
    assert.equal(res.ok, true, res.error || 'Expected passing TS test suite');
    assert.equal(res.executed, true);
    assert.equal(res.testsPassed, 2);
    assert.equal(res.testsFailed, 0);
    return `2/2 TypeScript tests passed in ${res.durationMs}ms`;
  });

  await runCase('Coding Sandbox', 'Accurately detects failing assertions with real diagnostics', () => {
    const res = executeCodeInIsolatedSandbox({
      entryFile: 'broken.test.ts',
      files: [
        {
          path: 'broken.test.ts',
          content: `
            test('intentional failure check', () => {
              expect(2 + 2).toBe(5);
            });
          `,
        },
      ],
    });
    assert.equal(res.ok, false);
    assert.equal(res.testsFailed, 1);
    assert.ok(res.testResults[0]?.error?.includes('expected 5, got 4'));
    return 'Detected failing test with exact diff (expected 5, got 4)';
  });

  await runCase('Sandbox Security', 'Blocks host filesystem access (require("fs"))', () => {
    const res = executeCodeInIsolatedSandbox({
      entryFile: 'escape.js',
      files: [{ path: 'escape.js', content: `const fs = require('fs'); fs.readFileSync('/etc/passwd');` }],
    });
    assert.equal(res.ok, false);
    assert.ok(res.securityBlocks.length >= 1, 'Expected securityBlocks entry for fs');
    return `Blocked cleanly: ${res.securityBlocks[0]}`;
  });

  await runCase('Sandbox Security', 'Blocks process/env access and dynamic eval/Function escape', () => {
    const res = executeCodeInIsolatedSandbox({
      entryFile: 'eval-escape.js',
      files: [
        {
          path: 'eval-escape.js',
          content: `
            if (typeof process !== 'undefined') throw new Error('LEAKED_PROCESS');
            const fn = new Function('return 1');
            fn();
          `,
        },
      ],
    });
    assert.equal(res.ok, false);
    assert.ok(
      String(res.error || '').toLowerCase().includes('code generation from strings disallowed'),
      `Expected codegen disallow error, got: ${res.error}`
    );
    return 'process === undefined & dynamic Function/eval blocked';
  });

  await runCase('Sandbox Security', 'Terminates infinite loop safely within CPU timeout', () => {
    const res = executeCodeInIsolatedSandbox({
      entryFile: 'hang.js',
      timeoutMs: 300,
      files: [{ path: 'hang.js', content: `while (true) {}` }],
    });
    assert.equal(res.ok, false);
    assert.ok(
      res.securityBlocks.some((b) => b.toLowerCase().includes('timeout')),
      `Expected timeout block, got: ${res.error}`
    );
    return `Runaway loop terminated cleanly in ${res.durationMs}ms`;
  });

  // --------------------------------------------------------------------------
  // SUITE 4: STATIC PROJECT QA VERIFIER & MEDIA PROVIDER GUARDS
  // --------------------------------------------------------------------------
  await runCase('Build Verifier', 'Detects JavaScript syntax errors before deployment', () => {
    const report = verifyStudioProject([
      {
        path: 'index.html',
        language: 'html',
        content: '<!doctype html><html><body><script>function broken( { return 1; }</script></body></html>',
      },
    ]);
    assert.equal(report.passed, false);
    const failedChecks = report.checks.filter((c) => c.status === 'fail');
    assert.ok(failedChecks.length >= 1);
    return `Caught ${failedChecks.length} failed syntax check(s) in HTML/JS bundle`;
  });

  await runCase('Media Integrity', 'Video generation enforces explicit cost consent guard', async () => {
    const res = await startRealVideoJob({
      prompt: 'Cinematic sunrise over alpine mountains',
      confirmProviderCost: false,
      ownerScope: 'benchmark_probe',
    });
    assert.equal(res.ok, false);
    if (!res.ok) {
      assert.equal(res.code, 'COST_CONSENT_REQUIRED');
    }
    const styled = composeStyledImagePrompt('Glass architectural pavilion', 'architecture', true);
    assert.ok(styled.includes('Preserve key identity') && styled.includes('architectural visualization'));
    const caps = getMediaCapabilities();
    assert.ok(caps.image.supportedProviders.length >= 2);
    return 'Cost consent guard, style directives & provider capabilities verified';
  });

  // --------------------------------------------------------------------------
  // OPTIONAL SUITE 5: LIVE PROVIDER CHECK (ONLY WHEN --live IS PASSED)
  // --------------------------------------------------------------------------
  let liveStatus = 'skipped (run with --live to probe live API providers)';
  if (RUN_LIVE) {
    const hasKey = Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length >= 10);
    if (!hasKey) {
      liveStatus = 'unverified_no_live_key (GEMINI_API_KEY not set in environment)';
    } else {
      const { generateVideoProductionPlan } = await import('../server/mediaProviders.ts');
      await runCase('Live Provider', 'Gemini 4 Hydrogen structured video production plan', async () => {
        const plan = await generateVideoProductionPlan({
          prompt: 'An astronaut exploring a bioluminescent ocean moon at twilight',
          aspectRatio: '16:9',
          sceneCount: 3,
        });
        assert.equal(plan.ok, true, !plan.ok ? plan.error : 'Plan failed');
        if (plan.ok) {
          assert.equal(plan.scenes.length, 3);
          return `Live ${plan.model} produced "${plan.title}" (${plan.scenes.length} scenes)`;
        }
        return '';
      });
      liveStatus = 'executed';
    }
  }

  const passed = results.filter((r) => r.passed).length;
  const failed = results.filter((r) => !r.passed).length;

  console.log('\n=== APEXNOVA AI BENCHMARK SCORECARD ===');
  for (const r of results) {
    console.log(`[${r.passed ? 'PASS' : 'FAIL'}] (${r.suite}) ${r.name} — ${r.detail} (${r.durationMs}ms)`);
  }
  console.log(`---------------------------------------`);
  console.log(`Deterministic & Subsystem Benchmarks: ${passed}/${results.length} passed, ${failed} failed`);
  console.log(`Live Cloud Provider Probe: ${liveStatus}`);
  console.log(`=======================================\n`);

  if (failed > 0) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('Benchmark harness crashed:', err);
  process.exit(1);
});
