const express = require("express");
const cors = require("cors");
const axios = require("axios");
require("dotenv").config();

const app = express();

app.use(cors());
app.use(express.json());
 

// Test route
app.get("/", (req, res) => {
    res.send("M-PESA backend is running!");
});

// Darajaauthentication route
app.get("/auth", async (req, res) => {
    try {
        const response = await axios.get(
            `${process.env.DARAJA_BASE_URL}/oauth/v1/generate?grant_type=client_credentials`,
            {
                auth: {
                    username: process.env.DARAJA_CONSUMER_KEY,
                    password: process.env.DARAJA_CONSUMER_SECRET
                }
            }

        );

        res.json({
            message: "Safaricom authentcation successful!",
            tokenReceived: !!response.data.access_token
        });

    } catch (error) {
        console.error("Authentication error:", error.response?.data || error.message);
        res.status(500).json({
            message: "Authentication failed. Check your credentials and settings."

        });

    }
});

const stkPush = async (req, res) => {
    try {
        const { phoneNumber, amount } = req.body;
        
        if(!phoneNumber || !/^254[17]\d{8}$/.test(phoneNumber)) {
            return res.status(400).json({
                message: "Enter a valid phone number in 254 format."

            });

        }
        if (Number(amount) !==1) {
            return res.status(400).json({
                message: "For this sandbox test, use KSH 1."

            });

        }

        // Get access token
        const tokenResponse = await axios.get(
            `${process.env.DARAJA_BASE_URL}/oauth/v1/generate?grant_type=client_credentials`,
            {
                auth: {
                    username: process.env.DARAJA_CONSUMER_KEY,
                    password: process.env.DARAJA_CONSUMER_SECRET
                }
            }
        );
        const accessToken = tokenResponse.data.access_token;

        // Generate timestamp and password
        const timestamp = new Date().toISOString()
        .replace(/[-:TZ.]/g, "")
        .slice(0, 14);

        const password = Buffer.from(
            process.env.DARAJA_SHORTCODE +
            process.env.DARAJA_PASSKEY +
            timestamp).toString("base64");

        
        // Send STK Push request
        const response = await axios.post(
            `${process.env.DARAJA_BASE_URL}/mpesa/stkpush/v1/processrequest`,
            {
                BusinessShortCode: process.env.DARAJA_SHORTCODE,
                Password: password,
                Timestamp: timestamp,
                TransactionType: "CustomerPayBillOnline",
                Amount: 1,
                PartyA: phoneNumber,
                PartyB: process.env.DARAJA_SHORTCODE,
                PhoneNumber: phoneNumber,
                CallBackURL: process.env.DARAJA_CALLBACK_URL,
                AccountReference: "UNIVERSITY",
                TransactionDesc: "Student fee"
            },
            {
                headers:{
                    Authorization: `Bearer ${accessToken}`,
                    "Content-Type": "application/json"
                }
            }
        );

        res.json(response.data);

    } catch (error)
    {
        console.error(
            "STK Push error:",
            error.response?.data || error.message
        );

        res.status(500).json({
            message: "Could not initiate M-PESA payment."
        });
    }
};

app.post("/stkpush", stkPush);

app.post("/callback", (req, res) => {
    console.log("M-PESA callback received!");

    const callback = req.body?.Body?.stkCallback;

    if (!callback) {
        console.log("Invalid callback data received.");
        return res,sendStatus(400);
    }

    console.log("Checkout Request ID:", callback.CheckoutRequestID);
    console.log("Result Code:", callback.ResultCode);
    console.log("Result Description:", callback.ResultDesc);

    if (callback.ResultCode === 0) {
        const items = callback.CallbackMetadata?.Item || [];

        const paymentDetails = {};

        items.forEach(item => {
            paymentDetails[item.Name] = item.Value;

        });

        console.log("Payment successful!");
        console.log("M-PESA Receit:", paymentDetails.MpesaReceiptNumber);
        console.log("Amount:", paymentDetails.Amount);
        console.log("Phone:", paymentDetails.PhoneNumber);
    }else {
        console.log("Payment was not completed.");

    }
    res.json({
        ResultCode: 0,
        ResultDesc: "Callback received successfully"
    });
});

// Start server
const PORT = process.env.PORT || 3000;

app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on port ${PORT}`);

});
