import mongoose from 'mongoose';
const schema = new mongoose.Schema({
 studentId: {type: mongoose.Schema.Types.ObjectId, ref:'Student', required:true},
 advisorId: {type: mongoose.Schema.Types.ObjectId, ref:'User', required:true},
 advisorPinned: {type:Boolean, default:false},
 advisorUnread: {type:Number, default:0, min:0},
 studentUnread: {type:Number, default:0, min:0},
 lastSender: {type:String, enum:['student','advisor'], default:null}
}, {timestamps:true});
schema.index({studentId:1,advisorId:1},{unique:true});
export const AdvisingConversation = mongoose.model('AdvisingConversation',schema);
