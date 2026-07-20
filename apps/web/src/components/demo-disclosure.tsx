import { FlaskConical, Info } from 'lucide-react';

export const PUBLIC_SUBMISSION_NOTICE =
  'This public submission uses deterministic sample evidence, not live repository execution or publication.';

export function DemoWorkspaceLabel() {
  return (
    <span className="demo-workspace-label">
      <FlaskConical aria-hidden="true" size={14} strokeWidth={2} />
      Demo workspace — deterministic sample evidence
    </span>
  );
}

export function SubmissionNotice() {
  return (
    <div className="submission-notice" role="note">
      <Info aria-hidden="true" size={18} strokeWidth={2} />
      <p>{PUBLIC_SUBMISSION_NOTICE}</p>
    </div>
  );
}
