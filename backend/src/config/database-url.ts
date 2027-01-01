export function withRequiredDatabaseTls(databaseUrl: string, production: boolean): string {
  if (!production) return databaseUrl;
  try {
    const parsed = new URL(databaseUrl);
    if (!parsed.searchParams.get('sslmode')) {
      parsed.searchParams.set('sslmode', 'require');
    }
    return parsed.toString();
  } catch {
    return databaseUrl;
  }
}
