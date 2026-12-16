// Everything you would normally want to change lives here.
// hero, socials and stack  -> run `npm run static` and commit assets/
// everything else          -> picked up by the daily GitHub Action

export const username = 'tobiager';

// Accent per theme. The light one is darker so it stays readable on white.
export const accent = { dark: '#00e676', light: '#00894a' };

export const hero = {
  name: 'Tobias Orban',
  tagline: 'Building open source from Chaco, Argentina.',
  // Typed one after the other. Keep them under 31 characters.
  roles: [
    'Software Developer',
    'Next.js + TypeScript',
    'Java + Spring Boot',
    'Left Back (LB) · Free Agent',
  ],
};

export const socials = [
  { icon: 'globe', label: 'Portfolio' },
  { icon: 'linkedin', label: 'LinkedIn' },
  { icon: 'x', label: 'X' },
  { icon: 'instagram', label: 'Instagram' },
];

export const stack = [
  { icon: 'nextdotjs', label: 'Next.js' },
  { icon: 'react', label: 'React' },
  { icon: 'typescript', label: 'TypeScript' },
  { icon: 'tailwindcss', label: 'Tailwind' },
  { icon: 'springboot', label: 'Spring Boot' },
  { icon: 'postgresql', label: 'PostgreSQL' },
  { icon: 'supabase', label: 'Supabase' },
  { icon: 'vercel', label: 'Vercel' },
];

// `repo` has to match the repository name on GitHub. Stars and language are live.
// For a repo that lives in an organization add `owner`, and `title` to show another name.
export const projects = [
  {
    repo: 'UNNE-LSI',
    description: 'Notes, past exams and study guides for the Information Systems degree at UNNE.',
    language: 'in Spanish',
  },
  { repo: 'transfergit', description: 'Your GitHub, valued like a football player. Get a card for your README.' },
  {
    owner: 'Big-Brain-Oficial',
    repo: 'Ship-BA',
    title: 'Hablar con los ojos',
    description: 'Lets people with ALS talk and use a computer with their eyes. Hackathon team project.',
  },
  { repo: 'Erdus', description: 'Universal ER diagram converter: ERDPlus, SQL, Prisma, TypeORM and more.' },
  { repo: '208', description: "Messi's 208 games for Argentina, drawn as a GitHub contribution graph." },
];

// Flags on the weekly line. They drop off by themselves once they are older than a year.
export const milestones = [
  { date: '2026-07-09', label: 'Transfergit' },
  { date: '2026-10-06', label: '208' },
  { date: '2026-12-13', label: 'Ship BA' },
];

// "Where the work went": nicer names for some repos, and the ones to leave out.
export const repoNames = { ISII_26TC_Grupo43: 'Clinicks', 'Ship-BA': 'Ship BA', transfergit: 'Transfergit' };
export const repoHide = ['tobiager'];
