// Draws everything that depends on GitHub data: project cards, stats and the contribution skyline.
// Runs every day in .github/workflows/profile.yml. Needs Node 20+ and nothing else.
// By hand: GITHUB_TOKEN=$(gh auth token) npm run live
import path from 'node:path';
import { username, projects, milestones, repoNames, repoHide, contributionNames, contributionTexts } from '../profile.config.mjs';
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
  if (!json.data?.user && !json.data?.repository && !json.data?.search) throw new Error(`GitHub API: ${res.status} ${JSON.stringify(json.errors ?? json)}`);
  return json.data;
}

async function fetchProfile() {
  const query = `query($login:String!,$cursor:String){user(login:$login){
    createdAt
    pullRequests{totalCount}
    contributionsCollection{contributionYears contributionCalendar{totalContributions weeks{contributionDays{date weekday contributionCount contributionLevel}}}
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

  const { contributionYears, contributionCalendar, commitContributionsByRepository } = user.contributionsCollection;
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
    joined: user.createdAt.slice(0, 10),
    seasons: await fetchSeasons(contributionYears),
    merged: await fetchMerged(),
  };
}

// Pull requests merged into projects that are not mine or my team's, newest first.
async function fetchMerged() {
  const mine = [username, ...projects.map((p) => p.owner).filter(Boolean)];
  const { search } = await github(
    'query($q:String!){search(query:$q,type:ISSUE,first:100){nodes{... on PullRequest{number title mergedAt repository{name nameWithOwner stargazerCount}}}}}',
    { q: `author:${username} is:pr is:merged is:public ${mine.map((owner) => `-user:${owner}`).join(' ')}` },
  );
  if (!search?.nodes.length) throw new Error('No merged pull requests found. Keeping the images from the last run.');
  return search.nodes
    .map(({ number, title, mergedAt, repository: repo }) => ({
      number, mergedAt,
      project: contributionNames[repo.nameWithOwner] ?? repo.name,
      stars: repo.stargazerCount,
      // "fix(scope): do this" reads better as "Do this".
      text: contributionTexts[`${repo.nameWithOwner}#${number}`] ?? title.replace(/^\w+(\([^)]*\))?!?:\s*/, '').replace(/^./, (c) => c.toUpperCase()),
    }))
    .sort((x, y) => y.mergedAt.localeCompare(x.mergedAt));
}

// Every year on GitHub, day by day. Four at most, so the pitches stay readable.
async function fetchSeasons(allYears) {
  const now = new Date();
  const years = [...allYears].sort().slice(-4);
  const season = (y) => `y${y}:contributionsCollection(from:"${y}-01-01T00:00:00Z",to:"${y === now.getUTCFullYear() ? now.toISOString() : `${y}-12-31T23:59:59Z`}"){contributionCalendar{totalContributions weeks{contributionDays{date weekday contributionCount}}}}`;
  const { user } = await github(`query($login:String!){user(login:$login){${years.map(season).join(' ')}}}`, { login: username });
  return years.map((year) => {
    const { totalContributions, weeks } = user[`y${year}`].contributionCalendar;
    return { year, total: totalContributions, days: weeks.flatMap((w) => w.contributionDays).filter((d) => d.date.startsWith(year)) };
  });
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

// ---- pull requests merged elsewhere: passes from the left back, and the match sheet ----

function drawContributions(t, merged, today) {
  const ROWS = 6;
  const zone = { timeZone: 'America/Argentina/Buenos_Aires' };
  const yearOf = (date) => new Date(date).toLocaleDateString('en-US', { year: 'numeric', ...zone });
  const when = (date) => new Date(date).toLocaleDateString('en-US', { month: 'short', ...(today.endsWith(yearOf(date)) ? { day: 'numeric' } : { year: 'numeric' }), ...zone });
  const clip = (s, n) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
  // Octicons git-merge, MIT.
  const mergeIcon = (x, y, size) => `<path transform="translate(${round(x)} ${y}) scale(${size / 16})" fill="${t.accent}" d="M5.45 5.154A4.25 4.25 0 0 0 9.25 7.5h1.378a2.251 2.251 0 1 1 0 1.5H9.25A5.734 5.734 0 0 1 5 7.123v3.505a2.25 2.25 0 1 1-1.5 0V5.372a2.25 2.25 0 1 1 1.95-.218ZM4.25 13.5a.75.75 0 1 0 0-1.5.75.75 0 0 0 0 1.5Zm8.5-4.5a.75.75 0 1 0 0-1.5.75.75 0 0 0 0 1.5ZM5 3.25a.75.75 0 1 0 0 .005V3.25Z"/>`;

  // The pitch. One player per project, so two pull requests to the same one share a pass.
  const [x0, x1, y0, y1] = [32, 808, 62, 298];
  const mid = (x0 + x1) / 2, cy = (y0 + y1) / 2, stripe = (x1 - x0) / 8;
  const grass = Array.from({ length: 8 }, (_, i) => `<rect x="${x0 + i * stripe}" y="${y0}" width="${stripe}" height="${y1 - y0}" fill="${t.grass[i % 2]}"/>`).join('');
  const box = (x, s) => `M${x} ${cy - 72}h${s * 92}v144h${-s * 92}M${x} ${cy - 34}h${s * 36}v68h${-s * 36}M${x + s * 92} ${cy - 26}a40 40 0 0 ${s > 0 ? 1 : 0} 0 52`;
  const chalk = `M${x0} ${y0}H${x1}V${y1}H${x0}ZM${mid} ${y0}V${y1}M${mid - 44} ${cy}a44 44 0 1 0 88 0a44 44 0 1 0-88 0${box(x0, 1)}${box(x1, -1)}`;

  const byProject = new Map();
  for (const pr of merged) byProject.set(pr.project, [...(byProject.get(pr.project) ?? []), pr]);
  const spots = [[520, 104], [545, 254], [500, 180], [282, 262], [300, 110], [262, 190]];
  const [mx, my] = [124, 112];
  const team = [...byProject].slice(0, spots.length);
  const loop = team.length * 2.6; // seconds until every project has received the ball
  const passes = team.map(([project, prs], i) => {
    const [x, y] = spots[i];
    const bend = (x - mx) * (y < my + 20 ? -0.17 : 0.09);
    const path = `M${mx} ${my}Q${round((mx + x) / 2)} ${round((my + y) / 2 + bend)} ${x} ${y}`;
    const at = (k) => Math.min(1, (i + k) / team.length).toFixed(4);
    const timing = `dur="${round(loop)}s" begin="1.2s" repeatCount="indefinite"`;
    const detail = prs.length > 1 ? `${prs.length} pull requests` : `#${prs[0].number}`;
    return {
      line: `<path d="${path}" fill="none" stroke="${t.accent}" stroke-width="1.8" stroke-linecap="round" stroke-dasharray="7 6" opacity=".7"/>`,
      player: `<g class="in" style="animation-delay:${round(0.3 + i * 0.15)}s"><circle cx="${x}" cy="${y}" r="15" fill="${t.card}" stroke="${t.accent}" stroke-width="1.8"/>${mergeIcon(x - 7.5, y - 7.5, 15)}<text x="${x + 26}" y="${y - 1}" class="flag">${escapeXml(clip(project, 17))}</text><text x="${x + 26}" y="${y + 16}" class="pass">${detail}</text></g>`,
      ball: `<circle r="5" fill="${t.text}" opacity="0"><animateMotion ${timing} calcMode="linear" keyPoints="0;0;1;1" keyTimes="0;${at(0)};${at(0.62)};1" path="${path}"/><animate attributeName="opacity" ${timing} calcMode="discrete" keyTimes="0;${at(0.001)};${at(0.62)}" values="0;1;0"/></circle><circle cx="${x}" cy="${y}" r="15" fill="none" stroke="${t.accent}" stroke-width="2" opacity="0"><animate attributeName="r" ${timing} keyTimes="0;${at(0.62)};${at(0.95)};1" values="15;15;32;32"/><animate attributeName="opacity" ${timing} keyTimes="0;${at(0.62)};${at(0.63)};${at(0.95)};1" values="0;0;.9;0;0"/></circle>`,
    };
  });

  // The match sheet.
  const list = merged.slice(0, ROWS), rest = merged.length - list.length;
  const ROW = 62, top = y1 + 14, H = top + list.length * ROW + (rest ? 38 : 12);
  const sheet = list.map((pr, i) => {
    const y = top + i * ROW, number = `#${pr.number}`;
    return `${i ? `<path d="M32 ${y + 0.5}H808" stroke="${t.line}"/>` : ''}${i < list.length - 1 ? `<path d="M126 ${y + 34}V${y + ROW + 20}" stroke="${t.line}" stroke-width="1.5"/>` : ''}<g class="in" style="animation-delay:${round(0.5 + i * 0.12)}s"><text x="32" y="${y + 31}" class="meta">${when(pr.mergedAt)}</text><circle cx="126" cy="${y + 27}" r="5" fill="${t.accent}" stroke="${t.card}" stroke-width="2"/><text x="152" y="${y + 29}" class="title">${escapeXml(clip(pr.project, 40))}</text><text x="152" y="${y + 49}" class="text">${escapeXml(clip(pr.text, 76))}</text>${mergeIcon(784 - number.length * 7.5, y + 18, 15)}<text x="808" y="${y + 31}" text-anchor="end" class="meta">${number}</text><text x="808" y="${y + 49}" text-anchor="end" class="head">${compact(pr.stars)} ${pr.stars === 1 ? 'star' : 'stars'}</text></g>`;
  }).join('');

  return svg({
    width: 840, height: H,
    label: `Pull requests merged into other projects. ${list.map((pr) => `${pr.project}, number ${pr.number}: ${pr.text}`).join(' ')}`,
    css: `${fontFaces(['regular', 'bold', 'mono'])}
.head{font:400 12px ${MONO};fill:${t.dim}}.title{font:600 17px ${SANS};fill:${t.text}}.text{font:400 14px ${SANS};fill:${t.soft}}.meta{font:400 12.5px ${MONO};fill:${t.soft}}
.flag,.pass{paint-order:stroke;stroke:${t.grass[0]};stroke-width:4px;stroke-linejoin:round}.flag{font:600 15px ${SANS};fill:${t.text}}.pass{font:400 12.5px ${MONO};fill:${t.soft}}.shirt{font:600 12px ${SANS};fill:${t.card}}`,
    body: `${panel(t, 840, H)}<text x="32" y="38" class="head">Pull requests merged into other projects</text><text x="808" y="38" text-anchor="end" class="head">Updated ${escapeXml(today)}</text>
${grass}<path d="${chalk}" fill="none" stroke="${t.chalk}" stroke-width="1.2" stroke-linejoin="round"/>${passes.map((p) => p.line).join('')}${passes.map((p) => p.player).join('')}
<circle cx="${mx}" cy="${my}" r="15" fill="${t.accent}"/><text x="${mx}" y="${my + 4.5}" text-anchor="middle" class="shirt">LB</text><text x="${mx}" y="${my - 23}" text-anchor="middle" class="flag">${username}</text><g class="moving">${passes.map((p) => p.ball).join('')}</g>
${sheet}${rest ? `<path d="M32 ${H - 37.5}H808" stroke="${t.line}"/><text x="808" y="${H - 14}" text-anchor="end" class="head">and ${rest} more</text>` : ''}`,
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
<g class="in" style="animation-delay:1.8s">${flagSvg}</g>
<g class="moving"><path d="${line}" pathLength="1" fill="none" stroke="${t.text}" stroke-width="2.5" stroke-linecap="round" stroke-dasharray=".05 2" stroke-dashoffset=".06"><animate attributeName="stroke-dashoffset" begin="3s" dur="8s" repeatCount="indefinite" keyTimes="0;.75;1" values=".05;-.95;-1.1"/></path>
<circle r="4.5" fill="${t.text}" opacity="0"><animateMotion begin="3s" dur="8s" repeatCount="indefinite" calcMode="linear" keyPoints="0;1;1" keyTimes="0;.75;1" path="${line}"/><animate attributeName="opacity" begin="3s" dur="8s" repeatCount="indefinite" keyTimes="0;.02;.74;.78;1" values="0;1;1;0;0"/></circle>
<circle cx="${px(best)}" cy="${py(top)}" r="5" fill="none" stroke="${t.accent}" stroke-width="2" opacity="0"><animate attributeName="r" begin="3s" dur="2.6s" repeatCount="indefinite" values="5;16"/><animate attributeName="opacity" begin="3s" dur="2.6s" repeatCount="indefinite" values=".8;0"/></circle></g>`,
  });
}

// ---- movement shared by the pitches ----

// Blocks grow out of the grass once. Then, every CYCLE seconds, a Mexican wave runs through the weeks.
const CYCLE = 14;
const pitchMoves = `
.block{transform-box:fill-box;transform-origin:50% 100%;animation:grow .7s cubic-bezier(.2,1.3,.4,1) backwards}
@keyframes grow{from{transform:scaleY(0)}}
.wave{animation:wave ${CYCLE}s ease-in-out infinite}
@keyframes wave{0%,7%,100%{transform:none}3.5%{transform:translateY(-11px)}}
.cloth{transform-box:fill-box;animation:cloth .9s ease-in-out infinite alternate}
@keyframes cloth{from{transform:none}to{transform:scaleX(.72) skewY(7deg)}}
.lit{opacity:0;animation:lit ${CYCLE}s linear infinite}
@keyframes lit{0%,9%,100%{opacity:0}2%{opacity:.95}}
.bar{transform-box:fill-box;transform-origin:0 50%;animation:bar .9s ease-out backwards}
@keyframes bar{from{transform:scaleX(0)}}`;
const wave = (w, lane, faces) => `<g class="wave" style="animation-delay:${round(3.5 + lane * 0.35 + w * 0.06)}s">${faces}</g>`;
const block = (w, lane, faces) => `<g class="block" style="animation-delay:${round(0.1 + lane * 0.4 + w * 0.03)}s">${faces}</g>`;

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
      return block(w, 0, `<path fill="${left}" d="${shape([w0, d1, up], [w1, d1, up], [w1, d1], [w0, d1])}Z"/><path fill="${right}" d="${shape([w1, d1, up], [w1, d0, up], [w1, d0], [w1, d1])}Z"/><path fill="${roof}" d="${shape([w0, d0, up], [w1, d0, up], [w1, d1, up], [w0, d1, up])}Z"/>`);
    }).join('');
    return faces && wave(w, 0, faces);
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
.head{font:400 12px ${MONO};fill:${t.dim}}.big{font:600 24px ${SANS};letter-spacing:-.5px;fill:${t.text}}.small{font:400 13px ${SANS};fill:${t.soft}}.num{font:400 12px ${MONO};fill:${t.soft}}.month{font:400 11px ${MONO};fill:${t.dim}}${pitchMoves}`,
    body: `${panel(t, 840, H)}<text x="32" y="38" class="head">One block per day, last 12 months</text>
${stripes}<path d="${lines}" fill="none" stroke="${t.chalk}" stroke-width="1.2" stroke-linejoin="round"/>${months}${blocks}
${facts.map(([value, label], i) => `<text x="${[456, 588, 690][i]}" y="90" class="big">${value}</text><text x="${[456, 588, 690][i]}" y="111" class="small">${label}</text>`).join('')}
${work.length ? `<text x="32" y="${ly - 14}" class="head">Where the work went, in commits</text>` : ''}
${work.map(([name, n], i) => {
      const y = ly + i * 22 + 10, w = round(Math.max(3, (n / most) * 110));
      return `<text x="32" y="${y}" class="small">${escapeXml(clip(name))}</text><rect x="122" y="${y - 8}" width="${w}" height="7" rx="2" fill="${t.accent}" class="bar" style="animation-delay:${round(1 + i * 0.12)}s"/><text x="${round(122 + w + 8)}" y="${y}" class="num">${n}</text>`;
    }).join('')}`,
  });
}

// ---- season by season: every year is a football pitch ----

function drawSeasons(t, { seasons, joined }) {
  const LENGTH = 53, LANE = 10.6; // weeks in a pitch, and days from one pitch to the next
  const depth = 7 + LANE * (seasons.length - 1);
  const a = 776 / (LENGTH + depth), b = a * 0.42, inset = 0.08;
  const ox = 32 + depth * a, oy = 124;
  // Week and day on the ground -> x and y on the card, `up` pixels above the grass.
  const at = (w, d, up = 0) => [round(ox + (w - d) * a), round(oy + (w + d) * b - up)];
  const shape = (...points) => `M${points.map((p) => at(...p).join(' ')).join('L')}`;

  const counts = seasons.flatMap((s) => s.days.map((d) => d.contributionCount)).filter(Boolean).sort((x, y) => x - y);
  const top = counts.at(-1);
  const level = (n) => [0.25, 0.5, 0.75].filter((q) => n > counts[Math.floor(q * (counts.length - 1))]).length;
  const rise = (n) => 5 + 76 * Math.sqrt(n / top); // square root, so one huge day does not flatten the rest

  const arc = (cw, cd, from, to) => Array.from({ length: 25 }, (_, i) => {
    const angle = from + ((to - from) * i) / 24;
    return [cw + 1.7 * Math.cos(angle), cd + 1.7 * Math.sin(angle)];
  });

  const all = seasons.flatMap((s) => s.days);
  let streak = { length: 0, dates: [] }, run = [];
  for (const d of all) {
    run = d.contributionCount ? [...run, d.date] : [];
    if (run.length > streak.length) streak = { length: run.length, from: run[0], to: run.at(-1), dates: run };
  }

  let months = '';
  const pitches = seasons.map(({ year, days, total }, lane) => {
    const o = lane * LANE, end = LENGTH, mid = LENGTH / 2;
    const shift = new Date(Date.UTC(year, 0, 1)).getUTCDay();
    const week = (date) => Math.floor(((Date.parse(date) - Date.UTC(year, 0, 1)) / 864e5 + shift) / 7);
    const edges = Array.from({ length: 13 }, (_, m) => (m === 12 ? end : (Date.UTC(year, m, 1) - Date.UTC(year, 0, 1)) / 864e5 / 7 + (m ? shift / 7 : 0)));

    const grass = edges.slice(1).map((to, m) =>
      `<path fill="${t.grass[m % 2]}" d="${shape([edges[m], o], [to, o], [to, o + 7], [edges[m], o + 7])}Z"/>`).join('');
    const chalk = [
      `${shape([0, o], [end, o], [end, o + 7], [0, o + 7])}Z`,
      shape([mid, o], [mid, o + 7]),
      `${shape(...arc(mid, o + 3.5, 0, 2 * Math.PI))}Z`,
      shape([0, o + 1], [4, o + 1], [4, o + 6], [0, o + 6]),
      shape([0, o + 2.3], [1.5, o + 2.3], [1.5, o + 4.7], [0, o + 4.7]),
      shape([end, o + 1], [end - 4, o + 1], [end - 4, o + 6], [end, o + 6]),
      shape([end, o + 2.3], [end - 1.5, o + 2.3], [end - 1.5, o + 4.7], [end, o + 4.7]),
    ].join('');
    // The year is painted on the ground, along the far touchline.
    const paint = `<text transform="matrix(${round(a)} ${round(b)} ${-round(a)} ${round(b)} ${at(0.5, o - 0.8).join(' ')})" font-size="3.1" class="paint">${year}</text>`;
    const [cornerX, cornerY] = at(end, o + 7);
    const count = `<text x="${round(cornerX + 12)}" y="${round(cornerY + 25)}" text-anchor="middle" class="small"><tspan class="count">${total.toLocaleString('en-US')}</tspan> in ${year}</text>`;

    if (lane === seasons.length - 1) {
      months = edges.slice(0, 12).map((from, m) => {
        const [x, y] = at((from + edges[m + 1]) / 2, o + 7);
        return `<text x="${x - 6}" y="${y + 17}" text-anchor="middle" class="month">${new Date(Date.UTC(year, m, 1)).toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' })}</text>`;
      }).join('');
    }

    const weeks = new Map();
    for (const { date, weekday, contributionCount: n } of days) {
      if (!n) continue;
      const w = week(date), d = o + weekday, up = rise(n);
      const [roof, left, right] = t.blocks[level(n)];
      const [w0, w1, d0, d1] = [w + inset, w + 1 - inset, d + inset, d + 1 - inset];
      // The days of the longest streak light up one after the other.
      const roofShape = `${shape([w0, d0, up], [w1, d0, up], [w1, d1, up], [w0, d1, up])}Z`;
      const turn = streak.dates.indexOf(date);
      const lit = turn < 0 ? '' : `<path class="lit" style="animation-delay:${round(10 + turn * 0.07)}s" fill="${t.text}" d="${roofShape}"/>`;
      weeks.set(w, (weeks.get(w) ?? '') + block(w, lane, `<path fill="${left}" d="${shape([w0, d1, up], [w1, d1, up], [w1, d1], [w0, d1])}Z"/><path fill="${right}" d="${shape([w1, d1, up], [w1, d0, up], [w1, d0], [w1, d1])}Z"/><path fill="${roof}" d="${roofShape}"/>${lit}`));
    }
    const blocks = [...weeks].sort((x, y) => x[0] - y[0]).map(([w, faces]) => wave(w, lane, faces)).join('');

    // Corner flags: the day the account was created and the projects that came out that year.
    const pins = [{ date: joined, label: 'Joined GitHub' }, ...milestones].filter((m) => m.date.startsWith(year)).map((m) => {
      const n = days.find((d) => d.date === m.date)?.contributionCount ?? 0;
      const d = new Date(m.date).getUTCDay();
      const [x, y] = at(week(m.date) + 0.5, o + d + 0.5, n ? rise(n) : 0);
      const tip = y - (m.pole ?? 26);
      const left = m.side === 'left';
      return `<path d="M${x} ${y}V${tip}" stroke="${t.text}" stroke-width="1.2"/><path d="M${x} ${tip}l${left ? -9 : 9} 4l${left ? 9 : -9} 4Z" fill="${t.accent}" class="cloth" style="transform-origin:${left ? '100%' : '0'} 50%"/><text x="${x + (left ? -14 : 14)}" y="${tip + 8}" text-anchor="${left ? 'end' : 'start'}" class="flag">${escapeXml(m.label)}</text>`;
    }).join('');

    return { ground: `${grass}<path d="${chalk}" fill="none" stroke="${t.chalk}" stroke-width="1.2" stroke-linejoin="round"/>${paint}${count}`, blocks, pins };
  });

  const day = (date, options = {}) => new Date(date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC', ...options });
  const best = all.find((d) => d.contributionCount === top);
  const total = seasons.reduce((sum, s) => sum + s.total, 0).toLocaleString('en-US');
  const streakText = `${streak.length} ${streak.length === 1 ? 'day' : 'days'}`;
  const streakDates = `${day(streak.from, streak.from.slice(0, 4) === streak.to.slice(0, 4) ? {} : { year: 'numeric' })} to ${day(streak.to, { year: 'numeric' })}`;

  const H = Math.round(oy + (LENGTH + depth) * b + 46);
  return svg({
    width: 840, height: H,
    label: `Every year on GitHub as a football pitch, one block per day. ${seasons.map((s) => `${s.year}: ${s.total} contributions`).join('. ')}. Longest streak: ${streakText}, ${streakDates}. Best day: ${top}, ${day(best.date, { year: 'numeric' })}.`,
    css: `${fontFaces(['regular', 'bold', 'mono'])}
.head{font:400 12px ${MONO};fill:${t.dim}}.big{font:600 24px ${SANS};letter-spacing:-.5px;fill:${t.text}}.huge{font:600 36px ${SANS};letter-spacing:-1px;fill:${t.text}}.small{font:400 13px ${SANS};fill:${t.soft}}.count{font-weight:600;fill:${t.text}}.month{font:400 11px ${MONO};fill:${t.dim}}.flag{font:600 13px ${SANS};fill:${t.text};paint-order:stroke;stroke:${t.card};stroke-width:4px;stroke-linejoin:round}.paint{font-family:${SANS};font-weight:600;letter-spacing:-.08px;fill:${t.soft}}${pitchMoves}`,
    body: `${panel(t, 840, H)}<text x="32" y="38" class="head">Every season on GitHub</text>
${pitches.map((p) => p.ground).join('')}${months}${pitches.map((p) => p.blocks).join('')}<g class="in" style="animation-delay:1.6s">${pitches.map((p) => p.pins).join('')}</g>
<text x="546" y="58" class="big">${total}</text><text x="546" y="79" class="small">Contributions</text>
<text x="670" y="58" class="big">${top}</text><text x="670" y="79" class="small">Best day, ${day(best.date, { year: 'numeric' })}</text>
<text x="32" y="${H - 66}" class="huge">${streakText}</text><text x="32" y="${H - 43}" class="small">Longest streak</text><text x="32" y="${H - 25}" class="small">${streakDates}</text>`,
  });
}

const data = await fetchProfile();
const today = new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'America/Argentina/Buenos_Aires' });
for (const t of themes) {
  save(path.join(out, `contributions-${t.id}.svg`), drawContributions(t, data.merged, today));
  save(path.join(out, `stats-${t.id}.svg`), drawStats(t, data, today));
  save(path.join(out, `skyline-${t.id}.svg`), drawSkyline(t, data));
  save(path.join(out, `seasons-${t.id}.svg`), drawSeasons(t, data));
  for (const project of projects) {
    const repo = data.repos.get(project.repo);
    if (!repo) console.warn(`::warning::"${project.repo}" was not found as a public repo. Renamed? Its card has no stars.`);
    save(path.join(out, `project-${project.repo.toLowerCase()}-${t.id}.svg`), drawProject(t, project, repo));
  }
}
