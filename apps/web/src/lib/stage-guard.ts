export const STAGES = ['project', 'intent', 'plan', 'verify', 'resolve', 'report'] as const;

export type VerificationStage = (typeof STAGES)[number];

export type StageGuardResult =
  | { allowed: true; stage: VerificationStage }
  | { allowed: false; stage: VerificationStage; reason: string };

const stageLabel = (stage: VerificationStage) =>
  `${stage.slice(0, 1).toUpperCase()}${stage.slice(1)}`;

export function guardStage(
  requested: VerificationStage,
  current: VerificationStage,
): StageGuardResult {
  const requestedIndex = STAGES.indexOf(requested);
  const currentIndex = STAGES.indexOf(current);

  if (requestedIndex <= currentIndex) {
    return { allowed: true, stage: requested };
  }

  return {
    allowed: false,
    stage: current,
    reason: `Complete ${stageLabel(current)} before opening ${stageLabel(requested)}.`,
  };
}
