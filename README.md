# MeraMart — Smart Grocery Marketplace & Delivery System API

Production-ready REST API powering **MeraMart**, a multi-store smart grocery marketplace and delivery platform built for a separate Next.js client.

- **Live API URL**: `https://your-meramart-api.vercel.app` *(update after Vercel deployment)*
- **Base API Path**: `/api`

---

## Purpose

MeraMart connects customers with local grocery stores across Dhaka, enabling fast product discovery, single-store checkout with Cash on Delivery (COD) or Stripe BDT payments, real-time inventory protection, store-scoped manager operations, admin governance with MongoDB aggregation analytics, and a Gemini-powered AI grocery assistant grounded strictly in the live product catalog.

---

## Key Features

- **Authentication & RBAC (Better Auth Only)**: Email/password (`minPasswordLength: 6`, `autoSignIn: false`, uppercase + lowercase password enforcement on sign-up) and Google OAuth via `@better-auth/mongo-adapter`, strict role hooks (`customer` / `manager` on sign-up, never `admin`), real-time deactivated account blocking, and database-derived manager store isolation.
- **Catalog & Advanced Product Search**: Multi-store catalog with search, category/store filtering (ID or slug), effective-price range, stock availability, discounted filter, multi-mode sorting, and pagination with exact total count.
- **Server-Side Cart & Order Engine**: Single-store enforcement, server-side pricing/coupons/delivery fees (৳60 flat; free delivery at ৳1,000+), atomic stock decrement with rollback, idempotent stock restoration on cancel/expired/failed payments, strict status transition state machine, and order timeline history.
- **Stripe Payments (BDT Test Mode)**: Server-calculated Checkout Sessions in BDT, raw-body signature-verified webhooks (`checkout.session.completed`, `async_payment_succeeded`, `async_payment_failed`, `checkout.session.expired`), idempotent transaction logging, cart clearing only after confirmed payment, and automatic Stripe refunds when cancelling paid orders.
- **Dashboard Analytics**: MongoDB Aggregation Pipelines for admin, manager, and customer metrics—including revenue from successful paid transactions, 30-day sales over time, top stores/products, and order status breakdowns.
- **AI Grocery Assistant (Google Gemini)**: `@google/genai` chat grounded in live MongoDB inventory, grocery-only guardrails, out-of-stock alternative recommendations, weekly list & meal planning, unit explanations, verified product IDs only, rate limiting, timeout protection, and quota error handling.
- **Bonus Features**: Customer Wishlist, Admin Coupon CRUD & checkout validation, Delivered-purchaser-only Product Reviews with automatic `ratingAvg` recalculation, and Cloudinary image uploads.
- **Serverless-Ready**: Cached MongoDB Atlas connection (`globalThis`) and `api/index.js` entrypoint for zero-504 Vercel deployments.

---

## Tech Stack & npm Packages

| Package | Purpose |
|---|---|
| `express` (v5) | HTTP server and routing (`*splat` wildcard support) |
| `mongoose`, `mongodb` | MongoDB Atlas ODM, indexes, aggregation pipelines, native client |
| `better-auth`, `@better-auth/mongo-adapter` | Session-based authentication & Google OAuth |
| `zod` (v4) | Request body/query/params & environment validation |
| `stripe` | BDT Checkout Sessions, raw-body webhooks, and automated refunds |
| `@google/genai` | Google Gemini AI grocery assistant (`GEMINI_MODEL`) |
| `cloudinary`, `multer` (v2) | Serverless in-memory image upload and CDN hosting |
| `nodemailer` | Gmail SMTP password reset email delivery for Better Auth |
| `helmet`, `cors`, `express-rate-limit` | Security headers, strict `CLIENT_URL` CORS, API & AI rate limits |
| `dotenv`, `morgan` | Environment loading and development HTTP request logging |

---

## Local Setup

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **Configure environment variables**
   Copy `.env.example` to `.env` and fill in your values:
   ```bash
   cp .env.example .env
   ```
   Required keys:
   - `MONGODB_URI`
   - `BETTER_AUTH_SECRET` (32+ char random string)
   - `BETTER_AUTH_URL` (set to `CLIENT_URL` when Next.js proxies `/api/*`)
   - `CLIENT_URL` (e.g., `http://localhost:3000`)
   - `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` (redirect URI: `${CLIENT_URL}/api/auth/callback/google`)
   - `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`
   - `GEMINI_API_KEY`, `GEMINI_MODEL`
   - `CLOUDINARY_URL`

3. **Seed initial data (Admin, Managers, Stores, Categories, 34 Products, Coupons)**
   ```bash
   npm run seed
   ```

4. **Start the development server**
   ```bash
   npm run dev
   ```
   Health check: `GET http://localhost:5000/api/health`

5. **Forward Stripe webhooks locally (optional)**
   ```bash
   stripe listen --forward-to localhost:5000/api/payments/webhook
   ```

---

## API Reference

All responses follow the shared contract:
- **Success**: `{ "success": true, "data": ..., "meta": ... }`
- **Error**: `{ "success": false, "message": "...", "errors": ... }`

### Auth & Profile
| Method | Endpoint | Access | Description |
|---|---|---|---|
| `ALL` | `/api/auth/*` | Public | Better Auth endpoints (sign-up, sign-in, Google OAuth, forgot/reset password, sign-out, get-session) |
| `GET` | `/api/users/profile` | Authenticated | View authenticated user profile (all roles) |
| `PATCH` | `/api/users/profile` | Authenticated | Update own `name`, `phone`, `address`, `image` (no role escalation) |
| `GET` | `/api/users/overview` | Customer | Customer dashboard analytics (total, pending, completed, cancelled, spent, recent orders) |

### Public Catalog & Reviews
| Method | Endpoint | Access | Description |
|---|---|---|---|
| `GET` | `/api/health` | Public | API & database health check |
| `GET` | `/api/stores` | Public | List active stores |
| `GET` | `/api/categories` | Public | List active categories |
| `GET` | `/api/products` | Public | Search/filter/sort/paginate products (`search`, `category`, `store`, `minPrice`, `maxPrice`, `inStock`, `discounted`, `featured`, `sort`, `page`, `limit`) |
| `GET` | `/api/products/featured` | Public | List featured in-stock products (`limit`) |
| `GET` | `/api/products/:id` | Public | Product details |
| `GET` | `/api/products/:id/reviews` | Public | Paginated product reviews & rating breakdown |
| `POST` | `/api/products/:id/reviews` | Customer | Create review (requires a `Delivered` order containing this product) |

### Cart, Wishlist & Coupons
| Method | Endpoint | Access | Description |
|---|---|---|---|
| `GET` | `/api/cart` | Customer | Get cart with live server-side pricing summary |
| `DELETE` | `/api/cart` | Customer | Clear cart |
| `POST` | `/api/cart/items` | Customer | Add item (enforces single store per cart) |
| `PATCH` | `/api/cart/items/:productId` | Customer | Update item quantity |
| `DELETE` | `/api/cart/items/:productId` | Customer | Remove item from cart |
| `GET` | `/api/wishlist` | Customer | Get saved wishlist products |
| `POST` | `/api/wishlist` | Customer | Add product to wishlist |
| `DELETE` | `/api/wishlist/:productId` | Customer | Remove product from wishlist |
| `POST` | `/api/coupons/validate` | Authenticated | Validate coupon code and preview discount |

### Orders & Payments
| Method | Endpoint | Access | Description |
|---|---|---|---|
| `POST` | `/api/orders` | Customer | Place COD or Stripe order (atomic stock check & decrement) |
| `GET` | `/api/orders/my` | Customer | List customer orders + aggregated customer stats |
| `GET` | `/api/orders/:id` | Customer / Manager / Admin | Order details & timeline (scoped by role) |
| `PATCH` | `/api/orders/:id/cancel` | Customer | Cancel `Pending`/`Confirmed` order (restores stock & refunds paid Stripe order) |
| `POST` | `/api/payments/checkout-session` | Customer | Create Stripe Checkout Session in BDT |
| `POST` | `/api/payments/webhook` | Stripe | Raw-body signature-verified Stripe webhook |
| `GET` | `/api/payments/session/:sessionId` | Customer / Admin | Check & sync Stripe Checkout Session status |

### Manager (Store Derived Strictly From Logged-In Manager)
| Method | Endpoint | Access | Description |
|---|---|---|---|
| `GET` | `/api/manager/overview` | Manager | Store analytics via MongoDB aggregation pipelines |
| `GET` | `/api/manager/products` | Manager | List own store's products |
| `POST` | `/api/manager/products` | Manager | Create product in own store |
| `PATCH` | `/api/manager/products/:id` | Manager | Update own store's product |
| `DELETE` | `/api/manager/products/:id` | Manager | Delete/deactivate own store's product |
| `GET` | `/api/manager/orders` | Manager | List visible store orders (COD immediately; Stripe after payment) |
| `PATCH` | `/api/manager/orders/:id/status` | Manager | Transition order status (marks COD Paid when Delivered) |
| `POST` | `/api/uploads/image` | Authenticated | Upload image (`multipart/form-data`, field `image`) to Cloudinary |

### Admin
| Method | Endpoint | Access | Description |
|---|---|---|---|
| `GET` | `/api/admin/overview` | Admin | Platform-wide analytics via MongoDB aggregation pipelines |
| `GET` | `/api/admin/users` | Admin | Paginated user directory with role/status/search filters |
| `GET` | `/api/admin/managers` | Admin | List managers with their assigned stores |
| `PATCH` | `/api/admin/users/:id/status` | Admin | Activate or deactivate a user account |
| `GET` | `/api/admin/transactions` | Admin | Paginated transaction ledger |
| `GET/POST/PATCH/DELETE` | `/api/admin/stores` | Admin | Full Store CRUD & manager assignment |
| `GET/POST/PATCH/DELETE` | `/api/admin/categories` | Admin | Full Category CRUD |
| `GET/POST/PATCH/DELETE` | `/api/admin/coupons` | Admin | Full Coupon CRUD |

### AI Grocery Assistant
| Method | Endpoint | Access | Description |
|---|---|---|---|
| `POST` | `/api/ai/chat` | Public (Rate-limited) | `{ message, history }` -> `{ reply, products }` grounded in live catalog |

---

## Deploying to Vercel

1. Import this repository into Vercel (Root Directory: `.`).
2. Add all environment variables from `.env.example` in Vercel Project Settings (`NODE_ENV=production`, `CLIENT_URL=https://your-frontend.vercel.app`, `BETTER_AUTH_URL=https://your-frontend.vercel.app`).
3. Add `https://your-meramart-api.vercel.app/api/payments/webhook` in your Stripe Dashboard (Test Mode) for events:
   - `checkout.session.completed`
   - `checkout.session.async_payment_succeeded`
   - `checkout.session.async_payment_failed`
   - `checkout.session.expired`
4. Add `${CLIENT_URL}/api/auth/callback/google` to Google Cloud Console Authorized Redirect URIs.
5. Deploy! `vercel.json` routes all requests to `api/index.js`.
