/**
 * Every threshold the "Watch for" checklist and "Their tendencies" screen use.
 * Tune them here. All per-game unless noted.
 */
export const RULES = {
  /** Player rules only apply to players with real minutes. */
  player: {
    minMinutes: 8,
    /** If the stat sheet has no minutes: the top N scorers count instead. */
    topCountWithoutMinutes: 8,
    topScorerShare: 0.2,
    threeAttempts: 3,
    freeThrowAttempts: 4,
    turnovers: 2.5,
    assists: 3.5,
    offensiveRebounds: 2,
    fouls: 3,
    blocks: 1.5,
  },
  team: {
    /** Share of field-goal attempts that are threes. */
    threeShare: 0.38,
    offensiveRebounds: 9,
    turnovers: 15,
    steals: 8,
    /** Assists on fewer than this share of made baskets = isolation-heavy. */
    assistRate: 0.45,
  },
  trends: {
    /** Minutes up or down by this share vs his average. */
    minutesChange: 0.5,
    /** Ignore minute swings for players averaging fewer minutes than this. */
    minutesFloor: 6,
    pointsChange: 8,
    /** Starters = top N in minutes (or points without minutes). */
    starters: 5,
    /** Team turnovers / 3PA this far from average (share and at least this many). */
    teamChangeShare: 0.3,
    teamChangeMin: 3,
  },
  /** Suggest "Looks confirmed" once this many tagged possessions match. */
  suggestConfirmAt: 3,
  confidence: {
    strong: 15,
    some: 6,
  },
  cutup: {
    before: 10,
    after: 3,
  },
} as const;

export type Confidence = 'strong' | 'some' | 'thin';

export function confidenceFor(possessions: number): Confidence {
  if (possessions >= RULES.confidence.strong) return 'strong';
  if (possessions >= RULES.confidence.some) return 'some';
  return 'thin';
}

export const CONFIDENCE_LABEL: Record<Confidence, string> = { strong: 'Strong', some: 'Some', thin: 'Thin' };
