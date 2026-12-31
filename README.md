SHOPMASTER
========== 

FRONTEND FILES

HTML:
index.html
chat.html
admin-login.html
signup.html
employee-signup.html
login.html
dashboard.html
employee-dashboard.html
inventory.html
sales.html
employees.html
employee-history.html
employee-profile.html
reports.html
notifications.html
settings.html
billing.html
payment-callback.html
forgot-password.html
reset-password.html

CSS:
css/style.css
css/plans.css

JAVASCRIPT:
js/appwrite.js
js/api.js
js/auth.js
js/app.js
js/theme.js
js/registration.js
js/chat.js
js/billing.js
js/payment-callback.js
js/plan-selection.js
js/sales.js
js/barcode.js
js/inventory.js
js/employees.js
js/employee-history.js
js/employee-profile.js
js/employee-dashboard.js
js/admin-dashboard.js
js/reports.js
js/notifications.js
js/settings.js

PWA:
manifest.json
service-worker.js

ASSETS:
assets/icon-192.png
assets/icon-512.png

APPWRITE:
Endpoint: https://fra.cloud.appwrite.io/v1
Project: 6b1af8c1001d3a774a33
Database: 6b1afb670019b078e161
Function: 6b1f7f0100049ac52065

CHAT SETUP
----------
Create a collection in the Appwrite database with ID `chatMessages`.
Add required string attributes:
- `shopId` (36 characters)
- `room` (16 characters)
- `senderUserId` (36 characters)
- `senderName` (128 characters)
- `senderRole` (16 characters)
- `message` (2000 characters)

Create a key index on `shopId` and `room`. Messages are read and written
through the backend Function; do not grant clients direct collection access.

PLAN SETUP
----------
See `PLANS_SETUP.md` for the subscription fields required on the `shops`
collection and the `FLW_SECRET_KEY` Function environment variable.

IMPORTANT:
Do not put the Appwrite API key in frontend JavaScript.
All privileged operations must be verified by the backend.
Come over 
