import mongoose from 'mongoose';

// Update validators receive a Query, while document validators receive a document.
// A channel-constrained update can safely validate against that exact channel.
// Without either a new channel or an equality filter, remain fail-closed.
function validationChannel(context) {
    return context instanceof mongoose.Query
        ? context.get('channel') ?? context.getFilter().channel
        : context.channel;
}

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
    if (validationChannel(this) === 'IN_APP') {
        return typeof value === 'boolean';
    }
    return value == null;
    },
    message: 'isRead is only applicable to IN_APP notifications.',},
    },
    readAt: {type: Date,default: null,
        validate: {
        validator: function (value) {
        if (validationChannel(this) === 'IN_APP') {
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

// Null keys remain available for notifications that do not represent a unique event.
notificationSchema.index(
    { recipientUserId: 1, channel: 1, dedupeKey: 1 },
    { unique: true, partialFilterExpression: { dedupeKey: { $type: 'string' } } },
);

const Notification = mongoose.model('Notification', notificationSchema);

export { Notification };
