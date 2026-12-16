// Draws everything that depends on GitHub data: project cards, stats and the contribution skyline.
// Runs every day in .github/workflows/profile.yml. Needs Node 20+ and nothing else.
// By hand: GITHUB_TOKEN=$(gh auth token) npm run live
import path from 'node:path';
import { username, projects, languagesExclude } from '../profile.config.mjs';
import { ROOT, SANS, MONO, themes, compact, escapeXml, fontFaces, icon, outArrow, panel, round, save, svg } from './svg.mjs';

const out = path.resolve(ROOT, process.argv[2] ?? 'dist');
const token = process.env.GITHUB_TOKEN ?? process.env.GH_TOKEN;
if (!token) throw new Error('Set GITHUB_TOKEN first.');

// ---- data ----

async function fetchProfile() {
  const query = `query($login:String!,$cursor:String){user(login:$login){
    pullRequests{totalCount}
    contributionsCollection{contributionCalendar{totalContributions weeks{contributionDays{date weekday contributionCount contributionLevel}}}}
    repositories(first:100,after:$cursor,ownerAffiliations:OWNER,privacy:PUBLIC,isFork:false){
      totalCount pageInfo{hasNextPage endCursor}
      nodes{name stargazerCount primaryLanguage{name} languages(first:20,orderBy:{field:SIZE,direction:DESC}){edges{size node{name}}}}
    }}}`;
  let user, cursor = null;
  const repos = [];
  do {
    const res = await fetch('https://api.github.com/graphql', {
      method: 'POST',
      headers: { authorization: `bearer ${token}`, 'content-type': 'application/json', 'user-agent': username },
      body: JSON.stringify({ query, variables: { login: username, cursor } }),
    });
    const json = await res.json();
    if (!json.data?.user) throw new Error(`GitHub API: ${res.status} ${JSON.stringify(json.errors ?? json)}`);
    user = json.data.user;
    repos.push(...user.repositories.nodes);
    cursor = user.repositories.pageInfo.hasNextPage ? user.repositories.pageInfo.endCursor : null;
  } while (cursor);

  const { weeks, totalContributions } = user.contributionsCollection.contributionCalendar;
  const sizes = {};
  for (const repo of repos) {
    if (languagesExclude.includes(repo.name)) continue;
    for (const { size, node } of repo.languages.edges) sizes[node.name] = (sizes[node.name] ?? 0) + size;
  }
  const bytes = Object.values(sizes).reduce((a, b) => a + b, 0) || 1;
  return {
    repos: new Map(repos.map((r) => [r.name, r])),
    stars: repos.reduce((sum, r) => sum + r.stargazerCount, 0),
    publicRepos: user.repositories.totalCount,
    pullRequests: user.pullRequests.totalCount,
    contributions: totalContributions,
    weeks: weeks.map((w) => w.contributionDays),
    languages: Object.entries(sizes).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([name, size]) => [name, (size / bytes) * 100]),
  };
}

// ---- project cards ----

function drawProject(t, project, repo) {
  const meta = [project.language ?? repo?.primaryLanguage?.name].filter(Boolean);
  const stars = repo ? compact(repo.stargazerCount) : null;
  const star = 'M0.0 -6.5L1.7 -2.3L6.2 -2.0L2.8 0.9L3.8 5.3L0.0 2.9L-3.8 5.3L-2.8 0.9L-6.2 -2.0L-1.7 -2.3Z';
  return svg({
    width: 840, height: 112,
    label: `${project.repo}: ${project.description}`,
    css: `${fontFaces(['regular', 'bold', 'mono'])}
.title{font:600 17px ${SANS};fill:${t.text}}.text{font:400 14.5px ${SANS};fill:${t.soft}}.meta{font:400 12.5px ${MONO};fill:${t.soft}}`,
    body: `${panel(t, 840, 112)}${icon('github', 24, 23, 18, t.text)}<text x="52" y="38" class="title">${escapeXml(project.repo)}</text>${outArrow(806, 26, t.dim)}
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
  const anchor = px(best) > 700 ? 'end' : px(best) < 140 ? 'start' : 'middle';
  return svg({
    width: 840, height: 250,
    label: `GitHub activity: ${numbers.map(([n, l]) => `${n} ${l.toLowerCase()}`).join('; ')}. Best week: ${top} contributions.`,
    css: `${fontFaces(['regular', 'bold', 'mono'])}
.head{font:400 12px ${MONO};fill:${t.dim}}.big{font:600 36px ${SANS};letter-spacing:-1px;fill:${t.text}}.small{font:400 13px ${SANS};fill:${t.soft}}
.line{stroke-dasharray:1;animation:draw 2s ease-in-out}@keyframes draw{from{stroke-dashoffset:1}to{stroke-dashoffset:0}}`,
    defs: `<linearGradient id="a" x2="0" y2="1"><stop stop-color="${t.accent}" stop-opacity=".25"/><stop offset="1" stop-color="${t.accent}" stop-opacity="0"/></linearGradient>`,
    body: `${panel(t, 840, 250)}<text x="32" y="38" class="head">Contributions per week</text><text x="808" y="38" text-anchor="end" class="head">Updated ${escapeXml(today)}</text>
${numbers.map(([n, label], i) => `<g class="in" style="animation-delay:${round(i * 0.08)}s"><text x="${xs[i]}" y="94" class="big">${compact(n)}</text><text x="${xs[i]}" y="117" class="small">${label}</text></g>`).join('')}
<path d="M32 ${base + 0.5}H808" stroke="${t.line}"/>
<path d="${line}V${base}H32Z" fill="url(#a)" class="in" style="animation-delay:1s"/>
<path d="${line}" class="line" pathLength="1" fill="none" stroke="${t.accent}" stroke-width="2" stroke-linecap="round"/>
<g class="in" style="animation-delay:1.8s"><circle cx="${px(best)}" cy="${py(top)}" r="5" fill="${t.accent}" stroke="${t.card}" stroke-width="2"/><text x="${px(best)}" y="${py(top) - 14}" text-anchor="${anchor}" class="head">best week: ${top}</text></g>`,
  });
}

// ---- contribution skyline ----

function drawSkyline(t, data) {
  const days = data.weeks.flat();
  const top = Math.max(1, ...days.map((d) => d.contributionCount));
  const levels = { NONE: 0, FIRST_QUARTILE: 1, SECOND_QUARTILE: 2, THIRD_QUARTILE: 3, FOURTH_QUARTILE: 4 };
  const a = 776 / (data.weeks.length + 7), b = a * 0.41, inset = 0.08;
  const ox = 32 + 7 * a, oy = 122;
  const point = (w, d, up = 0) => `${round(ox + (w - d) * a)} ${round(oy + (w + d) * b - up)}`;

  const city = data.weeks.map((week, w) => `<g class="in" style="animation-delay:${round(w * 0.02)}s">${week.map(({ weekday, contributionCount: n, contributionLevel }) => {
    const [roof, left, right] = t.blocks[levels[contributionLevel]];
    const up = n ? 5 + 80 * Math.sqrt(n / top) : 1.5; // square root, so one huge day does not flatten the year
    const [w0, w1, d0, d1] = [w + inset, w + 1 - inset, weekday + inset, weekday + 1 - inset];
    return `<path fill="${left}" d="M${point(w0, d1, up)}L${point(w1, d1, up)}L${point(w1, d1)}L${point(w0, d1)}Z"/><path fill="${right}" d="M${point(w1, d1, up)}L${point(w1, d0, up)}L${point(w1, d0)}L${point(w1, d1)}Z"/><path fill="${roof}" d="M${point(w0, d0, up)}L${point(w1, d0, up)}L${point(w1, d1, up)}L${point(w0, d1, up)}Z"/>`;
  }).join('')}</g>`).join('');

  let streak = 0, longest = 0;
  for (const d of days) longest = Math.max(longest, (streak = d.contributionCount ? streak + 1 : 0));
  const bestDay = days.find((d) => d.contributionCount === top);
  const when = bestDay ? new Date(bestDay.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }) : '';
  const facts = [
    [`${longest} ${longest === 1 ? 'day' : 'days'}`, 'Longest streak'],
    [String(days.filter((d) => d.contributionCount).length), 'Active days'],
    [String(top), `Best day, ${when}`],
  ];
  const widest = Math.max(1, ...data.languages.map(([, pct]) => pct));
  const H = 452, ly = H - 24 - data.languages.length * 22;
  return svg({
    width: 840, height: H,
    label: `Contribution skyline for the last year. ${facts.map(([v, l]) => `${l}: ${v}`).join('. ')}. Languages: ${data.languages.map(([n, p]) => `${n} ${p.toFixed(0)}%`).join(', ')}.`,
    css: `${fontFaces(['regular', 'bold', 'mono'])}
.head{font:400 12px ${MONO};fill:${t.dim}}.big{font:600 24px ${SANS};letter-spacing:-.5px;fill:${t.text}}.small{font:400 13px ${SANS};fill:${t.soft}}.num{font:400 12px ${MONO};fill:${t.soft}}`,
    body: `${panel(t, 840, H)}<text x="32" y="38" class="head">One block per day, last 12 months</text>${city}
${facts.map(([value, label], i) => `<text x="${[456, 588, 690][i]}" y="90" class="big">${value}</text><text x="${[456, 588, 690][i]}" y="111" class="small">${label}</text>`).join('')}
<text x="32" y="${ly - 14}" class="head">Languages</text>
${data.languages.map(([name, pct], i) => {
      const y = ly + i * 22 + 10;
      return `<text x="32" y="${y}" class="small">${escapeXml(name)}</text><rect x="122" y="${y - 8}" width="${round(Math.max(3, (pct / widest) * 110))}" height="7" rx="2" fill="${t.accent}"/><text x="${round(122 + Math.max(3, (pct / widest) * 110) + 8)}" y="${y}" class="num">${pct < 1 ? '<1' : pct.toFixed(0)}%</text>`.replace('<1%', '&lt;1%');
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
    if (!repo) console.warn(`::warning::"${project.repo}" is not a public repo of ${username}. Renamed? Its card has no stars.`);
    save(path.join(out, `project-${project.repo.toLowerCase()}-${t.id}.svg`), drawProject(t, project, repo));
  }
}
