# M-Pesa Integration Guide

## Setup Instructions

### 1. Get M-Pesa Credentials

To enable M-Pesa payments, you need:

- **Daraja API Account**: Register at https://developer.safaricom.co.ke/
- **Consumer Key** and **Consumer Secret** from your app credentials
- **Business Short Code**: Your till/pay bill number
- **Lipanampesa Pass Key**: Available in your Daraja dashboard

### 2. Configuration

#### Option A: Environment Variables

Create a `.env` file in the project root:

```
MPESA_CONSUMER_KEY=your_consumer_key
MPESA_CONSUMER_SECRET=your_consumer_secret
MPESA_SHORT_CODE=your_short_code
MPESA_PASSKEY=your_passkey
MPESA_CALLBACK_URL=https://your-domain.com/api/mpesa/callback
```

#### Option B: Edit server.js

Update the `MPESA_CONFIG` object in `server.js` with your credentials.

### 3. Install Dependencies

```bash
npm install
```

### 4. Run the Server

```bash
npm start
```

## How It Works

### Customer Flow:

1. Guest selects room and dates
2. Clicks "Pay with M-Pesa"
3. Enters M-Pesa phone number
4. Booking is created and payment initiated
5. M-Pesa prompt appears on their phone
6. Customer enters PIN to confirm payment
7. Status is polled every 5 seconds for up to 5 minutes
8. Booking is confirmed upon successful payment

### API Endpoints:

#### STK Push (Initiate Payment)

- **POST** `/api/mpesa/stkpush`
- Body: `{ phone, amount, bookingId, email }`
- Returns: `checkoutRequestId`

#### Payment Callback

- **POST** `/api/mpesa/callback`
- Called by M-Pesa when payment is completed/failed
- Updates payment and booking status

#### Check Payment Status

- **GET** `/api/mpesa/payment-status/:checkoutRequestId`
- Returns: Payment details and status

## Data Storage

Payment records are stored in `data/payments.json`:

```json
{
  "id": "timestamp",
  "bookingId": 1,
  "email": "user@example.com",
  "phone": "254712345678",
  "amount": 3500,
  "status": "completed|failed|pending",
  "checkoutRequestId": "...",
  "mpesaRef": "...",
  "timestamp": "2026-04-13T..."
}
```

## Testing with Sandbox

Use M-Pesa sandbox credentials for testing:

- **Phone**: Any valid format (254712345678)
- **Test PIN**: 1234
- **Lipa Na M-Pesa Online Test Credentials** are available in your Daraja dashboard

## Troubleshooting

### "Invalid phone number" error

- Use format: `254xxxxxxxxx` (without +)
- Phone must start with 254 for Kenya

### "M-Pesa token error"

- Verify Consumer Key and Consumer Secret are correct
- Check internet connection
- Ensure Daraja credentials are active

### Callback not received

- Verify `MPESA_CALLBACK_URL` is publicly accessible
- Check that callback URL matches in Daraja dashboard
- Server must be running on HTTPS in production

## Production Checklist

- [ ] Switch to production M-Pesa API URL
- [ ] Update all API credentials from Daraja
- [ ] Set `MPESA_CALLBACK_URL` to your production domain
- [ ] Enable HTTPS on your server
- [ ] Test with real M-Pesa test accounts
- [ ] Monitor payment logs in `data/payments.json`
