type Auth = { accessToken: string };

export async function activateLegacyPlan(
  base: string,
  auth: Auth,
  password: string,
): Promise<void> {
  const setup = await request<{ remaining?: never; completeness: { remaining: { subjectType: string; subjectId: string }[] }; exclusions: { subjectType: string; subjectId: string }[] }>(
    base,
    auth,
    '/api/v1/legacy-release-rules/setup',
  );
  const exclusions = [
    ...setup.exclusions,
    ...setup.completeness.remaining.map((item) => ({ subjectType: item.subjectType, subjectId: item.subjectId })),
  ];
  if (setup.completeness.remaining.length > 0) {
    await request(base, auth, '/api/v1/legacy-release-rules/setup/exclusions', {
      method: 'PUT',
      body: JSON.stringify({ items: exclusions }),
    });
  }
  await request(base, auth, '/api/v1/legacy-release-rules/setup/confirm', { method: 'POST', body: JSON.stringify({ password }) });
  await request(base, auth, '/api/v1/legacy-release-rules/setup/activate', {
    method: 'POST',
    body: JSON.stringify({ password }),
  });
}

async function request<T>(base: string, auth: Auth, path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set('authorization', `Bearer ${auth.accessToken}`);
  if (init.body) headers.set('content-type', 'application/json');
  const response = await fetch(`${base}${path}`, { ...init, headers });
  const text = await response.text();
  if (response.status >= 300) {
    throw new Error(`${init.method ?? 'GET'} ${path} -> ${response.status} ${text}`);
  }
  return (text ? JSON.parse(text) : null) as T;
}
