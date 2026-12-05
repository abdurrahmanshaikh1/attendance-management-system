import userModel from '../../models/user.model.js'
import IUserRepository from '../contracts/IUserRepository.js'
import { AppError } from '../../utils/errors.js'
import mongoose from 'mongoose'
import { paginateAggregation } from '../../utils/pagination.js'
import UserModel from '../../models/user.model.js'

class MongoUserRepository extends IUserRepository {
  async createUser (data) {
    try {
      const user = new userModel(data)
      const savedUser = await user.save()
      return savedUser
    } catch (error) {
      console.error('Error creating user:', error)
    }
  }
  async findUserbyEmail (email) {
    if (typeof email !== "string") return null
    return userModel.findOne({ email }).collation({ locale: "en", strength: 2 })
      .select("+password").populate("roleId secondaryRoleId", "name description")
  }

  async findUserbyId (Id) {
    const isValid = mongoose.Types.ObjectId.isValid(Id)
    if (!isValid) {
      console.log('ERROR: Invalid ObjectId format:', Id)
      return null
    }
    const objectId = new mongoose.Types.ObjectId(Id)

    try {
      const [user] = await userModel.aggregate([
        { $match: { _id: objectId } },
        {
          $lookup: {
            from: 'roles',
            localField: 'roleId',
            foreignField: '_id',
            as: 'role'
          }
        },
        {
          $unwind: {
            path: '$role',
            preserveNullAndEmptyArrays: true
          }
        },
        {
          $project: {
            _id: 1,
            email: 1,
            password: 1,
            firstName: 1,
            lastName: 1,
            phoneNumber: 1,
            faceEncoding:1,
            isVerified: 1,
            role: {
              $cond: [
                { $ifNull: ['$role', false] },
                {
                  _id: '$role._id',
                  name: '$role.name',
                  description: '$role.description' // kept full description like in HEAD
                },
                null
              ]
            }
          }
        },
        { $limit: 1 }
      ])
      return user || null
    } catch (error) {
      console.error('Error finding user by ID:', error)
      throw new AppError('Failed to find user by ID', 500, error)
    }
  }

  async update (userId, newData) {
    try {
      return await userModel.findByIdAndUpdate(userId, newData, { returnDocument: "after" })
    } catch (error) {
      throw new AppError('Error in updating User', 501, error)
    }
  }

  async getAllTeachers () {
    try {
      const teachers = await userModel.aggregate([
        {
          $lookup: {
            from: 'roles',
            localField: 'roleId',
            foreignField: '_id',
            as: 'role'
          }
        },
        {
          $unwind: {
            path: '$role',
            preserveNullAndEmptyArrays: true
          }
        },
        {
          $match: {
            'role.name': 'teacher'
          }
        },
        {
          $addFields:{
            name:{
              $concat:['$firstName', ' ', '$lastName']
            }
          }
        },
        {
          $project: {
            _id: 1,
            name: 1,
          }
        }
      ])
      return teachers
    } catch (error) {
      console.error('Error fetching teachers:', error)
      throw new AppError('Failed to fetch teachers', 500, error)
    }
  }

  async getAllUsers(page = 1, limit = 10, search = ""){
    try {
      const pipeline = [
        // 🔍 SEARCH FILTER (must be first)
        ...(search
          ? [
            {
              $match: {
                $or: [
                  { firstName: { $regex: search, $options: "i" } },
                  { lastName: { $regex: search, $options: "i" } },
                  {
                    $expr: {
                      $regexMatch: {
                        input: { $concat: ["$firstName", " ", "$lastName"] },
                        regex: search,
                        options: "i",
                      },
                    },
                  },
                ],
              },
            },
          ]
          : []),
        // ROLE LOOKUP
        {
          $lookup: {
            from: "roles",
            localField: "roleId",
            foreignField: "_id",
            as: "role",
          },
        },
        {
          $unwind: {
            path: "$role",
            preserveNullAndEmptyArrays: true,
          },
        },
        // PROJECT FIELDS
        {
          $project: {
            _id: 1,
            email: 1,
            firstName: 1,
            lastName: 1,
            phoneNumber: 1,
            isVerified: 1,
            role: {
              _id: "$role._id",
              name: "$role.name",
              description: "$role.description",
            },
          },
        },
        // 🔃 SORT
        { $sort: { createdAt: -1 } },
      ];

      return await paginateAggregation(UserModel, pipeline, { page, limit });
    } catch (error) {
      console.log(error);
      
      throw new AppError("Failed to fetch all users with roles", 500, error);
    }
  }

    async getAllStudents () {
    try {
      const students = await userModel.aggregate([
        {
          $lookup: {
            from: 'roles',
            localField: 'roleId',
            foreignField: '_id',
            as: 'role'
          }
        },
        {
          $unwind: {
            path: '$role',
            preserveNullAndEmptyArrays: true
          }
        },
        {
          $match: {
            'role.name': 'student'
          }
        },
        {
          $addFields:{
            name:{
              $concat:['$firstName', ' ', '$lastName']
            }
          }
        },
        {
          $project: {
            _id: 1,
            name: 1,
          }
        }
      ])
      return students
    } catch (error) {
      console.error('Error fetching students:', error)
      throw new AppError('Failed to fetch students', 500, error)
    }
  }
}

export default MongoUserRepository
