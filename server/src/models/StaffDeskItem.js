import mongoose from 'mongoose';
const schema = new mongoose.Schema({
  owner: {type: mongoose.Schema.Types.ObjectId, required:true, index:true},
  kind: {type:String, enum:['task','event'], required:true},
  title: {type:String, required:true, trim:true, maxlength:160},
  date: {type:String, match:/^\d{4}-\d{2}-\d{2}$/},
  time: {type:String, match:/^(?:[01]\d|2[0-3]):[0-5]\d$|^$/},
  done: {type:Boolean, default:false},
}, {timestamps:true});
schema.index({owner:1,kind:1,createdAt:1});
export const StaffDeskItem = mongoose.model('StaffDeskItem', schema);
