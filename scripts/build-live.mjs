// Draws everything that depends on GitHub data: project cards, stats and the contribution skyline.
// Runs every day in .github/workflows/profile.yml. Needs Node 20+ and nothing else.
// By hand: GITHUB_TOKEN=$(gh auth token) npm run live
import path from 'node:path';
import { username, projects, milestones, repoNames, repoHide } from '../profile.config.mjs';
import { ROOT, SANS, MONO, themes, compact, escapeXml, fontFaces, icon, outArrow, panel, round, save, svg } from './svg.mjs';

const out = path.resolve(ROOT, process.argv[2] ?? 'dist');
const token = process.env.GITHUB_TOKEN ?? process.env.GH_TOKEN;
if (!token) throw new Error('Set GITHUB_TOKEN first.');

// ---- data ----

async function github(query, variables) {
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { authorization: `bearer ${token}`, 'content-type': 'application/json', 'user-agent': username },
    body: JSON.stringify({ query, variables }),
  });
  const json = await res.json();
  if (!json.data?.user && !json.data?.repository) throw new Error(`GitHub API: ${res.status} ${JSON.stringify(json.errors ?? json)}`);
  return json.data;
}

async function fetchProfile() {
  const query = `query($login:String!,$cursor:String){user(login:$login){
    pullRequests{totalCount}
    contributionsCollection{contributionCalendar{totalContributions weeks{contributionDays{date weekday contributionCount contributionLevel}}}
      commitContributionsByRepository(maxRepositories:100){contributions{totalCount} repository{name isPrivate}}}
    repositories(first:100,after:$cursor,ownerAffiliations:OWNER,privacy:PUBLIC,isFork:false){
      totalCount pageInfo{hasNextPage endCursor}
      nodes{name stargazerCount primaryLanguage{name}}
    }}}`;
  let user, cursor = null;
  const repos = [];
  do {
    ({ user } = await github(query, { login: username, cursor }));
    repos.push(...user.repositories.nodes);
    cursor = user.repositories.pageInfo.hasNextPage ? user.repositories.pageInfo.endCursor : null;
  } while (cursor);

  // Featured repos that belong to an organization. A missing one only costs its stars.
  const featured = new Map(repos.map((r) => [r.name, r]));
  for (const { owner, repo } of projects.filter((p) => p.owner)) {
    const answer = await github('query($owner:String!,$repo:String!){repository(owner:$owner,name:$repo){name stargazerCount primaryLanguage{name}}}', { owner, repo }).catch(() => null);
    if (answer?.repository) featured.set(repo, answer.repository);
  }

  const { contributionCalendar, commitContributionsByRepository } = user.contributionsCollection;
  const { weeks, totalContributions } = contributionCalendar;
  const work = commitContributionsByRepository
    .filter(({ repository }) => !repository.isPrivate && !repoHide.includes(repository.name))
    .map(({ repository, contributions }) => [repoNames[repository.name] ?? repository.name, contributions.totalCount])
    .sort((x, y) => y[1] - x[1]);
  return {
    repos: featured,
    stars: repos.reduce((sum, r) => sum + r.stargazerCount, 0),
    publicRepos: user.repositories.totalCount,
    pullRequests: user.pullRequests.totalCount,
    contributions: totalContributions,
    weeks: weeks.map((w) => w.contributionDays),
    work,
  };
}

// ---- project cards ----

function drawProject(t, project, repo) {
  const meta = [project.language ?? repo?.primaryLanguage?.name].filter(Boolean);
  const stars = repo?.stargazerCount ? compact(repo.stargazerCount) : null;
  const title = project.title ?? project.repo;
  const star = 'M0.0 -6.5L1.7 -2.3L6.2 -2.0L2.8 0.9L3.8 5.3L0.0 2.9L-3.8 5.3L-2.8 0.9L-6.2 -2.0L-1.7 -2.3Z';
  return svg({
    width: 840, height: 112,
    label: `${title}: ${project.description}`,
    css: `${fontFaces(['regular', 'bold', 'mono'])}
.title{font:600 17px ${SANS};fill:${t.text}}.text{font:400 14.5px ${SANS};fill:${t.soft}}.meta{font:400 12.5px ${MONO};fill:${t.soft}}`,
    body: `${panel(t, 840, 112)}${icon('github', 24, 23, 18, t.text)}<text x="52" y="38" class="title">${escapeXml(title)}</text>${outArrow(806, 26, t.dim)}
<text x="24" y="65" class="text">${escapeXml(project.description)}</text>
${stars === null ? '' : `<path transform="translate(30 85)" d="${star}" fill="${t.accent}"/>`}
<text x="${stars === null ? 24 : 43}" y="90" class="meta">${escapeXml([stars, ...meta].filter((v) => v !== null).join(' · '))}</text>`,
  });
}

// ---- stats ----

function drawStats(t, data, today) {
  const numbers = [
    [data.stars, 'Stars earned'],
    [data.contributions, 'Contributions, last 12 months'],
    [data.pullRequests, 'Pull requests'],
    [data.publicRepos, 'Public repos'],
  ];
  const xs = [32, 212, 476, 660];
  const totals = data.weeks.map((days) => days.reduce((sum, d) => sum + d.contributionCount, 0));
  const top = Math.max(1, ...totals), best = totals.indexOf(top);
  const base = 226, height = 56;
  const px = (i) => round(32 + (i * 776) / Math.max(1, totals.length - 1));
  const py = (v) => round(base - (v / top) * height);
  // Monotone curve: horizontal handles at every point, so it never dips below zero.
  const line = totals.slice(1).reduce((d, v, i) => {
    const mid = round((px(i) + px(i + 1)) / 2);
    return `${d}C${mid} ${py(totals[i])} ${mid} ${py(v)} ${px(i + 1)} ${py(v)}`;
  }, `M${px(0)} ${py(totals[0])}`);
  // One flag per week at most. The best week always gets one.
  const flags = new Map([[best, []]]);
  for (const { date, label } of milestones) {
    const week = data.weeks.findIndex((days) => days.some((d) => d.date === date));
    if (week >= 0) flags.set(week, [...(flags.get(week) ?? []), label]);
  }
  const flagSvg = [...flags].map(([week, labels]) => {
    const text = (week === best ? [...labels, `best week: ${top}`] : labels).join(', ');
    const anchor = px(week) > 700 ? 'end' : px(week) < 140 ? 'start' : 'middle';
    const y = py(totals[week]);
    return `<circle cx="${px(week)}" cy="${y}" r="5" fill="${t.accent}" stroke="${t.card}" stroke-width="2"/><text x="${px(week)}" y="${y - 13}" text-anchor="${anchor}" class="flag">${escapeXml(text)}</text>`;
  }).join('');
  return svg({
    width: 840, height: 250,
    label: `GitHub activity: ${numbers.map(([n, l]) => `${n} ${l.toLowerCase()}`).join('; ')}. Best week: ${top} contributions.`,
    css: `${fontFaces(['regular', 'bold', 'mono'])}
.head{font:400 12px ${MONO};fill:${t.dim}}.big{font:600 36px ${SANS};letter-spacing:-1px;fill:${t.text}}.small{font:400 13px ${SANS};fill:${t.soft}}.flag{font:400 12px ${MONO};fill:${t.text}}
.line{stroke-dasharray:1;animation:draw 2s ease-in-out}@keyframes draw{from{stroke-dashoffset:1}to{stroke-dashoffset:0}}`,
    defs: `<linearGradient id="a" x2="0" y2="1"><stop stop-color="${t.accent}" stop-opacity=".25"/><stop offset="1" stop-color="${t.accent}" stop-opacity="0"/></linearGradient>`,
    body: `${panel(t, 840, 250)}<text x="32" y="38" class="head">Contributions per week</text><text x="808" y="38" text-anchor="end" class="head">Updated ${escapeXml(today)}</text>
${numbers.map(([n, label], i) => `<g class="in" style="animation-delay:${round(i * 0.08)}s"><text x="${xs[i]}" y="94" class="big">${compact(n)}</text><text x="${xs[i]}" y="117" class="small">${label}</text></g>`).join('')}
<path d="M32 ${base + 0.5}H808" stroke="${t.line}"/>
<path d="${line}V${base}H32Z" fill="url(#a)" class="in" style="animation-delay:1s"/>
<path d="${line}" class="line" pathLength="1" fill="none" stroke="${t.accent}" stroke-width="2" stroke-linecap="round"/>
<g class="in" style="animation-delay:1.8s">${flagSvg}</g>`,
  });
}

// ---- the year, built on a football pitch ----

function drawSkyline(t, data) {
  const days = data.weeks.flat();
  const length = data.weeks.length;
  const top = Math.max(1, ...days.map((d) => d.contributionCount));
  const levels = { FIRST_QUARTILE: 0, SECOND_QUARTILE: 1, THIRD_QUARTILE: 2, FOURTH_QUARTILE: 3 };
  const a = 776 / (length + 7), b = a * 0.41, inset = 0.08;
  const ox = 32 + 7 * a, oy = 122;
  // Week and weekday on the pitch -> x and y on the card, `up` pixels above the grass.
  const at = (w, d, up = 0) => [round(ox + (w - d) * a), round(oy + (w + d) * b - up)].join(' ');
  const shape = (...points) => `M${points.map((p) => at(...p)).join('L')}`;

  // Mown in stripes, one per month.
  const starts = [];
  days.forEach(({ date }, i) => {
    if (i === 0 || date.endsWith('-01')) starts.push([Math.floor(i / 7), i % 7, date]);
  });
  const stripes = starts.map(([w, d], i) => {
    const edge = (s) => (s ? [[s[0] + 1, 0], [s[0] + 1, s[1]], [s[0], s[1]], [s[0], 7]] : [[length, 0], [length, 7]]);
    const from = i === 0 ? [[0, 0], [0, 7]] : edge([w, d]);
    const to = edge(starts[i + 1]);
    return `<path fill="${t.grass[i % 2]}" d="${shape(...from, ...to.reverse())}Z"/>`;
  }).join('');
  const months = starts.map(([w, d, date], i) => {
    const from = i === 0 ? 0 : w + (d ? 1 : 0);
    const next = starts[i + 1]?.[0] ?? length;
    if (next - from < 2) return '';
    const [x, y] = at(from + 0.4, 7).split(' ').map(Number);
    const name = new Date(date).toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' });
    return `<text x="${x}" y="${round(y + 17)}" text-anchor="middle" class="month">${name}</text>`;
  }).join('');

  const mid = length / 2;
  const arc = (cw, r, from, to) => Array.from({ length: 25 }, (_, i) => {
    const angle = from + ((to - from) * i) / 24;
    return [cw + r * Math.cos(angle), 3.5 + r * Math.sin(angle)];
  });
  const lines = [
    `${shape([0, 0], [length, 0], [length, 7], [0, 7])}Z`,
    shape([mid, 0], [mid, 7]),
    `${shape(...arc(mid, 1.7, 0, 2 * Math.PI))}Z`,
    shape([0, 1], [4, 1], [4, 6], [0, 6]),
    shape([0, 2.3], [1.5, 2.3], [1.5, 4.7], [0, 4.7]),
    shape([length, 1], [length - 4, 1], [length - 4, 6], [length, 6]),
    shape([length, 2.3], [length - 1.5, 2.3], [length - 1.5, 4.7], [length, 4.7]),
    shape(...arc(2.8, 1.7, -0.79, 0.79)),
    shape(...arc(length - 2.8, 1.7, Math.PI - 0.79, Math.PI + 0.79)),
  ].join('');

  const blocks = data.weeks.map((week, w) => {
    const faces = week.filter((d) => d.contributionCount).map(({ weekday, contributionCount: n, contributionLevel }) => {
      const [roof, left, right] = t.blocks[levels[contributionLevel] ?? 0];
      const up = 5 + 80 * Math.sqrt(n / top); // square root, so one huge day does not flatten the year
      const [w0, w1, d0, d1] = [w + inset, w + 1 - inset, weekday + inset, weekday + 1 - inset];
      return `<path fill="${left}" d="${shape([w0, d1, up], [w1, d1, up], [w1, d1], [w0, d1])}Z"/><path fill="${right}" d="${shape([w1, d1, up], [w1, d0, up], [w1, d0], [w1, d1])}Z"/><path fill="${roof}" d="${shape([w0, d0, up], [w1, d0, up], [w1, d1, up], [w0, d1, up])}Z"/>`;
    }).join('');
    return faces && `<g class="in" style="animation-delay:${round(0.2 + w * 0.02)}s">${faces}</g>`;
  }).join('');

  let streak = 0, longest = 0;
  for (const d of days) longest = Math.max(longest, (streak = d.contributionCount ? streak + 1 : 0));
  const bestDay = days.find((d) => d.contributionCount === top);
  const when = bestDay ? new Date(bestDay.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }) : '';
  const facts = [
    [`${longest} ${longest === 1 ? 'day' : 'days'}`, 'Longest streak'],
    [String(days.filter((d) => d.contributionCount).length), 'Active days'],
    [String(top), `Best day, ${when}`],
  ];

  const work = data.work.slice(0, 5);
  const most = Math.max(1, ...work.map(([, n]) => n));
  const clip = (name) => (name.length > 13 ? `${name.slice(0, 12)}…` : name);
  const H = 478, ly = H - 24 - work.length * 22;
  return svg({
    width: 840, height: H,
    label: `The last year as a football pitch, one block per day. ${facts.map(([v, l]) => `${l}: ${v}`).join('. ')}. Commits by project: ${work.map(([n, c]) => `${n} ${c}`).join(', ')}.`,
    css: `${fontFaces(['regular', 'bold', 'mono'])}
.head{font:400 12px ${MONO};fill:${t.dim}}.big{font:600 24px ${SANS};letter-spacing:-.5px;fill:${t.text}}.small{font:400 13px ${SANS};fill:${t.soft}}.num{font:400 12px ${MONO};fill:${t.soft}}.month{font:400 11px ${MONO};fill:${t.dim}}`,
    body: `${panel(t, 840, H)}<text x="32" y="38" class="head">One block per day, last 12 months</text>
${stripes}<path d="${lines}" fill="none" stroke="${t.chalk}" stroke-width="1.2" stroke-linejoin="round"/>${months}${blocks}
${facts.map(([value, label], i) => `<text x="${[456, 588, 690][i]}" y="90" class="big">${value}</text><text x="${[456, 588, 690][i]}" y="111" class="small">${label}</text>`).join('')}
${work.length ? `<text x="32" y="${ly - 14}" class="head">Where the work went, in commits</text>` : ''}
${work.map(([name, n], i) => {
      const y = ly + i * 22 + 10, w = round(Math.max(3, (n / most) * 110));
      return `<text x="32" y="${y}" class="small">${escapeXml(clip(name))}</text><rect x="122" y="${y - 8}" width="${w}" height="7" rx="2" fill="${t.accent}"/><text x="${round(122 + w + 8)}" y="${y}" class="num">${n}</text>`;
    }).join('')}`,
  });
}

const data = await fetchProfile();
const today = new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'America/Argentina/Buenos_Aires' });
for (const t of themes) {
  save(path.join(out, `stats-${t.id}.svg`), drawStats(t, data, today));
  save(path.join(out, `skyline-${t.id}.svg`), drawSkyline(t, data));
  for (const project of projects) {
    const repo = data.repos.get(project.repo);
    if (!repo) console.warn(`::warning::"${project.repo}" was not found as a public repo. Renamed? Its card has no stars.`);
    save(path.join(out, `project-${project.repo.toLowerCase()}-${t.id}.svg`), drawProject(t, project, repo));
  }
}
