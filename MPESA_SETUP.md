# M-Pesa Integration Guide - Production Flow

## 🚀 Complete Production Payment Flow

This guide covers the full end-to-end M-Pesa STK push integration for the Haven Inn booking system.

### Real Production Flow

1. **User Initiates Payment**
   - User selects room and dates on dashboard
   - Clicks "Book Now" → Booking page loads
   - Enters phone number and clicks "Pay with M-Pesa"

2. **Backend Processes STK Push**
   - `/api/mpesa/stkpush` endpoint receives payment request
   - Validates booking exists and amount is correct
   - Normalizes Kenyan phone number format
   - Requests M-Pesa access token from Safaricom Daraja API
   - Sends STK push request with encrypted password
   - Returns `checkoutRequestId` and `merchantRequestId`

3. **User Receives Prompt & Enters PIN**
   - M-Pesa prompt appears on user's phone
   - User enters their M-Pesa PIN to confirm payment
   - M-Pesa processes the transaction

4. **Payment Callback & Confirmation**
   - Safaricom M-Pesa sends callback to `/api/mpesa/callback`
   - Backend processes callback data (result code, receipt, amount)
   - Updates payment record in `data/payments.json`
   - Updates booking status to "paid" in `data/bookings.json`

5. **Frontend Polls & Updates UI**
   - Frontend starts polling `/api/mpesa/payment-status` every 2 seconds
   - Displays real-time status UI with elapsed time counter
   - Shows success/failure message with receipt
   - Redirects to dashboard on success

---

## 📋 Setup Instructions

### 1. Get M-Pesa Credentials

Register at [Safaricom Daraja API](https://developer.safaricom.co.ke/):

- **Consumer Key**: OAuth client ID for API authentication
- **Consumer Secret**: OAuth client secret for API authentication
- **Business Short Code**: Your till/pay bill number (e.g., 174379 for sandbox)
- **Lipa Na M-Pesa Online Pass Key**: Key for STK push encryption

### 2. Configure Environment Variables

Create a `.env` file in the project root:

```env
# M-Pesa Credentials
MPESA_CONSUMER_KEY=your_consumer_key_here
MPESA_CONSUMER_SECRET=your_consumer_secret_here
MPESA_SHORT_CODE=your_short_code_here
MPESA_PASSKEY=your_passkey_here

# Callback URL (MUST be publicly accessible via HTTPS)
MPESA_CALLBACK_URL=https://your-domain.com/api/mpesa/callback

# API Environment
MPESA_BASE_URL=https://sandbox.safaricom.co.ke  # Sandbox testing
# MPESA_BASE_URL=https://api.safaricom.co.ke   # Production

# Optional: Enable local mock mode for development
MPESA_ALLOW_MOCK=true  # Set to false in production
```

### 3. Install Dependencies

```bash
npm install
```

### 4. Start the Server

```bash
npm start
```

The server will run on `http://localhost:5000`

---

## 🔧 API Endpoints

### Initiate STK Push Payment

```
POST /api/mpesa/stkpush
Content-Type: application/json

{
  "phone": "254712345678",      // Kenyan phone number (required)
  "bookingId": 1,              // Booking ID (required)
  "email": "user@example.com"  // User email (optional)
}
```

**Success Response (200 OK):**

```json
{
  "success": true,
  "checkoutRequestId": "ws_CO_13122024123456789",
  "merchantRequestId": "30318f-9e0f-aaaa-bbbb-ccccdddd",
  "customerMessage": "STK push has been sent to your phone",
  "phoneNumber": "254712345678",
  "pinPromptMessage": "Enter M-Pesa PIN on 254712345678 to complete payment"
}
```

**Error Response (400/500):**

```json
{
  "error": "Error message describing the issue",
  "stage": "stk_request_send",
  "mpesa": {
    "ResponseCode": "1",
    "ResponseDescription": "Invalid credentials"
  }
}
```

### Get Payment Status

```
GET /api/mpesa/payment-status?checkoutRequestId=ws_CO_13122024123456789
```

Or using booking ID:

```
GET /api/mpesa/payment-status?bookingId=1
```

**Response:**

```json
{
  "success": true,
  "payment": {
    "id": 1,
    "bookingId": 1,
    "phone": "254712345678",
    "amount": 3500,
    "status": "completed", // pending, completed, failed, mock-success
    "checkoutRequestId": "ws_CO_...",
    "mpesaReceipt": "MYX1234567",
    "resultCode": 0,
    "resultDesc": "The service request has been processed successfully",
    "provider": "mpesa",
    "createdAt": "2026-04-13T10:30:00.000Z",
    "updatedAt": "2026-04-13T10:32:15.000Z"
  }
}
```

### Payment Callback (Webhook)

```
POST /api/mpesa/callback
Content-Type: application/json

(Called by M-Pesa automatically)
```

---

## 📊 Data Storage

### Payment Records (`data/payments.json`)

```json
{
  "id": 1,
  "bookingId": 1,
  "email": "user@example.com",
  "phone": "254712345678",
  "amount": 3500,
  "status": "completed",
  "checkoutRequestId": "ws_CO_...",
  "merchantRequestId": "30318f-...",
  "mpesaReceipt": "MYX1234567",
  "resultCode": 0,
  "resultDesc": "The service request has been processed successfully",
  "provider": "mpesa",
  "createdAt": "2026-04-13T10:30:00.000Z",
  "updatedAt": "2026-04-13T10:32:15.000Z"
}
```

### Booking Status Update (`data/bookings.json`)

When payment is confirmed, booking status is updated:

```json
{
  "id": 1,
  "email": "user@example.com",
  "roomName": "Deluxe Room",
  "checkin": "2026-04-15",
  "checkout": "2026-04-18",
  "finalPrice": 10500,
  "paymentStatus": "paid",
  "paymentMethod": "mpesa",
  "paymentRef": "MYX1234567",
  "createdAt": "2026-04-13T10:25:00.000Z",
  "updatedAt": "2026-04-13T10:32:15.000Z"
}
```

---

## 🧪 Testing with Sandbox

### Sandbox Credentials

Use these for testing (already in `.env` defaults):

```env
MPESA_CONSUMER_KEY=your_sandbox_consumer_key
MPESA_CONSUMER_SECRET=your_sandbox_consumer_secret
MPESA_SHORT_CODE=174379
MPESA_PASSKEY=bfb279f9aa9bdbcf158e97dd1a503b6015d86422693d626324e5e0a9cf220618
MPESA_BASE_URL=https://sandbox.safaricom.co.ke
```

### Test Phone Numbers

- Format: `254712345678` or `+254712345678`
- Any valid Kenyan number works in sandbox
- PIN: Any 4-digit code in sandbox

### Test Flow

1. Start the server: `npm start`
2. Go to `http://localhost:5000/guest/dashboard.html`
3. Select a room and book it
4. Enter test phone: `254712345678`
5. Click "Pay with M-Pesa"
6. STK push will be sent to sandbox account
7. Enter test PIN
8. Payment status updates in real-time
9. Booking marked as "paid"

---

## 🔐 Security Considerations

### For Production Deployment

1. **HTTPS Required**
   - M-Pesa callbacks ONLY work with HTTPS
   - Update `MPESA_CALLBACK_URL` to your HTTPS domain
   - Use a reverse proxy or load balancer for SSL/TLS

2. **Environment Variables**
   - Never commit `.env` to version control
   - Use secure secret management (AWS Secrets, HashiCorp Vault, etc.)
   - Rotate credentials regularly

3. **Callback Validation**
   - The system validates payment callbacks from M-Pesa
   - Never trust client-side payment notifications
   - Always verify against the official callback

4. **Phone Number Validation**
   - System normalizes and validates Kenyan phone numbers
   - Rejects invalid formats automatically
   - Supports: 07XXXXXXXX, 01XXXXXXXX, 254XXXXXXXXX formats

5. **Transaction Limits**
   - M-Pesa has daily and monthly transaction limits
   - Minimum amount: Ksh 1
   - Maximum amount: Ksh 70,000 (may vary)

---

## 🐛 Troubleshooting

### Issue: "STK push rejected"

**Cause:** Invalid M-Pesa credentials or short code

- Verify `MPESA_CONSUMER_KEY` and `MPESA_CONSUMER_SECRET` in `.env`
- Check `MPESA_SHORT_CODE` matches your account
- Ensure credentials are for the correct environment (sandbox vs production)

### Issue: "Callback not received"

**Cause:** Callback URL not publicly accessible

- M-Pesa cannot reach your callback URL
- Must be HTTPS (not HTTP)
- Test with: `curl https://your-domain.com/api/mpesa/callback`

### Issue: "Payment status showing pending forever"

**Cause:** Callback failed or payment rejected

- Check server logs for callback errors
- Verify payment amount matches booking amount
- Check if payment was actually processed on phone

### Issue: "Invalid phone number"

**Cause:** Phone not in correct format

- Use format: `254712345678` (with country code, no +)
- Or: `0712345678` (local format, auto-converted)
- Must be valid Kenyan number (254 country code)

---

## 📱 Frontend Payment Flow

The booking page (`client/guest/booking.html`) includes:

1. **Room Selection** - From dashboard
2. **Date Selection** - Check-in and check-out dates
3. **Price Display** - Real-time pricing calculation
4. **Phone Input** - M-Pesa number entry
5. **Payment Buttons**:
   - "Confirm Booking" - Creates booking, doesn't charge yet
   - "Pay with M-Pesa" - Initiates STK push

### Frontend Features

- ✅ Real-time price calculation
- ✅ Phone number auto-formatting
- ✅ STK push initiation
- ✅ Live payment status polling (every 2 seconds)
- ✅ Auto-redirect on success
- ✅ Detailed error messages
- ✅ 5-minute polling timeout with retry option

---

## 📞 Support & Resources

- [Safaricom Daraja API Documentation](https://developer.safaricom.co.ke/APIs/MpesaExpressAPI)
- [M-Pesa STK Push Integration Guide](https://developer.safaricom.co.ke/lipa-na-mpesa-online)
- [Project GitHub Repository](#)
- Support Email: support@haveninn.co.ke

---

## Version History

- **v2.0** (2026-04-13) - Complete production flow with status polling
- **v1.0** (2026-04-01) - Initial M-Pesa integration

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
