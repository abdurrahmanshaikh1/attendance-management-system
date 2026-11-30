import {createHmac,randomBytes,timingSafeEqual} from "node:crypto";
import config from "../config/environment.js";
import {redisClient} from "../config/redis.js";
import {AppError} from "../utils/errors.js";
const hash=value=>createHmac("sha256",config.JWT_SECRET).update(value).digest("hex");
export async function attendanceGuard(req,res,next){
 const bucket=`attendance:rate:${req.userId}:${Math.floor(Date.now()/60000)}`;
 const count=await redisClient.incr(bucket);if(count===1)await redisClient.expire(bucket,65);
 if(count>20){res.set("Retry-After","60");throw new AppError("Too many attendance attempts. Wait one minute.",429);}
 let [device,signature]=(req.cookies.attendanceDevice||"").split(".");
 const expected=device&&hash(device);
 if(!device||!/^[a-f0-9]{48}$/.test(device)||!signature||signature.length!==64||!timingSafeEqual(Buffer.from(signature),Buffer.from(expected))){device=randomBytes(24).toString("hex");res.cookie("attendanceDevice",`${device}.${hash(device)}`,{httpOnly:true,sameSite:"lax",secure:process.env.NODE_ENV==="production",maxAge:90*86400000,path:"/"});}
 req.attendanceContext={ipHash:hash(req.ip||"unknown"),deviceHash:hash(device)};next();
}
