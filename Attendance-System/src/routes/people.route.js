import express from "express";
import {randomBytes} from "node:crypto";
import {authMiddleware,requireRole} from "../middlewares/authMiddleware..js";
import User from "../models/user.model.js";
import Role from "../models/role.model.js";
import {AppError} from "../utils/errors.js";
import {publicAccount} from "../services/sessionAuth.service.js";
import {queueVerification,verificationDeliveryEnabled} from "../services/user.service.js";
const router=express.Router();router.use(authMiddleware,requireRole("manager"));
router.post("/",async(req,res)=>{
 const {firstName,lastName,phoneNumber,role:roleName}=req.body??{};const email=typeof req.body?.email==="string"?req.body.email.trim().toLowerCase():"";const sample=req.body?.sample===true;
 if(!["teacher","student"].includes(roleName)||![firstName,lastName,phoneNumber].every(value=>typeof value==="string"&&value.trim()&&value.trim().length<=100)||!/^\S+@\S+\.\S+$/.test(email))throw new AppError("Enter a name, email, phone and Teacher or Student role.",400);
 if(sample&&(!email.endsWith("@example.test")||!firstName.startsWith("Sample ")))throw new AppError("Sample records need a Sample name and an @example.test email.",400);
 if(!sample&&email.endsWith(".test"))throw new AppError("Reserved addresses must be labelled sample records.",400);
 if(!sample&&!verificationDeliveryEnabled())throw new AppError("Verification email is unavailable. No account was created.",503);
 const role=await Role.findOne({name:roleName});if(!role)throw new AppError("Role not configured.",409);
 const password=randomBytes(24).toString("base64url");
 const user=await User.create({firstName,lastName,email,phoneNumber,roleId:role._id,password,faceDescriptor:[],isVerified:sample,isSample:sample});
 let verificationQueued=false;
 if(!sample){
   try{await queueVerification(user);verificationQueued=true;}
   catch(error){console.error("Provisioned account verification could not be queued:",error.name);}
 }
 await user.populate("roleId");res.status(201).json({data:publicAccount(user),initialPassword:password,verificationQueued});
});
export default router;
