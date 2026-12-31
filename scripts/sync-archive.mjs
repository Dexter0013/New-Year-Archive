import fs from 'node:fs/promises';
import path from 'node:path';

const USERNAME = 'Dexter0013';
const TOPIC_FILTER = 'archive';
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

async function fetchRepos() {
  const query = `
    query($login: String!) {
      user(login: $login) {
        repositories(first: 50, orderBy: { field: PUSHED_AT, direction: DESC }, privacy: PUBLIC) {
          nodes {
            id
            name
            description
            url
            homepageUrl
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
    body: JSON.stringify({ query, variables: { login: USERNAME } }),
  });

  if (!res.ok) throw new Error(`GitHub GraphQL error: ${res.status} ${await res.text()}`);
  const json = await res.json();
  if (json.errors) throw new Error(JSON.stringify(json.errors));

  return json.data.user.repositories.nodes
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
}

async function run() {
  const manualRaw = await fs.readFile(path.resolve('manual-entries.json'), 'utf8').catch(() => '[]');
  const manualEntries = JSON.parse(manualRaw);
  const githubEntries = TOKEN ? await fetchRepos() : [];
  const merged = [...manualEntries, ...githubEntries].sort((a, b) => b.year - a.year);

  await fs.mkdir(path.resolve('public'), { recursive: true });
  await fs.writeFile(path.resolve('public/archive.json'), JSON.stringify(merged, null, 2));
  console.log(`Wrote ${merged.length} entries to public/archive.json`);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});