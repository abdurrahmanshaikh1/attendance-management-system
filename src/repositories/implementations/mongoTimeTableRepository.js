import { timetableModel } from "../../models/timeTable.model.js";
import ITimeTableRepository from "../contracts/ITimeTableRepository.js";
import { AppError } from "../../utils/errors.js";
import mongoose from "mongoose";

class mongoTimeTableRepository extends ITimeTableRepository {
    async create(data) {
        try {
            return await timetableModel.create(data);
        } catch (error) {
            console.error("Error creating timetable:", error);
            throw new AppError("Failed to create timetable", 500);
        }
    }

// async getAll() {
//     try {
//         const result = await timetableModel.aggregate([
//             // courses populate
//             {
//                 $lookup: {
//                     from: "courses",
//                     localField: "courses",
//                     foreignField: "_id",
//                     as: "courses"
//                 }
//             },

//             // classes populate
//             {
//                 $lookup: {
//                     from: "classes",
//                     localField: "classes",
//                     foreignField: "_id",
//                     as: "classes"
//                 }
//             },

//             // users populate
//             {
//                 $lookup: {
//                     from: "users",
//                     localField: "users",
//                     foreignField: "_id",
//                     as: "users"
//                 }
//             },

//             // select fields
//             {
//                 $project: {
//                     _id: 1,
//                     semester: 1,
//                     courses: {
//                         $map: {
//                             input: "$courses",
//                             as: "course",
//                             in: {
//                                 _id: "$$course._id",
//                                 name: "$$course.name",
//                                 code: "$$course.code"
//                             }
//                         }
//                     },

//                     classes: {
//                         $map: {
//                             input: "$classes",
//                             as: "class",
//                             in: {
//                                 _id: "$$class._id",
//                                 name: "$$class.name",
//                                 section: "$$class.section"
//                             }
//                         }
//                     },

//                     users: {
//                         $map: {
//                             input: "$users",
//                             as: "user",
//                             in: {
//                                 _id: "$$user._id",
//                                 name: "$$user.name",
//                                 email: "$$user.email"
//                             }
//                         }
//                     },
//                     createdBy: 1,
//                     createdAt: 1,
//                     updatedAt: 1
//                 }
//             }
//         ]);

//         return result;
//     } catch (error) {
//         console.error("Error fetching all timetables:", error);
//         throw new AppError(error.message, 500);
//     }
// }

async findBySemester(semesterId) {
  return await timetableModel.aggregate([
    // Stage 1: Semester filter
    {
      $match: {
        semester: new mongoose.Types.ObjectId(semesterId)
      }
    },

    // Stage 2: Course join
    {
      $lookup: {
        from: "courses",
        localField: "course",
        foreignField: "_id",
        as: "course"
      }
    },
    {
      $unwind: "$course"
    },

    // Stage 3: Class join
    {
      $lookup: {
        from: "classes",
        localField: "class",
        foreignField: "_id",
        as: "class"
      }
    },
    {
      $unwind: "$class"
    },

    // Stage 4: Teacher join
    {
      $lookup: {
        from: "users",
        localField: "teacher",
        foreignField: "_id",
        as: "teacher"
      }
    },
    {
      $unwind: "$teacher"
    },

    // Stage 5: Sirf chahiye wali fields rakho
    {
      $project: {
        _id: 1,
        dayOfWeek: 1,
        startTime: 1,
        endTime: 1,
        room: 1,
        semester: 1,
        createdAt: 1,

        // Course fields
        "course._id": 1,
        "course.name": 1,
        "course.code": 1,

        // Class fields
        "class._id": 1,
        "class.name": 1,
        "class.section": 1,

        // Teacher fields — password exclude
        "teacher._id": 1,
        "teacher.name": 1,
        "teacher.email": 1
      }
    },

    // Stage 6: Sort — pehle day, phir time
    {
      $sort: {
        dayOfWeek: 1,
        startTime: 1
      }
    }
  ]);
}


    async findBySemesterRaw(semesterId) {
        try {
            // Populate ke bina — lecture generation ke liye
            return await timetableModel.find({ semester: semesterId });
        } catch (error) {
            console.error("Error finding timetable raw:", error);
            throw new AppError("Failed to fetch timetable data", 500);
        }
    }

    async deleteById(id) {
        try {
            const timetable = await timetableModel.findByIdAndDelete(id);
            if (!timetable) {
                throw new AppError("Timetable entry not found", 404);
            }
            return timetable;
        } catch (error) {
            console.error("Error deleting timetable:", error);
            if (error instanceof AppError) throw error;
            throw new AppError("Failed to delete timetable entry", 500);
        }
    }
}

export default mongoTimeTableRepository;
