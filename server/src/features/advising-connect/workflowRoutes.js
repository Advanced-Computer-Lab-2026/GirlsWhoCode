import {Router} from 'express';
import mongoose from 'mongoose';
import {z} from 'zod';
import {
  AdvisingOfficeHours as O,
  AdvisingAppointment as A,
  AdvisingTask as T
} from '../../models/AdvisingConnect.js';
import {Student} from '../../models/Student.js';
import {User} from '../../models/User.js';
import {AdvisingConversation} from '../../models/AdvisingConversation.js';
import {Schedule} from '../../models/Schedule.js';
import {CourseOffering} from '../../models/CourseOffering.js';
import {AcademicTerm} from '../../models/AcademicTerm.js';
import {CalendarIntegration} from '../../models/CalendarIntegration.js';
import {
  googleConfig,
  decryptCredentials,
  refreshGoogleAccess,
  upsertGoogleEvent,
  removeGoogleEvent
} from '../../services/googleCalendarProvider.js';
import {requireCsrfToken} from '../../middleware/csrfProtection.js';
import {requireFeatureActors} from '../../middleware/requireFeatureUser.js';
import {conversation,error,oid,notify} from './messageRoutes.js';
import {canAccessConversation} from './authorization.js';
import {dayWindows,localDate,overlap} from '../teamup/policy.js';

export const workflows = Router();

const r = workflows;
const advisor = requireFeatureActors('advisor');
const student = requireFeatureActors('advising_student');
const csrf = requireCsrfToken;
const p = '/conversations/:id';

const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);

const hours = z.object({
  duration: z.number().int().min(10).max(120),
  windows: z.array(
    z.object({
      day: z.number().int().min(1).max(7),
      start: clock,
      end: clock
    }).strict()
  ).max(30)
}).strict();

// Read-only dashboard projection; never expose another advisor's meetings.
r.get('/advisor-appointments', advisor, async (req,res) => {
  const meetings = await A.find({advisorId:req.user.id,status:{$in:['pending','confirmed']},end:{$gt:new Date()}})
    .select('conversationId studentId advisorId start end status createdAt').sort({start:1}).lean();
  const students = await Student.find({_id:{$in:meetings.map(a=>a.studentId)},assignedAdvisorId:req.user.id,studentType:'ADVISING',enrollmentStatus:'active'}).select('userId').lean();
  const users = await User.find({_id:{$in:students.map(s=>s.userId)},accountStatus:'ACTIVE'}).select('fullName').lean();
  const conversations = await AdvisingConversation.find({_id:{$in:meetings.map(a=>a.conversationId)},advisorId:req.user.id}).select('studentId advisorId').lean();
  const studentMap = new Map(students.map(s=>[String(s._id),s]));
  const userMap = new Map(users.map(u=>[String(u._id),u]));
  const conversationMap = new Map(conversations.map(c=>[String(c._id),c]));
  const data = [];
  for (const a of meetings) {
    const c = conversationMap.get(String(a.conversationId));
    const peer = userMap.get(String(studentMap.get(String(a.studentId))?.userId));
    if (!peer || !c || String(c.studentId)!==String(a.studentId) || !await canAccessConversation(req.user,c)) continue;
    data.push({_id:a._id,conversationId:a.conversationId,studentName:peer.fullName,start:a.start,end:a.end,status:a.status,createdAt:a.createdAt});
  }
  res.json({data});
});

r.get('/office-hours', advisor, async (req,res) => {
  res.json({
    data: await O.findOne({
      advisorId: req.user.id
    }).lean()
  });
});

r.put('/office-hours', csrf, advisor, async (req,res) => {
  const v = hours.safeParse(req.body);

  if (
    !v.success ||
    v.data.windows.some(w => w.start >= w.end) ||
    v.data.windows.some((w,i) =>
      v.data.windows.slice(i+1).some(x =>
        x.day === w.day &&
        x.start < w.end &&
        w.start < x.end
      )
    )
  ) {
    return error(res,400,'Invalid office hours.');
  }

  await O.createIndexes();

  res.json({
    data: await O.findOneAndUpdate(
      {advisorId: req.user.id},
      {
        $set: v.data,
        $inc: {revision: 1}
      },
      {
        upsert: true,
        new: true
      }
    )
  });
});

async function options(
  c,
  termId,
  date,
  session,
  ignore,
  details = false
) {
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    !Number.isFinite(Date.parse(date)) ||
    new Date(date).toISOString().slice(0,10) !== date
  ) {
    return null;
  }

  const o = await O.findOne({
    advisorId: c.advisorId
  }).session(session).lean();

  if (!o) {
    return details
      ? {
          slots: [],
          reason: 'OFFICE_HOURS_MISSING'
        }
      : [];
  }

  const term = oid(termId)
    ? await AcademicTerm.findById(termId)
        .session(session)
        .lean()
    : null;

  let reason =
    !term ||
    date < localDate(term.termStartDate) ||
    date > localDate(term.termEndDate)
      ? 'Outside a verified academic term.'
      : null;

  const busy = [];

  if (!reason) {
    const s = await Schedule.findOne({
      studentId: c.studentId,
      academicTermId: termId,
      state: {
        $in: [
          'PROCESSED',
          'READY_FOR_STUDENT_REVIEW'
        ]
      }
    }).session(session).lean();

    if (!s) {
      reason = 'Your academic schedule is not available.';
    } else {
      const offerings = await CourseOffering.find({
        _id: {
          $in: s.courseAssignments.map(
            x => x.courseOfferingId
          )
        },
        academicTermId: termId
      }).session(session).lean();

      for (const a of s.courseAssignments) {
        const offering = offerings.find(
          x => String(x._id) === String(a.courseOfferingId)
        );

        if (!offering) {
          reason = 'Your academic schedule could not be verified.';
          break;
        }

        for (const id of a.assignedSlotIds) {
          const slot = offering.slots.find(
            x => String(x._id) === String(id)
          );

          if (
            !slot ||
            !clock.safeParse(slot.startTime).success ||
            !clock.safeParse(slot.endTime).success ||
            slot.startTime >= slot.endTime
          ) {
            reason = 'Your academic schedule could not be verified.';
            break;
          }

          busy.push(
            ...dayWindows(date, [
              {
                day: slot.day,
                start: slot.startTime,
                end: slot.endTime
              }
            ])
          );
        }
      }
    }
  }

  if (reason && !details) {
    return null;
  }

  const booked = await A.find({
    $or: [
      {advisorId: c.advisorId},
      {studentId: c.studentId}
    ],
    status: 'confirmed',
    ...(ignore
      ? {_id: {$ne: ignore}}
      : {})
  }).session(session).lean();

  const result = [];

  for (const w of dayWindows(date,o.windows)) {
    for (
      let t = +w.start;
      t + o.duration * 60000 <= +w.end;
      t += o.duration * 60000
    ) {
      const slot = {
        start: new Date(t),
        end: new Date(t + o.duration * 60000)
      };

      const reasons = [
        ...(t <= Date.now()
          ? ['This appointment time has passed.']
          : []),

        ...(reason
          ? [reason]
          : []),

        ...(busy.some(b => overlap(b,slot))
          ? ['Conflicts with your academic schedule.']
          : []),

        ...(booked.some(b =>
          String(b.studentId) === String(c.studentId) &&
          overlap(b,slot)
        )
          ? ['You already have an appointment at this time.']
          : []),

        ...(booked.some(b =>
          String(b.advisorId) === String(c.advisorId) &&
          overlap(b,slot)
        )
          ? ['Your Advisor is unavailable at this time.']
          : [])
      ];

      if (details) {
        result.push({
          ...slot,
          available: !reasons.length,
          reasons
        });
      } else if (!reasons.length) {
        result.push(slot);
      }
    }
  }

  return details
    ? {
        slots: result,
        reason: reason
          ? (
              reason === 'Outside a verified academic term.'
                ? 'TERM_UNVERIFIED'
                : 'SCHEDULE_UNVERIFIED'
            )
          : null
      }
    : result;
}

r.get(p+'/options', conversation, async (req,res) => {
  const details = req.query.details === '1';

  const ignore = oid(req.query.ignore)
    ? await A.findOne({
        _id: req.query.ignore,
        conversationId: req.conversation._id,
        status: {
          $in: ['pending','confirmed']
        }
      }).select('_id').lean()
    : null;

  const data = await options(
    req.conversation,
    req.query.termId,
    req.query.date,
    null,
    ignore?._id,
    details
  );

  if (data === null) {
    return error(
      res,
      409,
      'No verified schedule or valid term.'
    );
  }

  res.json({data});
});

r.get(p+'/appointments', conversation, async (req,res) => {
  res.json({
    data: await A.find({
      conversationId: req.conversation._id
    }).sort({start: -1}).lean()
  });
});

const booking = z.object({
  termId: z.string(),
  start: z.string().datetime(),
  date: z.string()
}).strict();

async function choose(c,b,session,ignore) {
  const slots = await options(
    c,
    b.termId,
    b.date,
    session,
    ignore
  );

  return slots?.find(
    s => +s.start === Date.parse(b.start)
  );
}

const conflict = () => Object.assign(
  new Error('Appointment is no longer available.'),
  {status: 409}
);

r.post(
  p+'/appointments',
  csrf,
  student,
  conversation,
  async (req,res) => {
    const v = booking.safeParse(req.body);

    if (!v.success) {
      return error(res,400,'Invalid appointment.');
    }

    const c = req.conversation;

    let a;

    await mongoose.connection.transaction(async session => {
      const slot = await choose(c,v.data,session);

      if (!slot) {
        throw conflict();
      }

      [a] = await A.create(
        [
          {
            conversationId: c._id,
            studentId: c.studentId,
            advisorId: c.advisorId,
            termId: v.data.termId,
            ...slot,
            history: [
              {
                status: 'pending',
                ...slot,
                at: new Date()
              }
            ]
          }
        ],
        {session}
      );

      await notify(
        c,
        req.user.actor,
        'APPOINTMENT_REQUESTED',
        a._id,
        String(a._id),
        session
      );
    });

    res.status(201).json({data: a});
  }
);

r.post(
  p+'/appointments/:appointmentId/action',
  csrf,
  conversation,
  async (req,res) => {
    const action = req.body?.action;

    if (
      ![
        'confirm',
        'decline',
        'cancel',
        'reschedule'
      ].includes(action) ||
      !oid(req.params.appointmentId)
    ) {
      return error(res,400,'Invalid action.');
    }

    if (
      ['confirm','decline'].includes(action) &&
      req.user.actor !== 'advisor'
    ) {
      return error(
        res,
        403,
        'Advisor decision required.'
      );
    }

    const preparation = z.array(
      z.string().trim().min(1).max(1000)
    ).max(10).safeParse(
      req.body?.preparation ?? []
    );

    if (
      !preparation.success ||
      (
        action !== 'confirm' &&
        preparation.data.length
      )
    ) {
      return error(
        res,
        400,
        'Invalid preparation tasks.'
      );
    }

    const c = req.conversation;

    let a;

    await mongoose.connection.transaction(async session => {
      if (!await canAccessConversation(req.user,c)) {
        throw conflict();
      }

      const lock = await O.findOneAndUpdate(
        {advisorId: c.advisorId},
        {$inc: {revision: 1}},
        {session}
      );

      if (!lock) {
        throw conflict();
      }

      a = await A.findOne({
        _id: req.params.appointmentId,
        conversationId: c._id
      }).session(session);

      if (
        !a ||
        !['pending','confirmed'].includes(a.status) ||
        (
          ['confirm','decline'].includes(action) &&
          a.status !== 'pending'
        )
      ) {
        throw conflict();
      }

      if (
        action === 'cancel' &&
        a.status === 'pending' &&
        req.user.actor !== 'advising_student'
      ) {
        throw Object.assign(
          new Error(
            'Only the student can withdraw a pending appointment request.'
          ),
          {status: 403}
        );
      }

      if (
        action === 'confirm' ||
        action === 'reschedule'
      ) {
        const b = action === 'confirm'
          ? {
              termId: String(a.termId),
              date: localDate(a.start),
              start: a.start.toISOString()
            }
          : booking.parse(req.body.booking);

        const slot = await choose(
          c,
          b,
          session,
          a._id
        );

        if (!slot) {
          throw conflict();
        }

        a.start = slot.start;
        a.end = slot.end;
        a.termId = b.termId;

        a.status = action === 'confirm'
          ? 'confirmed'
          : 'pending';

      } else {
        a.status = action === 'cancel'
          ? 'cancelled'
          : 'declined';
      }

      a.calendarDirty = true;

      a.history.push({
        status: a.status,
        start: a.start,
        end: a.end,
        at: new Date()
      });

      await a.save({session});

      if (
        action === 'confirm' &&
        preparation.data.length
      ) {
        // Create preparation tasks sequentially
        // within the MongoDB transaction.
        const created = await T.create(
          preparation.data.map(description => ({
            conversationId: c._id,
            appointmentId: a._id,
            description,
            deadline: a.start
          })),
          {
            session,
            ordered: true
          }
        );

        for (const task of created) {
          await notify(
            c,
            req.user.actor,
            'TASK',
            task._id,
            String(task._id),
            session
          );
        }
      }

      if (action === 'reschedule') {
        await T.updateMany(
          {
            conversationId: c._id,
            appointmentId: a._id
          },
          {
            $set: {
              deadline: a.start
            }
          },
          {session}
        );
      }

      await notify(
        c,
        req.user.actor,
        ({
          confirm: 'APPOINTMENT_CONFIRMED',
          decline: 'APPOINTMENT_DECLINED',
          cancel: 'APPOINTMENT_CANCELLED',
          reschedule: 'APPOINTMENT_RESCHEDULED'
        })[action],
        a._id,
        `${a._id}:${a.history.length}`,
        session
      );
    });

    res.json({data: a});
  }
);

r.post(
  p+'/calendar-sync',
  csrf,
  student,
  conversation,
  async (req,res) => {
    const c = req.conversation;

    const config = googleConfig();

    const integration = await CalendarIntegration.findOne({
      studentId: c.studentId,
      provider: 'GOOGLE_CALENDAR',
      connectionStatus: 'CONNECTED'
    });

    if (!config || !integration) {
      return error(
        res,
        409,
        'Connect Google Calendar first.'
      );
    }

    const {refreshToken} = decryptCredentials(
      integration.encryptedOAuthCredentials,
      config.key
    );

    const {access_token: accessToken} =
      await refreshGoogleAccess({
        config,
        refreshToken
      });

    const rows = await A.find({
      conversationId: c._id,
      $or: [
        {status: 'confirmed'},
        {calendarDirty: true}
      ]
    });

    for (const a of rows) {
      if (!await canAccessConversation(req.user,c)) {
        return error(
          res,
          403,
          'Conversation unavailable.'
        );
      }

      const id = 'advising' + String(a._id);

      if (a.status === 'confirmed') {
        await upsertGoogleEvent({
          accessToken,
          event: {
            id,
            summary: 'Academic advising appointment',
            start: {
              dateTime: a.start.toISOString()
            },
            end: {
              dateTime: a.end.toISOString()
            }
          }
        });
      } else {
        await removeGoogleEvent({
          accessToken,
          eventId: id
        });
      }

      await A.updateOne(
        {
          _id: a._id,
          updatedAt: a.updatedAt
        },
        {
          $set: {
            calendarDirty: false
          }
        }
      );
    }

    res.json({
      data: {
        synced: rows.length
      }
    });
  }
);

r.get(p+'/tasks', conversation, async (req,res) => {
  res.json({
    data: await T.find({
      conversationId: req.conversation._id
    }).sort({deadline: 1}).lean()
  });
});

r.post(
  p+'/tasks',
  csrf,
  advisor,
  conversation,
  async (req,res) => {
    const v = z.object({
      description: z.string().trim().min(1).max(1000),
      deadline: z.string().datetime(),
      academicReference: z.enum([
        'SCHEDULE',
        'PREFERENCES',
        'GRADUATION_PLAN',
        'EXTRA_HOURS',
        'EXIT_EXAMS'
      ]).optional()
    }).strict().safeParse(req.body);

    if (
      !v.success ||
      Date.parse(v.data.deadline) <= Date.now()
    ) {
      return error(
        res,
        400,
        'Invalid task or deadline.'
      );
    }

    let t;

    await mongoose.connection.transaction(async session => {
      [t] = await T.create(
        [
          {
            conversationId: req.conversation._id,
            ...v.data
          }
        ],
        {session}
      );

      await notify(
        req.conversation,
        req.user.actor,
        'TASK',
        t._id,
        String(t._id),
        session
      );
    });

    res.status(201).json({data: t});
  }
);

r.post(
  p+'/tasks/:taskId/complete',
  csrf,
  student,
  conversation,
  async (req,res) => {
    if (!oid(req.params.taskId)) {
      return error(res,400,'Invalid task.');
    }

    const v = z.object({
      completed: z.boolean().default(true)
    }).strict().safeParse(req.body ?? {});

    if (!v.success) {
      return error(
        res,
        400,
        'Invalid task status.'
      );
    }

    let t;

    await mongoose.connection.transaction(async session => {
      const filter = {
        _id: req.params.taskId,
        conversationId: req.conversation._id
      };

      const existing = await T.findOne(
        filter
      ).session(session);

      if (
        existing?.appointmentId &&
        !await A.exists({
          _id: existing.appointmentId,
          conversationId: req.conversation._id,
          status: {
            $in: ['pending','confirmed']
          }
        }).session(session)
      ) {
        throw conflict();
      }

      t = await T.findOneAndUpdate(
        {
          ...filter,
          completedAt: v.data.completed
            ? null
            : {$ne: null}
        },
        {
          $set: {
            completedAt: v.data.completed
              ? new Date()
              : null
          }
        },
        {
          new: true,
          session
        }
      );

      if (t && v.data.completed) {
        await notify(
          req.conversation,
          req.user.actor,
          'TASK_COMPLETE',
          t._id,
          `${t._id}:complete`,
          session
        );
      }

      if (!t) {
        t = await T.findOne(filter).session(session);
      }
    });

    if (!t) {
      return error(
        res,
        404,
        'Task unavailable.'
      );
    }

    res.json({data: t});
  }
);