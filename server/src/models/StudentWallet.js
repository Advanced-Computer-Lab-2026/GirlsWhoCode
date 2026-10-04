import mongoose from 'mongoose';

const studentWalletSchema = new mongoose.Schema({
 
 studentId:{ type : mongoose.Schema.Types.ObjectId, ref: 'Student', required: true, unique: true },
 balance: { type: Number, required: true, default: 0, min: 0 },
 updatedAt: { type: Date, required: true, default: Date.now },
});

const StudentWallet = mongoose.model('StudentWallet', studentWalletSchema);

export { StudentWallet };