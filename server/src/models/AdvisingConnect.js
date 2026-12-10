import mongoose from 'mongoose';
const {Schema}=mongoose; const id={type:Schema.Types.ObjectId,required:true};
const model=(name,fields)=>mongoose.model(name,new Schema(fields,{timestamps:true}));
export const AdvisingMessage=model('AdvisingMessage',{conversationId:{...id,index:true},senderId:id,kind:{type:String,enum:['text','voice'],required:true},content:{type:Schema.Types.Mixed,required:true},mime:String,replyTo:Schema.Types.ObjectId,deliveredAt:Date,readAt:Date});
export const AdvisingOfficeHours=model('AdvisingOfficeHours',{advisorId:{...id,unique:true},windows:[{day:Number,start:String,end:String}],duration:Number,revision:{type:Number,default:0}});
export const AdvisingAppointment=model('AdvisingAppointment',{conversationId:id,studentId:{...id,index:true},advisorId:{...id,index:true},termId:id,start:Date,end:Date,status:{type:String,enum:['pending','confirmed','declined','cancelled'],default:'pending'},history:[{status:String,start:Date,end:Date,at:Date}],calendarDirty:{type:Boolean,default:false}});
export const AdvisingTask=model('AdvisingTask',{conversationId:{...id,index:true},appointmentId:Schema.Types.ObjectId,description:String,deadline:Date,completedAt:Date,academicReference:{type:String,enum:['SCHEDULE', 'PREFERENCES', 'GRADUATION_PLAN', 'EXTRA_HOURS', 'EXIT_EXAMS']}});
