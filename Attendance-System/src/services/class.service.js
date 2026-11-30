import {classFields} from "./academic.service.js";
import {classModel} from "../models/class.model.js";
import mongoClassRepository from "../repositories/implementations/mongoClassRepository.js";
import { AppError } from "../utils/errors.js";
import { courseModel } from "../models/course.model.js";
import { enrollmentModel } from "../models/enrollment.model.js";

class classService{
    constructor(){
        this.mongoClassRepository = new mongoClassRepository();
    }
    async createClass(data){
        let classData = this.mongoClassRepository.createClass(await classFields(data));
        return classData;
    }
    async getAllClassOfUser(userId){
        return await this.mongoClassRepository.getAllClassOfUser(userId);
    }
    async getClass(classId){
        return await this.mongoClassRepository.getClass(classId);
    }
    async getAllClass(){
        return await this.mongoClassRepository.getAllClass();
    }
    async updateClass(classId, data){
        const existing=await classModel.findById(classId);
        if(!existing)throw new AppError("Class not found.",404);
        return await this.mongoClassRepository.updateClass(classId, await classFields(data,existing));
    }
    async deleteClass(classId){
        if(!classId){
            throw new AppError("Class id is required",400);
        }
        const [courses, enrollments] = await Promise.all([
            courseModel.exists({ class: classId }),
            enrollmentModel.exists({ class: classId }),
        ]);
        if (courses || enrollments) throw new AppError("Remove the class courses and enrollments before deleting it.", 409);
        return await this.mongoClassRepository.deleteClass(classId);
    }
}

export default classService;
