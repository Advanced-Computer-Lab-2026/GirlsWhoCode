import mongoose from 'mongoose';

const notificationSchema = new mongoose.Schema({
    recipientUserId: {type: mongoose.Schema.Types.ObjectId,ref: 'User',required: true,},
    type: {type: String,required: true,trim: true,},
    message: {type: String,required: true,trim: true,},
    //what kind of thing caused the notification
    relatedEntityType: {type: String,default: null,trim: true,},
    relatedEntityId: {type: mongoose.Schema.Types.ObjectId,default: null,},
    channel: {type: String,required: true,enum: ['IN_APP', 'EMAIL'],},
    deliveryStatus: {type: String,required: true,enum: ['queued', 'sent', 'failed'],},
    scheduledFor: {type: Date,default: null,},
    sentAt: {type: Date,default: null,},
    isRead: {type: Boolean, default: function () {return this.channel === 'IN_APP' ? false : undefined;}
    ,validate: {
    validator: function (value) {
    if (this.channel === 'IN_APP') {
        return typeof value === 'boolean';
    }
    return value == null;
    },
    message: 'isRead is only applicable to IN_APP notifications.',},
    },
    readAt: {type: Date,default: null,
        validate: {
        validator: function (value) {
        if (this.channel === 'IN_APP') {
        return true;
        }
        return value == null;
    },
    message: 'readAt is only applicable to IN_APP notifications.',},
    },

    //for preventing the system from accidentally creating the same notification multiple times.
    dedupeKey: {type: String,default: null,trim: true,},
},
{
    timestamps: {
        createdAt: true,
        updatedAt: false,
    },
}
);

const Notification = mongoose.model('Notification', notificationSchema);

export { Notification };