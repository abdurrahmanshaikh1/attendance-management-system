import {randomUUID} from "node:crypto";
import {redisClient} from "../config/redis.js";
import {AppError} from "./errors.js";
// Shared by all API workers. Bound inference requests to prevent close/refresh races.
export async function withAttendanceLock(id,operation){
 const key=`attendance:lock:${id}`,owner=randomUUID();
 if(!await redisClient.set(key,owner,{NX:true,PX:120000}))throw new AppError("Another attendance operation is in progress. Retry shortly.",409);
 try{return await operation();}finally{await redisClient.eval("if redis.call('get',KEYS[1]) == ARGV[1] then return redis.call('del',KEYS[1]) else return 0 end",{keys:[key],arguments:[owner]});}
}
