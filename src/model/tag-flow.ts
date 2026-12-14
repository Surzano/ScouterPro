/**
 * The guided "tag this possession" flow, as pure data and functions.
 *
 * The coach answers one question at a time. `nextQuestion` looks at the
 * answers so far and returns the next question, or null when the possession
 * is complete. A skipped question is stored as SKIPPED so the flow moves on.
 */

import type { Side, Tag } from './types';

export const SKIPPED = '\u0000skip';

export type QuestionId =
  | 'side'
  | 'situation'
  | 'defense'
  | 'inbounder'
  | 'play'
  | 'player'
  | 'result'
  | 'ft'
  | 'coverage'
  | 'defender';

/** How the panel should draw the choices. */
export type QuestionKind = 'choice' | 'jersey' | 'play' | 'defense';

export interface Option {
  /** What the button says. */
  label: string;
  /** What gets stored. */
  value: string;
  /** Highlighted as the usual answer. */
  isDefault?: boolean;
}

export interface Question {
  id: QuestionId;
  prompt: string;
  kind: QuestionKind;
  options: Option[];
  skippable: boolean;
}

export type Answers = Partial<Record<QuestionId, string>>;

export interface FlowContext {
  /** Names typed earlier this game (plays, custom defenses). */
  plays: readonly string[];
  defenses: readonly string[];
}

// ---------- values that go in the play log ----------

export const SITUATION = {
  halfCourt: 'Half Court',
  transition: 'Transition',
  blob: 'BLOB',
  slob: 'SLOB',
  pressBreak: 'Press Break',
  fullCourt: 'Full Court',
} as const;

export const RESULT = {
  make2: 'Make 2',
  make3: 'Make 3',
  miss2: 'Miss 2',
  miss3: 'Miss 3',
  miss: 'Miss',
  to: 'TO',
  fouled: 'Fouled',
} as const;

const SIDE_OPTIONS: Option[] = [
  { label: 'They have the ball', value: 'O' },
  { label: "We're watching their defense", value: 'D' },
];

const O_SITUATIONS: Option[] = [
  { label: 'Half court', value: SITUATION.halfCourt, isDefault: true },
  { label: 'Fast break', value: SITUATION.transition },
  { label: 'Baseline out of bounds', value: SITUATION.blob },
  { label: 'Sideline out of bounds', value: SITUATION.slob },
  { label: 'Breaking a press', value: SITUATION.pressBreak },
];

const D_SITUATIONS: Option[] = [
  { label: 'Half court', value: SITUATION.halfCourt, isDefault: true },
  { label: 'Full-court press', value: SITUATION.fullCourt },
  { label: 'Baseline out of bounds', value: SITUATION.blob },
  { label: 'Sideline out of bounds', value: SITUATION.slob },
  { label: 'Fast break against them', value: SITUATION.transition },
];

/** Defense they faced while on offense. */
const O_DEFENSES: Option[] = [
  { label: 'Man', value: 'Man' },
  { label: 'Zone', value: 'Zone' },
];

export const D_DEFENSES: Option[] = [
  { label: 'Man', value: 'Man' },
  { label: '2-3 Zone', value: '2-3 Zone' },
  { label: '1-3-1 Zone', value: '1-3-1 Zone' },
  { label: 'Full-court man', value: 'Full Court Man' },
  { label: '1-2-1-1 press', value: '1-2-1-1 Press' },
  { label: '2-2-1 press', value: '2-2-1 Press' },
];

const COVERAGES: Option[] = [
  { label: 'Hedge', value: 'Hedge' },
  { label: 'Switch', value: 'Switch' },
  { label: 'Go under', value: 'Under' },
  { label: 'Drop', value: 'Drop' },
];

const O_RESULTS: Option[] = [
  { label: 'Made 2', value: RESULT.make2 },
  { label: 'Made 3', value: RESULT.make3 },
  { label: 'Missed 2', value: RESULT.miss2 },
  { label: 'Missed 3', value: RESULT.miss3 },
  { label: 'Turnover', value: RESULT.to },
  { label: 'Fouled', value: RESULT.fouled },
];

const D_RESULTS: Option[] = [
  { label: 'Scored 2', value: RESULT.make2 },
  { label: 'Scored 3', value: RESULT.make3 },
  { label: 'Missed', value: RESULT.miss },
  { label: 'Forced turnover', value: RESULT.to },
  { label: 'Fouled', value: RESULT.fouled },
];

const FT_OPTIONS: Option[] = ['0', '1', '2', '3'].map((n) => ({ label: n, value: n }));

const OUT_OF_BOUNDS: readonly string[] = [SITUATION.blob, SITUATION.slob];

function answered(answers: Answers, id: QuestionId): boolean {
  return answers[id] !== undefined;
}

function value(answers: Answers, id: QuestionId): string {
  const v = answers[id];
  return v === undefined || v === SKIPPED ? '' : v;
}

/** Free throws made → "FT 1/2". Three makes means three attempts (fouled on a 3). */
export function freeThrowResult(made: number): string {
  return `FT ${made}/${Math.max(2, made)}`;
}

export function resultFromAnswers(answers: Answers): string {
  const result = value(answers, 'result');
  if (result !== RESULT.fouled) return result;
  const ft = value(answers, 'ft');
  return ft ? freeThrowResult(Number(ft)) : 'FT';
}

/** Points scored on a possession, from its RESULT value. */
export function pointsFor(result: string): number {
  if (result === RESULT.make2) return 2;
  if (result === RESULT.make3) return 3;
  const ft = /^FT\s*(\d+)\s*\/\s*\d+/i.exec(result);
  return ft ? Number(ft[1]) : 0;
}

/** Returns the next unanswered question, or null when the possession is complete. */
export function nextQuestion(answers: Answers, ctx: FlowContext): Question | null {
  const q = (id: QuestionId, prompt: string, kind: QuestionKind, options: Option[], skippable: boolean): Question | null =>
    answered(answers, id) ? null : { id, prompt, kind, options, skippable };

  const side = value(answers, 'side') as Side | '';
  if (!side) return q('side', 'Who has the ball?', 'choice', SIDE_OPTIONS, false);

  const situation = value(answers, 'situation');
  if (side === 'O') {
    return (
      q('situation', 'Situation?', 'choice', O_SITUATIONS, true) ??
      (situation === SITUATION.halfCourt ? q('defense', 'Defense they faced?', 'choice', O_DEFENSES, true) : null) ??
      (OUT_OF_BOUNDS.includes(situation) ? q('inbounder', 'Who inbounded it?', 'jersey', [], true) : null) ??
      q('play', 'What play?', 'play', ctx.plays.map((p) => ({ label: p, value: p })), true) ??
      q('player', 'Who finished it?', 'jersey', [], true) ??
      q('result', 'Result?', 'choice', O_RESULTS, true) ??
      (value(answers, 'result') === RESULT.fouled ? q('ft', 'Free throws made?', 'choice', FT_OPTIONS, true) : null)
    );
  }

  const customDefenses = ctx.defenses
    .filter((d) => !D_DEFENSES.some((o) => o.value === d))
    .map((d) => ({ label: d, value: d }));
  const scored = pointsFor(resultFromAnswers(answers)) > 0;
  return (
    q('situation', 'Situation?', 'choice', D_SITUATIONS, true) ??
    q('defense', 'Their defense?', 'defense', [...D_DEFENSES, ...customDefenses], true) ??
    (situation === SITUATION.halfCourt && value(answers, 'defense') === 'Man'
      ? q('coverage', 'Ball screen defense?', 'choice', COVERAGES, true)
      : null) ??
    q('result', 'Result?', 'choice', D_RESULTS, true) ??
    (value(answers, 'result') === RESULT.fouled ? q('ft', 'Free throws made?', 'choice', FT_OPTIONS, true) : null) ??
    (scored ? q('defender', 'Who got beat?', 'jersey', [], true) : null)
  );
}

/** Every question the flow asked, in order, for the breadcrumb. */
export function answeredPath(answers: Answers, ctx: FlowContext): { id: QuestionId; label: string }[] {
  const path: { id: QuestionId; label: string }[] = [];
  const replay: Answers = {};
  for (;;) {
    const question = nextQuestion(replay, ctx);
    if (!question || !answered(answers, question.id)) break;
    const v = answers[question.id]!;
    replay[question.id] = v;
    path.push({ id: question.id, label: answerLabel(question, v) });
  }
  return path;
}

export function answerLabel(question: Question, v: string): string {
  if (v === SKIPPED) return `${shortPrompt(question.id)}: skipped`;
  const option = question.options.find((o) => o.value === v);
  if (option) return question.id === 'ft' ? `${v} FT made` : option.label;
  if (question.kind === 'jersey') return `#${v}`;
  return v;
}

function shortPrompt(id: QuestionId): string {
  const names: Record<QuestionId, string> = {
    side: 'Ball', situation: 'Situation', defense: 'Defense', inbounder: 'Inbounder', play: 'Play',
    player: 'Finisher', result: 'Result', ft: 'Free throws', coverage: 'Ball screen', defender: 'Got beat',
  };
  return names[id];
}

/** Drops an answer and everything after it, so the coach can change it. */
export function rewindTo(answers: Answers, id: QuestionId, ctx: FlowContext): Answers {
  const kept: Answers = {};
  for (const step of answeredPath(answers, ctx)) {
    if (step.id === id) break;
    kept[step.id] = answers[step.id]!;
  }
  return kept;
}

/** Builds the stored fields from a finished set of answers. */
export function tagFields(answers: Answers): Pick<
  Tag,
  'side' | 'situation' | 'defense' | 'play' | 'inbounder' | 'player' | 'result' | 'pts' | 'coverage' | 'defender'
> {
  const result = resultFromAnswers(answers);
  return {
    side: (value(answers, 'side') || 'O') as Side,
    situation: value(answers, 'situation'),
    defense: value(answers, 'defense'),
    play: value(answers, 'play'),
    inbounder: value(answers, 'inbounder'),
    player: value(answers, 'player'),
    result,
    pts: pointsFor(result),
    coverage: value(answers, 'coverage'),
    defender: value(answers, 'defender'),
  };
}

/** Rebuilds answers from a saved tag, for editing it. */
export function answersFromTag(tag: Tag, ctx: FlowContext): Answers {
  const answers: Answers = {};
  const ft = /^FT\s*(\d+)/i.exec(tag.result);
  const stored: Answers = {
    side: tag.side,
    situation: tag.situation,
    defense: tag.defense,
    inbounder: tag.inbounder,
    play: tag.play,
    player: tag.player,
    result: ft || tag.result === 'FT' ? RESULT.fouled : tag.result,
    ft: ft ? ft[1]! : '',
    coverage: tag.coverage,
    defender: tag.defender,
  };
  for (;;) {
    const question = nextQuestion(answers, ctx);
    if (!question) break;
    answers[question.id] = stored[question.id] || SKIPPED;
  }
  return answers;
}
