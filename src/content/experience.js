// Roles and bullets mirror the current résumé (Yra_Climaco_Main_Resume_2027.pdf), plus the Product
// Management Club role, which the résumé does not list yet. `dates` may be left empty; `incoming: true` shows an Incoming tag.
export const experience = [
  {
    id: 'pmc',
    role: 'Business Analyst',
    org: 'Product Management Club, UC San Diego',
    place: 'San Diego, CA',
    dates: '',
    incoming: true,
    current: false,
    summary: 'Joining the EmpowerMed Clinic team for a patient intake and automation initiative.',
    bullets: [
      'Selected as a Business Analyst for UC San Diego’s Product Management Club, and will join the EmpowerMed Clinic team.',
      'Will support client discovery, workflow analysis, product strategy, and data-informed recommendations for a patient intake and automation initiative.',
    ],
    skills: ['Client discovery', 'Workflow analysis', 'Product strategy'],
  },
  {
    id: 'i4ns',
    role: 'National Security Innovation Intern',
    org: 'Innovating for National Security (i4NS)',
    place: 'San Diego, CA',
    dates: 'Sept 2026 – Present',
    current: true,
    summary: 'Discovery and prototyping for a national security problem, with a 5-person interdisciplinary team.',
    bullets: [
      'Conducted 50 stakeholder interviews to identify operational pain points, gather requirements, and inform solution development.',
      'Collaborate with a 5-person interdisciplinary research team to evaluate solution feasibility and translate technical research into actionable insights.',
      'Developed an interactive geospatial prototype using public NOAA magnetic data to visualize coverage and communicate analytical limitations.',
    ],
    skills: ['Stakeholder interviews', 'Requirements gathering', 'Geospatial prototyping'],
  },
  {
    id: 'ds3',
    role: 'Projects Mentor',
    org: 'Data Science Student Society (DS3)',
    place: 'San Diego, CA',
    dates: 'Aug 2026 – Present',
    current: true,
    summary: 'Mentoring student project teams and leading ParkSmart, a campus parking decision platform.',
    bullets: [
      'Mentor student project teams within a 600+ member organization, guiding technical development, analytical methodology, and product design.',
      'Lead ParkSmart, a campus parking decision platform integrating university occupancy data, predictive analytics, and interactive maps.',
      'Provide technical reviews across data preparation, model evaluation, visualization, API integration, and cloud deployment.',
    ],
    skills: ['Mentorship', 'Technical reviews', 'Product design'],
  },
  {
    id: 'cce',
    role: 'Data Science Intern',
    org: 'Center for Community Energy (CCE)',
    place: 'San Diego, CA',
    dates: 'Feb 2026 – June 2026',
    current: false,
    summary: 'Built the data foundation for commercial solar outreach across San Diego County.',
    bullets: [
      'Consolidated public San Diego government datasets into a PostgreSQL database identifying 900+ commercial solar prospects for targeted outreach.',
      'Engineered a SQL ETL pipeline using CTEs, JOINs, CASE WHEN, and UNION ALL to clean and standardize fragmented public records.',
      'Identified data coverage gaps using LEFT JOIN logic, uncovering additional prospects and supporting data-driven outreach strategies.',
    ],
    skills: ['PostgreSQL', 'SQL ETL', 'Data validation'],
  },
]
