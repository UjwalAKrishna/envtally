const { API_URL, API_TOKEN } = process.env;

export const config = {
  apiUrl: API_URL,
  apiToken: API_TOKEN,
  production: process.env.NODE_ENV === "production",
};
