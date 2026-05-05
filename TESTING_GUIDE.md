# M-Pesa Production Payment Flow - Testing Guide

## 🎯 Quick Start Testing

### Prerequisites

- Node.js v14+ installed
- M-Pesa Sandbox credentials (from Daraja API)
- A Kenyan phone number or sandbox test number

### Step 1: Setup Environment

Create `.env` file in project root:

```env
# Sandbox Credentials
MPESA_CONSUMER_KEY=your_sandbox_consumer_key
MPESA_CONSUMER_SECRET=your_sandbox_consumer_secret
MPESA_SHORT_CODE=174379
MPESA_PASSKEY=bfb279f9aa9bdbcf158e97dd1a503b6015d86422693d626324e5e0a9cf220618
MPESA_BASE_URL=https://sandbox.safaricom.co.ke
MPESA_CALLBACK_URL=http://localhost:5000/api/mpesa/callback
PORT=5000
```

### Step 2: Start Server

```bash
# Install dependencies
npm install

# Start server
npm start
```

Expected output:

```
Server running on http://localhost:5000
```

---

## 🧪 Complete Test Scenario

### Scenario: User Books Room and Pays with M-Pesa

#### Step 1: Access Dashboard

1. Open browser: `http://localhost:5000/guest/dashboard.html`
2. Login appears first (if not logged in)
3. Register as test user:
   - Email: `test@example.com`
   - Password: `test123`

#### Step 2: Select Room & Dates

1. Click "Deluxe Room" or "Executive Suite"
2. View room details (images load from `client/images/`)
3. Click "Book Now" to go to booking page

#### Step 3: Book Room

1. Fill in booking form:
   - **Check-in**: Select future date (e.g., 2026-04-20)
   - **Check-out**: Select date after check-in (e.g., 2026-04-22)
   - **Phone**: Enter `254712345678`
2. Click "Confirm Booking"
   - Expected: Success alert with booking details
   - Booking ID generated and saved

3. Price calculation:
   - Should show "Total: Ksh X,XXX"
   - Price breakdown appears below form

#### Step 4: Initiate M-Pesa Payment

1. Click "Pay with M-Pesa" button
2. You will be prompted for phone number:
   - Default: Pre-filled with entered phone
   - Alternative formats accepted:
     - `254712345678` ✅
     - `0712345678` ✅ (auto-converted)
     - `+254712345678` ✅

3. Browser shows loading state with:
   - "🏳️ Payment Status: Checking"
   - Elapsed time counter
   - Live status messages

#### Step 5: STK Push Sent

Backend response should show:

```json
{
  "success": true,
  "checkoutRequestId": "ws_CO_13122024123456789",
  "customerMessage": "STK push has been sent to your phone",
  "phoneNumber": "254712345678",
  "pinPromptMessage": "Enter M-Pesa PIN on 254712345678 to complete payment"
}
```

UI shows:

- ✅ Success message with phone number
- Customer told to check phone for M-Pesa prompt

#### Step 6: Payment Status Polling

Frontend automatically polls every 2 seconds for up to 5 minutes:

```
GET /api/mpesa/payment-status?checkoutRequestId=ws_CO_...
```

Live UI updates show:

- ⏳ "Checking" → Yellow background
- ✅ "Completed" → Green background with receipt
- ❌ "Failed" → Red background with error
- ⏱️ "Checking (25s)" → Elapsed time

#### Step 7: Payment Confirmed

When payment succeeds (in real scenario or sandbox test):

```
✅ Payment Confirmed!
Amount: Ksh 3,500
Receipt: MYX1234567

Your booking has been confirmed.
```

Then automatically redirects to dashboard.

#### Step 8: Verify Booking Status

Dashboard shows:

- Booking listed with status "paid"
- Payment confirmation details
- Room confirmation with dates

---

## 📊 API Testing with cURL

### Test 1: Initiate STK Push

```bash
curl -X POST http://localhost:5000/api/mpesa/stkpush \
  -H "Content-Type: application/json" \
  -d '{
    "phone": "254712345678",
    "bookingId": 1,
    "email": "test@example.com"
  }' | jq
```

Expected response:

```json
{
  "success": true,
  "checkoutRequestId": "ws_CO_...",
  "merchantRequestId": "...",
  "customerMessage": "STK push has been sent to your phone",
  "phoneNumber": "254712345678"
}
```

### Test 2: Check Payment Status

```bash
# Get payment by checkoutRequestId
curl "http://localhost:5000/api/mpesa/payment-status?checkoutRequestId=ws_CO_..." | jq

# Get payment by bookingId
curl "http://localhost:5000/api/mpesa/payment-status?bookingId=1" | jq
```

Expected response:

```json
{
  "success": true,
  "payment": {
    "id": 1,
    "bookingId": 1,
    "phone": "254712345678",
    "amount": 3500,
    "status": "pending",
    "checkoutRequestId": "ws_CO_...",
    "mpesaReceipt": null,
    "resultCode": null,
    "resultDesc": null,
    "provider": "mpesa",
    "createdAt": "2026-04-13T10:30:00.000Z",
    "updatedAt": "2026-04-13T10:30:00.000Z"
  }
}
```

### Test 3: Get Booking Status

```bash
curl "http://localhost:5000/api/bookings?id=1" | jq
```

Expected response:

```json
{
  "success": true,
  "booking": {
    "id": 1,
    "email": "test@example.com",
    "roomName": "Deluxe Room",
    "checkin": "2026-04-20",
    "checkout": "2026-04-22",
    "finalPrice": 7000,
    "paymentStatus": "pending",
    "createdAt": "2026-04-13T10:25:00.000Z"
  }
}
```

### Test 4: Simulate Payment Callback

After payment confirmed, M-Pesa sends callback:

```bash
curl -X POST http://localhost:5000/api/mpesa/callback \
  -H "Content-Type: application/json" \
  -d '{
    "Body": {
      "stkCallback": {
        "MerchantRequestID": "30318f-...",
        "CheckoutRequestID": "ws_CO_...",
        "ResultCode": 0,
        "ResultDesc": "The service request has been processed successfully",
        "CallbackMetadata": {
          "Item": [
            {"Name": "Amount", "Value": 3500},
            {"Name": "MpesaReceiptNumber", "Value": "MYX1234567"},
            {"Name": "PhoneNumber", "Value": "254712345678"}
          ]
        }
      }
    }
  }' | jq
```

---

## 🔍 Debugging

### Check Logs

Backend logs show:

```
M-Pesa STK Push Request
  Phone: 254712345678
  Amount: 3500
  Stage: stk_request_send
```

### Database Files

Check `data/` directory:

1. **bookings.json** - All bookings

   ```json
   {
     "id": 1,
     "email": "test@example.com",
     "roomName": "Deluxe Room",
     "paymentStatus": "pending|paid"
   }
   ```

2. **payments.json** - All payment attempts
   ```json
   {
     "id": 1,
     "bookingId": 1,
     "status": "pending|completed|failed",
     "checkoutRequestId": "ws_CO_..."
   }
   ```

### Common Issues

#### Issue: "Invalid phone number format"

- Phone must start with 254 (country code)
- Format: `254712345678` or `0712345678`
- Not: `+254712345678` (convert by removing +)

#### Issue: "M-Pesa rejected STK push request"

- Check credentials in `.env`
- Verify amount > 0
- Check if M-Pesa account has transactions enabled

#### Issue: "Callback not received"

- Ensure callback URL is correct: `http://localhost:5000/api/mpesa/callback`
- Check firewall/proxy blocking callbacks
- For production: callback must use HTTPS

#### Issue: Payment showing "pending" forever

- Check M-Pesa callback logs
- Verify amount matches exactly
- Test with manual callback using curl

---

## ✅ Expected Behavior Checklist

- [ ] Server starts without errors
- [ ] Dashboard loads and user can book room
- [ ] Price calculation works correctly
- [ ] Booking created in database
- [ ] STK push request sent successfully
- [ ] Phone number validation works
- [ ] Payment status polling starts
- [ ] Frontend UI updates in real-time
- [ ] Payment callback received and processed
- [ ] Booking status changed to "paid"
- [ ] Receipt displayed to user
- [ ] User redirected to dashboard

---

## 📈 Performance Testing

### Load Test (10 Concurrent Payments)

```bash
for i in {1..10}; do
  curl -X POST http://localhost:5000/api/mpesa/stkpush \
    -H "Content-Type: application/json" \
    -d "{\"phone\": \"25471234567$i\", \"bookingId\": $i}" &
done
```

Expected: All requests succeed without server crash

### Status Polling Test

```bash
# Simulate client polling
while true; do
  curl "http://localhost:5000/api/mpesa/payment-status?checkoutRequestId=ws_CO_test"
  sleep 2
done
```

Expected: Server responds instantly each time

---

## 🚀 Moving to Production

When ready for production:

1. **Get Real Credentials**
   - Register production account at Daraja
   - Get production consumer key/secret
   - Update short code and pass key

2. **Configure Environment**

   ```env
   MPESA_CONSUMER_KEY=production_key
   MPESA_CONSUMER_SECRET=production_secret
   MPESA_BASE_URL=https://api.safaricom.co.ke
   MPESA_CALLBACK_URL=https://yourdomain.com/api/mpesa/callback
   NODE_ENV=production
   ```

3. **Setup SSL/TLS**
   - Enable HTTPS (required by M-Pesa)
   - Use certificate from Let's Encrypt or similar

4. **Database Backup**
   - Backup `data/` directory
   - Setup automated backups
   - Consider migrating to database (MongoDB, PostgreSQL)

5. **Testing in Production**
   - Test with small amount first
   - Monitor logs
   - Verify callbacks received

---

## 📞 Support

For issues:

1. Check this guide's troubleshooting section
2. Review `MPESA_SETUP.md` for technical details
3. Check server logs: `console.log()` statements
4. Test individual endpoints with curl
5. Verify database files: `data/payments.json`, `data/bookings.json`
