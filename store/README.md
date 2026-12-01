# VYRA: multi-category store for India

A customer storefront and an admin panel (`/admin`) in one React app, backed by an Express API and MongoDB.
"VYRA" is a placeholder brand name. Check that it is free to use before launch.

```
frontend/   React, Vite, Tailwind, React Router, Framer Motion, GSAP, Lenis, Swiper, Three.js, Recharts
backend/    Express, Mongoose, JWT, bcrypt, Socket.IO
```

## Run a local demo (no accounts needed)

You need Node.js 22 or newer. Use two terminals.

```bash
cd backend && npm install && npm run demo
cd frontend && npm install && npm run dev
```

- Store: http://localhost:5173
- Admin: http://localhost:5173/admin. The sign-in is printed in the backend terminal and changes on each start.
- The first start downloads a local MongoDB, so it takes longer.
- The database is temporary. Stopping the backend erases everything.
- The demo includes 24 invented products, illustrated placeholder images, and 90 invented orders (numbered `SAMPLE-...`) so the charts and Best Sellers have data. Tell your client these are samples.
- Without third-party keys, checkout offers Cash on Delivery only.

## Run with MongoDB Atlas

1. In `backend`, copy `.env.example` to `.env`. Set `MONGODB_URI`, `JWT_SECRET` (32+ random characters), `ADMIN_EMAIL` and `ADMIN_PASSWORD`.
2. Choose **one** of these:
   - **Real, empty store:** `npm run create-admin`. This adds only the admin account. Create categories, products and banners in the admin panel.
   - **Demo catalogue:** `npm run seed`, or `npm run seed -- --sample-sales` to include invented orders. **Seeding erases the database.** Never run it against real data.
3. `npm start` in `backend`, `npm run dev` in `frontend`.

Orders use MongoDB transactions, which need a replica set. Atlas provides one; a plain local `mongod` does not.

## Third-party services

All keys go in `backend/.env`. Never put them in the frontend. Admin > Store Settings shows which sets of keys are present (it does not test them).

| Service | Variables | Without keys | Also needed |
|---|---|---|---|
| Cloudinary | `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Upload is refused; paste image URLs | |
| Razorpay | `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` | Online payment is hidden | Webhook `https://<api>/api/webhooks/razorpay` with events `payment.captured`, `payment.failed`, `refund.processed`, `refund.failed` |
| Shiprocket | `SHIPROCKET_EMAIL`, `SHIPROCKET_PASSWORD`, `SHIPROCKET_PICKUP_LOCATION`, `SHIPROCKET_PICKUP_PINCODE`, `SHIPROCKET_WEBHOOK_TOKEN` | Shipment actions show an error; the pincode checker says it has not checked | API user, pickup location, and webhook `https://<api>/api/webhooks/logistics` with the token sent as `x-api-key` |
| Brevo | `BREVO_API_KEY`, `BREVO_SENDER_EMAIL`, `BREVO_SENDER_NAME` | Email is skipped; in development the password reset link prints in the backend terminal | Verified sender or domain |
| WhatsApp | `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_TEMPLATE_LANG`, `WHATSAPP_API_VERSION` | Messages are skipped | Approved templates (below). Check that the API version in `.env.example` is still supported by Meta |

WhatsApp messages go only to customers who opted in. Create these templates with body variables in this order:

| Template | Variables |
|---|---|
| `order_confirmation` | order number, amount |
| `payment_confirmation` | order number, amount |
| `order_shipped` | order number |
| `tracking_update` | order number, courier, AWB |
| `order_delivered` | order number |
| `order_cancelled` | order number |
| `refund_update` | order number, status |

## Deploying

- Set `NODE_ENV=production`, `CLIENT_URL` (the exact storefront origin) and a strong `JWT_SECRET` on the backend. Use HTTPS.
- Sign-in uses `SameSite=Lax` cookies. Serve the API on the **same site** as the storefront: either proxy `/api`, `/demo` and `/socket.io` from the web host, or use a subdomain such as `api.yourdomain.in` and set `VITE_API_URL` when building. Two unrelated domains (for example, two different free hosting domains) will break sign-in.
- Build with `npm run build` in `frontend` and serve `dist/`. Send unknown paths to `index.html`.
- Run **one** backend instance. More than one needs a Socket.IO adapter, shared rate limiting and a single scheduler for expiring unpaid orders.

## How some things behave

- Prices, stock, coupons and delivery fees are calculated on the server.
- An unpaid online order holds stock for 30 minutes, then is cancelled.
- Banners show only when active, within their dates, and (if linked) while their campaign is live.
- Campaigns showcase products. They do not change prices; use product discounts or coupons.
- Stock for existing products changes only in Inventory, so each change is logged.
- Cash on Delivery refunds are paid outside the system and recorded with a reference.
- Roles: Super admin has full access. Manager cannot change store settings or admin users. Support handles orders and reviews and can view customers.

## Tests

`cd backend && npm test` runs 11 API workflow tests. They need a MongoDB replica set whose database name contains `test`, because they erase it. The default is `mongodb://127.0.0.1:27017/vyra_test?replicaSet=rs0`; override it with `TEST_MONGODB_URI`.
Razorpay's HTTP API is simulated in these tests. There are no automated tests that call Razorpay, Shiprocket, Brevo, WhatsApp or Cloudinary.

## Before launch

- Test every integration with real sandbox or test credentials, including webhooks from a public URL.
- Replace the demo products and illustrations with real catalogue data and photography.
- Have the privacy, terms and returns pages reviewed and matched to your business.
- **Invoices are not GST tax invoices.** There are no GSTIN, HSN codes or tax breakup. Ask your accountant what you need.
- Not included: a self-service return request flow (customers use Contact Us), and an admin screen for newsletter subscribers (they are stored in the database). Contact messages arrive as admin notifications.
- Measure speed on real mobile devices and test in Safari and Firefox. The 3D code loads separately but is large (about 280 KB compressed).
