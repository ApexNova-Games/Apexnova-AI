import type { AIModeId } from '../types/apex';

export interface PersonalizedGreeting {
  headline: string;
  subtitle: string;
  quickTip: string;
}

const MODE_SUBTITLES: Record<AIModeId, string[]> = {
  instant: [
    'Ask anything and get clear, structured answers in seconds.',
    'Fast, reliable intelligence for everyday questions, plans, and ideas.',
    'Ready whenever you are — quick lookups, summaries, or fresh thinking.',
  ],
  thinking: [
    'Deep multi-step reasoning for hard math, strategy, and complex trade-offs.',
    'Break down tough problems methodically with transparent logic.',
    'Verify assumptions, weigh options, and solve step by step.',
  ],
  research: [
    'Live multi-source web research with grounded citations and clear synthesis.',
    'Investigate any topic deeply with verified sources and balanced takeaways.',
    'Compare perspectives, spot gaps, and get a clean research brief.',
  ],
  coding: [
    'Build live previewable websites, playable games, or debug production code.',
    'Describe an app, landing page, or bug — get clean, runnable code instantly.',
    'Ship faster with live HTML previews, instant file downloads, and architecture help.',
  ],
  study: [
    'Master any subject with analogies, worked examples, and interactive practice.',
    'Turn complex topics into clear intuition — at your exact pace.',
    'Learn step by step, check your answers, and build real confidence.',
  ],
  creative: [
    'Draft original stories, brand concepts, scripts, and standout ideas.',
    'Explore bold angles, sharper writing, and fresh creative directions.',
    'Collaborate on vivid prose, game worlds, or memorable campaigns.',
  ],
  data: [
    'Upload a spreadsheet or paste numbers for statistics, anomalies, and live charts.',
    'Turn raw tables into structured insights and interactive visualizations.',
    'Explore trends, models, and unit economics with mathematical clarity.',
  ],
};

function getTimeBucket(hour: number): 'morning' | 'afternoon' | 'evening' | 'night' {
  if (hour >= 5 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 17) return 'afternoon';
  if (hour >= 17 && hour < 22) return 'evening';
  return 'night';
}

export function getPersonalizedGreeting(params: {
  userName?: string | null;
  mode: AIModeId;
  isFirstTime: boolean;
  seedOffset?: number;
}): PersonalizedGreeting {
  const firstName = params.userName?.trim().split(/\s+/)[0] || '';
  const hour = new Date().getHours();
  const bucket = getTimeBucket(hour);

  const greetingTemplates: Record<typeof bucket, string[]> = {
    morning: firstName
      ? [
          `Good morning, ${firstName}. What are we building today?`,
          `Fresh start, ${firstName}. Where should we begin?`,
          `Morning, ${firstName} — ready to think clearly?`,
        ]
      : [
          'Good morning. What would you like to explore today?',
          'Fresh morning, clear workspace. How can APEXNOVA help?',
          'Good morning — ready to create, learn, or solve?',
        ],
    afternoon: firstName
      ? [
          `Good afternoon, ${firstName}. What is next on your list?`,
          `Welcome back, ${firstName}. Ready to make progress?`,
          `Afternoon, ${firstName} — what shall we tackle together?`,
        ]
      : [
          'Good afternoon. What can we solve or build together?',
          'Ready when you are — ask, build, research, or learn.',
          'Good afternoon. What idea is on your mind right now?',
        ],
    evening: firstName
      ? [
          `Good evening, ${firstName}. What are you working on tonight?`,
          `Evening, ${firstName} — ready for a focused session?`,
          `Welcome back, ${firstName}. Let's turn ideas into results.`,
        ]
      : [
          'Good evening. What would you like to dive into?',
          'Evening focus mode — ask anything or launch a new project.',
          'Good evening. Ready to explore something meaningful?',
        ],
    night: firstName
      ? [
          `Late-night session, ${firstName}? I'm ready to help.`,
          `Burning the midnight oil, ${firstName}? Let's make it count.`,
          `Quiet hours, sharp thinking — what's on your mind, ${firstName}?`,
        ]
      : [
          'Late-night inspiration? Let’s turn it into something real.',
          'Quiet hours, clear answers — what are we working on?',
          'Whenever inspiration strikes, APEXNOVA AI is ready.',
        ],
  };

  const options = greetingTemplates[bucket];
  // Pure, deterministic index (changes at most once per 30-minute window or explicit seedOffset)
  // Never mutate sessionStorage during render so typing/re-renders never change the greeting line.
  const stableWindow = Math.floor(Date.now() / (30 * 60 * 1000));
  const idx = Math.abs(stableWindow + (params.seedOffset ?? 0)) % options.length;

  const subList = MODE_SUBTITLES[params.mode] || MODE_SUBTITLES.instant;
  const subIdx = Math.abs(idx + (params.seedOffset ?? 0)) % subList.length;

  return {
    headline: params.isFirstTime && !firstName
      ? 'Welcome to APEXNOVA AI. What would you like to do first?'
      : options[idx],
    subtitle: subList[subIdx],
    quickTip: params.isFirstTime
      ? 'Tip: Pick any starter card below, or type naturally — use Prompt Assist to refine vague ideas.'
      : 'Tip: Switch response style right in the composer anytime (Quick, Simple, Step-by-step, or Detailed).',
  };
}

export type HomeActionKind = 'focus' | 'prompt' | 'learn' | 'upload' | 'visual';

export interface HomeActionCard {
  id: string;
  title: string;
  description: string;
  mode: AIModeId;
  model?: string;
  action: HomeActionKind;
  starterPrompt?: string;
  prefillInput?: string;
  iconName:
    | 'MessageSquare'
    | 'BrainCircuit'
    | 'Globe'
    | 'PenTool'
    | 'Search'
    | 'GraduationCap'
    | 'FileSpreadsheet'
    | 'Image'
    | 'Bug'
    | 'Lightbulb';
}

export const HOME_ACTION_CARDS: HomeActionCard[] = [
  {
    id: 'ask-anything',
    title: 'Ask Anything',
    description: 'Clear, fast answers for any question',
    mode: 'instant',
    model: 'apexnova-turbo',
    action: 'focus',
    prefillInput: '',
    iconName: 'MessageSquare',
  },
  {
    id: 'solve-problem',
    title: 'Solve a Problem',
    description: 'Step-by-step logic, math & decisions',
    mode: 'thinking',
    model: 'apexnova-4-reasoning',
    action: 'focus',
    prefillInput: 'Help me solve this problem step by step: ',
    iconName: 'BrainCircuit',
  },
  {
    id: 'build-website',
    title: 'Build a Website',
    description: 'Live preview + instant HTML download',
    mode: 'coding',
    model: 'apexnova-web-builder',
    action: 'prompt',
    starterPrompt:
      'Build a complete, responsive, modern single-file HTML landing page for a clean AI studio with smooth navigation, interactive pricing toggle, feature showcase, and working waitlist form. Output as one complete runnable ```html file.',
    iconName: 'Globe',
  },
  {
    id: 'write-something',
    title: 'Write Something',
    description: 'Emails, essays, scripts & sharp copy',
    mode: 'creative',
    model: 'apexnova-creative-muse',
    action: 'focus',
    prefillInput: 'Write a clear, engaging ',
    iconName: 'PenTool',
  },
  {
    id: 'research-topic',
    title: 'Research a Topic',
    description: 'Live web search with verified sources',
    mode: 'research',
    model: 'apexnova-deep-research',
    action: 'focus',
    prefillInput: 'Research with reliable sources: ',
    iconName: 'Search',
  },
  {
    id: 'learn-new',
    title: 'Learn Something New',
    description: 'Interactive lessons, hints & quizzes',
    mode: 'study',
    model: 'apexnova-scholar',
    action: 'learn',
    iconName: 'GraduationCap',
  },
  {
    id: 'analyse-document',
    title: 'Analyse a Document',
    description: 'Upload PDF, CSV, Excel, Word or image',
    mode: 'data',
    model: 'apexnova-data-analyst',
    action: 'upload',
    iconName: 'FileSpreadsheet',
  },
  {
    id: 'generate-image',
    title: 'Generate an Image',
    description: 'Open Visual Studio for vector art & SVG',
    mode: 'creative',
    action: 'visual',
    iconName: 'Image',
  },
  {
    id: 'debug-code',
    title: 'Debug Code',
    description: 'Find root causes & clean fixes fast',
    mode: 'coding',
    model: 'apexnova-coder-pro',
    action: 'focus',
    prefillInput: 'Debug this code, explain the root cause, and provide the clean fixed version:\n\n',
    iconName: 'Bug',
  },
  {
    id: 'brainstorm-ideas',
    title: 'Brainstorm Ideas',
    description: 'Products, games, content & strategies',
    mode: 'creative',
    model: 'apexnova-creative-muse',
    action: 'focus',
    prefillInput: 'Brainstorm 7 original, practical ideas for ',
    iconName: 'Lightbulb',
  },
];

export interface ModeSuggestion {
  label: string;
  prompt: string;
}

export const MODE_QUICK_SUGGESTIONS: Record<AIModeId, ModeSuggestion[]> = {
  instant: [
    {
      label: 'Explain a complex idea in 60 seconds',
      prompt: 'Explain how GPS satellites calculate my exact position on Earth in clear, everyday language.',
    },
    {
      label: 'Draft a crisp professional email',
      prompt: 'Write a concise, warm follow-up email after a project kickoff meeting summarizing next steps and timeline.',
    },
    {
      label: 'Compare two options objectively',
      prompt: 'Compare learning Python vs TypeScript as a first programming language in a clean table with pros, cons, and best use cases.',
    },
  ],
  thinking: [
    {
      label: 'Analyze a tough trade-off systematically',
      prompt: 'Help me evaluate whether to bootstrap a software product or raise seed funding. Break down risks, milestones, and decision criteria step by step.',
    },
    {
      label: 'Verify a probability puzzle',
      prompt: 'Explain the Monty Hall problem both intuitively and with exact Bayes theorem math, then generalize it to 100 doors.',
    },
    {
      label: 'Design a resilient system architecture',
      prompt: 'Design a scalable architecture for a real-time collaborative note app supporting 50,000 concurrent users, covering consistency, offline sync, and bottlenecks.',
    },
  ],
  research: [
    {
      label: 'Solid-state battery progress',
      prompt: 'Research the current real-world status of solid-state EV batteries, major technical hurdles remaining, and realistic commercialization timelines with sources.',
    },
    {
      label: 'AI regulation landscape comparison',
      prompt: 'Compare the key principles of major global AI governance frameworks with verified sources, highlighting practical impacts on developers.',
    },
    {
      label: 'Evidence-based sleep & focus habits',
      prompt: 'Summarize peer-reviewed research on circadian rhythm, caffeine timing, and cognitive performance with actionable takeaways.',
    },
  ],
  coding: [
    {
      label: 'Build a playable Neon Space Shooter',
      prompt: 'Build a smooth 60fps single-file HTML5 Canvas Neon Space Shooter game with keyboard & touch controls, wave progression, particle effects, Web Audio sound, and saved high score. Output as one complete runnable ```html file.',
    },
    {
      label: 'Build a Focus & Pomodoro web app',
      prompt: 'Build a complete, polished single-file HTML Focus Timer & Daily Habit Tracker with a circular Pomodoro ring, task checklist, localStorage save, and dark/light theme toggle. Output as one complete runnable ```html file.',
    },
    {
      label: 'Build a clean SaaS portfolio site',
      prompt: 'Build a complete, responsive single-file HTML personal developer portfolio website with animated project filter tabs, interactive resume timeline, and contact section. Output as one complete runnable ```html file.',
    },
  ],
  study: [
    {
      label: 'Master Big-O notation intuitively',
      prompt: 'Teach me Big-O time and space complexity from scratch with visual analogies, real code examples, a quick reference table, and 2 practice questions.',
    },
    {
      label: 'Understand neural networks simply',
      prompt: 'Explain how a neural network learns via backpropagation using a simple step-by-step numerical example and everyday analogy.',
    },
    {
      label: 'Learn compounding & personal finance',
      prompt: 'Explain compound interest, inflation, and index investing clearly with worked numerical examples and common mistakes to avoid.',
    },
  ],
  creative: [
    {
      label: 'Design an original indie game concept',
      prompt: 'Create an unforgettable indie game concept with a fresh core mechanic, minute-to-minute loop, art direction, and a ready-to-use prototype prompt.',
    },
    {
      label: 'Write a cinematic short opening scene',
      prompt: 'Write a gripping 300-word opening scene for a near-future sci-fi mystery set on an orbital weather station where the sensors start predicting the past.',
    },
    {
      label: 'Generate 5 distinct brand identities',
      prompt: 'Brainstorm 5 distinct brand names, taglines, and visual personalities for a calm, privacy-first personal finance app.',
    },
  ],
  data: [
    {
      label: 'Model a 12-month SaaS growth forecast',
      prompt: 'Model a 12-month SaaS revenue forecast starting at 250 users ($19/mo), 15% monthly growth, and 4% churn. Include a clean table and an interactive apexnova-chart.',
    },
    {
      label: 'Compare global renewable energy mix',
      prompt: 'Create a structured comparison of solar, wind, hydro, and nuclear energy capacity factors and cost characteristics with an interactive apexnova-chart.',
    },
    {
      label: 'Design a KPI dashboard schema',
      prompt: 'Design a practical weekly KPI framework for a subscription consumer app (acquisition, activation, retention, revenue) with benchmark formulas and an example chart.',
    },
  ],
};

export type DiscoverCategory =
  | 'Science'
  | 'Technology'
  | 'Creative'
  | 'Programming'
  | 'Productivity'
  | 'Research';

export const ALL_DISCOVER_CATEGORIES: DiscoverCategory[] = [
  'Science',
  'Technology',
  'Creative',
  'Programming',
  'Productivity',
  'Research',
];

export interface DiscoverItem {
  id: string;
  category: DiscoverCategory;
  title: string;
  summary: string;
  mode: AIModeId;
  action: 'prompt' | 'learn';
  prompt: string;
  learnTopic?: string;
}

export const DISCOVER_ITEMS: DiscoverItem[] = [
  {
    id: 'sci-exoplanets',
    category: 'Science',
    title: 'How astronomers detect exoplanet atmospheres',
    summary: 'Learn transmission spectroscopy — reading chemical fingerprints in starlight.',
    mode: 'study',
    action: 'learn',
    learnTopic: 'How transmission spectroscopy detects exoplanet atmospheres',
    prompt: 'Explain how astronomers use transmission spectroscopy to detect gases in exoplanet atmospheres, with clear analogies and an example.',
  },
  {
    id: 'sci-crispr',
    category: 'Science',
    title: 'Inside CRISPR gene editing mechanics',
    summary: 'How guide RNA and Cas9 locate and edit DNA sequences with precision.',
    mode: 'study',
    action: 'learn',
    learnTopic: 'CRISPR-Cas9 gene editing mechanics',
    prompt: 'Explain how CRISPR-Cas9 works step by step, including guide RNA, PAM sequences, and real medical applications.',
  },
  {
    id: 'tech-transformers',
    category: 'Technology',
    title: 'How self-attention works inside modern AI',
    summary: 'An intuitive visual walkthrough of tokens, queries, keys, and values.',
    mode: 'study',
    action: 'learn',
    learnTopic: 'How Transformer self-attention works in AI models',
    prompt: 'Explain how the Transformer self-attention mechanism works intuitively using a short example sentence.',
  },
  {
    id: 'tech-encryption',
    category: 'Technology',
    title: 'Public-key cryptography without heavy math',
    summary: 'How two strangers exchange secrets safely over the open internet.',
    mode: 'thinking',
    action: 'prompt',
    prompt: 'Explain public-key cryptography and Diffie-Hellman key exchange using a color-mixing analogy first, then show the clean mathematical principle behind it.',
  },
  {
    id: 'code-physics-toy',
    category: 'Programming',
    title: 'Build an interactive 2D gravity sandbox',
    summary: 'Launch planets, create orbits, and test physics right inside chat preview.',
    mode: 'coding',
    action: 'prompt',
    prompt: 'Build a smooth single-file HTML5 Canvas 2D Gravity & Orbit Sandbox where clicking and dragging launches glowing planets with realistic gravitational attraction, orbital trails, speed controls, and a clear button. Output as one complete runnable ```html file.',
  },
  {
    id: 'code-algorithms',
    category: 'Programming',
    title: 'Build a visual pathfinding explorer',
    summary: 'Watch A* and Breadth-First Search navigate mazes in real time.',
    mode: 'coding',
    action: 'prompt',
    prompt: 'Build a clean single-file HTML interactive Pathfinding Visualizer where users can draw walls on a grid and watch BFS and A* search find the shortest path step by step with speed control. Output as one complete runnable ```html file.',
  },
  {
    id: 'creative-worldbuild',
    category: 'Creative',
    title: 'Worldbuilding workshop: design a floating city',
    summary: 'Co-create ecology, economy, architecture, and daily life from scratch.',
    mode: 'creative',
    action: 'prompt',
    prompt: 'Lead a structured worldbuilding session to design an original floating archipelago city: give me 3 distinct architectural philosophies, how trade & energy work, and 3 compelling story hooks.',
  },
  {
    id: 'creative-storycraft',
    category: 'Creative',
    title: 'Master tension in 200-word micro-fiction',
    summary: 'See how subtext and pacing create impact in ultra-short stories.',
    mode: 'creative',
    action: 'prompt',
    prompt: 'Write two versions of the same 150-word dramatic scene — one plain and one rewritten with strong subtext and pacing — then break down 4 specific craft techniques that made the difference.',
  },
  {
    id: 'prod-deepwork',
    category: 'Productivity',
    title: 'Design a realistic weekly deep-work system',
    summary: 'Protect focus blocks without burning out or over-scheduling.',
    mode: 'instant',
    action: 'prompt',
    prompt: 'Design a practical, sustainable weekly deep-work and recovery template for a busy builder or student, including energy matching, buffer rules, and a 10-minute Friday review checklist.',
  },
  {
    id: 'prod-decision-matrix',
    category: 'Productivity',
    title: 'Weighted decision matrix template',
    summary: 'Turn ambiguous career or project choices into clear comparisons.',
    mode: 'thinking',
    action: 'prompt',
    prompt: 'Teach me how to build a 5-minute weighted decision matrix for tough life or business choices, complete with a worked example table and common cognitive biases to watch out for.',
  },
  {
    id: 'res-fusion',
    category: 'Research',
    title: 'Where nuclear fusion energy stands today',
    summary: 'Compare tokamak, stellarator, and inertial confinement milestones.',
    mode: 'research',
    action: 'prompt',
    prompt: 'Provide a balanced, source-grounded research brief comparing tokamak, stellarator, and laser inertial fusion approaches, recent net-energy milestones, and key engineering bottlenecks remaining.',
  },
  {
    id: 'res-longevity',
    category: 'Research',
    title: 'Evidence-backed habits for cognitive longevity',
    summary: 'Separate peer-reviewed findings from internet hype.',
    mode: 'research',
    action: 'prompt',
    prompt: 'Research and synthesize the strongest peer-reviewed evidence on habits that protect long-term brain health and memory, clearly separating well-established findings from early or unproven claims.',
  },
];
