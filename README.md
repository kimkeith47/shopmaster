# ShopMaster

ShopMaster is a small, multi-shop inventory application using static HTML/CSS/JavaScript and Appwrite for accounts, shop memberships, and product storage.

## Features

- Admin account registration and role-checked admin login.
- Employee access requests, employee login, and active-membership checks.
- Appwrite password recovery.
- Shop-scoped product listing, search, category filtering, stock alerts, and inventory value.
- Admin-only product create, edit, delete, and barcode printing. Employees can view inventory.
- A unique Code 128 barcode for every physical stock unit; sold and void barcodes are retained and never reused.
- Admin-only batch barcode printing; printed labels are disabled, while newly stocked units receive new codes.
- Employee barcode scanning, sales checkout, inventory deduction, and cash change calculation.
- Cash, Visa, Mastercard, credit card, mobile money, and Airtel Money payment-method recording.
- Sales reports available to both administrators and employees.
- Shop overview with stock summaries and low-stock products.
- Employee approval and access management for shop administrators.
- Responsive dashboard layout.

## Run locally

Serve this directory over HTTP (rather than opening the HTML files with `file://`), for example:

```sh
python3 -m http.server 8000
```

Open `http://localhost:8000`. Configure the local origin in Appwrite and in the function's CORS allowlist before testing authentication locally.

## Appwrite setup

The project and collection IDs are configured in [js/appwrite.js](./js/appwrite.js). The registration function ID is also configured there.

1. Add your deployed site origin to the Appwrite project's Web platform. Update `ALLOWED_ORIGIN` in `functions/shopmaster-registration/src/main.js` to match that origin.
2. Deploy `functions/shopmaster-registration` as an Appwrite Function and set the `SHOPMASTER_API_KEY` environment variable in the function settings. Keep the key server-side; never add it to frontend code or commit it.
3. Configure the `products` collection (`6b1b0a110011adcd213d`) with these attributes:
   - `name`, `sku`, `category`, `unit`, `shopId`, `createdBy`: string
   - `price`: numeric (double)
   - `quantity`, `reorderLevel`: integer
   - Create a key index on `shopId`.
4. Configure the `stockUnits` collection (`6b1b0c6f001305fcc245`) with `shopId`, `productId`, `barcode`, `status`, and `createdBy` as required strings; `saleId`, `soldBy`, and `soldAt` as optional strings; and `printed` as a boolean. Create a unique index on `barcode` and a key index on `shopId`, `status`, and `productId`. Keep barcode/status and sale history fields writable by the function API key only.
5. Configure the `sales` collection (`6b1b0d820009cdf4dc5c`) with `shopId`, `soldBy`, `soldByName`, `items`, `currency`, and `paymentMethod` as strings and `total`, `amountPaid`, and `changeDue` as numeric (double). Set `items` to allow at least 65,535 characters; it stores the sale's item snapshot and scanned unit barcodes as JSON. Create a key index on `shopId`.
6. Ensure the function API key can manage users and documents in the `shops`, `members`, `products`, `stockUnits`, and `sales` collections.
7. Add the deployed `reset-password.html` URL to the Appwrite project's allowed recovery redirect URLs and configure email delivery.
8. Employee accounts are created with `pending` membership status. An administrator must approve an employee in the `members` collection before that account can sign in.

Product writes, stock-unit barcodes, sales, and membership verification go through the Appwrite Function. The browser does not receive the API key. The function checks the caller's Appwrite JWT and shop membership on every protected request. Opening the overview or inventory as an administrator backfills individual barcodes for existing product quantities; each subsequent stock increase generates new codes. Camera scanning prompts for phone camera permission and requires HTTPS (or localhost); it uses the native Barcode Detection API when available and ZXing as a browser fallback. If camera access is unavailable, an individual barcode can be entered manually. Payment methods are recorded for reporting; card and mobile-money transactions are not processed by ShopMaster itself.
