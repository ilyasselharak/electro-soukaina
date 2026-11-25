# Electro Soukaina

Moroccan home-appliance store: Next.js, Convex, French (`/fr`) and Arabic (`/ar`).

## Run
`npm install`, copy `.env.example` to `.env.local`, then `npm run dev`.
`npx convex deploy` publishes the backend (needs `CONVEX_DEPLOY_KEY`). `npm run check` runs types, lint and build.

## Admin: /admin
| Role | Can manage |
|---|---|
| Super Admin | Everything, including administrators |
| Administrateur | Everything except administrators |
| Responsable produits | Products, categories, brands, inventory, import |
| Responsable commandes | Orders, customers, coupons |
| Responsable SEO | SEO texts, redirects, pages, blog, menus. No prices or orders |

Every Convex admin function checks the role on the server.

## Import from Electro Darna
Admin → Import Electro Darna. Compare first (changes nothing), then import or update by product, category or all, choosing texts, prices, images, stock and SEO separately. New products arrive as drafts.
- `sourceMappings` links each source product to one product here. `importJobs` and `importLogs` keep the history.
- Parts edited by hand are locked and skipped unless forced.
- Every 30 minutes only availability is refreshed. A source error changes nothing.
- The source's name and prices written in texts are removed. Missing or doubtful data becomes a note to check.
- Terminal: `npx convex run importer:startCli '{}'`

## Design decisions
- Images live in Convex storage and are resized by Next.js.
- A cart line is `productId~variantId`; price and stock always come from the server.
- Visits are counted per day without cookies or personal data. GA4, Tag Manager and Meta Pixel load only when an ID is saved in Admin → SEO.
- Policy pages stay empty and noindex until written in Admin → Pages (addresses: about, faq, delivery, returns, privacy, terms).
- The Arabic page of an untranslated product is noindex and left out of the sitemap.

## Deploy to Vercel
Set the three `NEXT_PUBLIC_…` values, then set Convex `SITE_URL` to the same domain. Never put `CONVEX_DEPLOY_KEY` in Vercel.

## Backup
Admin → CSV produits, the order export, and `npx convex export --path backup.zip`.
