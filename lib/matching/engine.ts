export const rankTiers = [
  "iron 1", "iron 2", "iron 3",
  "bronze 1", "bronze 2", "bronze 3",
  "silver 1", "silver 2", "silver 3",
  "gold 1", "gold 2", "gold 3",
  "platinum 1", "platinum 2", "platinum 3",
  "diamond 1", "diamond 2", "diamond 3",
  "ascendant 1", "ascendant 2", "ascendant 3",
  "immortal 1", "immortal 2", "immortal 3", "radiant",
] as const;

export type RankData = {
  tier: string;
  rr: number | null;
  recordedAt: string;
  source: "SELF_REPORTED" | "RIOT_VERIFIED";
};

export type RankCompatibility = {
  score: number | null;
  confidence: number;
  averageDistance: number | null;
  maximumDistance: number | null;
  missingPlayers: number;
};

export type SkillMetric = "acs" | "kad" | "winRate" | "headshotRate" | "kd";
export type SkillMetrics = Partial<Record<SkillMetric, number | null>>;
export type SkillSample = SkillMetrics & { matchCount: number; periodEnd: string };
export type SkillScore = { score: number | null; confidence: number; sampleMatches: number; dataSource: string };

export type RolePreference = { role: string; priority: number };
export type RelaxationStage = {
  afterSeconds: number;
  stage: "STRICT" | "FLEXIBLE" | "EXPANDED" | "ROLE_RELAXED" | "OPEN";
};
export type RoleAssignmentResult = {
  score: number | null;
  stage: RelaxationStage["stage"];
  assignments: Array<{ userId: string; role: string; preferencePriority: number | null }>;
};

export type WeightedComponent = { score: number | null; confidence: number };
export type MatchingScore = {
  score: number | null;
  confidence: number;
  missingComponents: string[];
};

export type CompetitiveResult = {
  status: "COMPATIBLE" | "INCOMPATIBLE" | "UNKNOWN" | "NEEDS_REVIEW";
  ruleVersion: string | null;
  reasons: string[];
  missingData: string[];
};

const skillMetricWeights: Record<SkillMetric, number> = {
  acs: 0.3,
  kad: 0.2,
  winRate: 0.2,
  headshotRate: 0.1,
  kd: 0.1,
};

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

export function getRankTierIndex(tier: string) {
  const normalized = tier.trim().toLowerCase().replace(/\s+/g, " ");
  const index = rankTiers.indexOf(normalized as (typeof rankTiers)[number]);
  return index < 0 ? null : index;
}

export function calculateRankCompatibility(
  players: Array<RankData | null>,
  now: number,
  freshnessDays: number,
) : RankCompatibility {
  const valid = players.map((rank) => {
    if (!rank || !Number.isFinite(Date.parse(rank.recordedAt))) return null;
    const tier = getRankTierIndex(rank.tier);
    const ageDays = (now - Date.parse(rank.recordedAt)) / 86_400_000;
    if (tier === null || ageDays < 0 || ageDays > freshnessDays) return null;
    return { tier, rr: rank.rr, source: rank.source, freshness: 1 - ageDays / Math.max(freshnessDays, 1) };
  }).filter((rank) => rank !== null);
  const distances: number[] = [];
  for (let left = 0; left < valid.length; left += 1) {
    for (let right = left + 1; right < valid.length; right += 1) {
      const a = valid[left]!;
      const b = valid[right]!;
      const tierDistance = Math.abs(a.tier - b.tier);
      distances.push(tierDistance + (tierDistance === 0 && a.rr !== null && b.rr !== null
        ? Math.abs(a.rr - b.rr) / 100
        : 0));
    }
  }
  if (distances.length === 0) {
    return {
      score: null,
      confidence: 0,
      averageDistance: null,
      maximumDistance: null,
      missingPlayers: players.length - valid.length,
    };
  }
  const averageDistance = distances.reduce((sum, distance) => sum + distance, 0) / distances.length;
  const maximumDistance = Math.max(...distances);
  const sourceConfidence = valid.reduce((sum, rank) => sum + (rank.source === "RIOT_VERIFIED" ? 1 : 0.6), 0) / players.length;
  const freshnessConfidence = valid.reduce((sum, rank) => sum + rank.freshness, 0) / players.length;
  return {
    score: clamp(100 * (1 - averageDistance / (rankTiers.length - 1)), 0, 100),
    confidence: clamp(sourceConfidence * freshnessConfidence, 0, 1),
    averageDistance,
    maximumDistance,
    missingPlayers: players.length - valid.length,
  };
}

export function calculateSkillScore(
  player: SkillSample,
  cohort: SkillSample[],
  options: { now: number; freshnessDays: number; minimumMatches: number; minimumCohort: number },
): SkillScore {
  const fresh = (sample: SkillSample) =>
    Number.isFinite(Date.parse(sample.periodEnd)) &&
    (options.now - Date.parse(sample.periodEnd)) / 86_400_000 >= 0 &&
    (options.now - Date.parse(sample.periodEnd)) / 86_400_000 <= options.freshnessDays;
  const comparable = cohort.filter((sample) =>
    sample.matchCount >= options.minimumMatches && fresh(sample),
  );
  const scoreParts: Array<{ score: number; weight: number }> = [];
  for (const [metric, weight] of Object.entries(skillMetricWeights) as Array<[SkillMetric, number]>) {
    const value = player[metric];
    if (typeof value !== "number" || !Number.isFinite(value)) continue;
    const values = comparable
      .map((sample) => sample[metric])
      .filter((sampleValue): sampleValue is number => typeof sampleValue === "number" && Number.isFinite(sampleValue));
    if (values.length < options.minimumCohort) continue;
    const below = values.filter((sampleValue) => sampleValue < value).length;
    const equal = values.filter((sampleValue) => sampleValue === value).length;
    scoreParts.push({ score: 100 * (below + equal / 2) / values.length, weight });
  }
  const totalWeight = scoreParts.reduce((sum, part) => sum + part.weight, 0);
  if (totalWeight === 0 || !fresh(player) || player.matchCount < options.minimumMatches) {
    return { score: null, confidence: 0, sampleMatches: player.matchCount, dataSource: "USER_PROVIDED" };
  }
  const score = scoreParts.reduce((sum, part) => sum + part.score * part.weight, 0) / totalWeight;
  const completeness = scoreParts.length / Object.keys(skillMetricWeights).length;
  const sampleConfidence = clamp(player.matchCount / (options.minimumMatches * 4), 0, 1);
  const freshnessConfidence = clamp(1 - (options.now - Date.parse(player.periodEnd)) / (options.freshnessDays * 86_400_000), 0, 1);
  return {
    score,
    confidence: clamp(completeness * sampleConfidence * freshnessConfidence * 0.6, 0, 1),
    sampleMatches: player.matchCount,
    dataSource: "USER_PROVIDED",
  };
}

export function calculateSkillSimilarity(scores: Array<number | null>): WeightedComponent {
  const values = scores.filter((score): score is number => typeof score === "number" && Number.isFinite(score));
  if (values.length < 2) return { score: null, confidence: 0 };
  const pairDistances: number[] = [];
  for (let left = 0; left < values.length; left += 1) {
    for (let right = left + 1; right < values.length; right += 1) {
      pairDistances.push(Math.abs(values[left]! - values[right]!));
    }
  }
  return {
    score: clamp(100 - pairDistances.reduce((sum, distance) => sum + distance, 0) / pairDistances.length, 0, 100),
    confidence: values.length / scores.length,
  };
}

export function getRoleRelaxationStage(waitSeconds: number, stages: RelaxationStage[]) {
  const ordered = [...stages].sort((a, b) => a.afterSeconds - b.afterSeconds);
  return ordered.filter((stage) => stage.afterSeconds <= waitSeconds).at(-1)?.stage ?? "STRICT";
}

export function assignRoles(
  players: Array<{ userId: string; preferences: RolePreference[] }>,
  composition: Record<string, number>,
  stage: RelaxationStage["stage"],
): RoleAssignmentResult {
  const slots = Object.entries(composition).flatMap(([role, count]) =>
    Array.from({ length: Math.max(0, Math.floor(count)) }, () => role),
  );
  if (players.length !== 5 || slots.length !== 5) {
    throw new RangeError("Role assignment requires exactly five players and five role slots");
  }
  const maxPriority = stage === "STRICT" ? 1 : stage === "FLEXIBLE" ? 2 : 3;
  let best: RoleAssignmentResult | null = null;
  const assign = (playerIndex: number, used: boolean[], result: RoleAssignmentResult["assignments"], points: number) => {
    if (playerIndex === players.length) {
      const candidate = { score: points / players.length, stage, assignments: [...result] };
      if (!best || candidate.score! > best.score!) best = candidate;
      return;
    }
    for (let slot = 0; slot < slots.length; slot += 1) {
      if (used[slot]) continue;
      const player = players[playerIndex]!;
      const preference = player.preferences.find((item) => item.role === slots[slot]);
      if (preference && preference.priority > maxPriority) continue;
      if (!preference && (stage === "STRICT" || stage === "FLEXIBLE" || stage === "EXPANDED")) continue;
      const rolePoints = preference
        ? preference.priority === 1 ? 100 : preference.priority === 2 ? 75 : 50
        : stage === "ROLE_RELAXED" ? 25 : 0;
      used[slot] = true;
      result.push({ userId: player.userId, role: slots[slot]!, preferencePriority: preference?.priority ?? null });
      assign(playerIndex + 1, used, result, points + rolePoints);
      result.pop();
      used[slot] = false;
    }
  };
  assign(0, Array(5).fill(false), [], 0);
  return best ?? { score: null, stage, assignments: [] };
}

export function calculateMatchingScore(
  components: Record<string, WeightedComponent>,
  weights: Record<string, number>,
): MatchingScore {
  const missingComponents: string[] = [];
  let totalWeight = 0;
  let score = 0;
  let confidence = 0;
  for (const [name, weight] of Object.entries(weights)) {
    if (!Number.isFinite(weight) || weight < 0) throw new RangeError(`Invalid matching weight: ${name}`);
    const component = components[name];
    if (!component || component.score === null) {
      missingComponents.push(name);
      continue;
    }
    totalWeight += weight;
    score += component.score * weight;
    confidence += component.confidence * weight;
  }
  if (totalWeight <= 0) return { score: null, confidence: 0, missingComponents };
  return {
    score: score / totalWeight,
    confidence: clamp(confidence / totalWeight, 0, 1),
    missingComponents,
  };
}

export function evaluateCompetitiveCompatibility(input: {
  members: Array<RankData | null>;
  now: number;
  activeRuleSet: { ruleVersion: string; verifiedAt: string | null; effectiveFrom: string; effectiveUntil: string | null; sourceUrl: string } | null;
}): CompetitiveResult {
  if (!input.activeRuleSet) {
    return { status: "UNKNOWN", ruleVersion: null, reasons: [], missingData: ["verified_competitive_rule_set"] };
  }
  const rule = input.activeRuleSet;
  const effective = Date.parse(rule.effectiveFrom) <= input.now &&
    (rule.effectiveUntil === null || Date.parse(rule.effectiveUntil) > input.now);
  if (!rule.verifiedAt || !rule.sourceUrl.startsWith("https://") || !effective) {
    return { status: "NEEDS_REVIEW", ruleVersion: rule.ruleVersion, reasons: [], missingData: ["verified_current_rule_source"] };
  }
  return {
    status: "NEEDS_REVIEW",
    ruleVersion: rule.ruleVersion,
    reasons: [],
    missingData: ["supported_rule_evaluator"],
  };
}
