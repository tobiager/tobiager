// Everything you would normally want to change lives here.
// hero, socials and stack  -> run `npm run static` and commit assets/
// projects and languages   -> picked up by the daily GitHub Action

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
    'Right Winger (RW) · Free Agent',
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
export const projects = [
  {
    repo: 'UNNE-LSI',
    description: 'Notes, past exams and study guides for the Information Systems degree at UNNE.',
    language: 'in Spanish',
  },
  { repo: 'transfergit', description: 'Your GitHub, valued like a football player. Get a card for your README.' },
  { repo: 'Erdus', description: 'Universal ER diagram converter: ERDPlus, SQL, Prisma, TypeORM and more.' },
  { repo: '208', description: "Messi's 208 games for Argentina, drawn as a GitHub contribution graph." },
];

// Left out of the language breakdown (UNNE-LSI is study material, it would drown the rest).
export const languagesExclude = ['UNNE-LSI', 'tobiager'];
