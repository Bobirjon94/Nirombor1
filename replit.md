# Workspace

## Overview

pnpm workspace monorepo using TypeScript. Wholesale Distribution Management System (DistriHub).

## Stack

- **Monorepo tool**: pnpm workspaces
- **Node.js version**: 24
- **Package manager**: pnpm
- **TypeScript version**: 5.9
- **API framework**: Express 5
- **Database**: PostgreSQL + Drizzle ORM
- **Validation**: Zod (`zod/v4`), `drizzle-zod`
- **API codegen**: Orval (from OpenAPI spec)
- **Build**: esbuild (CJS bundle)
- **Frontend**: React + Vite + Tailwind CSS + shadcn/ui + Recharts

## Wholesale System Features

### Roles
- **admin**: Full access — approve orders, manage stock, assign deliveries/agents, view all reports, manage users/brands/products/promotions
- **shop**: Browse products with live stock & pricing, place orders, view their order history
- **agent**: View assigned shops, view orders for their shops
- **delivery**: View and update assigned deliveries

### Demo Accounts
- Admin: username `admin` / password `admin123`
- Shop: username `shop1` through `shop4` / password `shop123`
- Agent: username `agent1`, `agent2` / password `agent123`
- Delivery: username `driver1`, `driver2` / password `driver123`

### Pages (Frontend - artifacts/wholesale-app)
- **Login** (`/login`) — session-based auth, role-aware redirect
- **Dashboard** (`/`) — KPI cards, monthly revenue chart, recent orders
- **Orders** (`/orders`) — approve/reject orders, filter by status
- **Products** (`/products`) — product catalog CRUD
- **Inventory** (`/inventory`) — stock levels, low stock alerts, manual adjustment
- **Shops** (`/shops`) — shop management, assign agents
- **Deliveries** (`/deliveries`) — assign drivers, track delivery status
- **Users** (`/users`) — user management for all roles
- **Promotions** (`/promotions`) — discount codes and promotions
- **Reports** (`/reports`) — top products, top shops, sales trend, financial, agent performance
- **Browse Catalog** (`/catalog`) — shop user browses and orders products (with cart)
- **My Orders** (`/my-orders`) — shop user's order history
- **My Deliveries** (`/my-deliveries`) — delivery driver's assignments

## Structure

```text
artifacts-monorepo/
├── artifacts/              # Deployable applications
│   ├── api-server/         # Express API server
│   └── wholesale-app/      # React + Vite wholesale frontend
├── lib/                    # Shared libraries
│   ├── api-spec/           # OpenAPI spec + Orval codegen config
│   ├── api-client-react/   # Generated React Query hooks
│   ├── api-zod/            # Generated Zod schemas from OpenAPI
│   └── db/                 # Drizzle ORM schema + DB connection
├── scripts/                # Utility scripts
├── pnpm-workspace.yaml
├── tsconfig.base.json
├── tsconfig.json
└── package.json
```

## Database Schema (lib/db/src/schema/)
- `users` — all roles (admin, shop, agent, delivery)
- `brands` — product brands (Samsung, LG, Sony, Philips, Bosch seeded)
- `products` — product catalog with wholesale/retail pricing
- `inventory` — stock quantities per product
- `stock_movements` — stock in/out/adjustment history
- `shops` — shop locations with agent assignment
- `orders` — order headers with status lifecycle
- `order_items` — line items per order
- `deliveries` — delivery tracking per order
- `promotions` — discount codes and campaigns

## API Routes (artifacts/api-server/src/routes/)
- `auth.ts` — POST /auth/login, POST /auth/logout, GET /auth/me
- `users.ts` — CRUD /users
- `brands.ts` — CRUD /brands
- `products.ts` — CRUD /products with inventory join
- `inventory.ts` — GET /inventory, PUT /inventory/:productId, GET /inventory/movements
- `shops.ts` — CRUD /shops, POST /shops/:id/assign-agent
- `orders.ts` — CRUD /orders, POST /orders/:id/approve|reject|cancel
- `deliveries.ts` — GET/POST /deliveries, assign driver, update status
- `promotions.ts` — CRUD /promotions
- `reports.ts` — dashboard stats, top products, top shops, sales, financial, agent performance

## TypeScript & Composite Projects

Every package extends `tsconfig.base.json` which sets `composite: true`.

- **Always typecheck from the root** — run `pnpm run typecheck`
- Run codegen: `pnpm --filter @workspace/api-spec run codegen`
- Push DB schema: `pnpm --filter @workspace/db run push`
