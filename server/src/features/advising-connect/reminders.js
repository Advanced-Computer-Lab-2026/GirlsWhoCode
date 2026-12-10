import { AdvisingConversation } from '../../models/AdvisingConversation.js';
import { AdvisingAppointment, AdvisingTask } from '../../models/AdvisingConnect.js';
import { notificationParticipants, deliverAdvisingNotification } from './notifications.js';
import { appointmentReminder, taskReminder } from './reminderPolicy.js';
const dateFormat = new Intl.DateTimeFormat('en-GB',{timeZone:'Africa/Cairo',dateStyle:'medium',timeStyle:'short'});
async function send(c, recipient, type, message, key) {
    try { await deliverAdvisingNotification(c,recipient,type,message,key); }
    catch (error) { if (error.code !== 11000 || !error.keyPattern?.dedupeKey) throw error; }
}
export async function sendAdvisingConnectReminders(now = new Date()) {
    for await (const row of AdvisingAppointment.find({status:'confirmed',start:{$gt:now,$lte:new Date(+now+30*60_000)}}).lean().cursor()) {
        const a = await AdvisingAppointment.findById(row._id).lean();
        if (!a || !appointmentReminder(a,now)) continue;
        const c = await AdvisingConversation.findById(a.conversationId).lean();
        if (!c || String(c.studentId)!==String(a.studentId) || String(c.advisorId)!==String(a.advisorId)) continue;
        const participants = await notificationParticipants(c);
        if (!participants) continue;
        for (const recipient of Object.values(participants)) await send(c,recipient,'APPOINTMENT_REMINDER',`Your advising appointment starts at ${dateFormat.format(a.start)} (Cairo time).`,`${a._id}:reminder:${a.start.toISOString()}`);
    }
    for await (const row of AdvisingTask.find({completedAt:null,deadline:{$lte:new Date(+now+24*60*60_000)}}).lean().cursor()) {
        const t = await AdvisingTask.findById(row._id).lean();
        const type = t && taskReminder(t,now);
        if (!type) continue;
        if (t.appointmentId && !await AdvisingAppointment.exists({_id:t.appointmentId,conversationId:t.conversationId,status:"confirmed"})) continue;
        const c = await AdvisingConversation.findById(t.conversationId).lean();
        const participants = await notificationParticipants(c);
        if (!participants) continue;
        const overdue = type==='TASK_OVERDUE';
        const key = `${t._id}:${type}:${t.deadline.toISOString()}`;
        await send(c,participants.advising_student,type,overdue?'Your advising follow-up task is overdue.':`Your advising follow-up task is due at ${dateFormat.format(t.deadline)} (Cairo time).`,key);
        if (overdue) await send(c,participants.advisor,type,'Your assigned student has an overdue follow-up task.',key);
    }
}
export function startAdvisingConnectReminders() {
    let running=false;
    async function check() {
        if (running) return;
        running=true;
        try { await sendAdvisingConnectReminders(); }
        catch(error) { console.error('Advising Connect reminder check failed:',error.message); }
        finally { running=false; }
    }
    const timer=setInterval(check,60_000);
    timer.unref();
    void check();
    return ()=>clearInterval(timer);
}
