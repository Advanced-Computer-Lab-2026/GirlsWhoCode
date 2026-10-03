import mongoose from 'mongoose';

const instructorSchema = new mongoose.Schema({
    fullName: {type: String,required: true,trim: true,},
});

const Instructor = mongoose.model('Instructor', instructorSchema);

export { Instructor };