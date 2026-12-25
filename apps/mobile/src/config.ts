const configuredApiUrl = process.env.EXPO_PUBLIC_API_URL;

if (!configuredApiUrl) {
  throw new Error(
    'EXPO_PUBLIC_API_URL is required. Copy .env.example to .env.local and set a URL your device can reach.',
  );
}

const apiUrl = new URL(configuredApiUrl);
if (!['http:', 'https:'].includes(apiUrl.protocol) || apiUrl.search || apiUrl.hash) {
  throw new Error('EXPO_PUBLIC_API_URL must be an HTTP(S) base URL without a query or fragment.');
}

const apiBaseUrl = apiUrl.toString().replace(/\/+$/, '');

export const config = {
  apiBaseUrl,
  hubUrl: `${apiBaseUrl}/hubs/orders`,
} as const;
