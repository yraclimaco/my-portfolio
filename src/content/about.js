// About: background and goals. Skills live in content/skills.js and hobbies in content/beyond.js.

// The main introduction, shown once (on About). Same words as profile.intro, split for reading.
export const about = {
  paragraphs: [
    'I like figuring out why people do what they do, and using data to understand it.',
    'I’m a third-year Data Science student at UC San Diego, minoring in Business Analytics. I’m particularly interested in how people discover, engage with, and find value in digital products, from the games they play to the content they consume.',
    'My goal is to turn those insights into better product experiences and smarter business decisions.',
  ],
}

// Interests and aspirations (not claims of expertise), shown as three board-game tiles.
export const interests = [
  { id: 'analytics', icon: 'chart', title: 'Product Analytics', text: 'Consumer behavior, engagement & experimentation' },
  { id: 'consumer', icon: 'phone', title: 'Consumer Technology', text: 'Digital products, growth & monetization' },
  { id: 'entertainment', icon: 'gamepad', title: 'Digital Entertainment', text: 'Gaming, streaming & creator economy' },
]

export const certification = {
  name: 'AWS Certified Cloud Practitioner',
  issuer: 'Amazon Web Services',
  date: 'August 2026',
}

// Campus involvement: the community side. Accomplishments live in Experience and the case studies.
export const involvement = [
  {
    id: 'ds3',
    title: 'Data Science Student Society',
    logo: '/experience/ds3.webp',
    meta: 'Project Lead',
    text: 'Mentoring student teams through end-to-end data projects, from defining meaningful problems to building and presenting data-driven solutions.',
    link: { label: 'DS3 role in Experience', to: '/experience#ds3' },
  },
  {
    id: 'pmc',
    title: 'Product Management Club',
    logo: '/experience/pmc.webp',
    meta: 'Incoming Business Analyst, starting January 2027',
    text: 'Will explore product strategy, user research, and data-informed decision-making through hands-on client projects.',
    link: { label: 'Role in Experience', to: '/experience#pmc' },
  },
  {
    id: 'bjj',
    title: 'UCSD BJJ Club',
    logo: '/experience/bjj.webp',
    text: 'Continuing over a decade of Brazilian Jiu-Jitsu through training and the campus grappling community.',
    link: { label: 'More in Beyond Data', to: '/beyond-data#bjj' },
  },
]
