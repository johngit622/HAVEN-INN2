# 🎯 M-Pesa Production Flow - Quick Reference Card

## 📋 What Was Built

A **complete production M-Pesa payment flow** for Haven Inn booking system with real-time status polling and automatic database updates.

---

## 🔄 The Complete Flow (10 Steps)

```
User Books Room
    ↓
User Clicks "Pay with M-Pesa"
    ↓
Backend Sends STK Push to M-Pesa
    ↓
User Receives Prompt on Phone
    ↓
User Enters PIN
    ↓
M-Pesa Processes Payment
    ↓
M-Pesa Sends Callback to Backend
    ↓
Frontend Polls Payment Status
    ↓
Payment Confirmed! ✅
    ↓
Booking Status Updated to "Paid"
    ↓
User Redirected to Dashboard
```

---

## 🚀 Quick Start (60 Seconds)

```bash
# 1. Setup .env
echo "MPESA_CONSUMER_KEY=your_key" > .env
echo "MPESA_CONSUMER_SECRET=your_secret" >> .env
echo "MPESA_SHORT_CODE=174379" >> .env
echo "MPESA_PASSKEY=bfb279f9aa9bdbcf158e97dd1a503b6015d86422693d626324e5e0a9cf220618" >> .env
echo "MPESA_CALLBACK_URL=http://localhost:5000/api/mpesa/callback" >> .env

# 2. Start Server
npm install
npm start

# 3. Open Browser
# Go to: http://localhost:5000/guest/dashboard.html
```

---

## 📡 API Endpoints (3 Main)

### 1. Initiate Payment

```
POST /api/mpesa/stkpush
Input:  {phone: "254712345678", bookingId: 1}
Output: {success: true, checkoutRequestId: "ws_CO_..."}
```

### 2. Check Payment Status

```
GET /api/mpesa/payment-status?bookingId=1
Output: {success: true, payment: {status: "completed", amount: 3500}}
```

### 3. M-Pesa Callback (Automatic)

```
POST /api/mpesa/callback
(Sent by M-Pesa servers automatically)
Updates: payments.json + bookings.json
```

---

## 💾 Database Files Updated

### payments.json

```json
{
  "id": 1,
  "bookingId": 1,
  "phone": "254712345678",
  "amount": 3500,
  "status": "completed",
  "mpesaReceipt": "MYX1234567"
}
```

### bookings.json

```json
{
  "id": 1,
  "paymentStatus": "paid",
  "paymentMethod": "mpesa",
  "paymentRef": "MYX1234567"
}
```

---

## ⏱️ Polling Details

- **Interval**: Every 2 seconds
- **Maximum Wait**: 5 minutes (300 seconds)
- **Status Check**: GET /api/mpesa/payment-status
- **UI Update**: Real-time with elapsed timer

---

## ✅ Live UI During Payment

```
┌─────────────────────────────────┐
│ ⏳ Payment Status: Checking     │
│ Elapsed: 24s (max 300s)         │
│ Checking payment status...      │
└─────────────────────────────────┘
         ↓ (After payment)
┌─────────────────────────────────┐
│ ✅ Payment Confirmed!           │
│ Amount: Ksh 3,500               │
│ Receipt: MYX1234567             │
│ Your booking has been confirmed │
└─────────────────────────────────┘
```

---

## 📱 Phone Number Formats (All Valid)

✅ `254712345678` - Standard  
✅ `0712345678` - Local (auto-converted)  
✅ `+254712345678` - International (auto-converted)  
❌ `712345678` - Invalid (missing country code)

---

## 🧪 Test Payment (cURL)

```bash
# 1. Create Booking
curl -X POST http://localhost:5000/api/bookings \
  -d '{"email":"test@example.com","roomName":"Deluxe Room","checkin":"2026-04-20","checkout":"2026-04-22"}' \
  -H "Content-Type: application/json"

# 2. Send STK Push (Replace 1 with bookingId from above)
curl -X POST http://localhost:5000/api/mpesa/stkpush \
  -d '{"phone":"254712345678","bookingId":1}' \
  -H "Content-Type: application/json"

# 3. Check Payment Status
curl "http://localhost:5000/api/mpesa/payment-status?bookingId=1"
```

---

## 🔐 Security Notes

- ✅ Phone numbers validated and normalized
- ✅ Bookings verified before payment
- ✅ Callbacks signed by M-Pesa
- ✅ All amounts validated
- ✅ Database updated on callback only

---

## 📊 Payment States

| State          | Description          | Next Action    |
| -------------- | -------------------- | -------------- |
| `pending`      | Waiting for user PIN | Poll status    |
| `completed`    | Payment successful   | Update booking |
| `failed`       | Payment rejected     | Show error     |
| `mock-success` | Test mode            | Show success   |

---

## ❌ Common Errors & Fixes

| Error                 | Cause           | Fix                      |
| --------------------- | --------------- | ------------------------ |
| Invalid phone         | Wrong format    | Use 254XXXXXXXXX         |
| Booking not found     | ID incorrect    | Check bookingId          |
| M-Pesa rejected       | Bad credentials | Update .env              |
| Callback not received | URL unreachable | Use HTTPS + valid domain |

---

## 📈 Monitoring

### Check Payment Status

```bash
cat data/payments.json | jq '.[] | {id, status, amount}'
```

### Check Booking Status

```bash
cat data/bookings.json | jq '.[] | {id, paymentStatus, roomName}'
```

### Watch Logs

```bash
npm start  # Logs appear here
```

---

## 🎯 Success Criteria

- [ ] User can book room
- [ ] STK push sends successfully
- [ ] Phone prompt appears on user's phone
- [ ] User enters PIN
- [ ] Frontend shows "Checking..." status
- [ ] Payment status changes to "completed"
- [ ] Booking status changed to "paid"
- [ ] User sees success message
- [ ] Receipt number displayed
- [ ] User redirected to dashboard

---

## 📚 Full Documentation

- **Setup Guide**: `MPESA_SETUP.md`
- **Testing Guide**: `TESTING_GUIDE.md`
- **Implementation Summary**: `IMPLEMENTATION_SUMMARY.md`

---

## 🚀 Key Features

✨ **Real-Time Updates** - Live status polling every 2s  
✨ **Auto Confirmation** - No manual verification needed  
✨ **Error Handling** - Detailed error messages  
✨ **Production Ready** - Full error handling & validation  
✨ **User Friendly** - Clear UI feedback  
✨ **Secure** - Validated payments & bookings

---

## 📞 Production Deployment

**Before Going Live:**

1. ✅ Get production M-Pesa credentials
2. ✅ Update `.env` with production values
3. ✅ Change `MPESA_BASE_URL` to production
4. ✅ Setup HTTPS/SSL certificate
5. ✅ Update `MPESA_CALLBACK_URL` to HTTPS domain
6. ✅ Test with small amount
7. ✅ Setup payment alerts
8. ✅ Backup `data/` directory
9. ✅ Monitor logs for errors

---

## ⏱️ Timeline

- **Payment Request**: Sent immediately
- **STK Push**: User sees prompt within 5-10 seconds
- **PIN Entry**: User has 2 minutes to enter PIN
- **Callback**: Received immediately after payment
- **Status Polling**: Updates every 2 seconds
- **Booking Update**: Within 5 seconds of callback
- **UI Confirmation**: Shows within 10 seconds

---

## 💡 Tips

1. **Always use HTTPS in production** - M-Pesa requires HTTPS callbacks
2. **Phone formatting matters** - System auto-corrects but validate input
3. **Amount precision** - Stored as integers (3500 = Ksh 3,500)
4. **Database is JSON** - Easy to backup, consider MongoDB for scale
5. **Polling is efficient** - Only 2-second intervals, minimal load

---

_Last Updated: April 13, 2026_  
_Status: ✅ Production Ready_
