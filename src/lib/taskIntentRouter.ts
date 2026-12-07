/**
 * ApexNova AI — Smart Task Detection & Contextual Tool Router
 *
 * Classifies the user's message cleanly on-device with zero latency so the UI can
 * surface ONLY the genuinely relevant tool or workflow for the current task
 * (Image Studio, Video Studio, Goal-to-Result Workflow, Multi-Output Pack, Research,
 * Study, Code IDE) without cluttering the interface or faking tool execution.
 */

export type DetectedTaskKind =
  | 'image'
  | 'video'
  | 'goal_workflow'
  | 'multi_output'
  | 'research'
  | 'coding'
  | 'writing'
  | 'summarize'
  | 'translate'
  | 'file_analysis'
  | 'productivity'
  | 'general';

export interface TaskIntentSuggestion {
  kind: DetectedTaskKind;
  label: string;
  actionLabel: string;
  hint: string;
  targetTool:
    | 'image_studio'
    | 'video_studio'
    | 'goal_workflow'
    | 'multi_output'
    | 'research_studio'
    | 'code_studio'
    | 'none';
}

export function detectTaskIntent(rawInput: string, hasAttachments = false): TaskIntentSuggestion | null {
  const text = rawInput.trim();
  if (text.length < 6 && !hasAttachments) return null;
  const lower = text.toLowerCase();

  // 1. Explicit AI Image Generation intent
  if (
    /\b(generate|create|draw|make|design|render|paint|illustrate)\s+(?:an?\s+|the\s+)?(?:[a-z0-9-]+\s+){0,2}(image|picture|photo|artwork|illustration|poster|logo|wallpaper|portrait|banner|thumbnail|icon)\b/.test(
      lower
    ) ||
    /^\/image\b/.test(lower)
  ) {
    return {
      kind: 'image',
      label: 'Image creation detected',
      actionLabel: 'Open AI Image Studio',
      hint: 'Generate real AI images with aspect ratios, previews & download.',
      targetTool: 'image_studio',
    };
  }

  // 2. Explicit AI Video Generation intent
  if (
    /\b(generate|create|make|render|produce|animate)\s+(?:an?\s+|the\s+)?(?:[a-z0-9-]+\s+){0,2}(video|clip|reel|animation|movie|footage|commercial)\b/.test(
      lower
    ) ||
    /^\/video\b/.test(lower)
  ) {
    return {
      kind: 'video',
      label: 'Video creation detected',
      actionLabel: 'Open AI Video Studio',
      hint: 'Configure duration, aspect ratio & real provider rendering.',
      targetTool: 'video_studio',
    };
  }

  // 3. Multi-Output Request ("turn this into a presentation + study guide + article...")
  if (
    /\b(multiple outputs|all of these|both a .* and a |presentation and |study guide and |summary and outline|turn this into)\b/.test(
      lower
    )
  ) {
    return {
      kind: 'multi_output',
      label: 'Multi-output task detected',
      actionLabel: 'Generate Multiple Outputs',
      hint: 'Produce summary, outline, study guide, article & image prompt together.',
      targetTool: 'multi_output',
    };
  }

  // 4. Multi-step Goal-to-Result intent
  if (
    /\b(i want to (prepare|build|launch|plan|learn|create|complete|organize)|help me plan|step[- ]by[- ]step plan|roadmap for|project plan for|goal is to)\b/.test(
      lower
    )
  ) {
    return {
      kind: 'goal_workflow',
      label: 'Multi-step goal detected',
      actionLabel: 'Launch Goal-to-Result',
      hint: 'Break your goal into tracked steps and generate each deliverable.',
      targetTool: 'goal_workflow',
    };
  }

  // 5. Deep Research / comparison / citations
  if (
    /\b(research|deep dive|compare|fact[- ]check|latest news|sources on|literature review|market analysis)\b/.test(
      lower
    )
  ) {
    return {
      kind: 'research',
      label: 'Research request detected',
      actionLabel: 'Open Research Workspace',
      hint: 'Run source-backed research with clear citations.',
      targetTool: 'research_studio',
    };
  }

  // 6. Coding / App / Website builder
  if (
    /\b(build (a |an |me )?(website|web app|landing page|app|game|dashboard)|write (a |the )?(code|script|function|component)|debug this)\b/.test(
      lower
    )
  ) {
    return {
      kind: 'coding',
      label: 'Coding task detected',
      actionLabel: 'Open Code IDE',
      hint: 'Build & preview code directly in ApexNova Studio IDE.',
      targetTool: 'code_studio',
    };
  }

  return null;
}
