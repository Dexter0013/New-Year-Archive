import fs from 'node:fs/promises';
import path from 'node:path';

const USERNAME = 'Dexter0013';
const TOPIC_FILTER = 'archive';
const STATS_YEAR = 2026;
const TOKEN = process.env.GITHUB_TOKEN;

const DOMAIN_COLORS = {
  'AI/ML': '#a855f7',
  'Edge AI': '#22d3ee',
  'WebGL': '#f59e0b',
  'Web': '#38bdf8',
  'Systems': '#10b981',
};

function inferDomain(repo) {
  const topics = repo.repositoryTopics.nodes.map((n) => n.topic.name.toLowerCase());
  if (topics.some((t) => ['tinyml', 'esp32', 'sdn', 'edge-ai'].includes(t))) return 'Edge AI';
  if (topics.some((t) => ['threejs', 'webgl', 'shader', 'game'].includes(t))) return 'WebGL';
  if (topics.some((t) => ['ai', 'ml', 'computer-vision', 'pytorch', 'yolo', 'machine-learning', 'dpo', 'preference-optimization', 'vlm'].includes(t))) return 'AI/ML';
  if (topics.some((t) => ['c', 'cpp', 'compiler', 'systems'].includes(t))) return 'Systems';
  return 'Web';
}

async function fetchGitHubData() {
  const from = `${STATS_YEAR}-01-01T00:00:00Z`;
  const to = `${STATS_YEAR}-12-31T23:59:59Z`;

  const query = `
    query($login: String!, $from: DateTime!, $to: DateTime!) {
      user(login: $login) {
        contributionsCollection(from: $from, to: $to) {
          totalCommitContributions
          restrictedContributionsCount
          totalRepositoryContributions
          contributionCalendar {
            totalContributions
          }
        }
        repositories(first: 50, orderBy: { field: PUSHED_AT, direction: DESC }, privacy: PUBLIC) {
          nodes {
            id
            name
            description
            url
            homepageUrl
            createdAt
            pushedAt
            stargazerCount
            primaryLanguage { name }
            repositoryTopics(first: 10) {
              nodes { topic { name } }
            }
          }
        }
      }
    }
  `;

  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${TOKEN}`,
    },
    body: JSON.stringify({ query, variables: { login: USERNAME, from, to } }),
  });

  if (!res.ok) throw new Error(`GitHub GraphQL error: ${res.status} ${await res.text()}`);
  const json = await res.json();
  if (json.errors) throw new Error(JSON.stringify(json.errors));

  const user = json.data.user;
  const cc = user.contributionsCollection;
  const publicReposCreatedInYear = user.repositories.nodes.filter(
    (repo) => new Date(repo.createdAt).getUTCFullYear() === STATS_YEAR,
  ).length;

  const stats = {
    year: STATS_YEAR,
    commits: (cc.totalCommitContributions ?? 0) + (cc.restrictedContributionsCount ?? 0),
    publicCommits: cc.totalCommitContributions ?? 0,
    reposCreated: Math.max(cc.totalRepositoryContributions ?? 0, publicReposCreatedInYear),
    totalContributions: cc.contributionCalendar?.totalContributions ?? 0,
    updatedAt: new Date().toISOString(),
  };

  const repos = user.repositories.nodes
    .filter((repo) => {
      if (!TOPIC_FILTER) return true;
      return repo.repositoryTopics.nodes.some((n) => n.topic.name === TOPIC_FILTER);
    })
    .map((repo) => {
      const domain = inferDomain(repo);
      const year = new Date(repo.pushedAt).getFullYear();
      const tags = [
        repo.primaryLanguage?.name,
        ...repo.repositoryTopics.nodes.map((n) => n.topic.name),
      ].filter(Boolean);

      return {
        id: repo.id,
        title: repo.name.replace(/[-_]/g, ' '),
        year,
        domain,
        accentColor: DOMAIN_COLORS[domain] ?? '#94a3b8',
        summary: repo.description || 'No description provided.',
        url: repo.homepageUrl || '',
        repo: repo.url,
        stars: repo.stargazerCount,
        tags: [...new Set(tags)].slice(0, 5),
      };
    });

  return { repos, stats };
}

async function run() {
  const manualRaw = await fs.readFile(path.resolve('manual-entries.json'), 'utf8').catch(() => '[]');
  const manualEntries = JSON.parse(manualRaw);

  let githubEntries = [];
  let stats = null;

  if (TOKEN) {
    const result = await fetchGitHubData();
    githubEntries = result.repos;
    stats = result.stats;
  }

  const merged = [...manualEntries, ...githubEntries].sort((a, b) => b.year - a.year);

  await fs.mkdir(path.resolve('public'), { recursive: true });
  await fs.writeFile(path.resolve('public/archive.json'), JSON.stringify(merged, null, 2));
  console.log(`Wrote ${merged.length} entries to public/archive.json`);

  if (stats) {
    await fs.writeFile(path.resolve('public/stats.json'), JSON.stringify(stats, null, 2));
    console.log(
      `Wrote ${STATS_YEAR} stats to public/stats.json (${stats.commits} commits, ${stats.reposCreated} repos created)`,
    );
  } else {
    console.log('Skipped public/stats.json (no GITHUB_TOKEN set)');
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});