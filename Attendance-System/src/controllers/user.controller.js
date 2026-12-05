import UserService from "../services/user.service.js";
import { updatePeopleRole } from "../services/people.service.js";

class UserController {
    constructor() {
        this.userService = new UserService();

        this.getAllTeachers = this.getAllTeachers.bind(this);

        this.getAllUsers = this.getAllUsers.bind(this);

        this.getAllStudents = this.getAllStudents.bind(this);
    }
    async updateUserRole(req, res) {
        if (typeof req.body?.roleId !== "string") {
            return res.status(400).json({ success: false, message: "Choose a role." });
        }
        const user = await updatePeopleRole(req, req.params.id, req.body.roleId);
        res.json({ success: true, message: "User role updated successfully", user });
    }

    async removeUserRole(req, res) {
        const user = await updatePeopleRole(req, req.params.id, null);
        res.json({ success: true, message: "User access removed.", user });
    }
    async updateUser(req,res,next){
        const userData = req.body;
        const user = await this.userService.update(req.userId,userData);

        res.status(200).json({
            success:true,
            data:user,
            message:"profile updated successfully"
        })
    }

    async getAllTeachers(req, res, next) {
        try {
            const teachers = await this.userService.getAllTeachers()

            return res.status(200).json({
                success: true,
                message: "Teachers retrieved successfully",
                data: teachers,
                count: teachers.length,
            });
        } catch (error) {
            next(error);
        }
    }

    async getAllUsers(req,res,next){
        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 10;
        const search = req.query.search || "";

        const result = await this.userService.getAllUsers(page,limit,search);

        res.status(200).json({
            success:true,
            data:result,
            pagination:result.pagination,
            message:"User fetched successfully"
        })
        
    }

        async getAllStudents(req, res, next) {
        try {
            const students = await this.userService.getAllStudents()

            return res.status(200).json({
                success: true,
                message: "Students retrieved successfully",
                data: students,
                count: students.length,
            });
        } catch (error) {
            next(error);
        }
    }
}

export default new UserController();
