import { createServer } from "node:http";

const { DATABASE_URL, SESSION_SECRET, PORT = "3000" } = process.env;

// The billing service verifies signatures too; see api/billing.py.
const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

const server = createServer((_request, response) => {
  const ready = Boolean(DATABASE_URL && SESSION_SECRET && webhookSecret);
  response.writeHead(ready ? 200 : 503).end();
});

server.listen(Number(PORT));
