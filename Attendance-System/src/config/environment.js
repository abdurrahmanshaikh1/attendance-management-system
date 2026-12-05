import dotenv from "dotenv";
dotenv.config({ quiet: true })

export default {
    IS_PRODUCTION: process.env.NODE_ENV === "production" || process.env.RENDER === "true",
    MONGO_URI:process.env.MONGO_URI,
    PORT:Number(process.env.PORT || process.env.POER || 5000),
    REDIS_PORT:process.env.REDIS_PORT,
    REDIS_HOST:process.env.REDIS_HOST,
    REDIS_PASSWORD:process.env.REDIS_PASSWORD,
    BREVO_API_KEY:process.env.BREVO_API_KEY,
    REFRESH_SECRET:process.env.REFRESH_SECRET,
    JWT_SECRET:process.env.JWT_SECRET,
    REFRESH_EXPIRES:process.env.REFRESH_EXPIRES || "7d",
    AWS_ACCESS_KEY:process.env.AWS_ACCESS_KEY,
    AWS_SECRET_KEY:process.env.AWS_SECRET_KEY,
    AWS_BUCKET_NAME:process.env.AWS_BUCKET_NAME,
    AWS_REGION:process.env.AWS_REGION || "ap-south-1",
    BREVO_SENDER_EMAIL:process.env.BREVO_SENDER_EMAIL,
    EMAIL_QUEUE_PREFIX:process.env.EMAIL_QUEUE_PREFIX || "bull",
    CLIENTID:process.env.CLIENT_ID,
    CLIENTSECRET:process.env.CLIENT_SECRET,
    FRONTEND_URL:process.env.FRONTEND_URL || "http://localhost:3000",
    GOOGLE_CALLBACK_URL:process.env.GOOGLE_CALLBACK_URL,
    RENDER_EXTERNAL_URL:process.env.RENDER_EXTERNAL_URL
}
