// Three parts of the tests can run at once (npm run e2e:parts), so each part has its own ports and its own database.
const slot = Number(process.env.E2E_SLOT ?? 0);

export const WEB_PORT = 5173 + slot;
export const API_PORT = 7080 + slot;
export const API_HTTP_PORT = 5080 + slot;
export const BANK_PORT = 5090 + slot * 10; // in tens, because the next number belongs to the accounts
export const ACCOUNTS_PORT = 5091 + slot * 10;
// The test of the first start runs a second, empty system
export const EMPTY_WEB_PORT = 5183 + slot;
export const EMPTY_API_PORT = 7090 + slot;
export const DB_PORT = 14333 + slot; // not 1433, which a local SQL Server may be using
export const CONTAINER = slot === 0 ? 'expenseflow-e2e-db' : `expenseflow-e2e-db-${slot}`;

export const WEB = `http://localhost:${WEB_PORT}`;
export const API = `https://localhost:${API_PORT}`; // Vite forwards API requests here
export const BANK = `http://localhost:${BANK_PORT}`;
export const ACCOUNTS = `http://localhost:${ACCOUNTS_PORT}`; // the accounts of the company (what Microsoft is in real life)
export const EMPTY_WEB = `http://localhost:${EMPTY_WEB_PORT}`;
export const EMPTY_API = `https://localhost:${EMPTY_API_PORT}`;
export const VITE_CACHE = slot === 0 ? 'node_modules/.vite' : `node_modules/.vite-e2e-${slot}`;
