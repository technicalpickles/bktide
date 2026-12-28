import { describe, it, expect } from 'vitest';
import { http, HttpResponse } from 'msw';
import { server } from '../setup-simple.js';
import { BuildkiteRestClient } from '../../src/services/BuildkiteRestClient.js';

const ARTIFACTS_URL =
  'https://api.buildkite.com/v2/organizations/:org/pipelines/:pipeline/builds/:buildNumber/artifacts';

function servePages(total: number, options: { failOnPage?: number } = {}) {
  const requests: Array<{ page: number; perPage: number }> = [];
  const all = Array.from({ length: total }, (_, i) => ({ id: `artifact-${i}` }));

  server.use(
    http.get(ARTIFACTS_URL, ({ request }) => {
      const query = new URL(request.url).searchParams;
      const page = Number(query.get('page') ?? 1);
      const perPage = Number(query.get('per_page') ?? 30);
      requests.push({ page, perPage });

      if (page === options.failOnPage) {
        return HttpResponse.json({ message: 'Server Error' }, { status: 500 });
      }
      return HttpResponse.json(all.slice((page - 1) * perPage, page * perPage));
    })
  );

  return { requests, ids: all.map(a => a.id) };
}

function listArtifacts() {
  const client = new BuildkiteRestClient('test-token', { caching: false });
  return client.listBuildArtifacts('org', 'pipeline', 123);
}

describe('BuildkiteRestClient.listBuildArtifacts pagination', () => {
  it('returns every artifact across pages, in order', async () => {
    const { requests, ids } = servePages(250);

    const artifacts = await listArtifacts();

    expect(artifacts.map(a => a.id)).toEqual(ids);
    expect(requests).toEqual([
      { page: 1, perPage: 100 },
      { page: 2, perPage: 100 },
      { page: 3, perPage: 100 },
    ]);
  });

  it('stops after an empty page when the total is an exact multiple of the page size', async () => {
    const { requests } = servePages(100);

    const artifacts = await listArtifacts();

    expect(artifacts).toHaveLength(100);
    expect(requests.map(r => r.page)).toEqual([1, 2]);
  });

  it('rejects rather than returning a partial list when a later page fails', async () => {
    servePages(250, { failOnPage: 2 });

    await expect(listArtifacts()).rejects.toThrow('Server Error');
  });
});
