# WedPlan Server

Backend API for WedPlan, a wedding planning platform that connects customers with wedding service providers.

## Overview

Built with Express 5 and TypeScript, this backend provides authentication verification, service management, booking workflows, vendor subscriptions, and administrative operations.

## Technology Stack

- Node.js
- Express 5
- TypeScript
- MongoDB
- Better Auth JWT verification
- JOSE
- Stripe
- Zod

## Features

### Authentication and Authorization
- Verifies Better Auth JWTs using a remote JWKS endpoint.
- Supports customer, vendor, and admin roles.
- Provides authentication and role-based route protection.
- Blocks suspended users from accessing protected endpoints.

### Service Management
- Vendor service creation, updating, and deletion.
- Admin service approval and rejection.
- Pending, approved, and rejected service statuses.
- Free-plan active service limit.

### Booking Management
- Customers can request bookings for approved services.
- Customers can view and cancel pending bookings.
- Vendors can view, accept, and reject booking requests.
- Prevents vendors from booking their own services.

### Premium Subscription
- Vendor Premium subscriptions through Stripe Checkout.
- Subscription status management.
- Stripe webhook event processing.
- Payment transaction storage in MongoDB.

### Admin Management
- Service moderation.
- User management and account blocking.
- Subscription transaction management.

### Profile Management
- Authenticated profile retrieval and updates.

## Project Structure

```text
src/
â”œâ”€â”€ config/
â”‚   â”œâ”€â”€ db.ts
â”‚   â””â”€â”€ stripe.ts
â”œâ”€â”€ controllers/
â”‚   â”œâ”€â”€ adminController.ts
â”‚   â”œâ”€â”€ bookingsController.ts
â”‚   â”œâ”€â”€ profileController.ts
â”‚   â”œâ”€â”€ servicesController.ts
â”‚   â””â”€â”€ subscriptionController.ts
â”œâ”€â”€ middleware/
â”‚   â””â”€â”€ authenticate.ts
â”œâ”€â”€ routes/
â”‚   â”œâ”€â”€ adminRoutes.ts
â”‚   â”œâ”€â”€ bookingsRoutes.ts
â”‚   â”œâ”€â”€ profileRoutes.ts
â”‚   â”œâ”€â”€ servicesRoutes.ts
â”‚   â””â”€â”€ subscriptionRoutes.ts
â””â”€â”€ server.ts


Getting Started
1. Clone the repository
git clone https://github.com/khaledaruna/wedplan-server.git
cd wedplan-server


2. Install dependencies
npm install


3. Configure environment variables
Create a .env file in the project root:
PORT=5000

MONGODB_URI=your_mongodb_connection_string
DB_NAME=wedplan

CLIENT_URL=http://localhost:3000
ALLOWED_ORIGINS=http://localhost:3000

AUTH_JWKS_URL=your_better_auth_jwks_url
AUTH_ISSUER=your_configured_auth_issuer
AUTH_AUDIENCE=your_configured_auth_audience

STRIPE_SECRET_KEY=your_stripe_secret_key
STRIPE_WEBHOOK_SECRET=your_stripe_webhook_secret


Use the matching Better Auth JWT issuer, audience, and JWKS URL from your client authentication configuration.

Configure production values separately in your hosting provider.

Never commit .env or expose secret keys.
4. Run the development server
npm run dev


The API runs at:

http://localhost:5000
5. Build the project
npm run build


6. Run the production server
npm start


API Overview
Route	Purpose
/api/services	Public service discovery and vendor service management
/api/bookings	Customer and vendor booking management
/api/admin	Admin service, user, and transaction management
/api/profile	Authenticated profile management
/api/subscriptions	Vendor Premium subscription operations
/api/subscriptions/webhook	Stripe webhook processing
Protected routes require a valid Bearer JWT. Role-specific operations require the appropriate account role.
Deployment
The backend is deployed on Render:

https://wedplan-server-56s1.onrender.com

Configure the required environment variables in the hosting provider before deployment.
Related Repository
Frontend repository:

https://github.com/khaledaruna/wedplan-client
