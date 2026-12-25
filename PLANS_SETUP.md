ShopMaster Plans & Billing
==========================

Plans are Starter (UGX 5,000/month), Growth (UGX 10,000/month), and Pro
(UGX 20,000/month), each with a 14-day trial. Configure these optional
attributes on the `shops` collection before deploying the Function:
`planId` (string, 16), `subscriptionStatus` (string, 16), `trialEndsAt`
(datetime), `currentPeriodEndsAt` (datetime), `pendingTxRef` (string, 96),
and `pendingPlanId` (string, 16).

Existing shops without subscription data receive a one-time Starter trial
when their next signed-in request reaches the Function.

Add the Flutterwave secret key as the Appwrite Function environment variable
`FLW_SECRET_KEY`. Keep it server-side; never add it to frontend code. Payment
confirmation verifies transactions with Flutterwave before activating a
one-calendar-month plan. Renewals are manual.
