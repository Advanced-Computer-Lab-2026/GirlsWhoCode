import mongoose from 'mongoose';
import { req91MockIdentity } from '../services/req91MockIdentityPolicy.js';

const advisorMembershipSchema = new mongoose.Schema({
    isActive: {type: Boolean,required: true,default: false},
},
{
    _id: false,
}
);

const userSchema = new mongoose.Schema({
    fullName: { type: String, required: true, trim: true },
    gucEmail: { type: String, required: true , trim : true,
        validate: {
            validator: function(value){
                if (!this.role) return true;
                const normalizedEmail = value.trim().toLowerCase();
                if (req91MockIdentity(normalizedEmail, this.role)) return true;

                if (this.role === 'STUDENT') {
                    return normalizedEmail.endsWith('@student.guc.edu.eg');
                }

                return normalizedEmail.endsWith('@guc.edu.eg');
            },
            message: 'Email domain does not match the user role.',
        },
    },
    normalizedEmail: {type: String,required: true,unique: true},
    passwordHash: {type: String,required: true,},
    role: {type: String,required: true,enum: ['STUDENT', 'ADVISOR', 'COORDINATOR', 'ADMINISTRATOR'],},
    accountStatus: {type: String,required: true,enum: ['ACTIVE', 'INACTIVE'],},

    profilePicture: { type: String, select: false },

    advisorMembership: {type: advisorMembershipSchema,default: undefined,required: function () {return this.role === 'ADVISOR';},
    //to ensure students and other roles do not have advisorMembership
    validate: {validator: function (value) {
        const role = this.role ?? (typeof this.getFilter === 'function' ? this.getFilter()?.role : undefined);
        if (role === 'ADVISOR' || this.role === 'ADVISOR') {
            return true;
        }
        return value == null;
        },
        message: 'advisorMembership is only allowed for Advisors.',
    },
    },
},
{
    timestamps: true,
}
);
// Automatically creates/updates normalizedEmail from gucEmail before validation.
userSchema.pre('validate', function () {
    if (this.gucEmail) {
        this.normalizedEmail = this.gucEmail.trim().toLowerCase();
    }
});

userSchema.index({ fullName: 1 });
userSchema.index({ accountStatus: 1 });

const User = mongoose.model('User', userSchema);

export { User };

