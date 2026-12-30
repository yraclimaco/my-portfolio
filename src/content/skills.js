// Skills, grouped as on the résumé. No proficiency ratings: just what I use.
//
// `icon` names a brand mark from the simple-icons package, `mark: 'database'` draws the neutral
// SQL symbol, and anything else gets a plain monogram (`mono`). "Used in" links come only from
// verified sources: each project's own `stack` in content/projects.js, the role skills in
// content/experience.js, and the few method links below, each tied to a project's write-up.
import { projects } from './projects'

const project = (slug) => {
  const p = projects.find((x) => x.slug === slug)
  return { label: p.title, to: `/projects/${p.slug}` }
}
const cce = { label: 'Data Science Intern, Center for Community Energy', to: '/experience#cce' }
const i4ns = { label: 'National Security Innovation Intern, i4NS', to: '/experience#i4ns' }
const lead = { label: 'Project Lead, DS3', to: '/experience#ds3' }

// Which `stack` entries count as this skill.
const stackNames = {
  Python: ['Python'],
  pandas: ['Pandas'],
  'scikit-learn': ['Scikit-learn'],
  Matplotlib: ['Matplotlib'],
  Seaborn: ['Seaborn'],
  Plotly: ['Plotly'],
  GCP: ['GCP Cloud Run', 'GCS'],
  FastAPI: ['FastAPI'],
  React: ['React'],
  Vite: ['Vite'],
  AWS: ['AWS Lambda', 'Amazon S3', 'AWS Amplify', 'API Gateway'],
}

// Verified outside a project stack.
const extra = {
  SQL: [cce],
  PostgreSQL: [cce],
  'ETL pipelines': [cce],
  'Data validation': [cce],
  // Each named in the project's own approach or contribution notes.
  'Hypothesis testing': [project('lol-snowball')],
  'Permutation testing': [project('lol-snowball')],
  EDA: [project('surfcast')],
  // Named in each project's own kind or write-up.
  'Survival analysis': [project('tubescope')],
  Classification: [project('surfcast'), project('lol-snowball'), project('tubescope')],
  'Random forests': [project('surfcast'), project('lol-snowball'), project('tubescope')],
  // Product work, from the role descriptions in content/experience.js.
  'Product scoping': [lead],
  Roadmapping: [lead],
  'Stakeholder interviews': [i4ns],
  'Requirements gathering': [i4ns],
}

export function usedIn(name) {
  const fromStack = projects.filter((p) => (stackNames[name] ?? []).some((s) => p.stack.includes(s))).map((p) => project(p.slug))
  return [...fromStack, ...(extra[name] ?? [])]
}

export const featured = [
  { name: 'Python', icon: 'python' },
  { name: 'SQL', mark: 'database' },
]

// Grouped around the work I want to do. `items` are tools (tiles); `practices` are methods (words).
export const groups = [
  {
    id: 'product',
    title: 'Product and behavioral analytics',
    items: [{ name: 'Qualtrics', mono: 'Qt' }],
    practices: ['Behavioral analysis', 'A/B testing', 'Hypothesis testing', 'Permutation testing', 'Survival analysis'],
  },
  {
    id: 'analytics',
    title: 'Data analytics',
    items: [
      { name: 'pandas', icon: 'pandas' },
      { name: 'NumPy', icon: 'numpy' },
      { name: 'Plotly', icon: 'plotly' },
      { name: 'Matplotlib', mono: 'Mpl' },
      { name: 'Seaborn', mono: 'Sns' },
      { name: 'Excel', mono: 'Xl' },
      { name: 'Tableau', mono: 'Tb' },
    ],
    practices: ['Statistical analysis', 'EDA', 'Data visualization'],
  },
  {
    id: 'ml',
    title: 'Machine learning',
    items: [{ name: 'scikit-learn', icon: 'scikitlearn' }],
    practices: ['Classification', 'Regression', 'Random forests'],
  },
  {
    id: 'engineering',
    title: 'Data engineering',
    items: [
      { name: 'PostgreSQL', icon: 'postgresql' },
      { name: 'AWS', detail: 'S3, EC2, Lambda', mono: 'AWS' },
      { name: 'GCP', detail: 'Cloud Run, GCS', icon: 'googlecloud' },
    ],
    practices: ['ETL pipelines', 'Data cleaning', 'Data validation'],
  },
  {
    id: 'building',
    title: 'Product development',
    items: [
      { name: 'React', icon: 'react' },
      { name: 'FastAPI', icon: 'fastapi' },
      { name: 'Vite', icon: 'vite' },
      { name: 'Git', icon: 'git' },
      { name: 'Jupyter', icon: 'jupyter' },
      { name: 'VS Code', mono: 'VS' },
    ],
    practices: ['Product scoping', 'Roadmapping', 'Stakeholder interviews', 'Requirements gathering'],
  },
]
