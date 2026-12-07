import assert from "node:assert/strict";
import test from "node:test";
import {
  assignRoles,
  calculateMatchingScore,
  calculateRankCompatibility,
  calculateSkillScore,
  calculateSkillSimilarity,
  evaluateCompetitiveCompatibility,
  getRankTierIndex,
  getRoleRelaxationStage,
  type SkillSample,
} from "./engine.ts";

const now = Date.parse("2026-12-06T00:00:00Z");
const freshRank = (tier: string, rr: number | null = 50) => ({
  tier, rr, recordedAt: "2026-12-01T00:00:00Z", source: "SELF_REPORTED" as const,
});
const fivePlayers = (preferences: Array<string[]>) => preferences.map((roles, index) => ({
  userId: `user-${index}`,
  preferences: roles.map((role, roleIndex) => ({ role, priority: roleIndex + 1 })),
}));

test("rank mapping uses an explicit tier order and rejects unknown labels", () => {
  assert.ok(getRankTierIndex("Iron 1")! < getRankTierIndex("Ascendant 1")!);
  assert.equal(getRankTierIndex("Unrated"), null);
});

test("rank score uses tier distance, RR only within the same tier, and freshness", () => {
  const sameTier = calculateRankCompatibility([freshRank("Gold 1", 5), freshRank("Gold 1", 95)], now, 30);
  const adjacentTier = calculateRankCompatibility([freshRank("Gold 1", 5), freshRank("Gold 2", 5)], now, 30);
  const stale = calculateRankCompatibility([
    { ...freshRank("Gold 1"), recordedAt: "2026-01-01T00:00:00Z" },
    freshRank("Gold 2"),
  ], now, 30);
  const future = calculateRankCompatibility([
    { ...freshRank("Gold 1"), recordedAt: "2026-12-07T00:00:00Z" },
    freshRank("Gold 2"),
  ], now, 30);
  assert.ok(sameTier.score! > adjacentTier.score!);
  assert.equal(stale.missingPlayers, 1);
  assert.equal(future.missingPlayers, 1);
});

test("skill score needs a sufficiently large live cohort and keeps confidence separate", () => {
  const cohort: SkillSample[] = Array.from({ length: 20 }, (_, index) => ({
    acs: 100 + index * 10,
    kad: 0.8 + index * 0.1,
    winRate: 0.4 + index * 0.01,
    headshotRate: 0.1 + index * 0.01,
    kd: 0.5 + index * 0.1,
    matchCount: 20,
    periodEnd: "2026-12-01T00:00:00Z",
  }));
  const score = calculateSkillScore(cohort[19]!, cohort, {
    now, freshnessDays: 90, minimumMatches: 10, minimumCohort: 20,
  });
  assert.ok(score.score! > 90);
  assert.ok(score.confidence > 0 && score.confidence < 1);
  assert.equal(calculateSkillScore(cohort[0]!, cohort.slice(0, 5), {
    now, freshnessDays: 90, minimumMatches: 10, minimumCohort: 20,
  }).score, null);
  assert.equal(calculateSkillScore({
    ...cohort[0]!, periodEnd: "2026-12-07T00:00:00Z",
  }, cohort, {
    now, freshnessDays: 90, minimumMatches: 10, minimumCohort: 20,
  }).score, null);
});

test("skill similarity penalizes outliers rather than comparing only team means", () => {
  const balanced = calculateSkillSimilarity([50, 52, 48, 51, 49]);
  const skewed = calculateSkillSimilarity([100, 25, 25, 25, 25]);
  assert.ok(balanced.score! > skewed.score!);
});

test("role assignment maximizes priority and tightens requirements by stage", () => {
  const team = fivePlayers([
    ["duelist", "initiator"], ["duelist"], ["controller"],
    ["controller", "initiator"], ["sentinel", "controller"],
  ]);
  const strict = assignRoles(team, { duelist: 2, controller: 1, initiator: 1, sentinel: 1 }, "STRICT");
  const flexible = assignRoles(team, { duelist: 2, controller: 1, initiator: 1, sentinel: 1 }, "FLEXIBLE");
  assert.equal(strict.score, null);
  assert.ok(flexible.score! > 0.9);
  assert.equal(new Set(flexible.assignments.map((entry) => entry.userId)).size, 5);
  assert.equal(new Set(flexible.assignments.map((entry) => entry.role)).size, 4);
});

test("role relaxation stages follow queue wait and OPEN is still scored", () => {
  const stages = [
    { afterSeconds: 0, stage: "STRICT" as const },
    { afterSeconds: 30, stage: "FLEXIBLE" as const },
    { afterSeconds: 60, stage: "EXPANDED" as const },
    { afterSeconds: 90, stage: "ROLE_RELAXED" as const },
    { afterSeconds: 120, stage: "OPEN" as const },
  ];
  assert.equal(getRoleRelaxationStage(89, stages), "EXPANDED");
  assert.equal(getRoleRelaxationStage(120, stages), "OPEN");
  const withoutPreferences = fivePlayers([[], [], [], [], []]);
  assert.equal(assignRoles(withoutPreferences, { duelist: 2, controller: 1, initiator: 1, sentinel: 1 }, "OPEN").score, 0);
});

test("matching score renormalizes missing components and records them", () => {
  const result = calculateMatchingScore(
    { rank: { score: 80, confidence: 0.5 }, skill: { score: null, confidence: 0 }, role: { score: 100, confidence: 1 } },
    { rank: 0.4, skill: 0.35, role: 0.25 },
  );
  assert.equal(result.score, 57 / 0.65);
  assert.equal(result.confidence, 0.45 / 0.65);
  assert.deepEqual(result.missingComponents, ["skill"]);
});

test("competitive compatibility never infers COMPATIBLE without an implemented verified rule evaluator", () => {
  const result = evaluateCompetitiveCompatibility({ members: [freshRank("Gold 1")], now, activeRuleSet: null });
  assert.equal(result.status, "UNKNOWN");
  assert.deepEqual(result.missingData, ["verified_competitive_rule_set"]);
});
