import {
    ArrowRightLeft,
    Bell,
    BookOpen,
    CalendarDays,
    CircleUserRound,
    ClipboardList,
    FileText,
    FileCheck2,
    GraduationCap,
    LayoutList,
    UserRoundCog,
    Users,
    WalletCards,
} from 'lucide-react';

export const navigationByRole = {
    NORMAL_STUDENT: [
    {
        to: '/student/schedule',
        label: 'My Schedule',
        icon: CalendarDays,
    },
    {
        to: '/student/registered-courses',
        label: 'Registered Courses',
        icon: BookOpen,
    },
    {
        to: '/student/swap-requests',
        label: 'Swap Requests',
        icon: ArrowRightLeft,
    },
],

    ADVISING_STUDENT: [
        {
            to: '/student/academic-records',
            label: 'Academic Records',
            icon: FileText,
        },
        {
            to: '/student/schedule',
            label: 'My Schedule',
            icon: CalendarDays,
        },
        {
            to: '/student/registered-courses',
            label: 'Registered Courses',
            icon: BookOpen,
        },
        {
            to: '/student/scheduling-preferences',
            label: 'Scheduling Preferences',
            icon: ClipboardList,
        },
        {
            to: '/student/my-assigned-advisor',
            label: 'My Advisor',
            icon: CircleUserRound,
        },
        {
            to: '/student/graduation-plan',
            label: 'Graduation Plan',
            icon: GraduationCap,
        },
        {
            to: '/student/exit-exams',
            label: 'Exit Exams',
            icon: FileCheck2,
        },
        {
            to: '/student/extra-hours',
            label: 'Extra Hours',
            icon: ClipboardList,
        },
        {
            to: '/student/wallet',
            label: 'Wallet',
            icon: WalletCards,
        },
        {
  to: "/student/extra-hours-financial-history",
  label: "Financial History",
  icon: WalletCards,
},
    ],

    ADVISOR: [
        { to: '/advisor/extra-hours', label: 'Extra Hours', icon: ClipboardList },
        {
            to: '/advisor/students',
            label: 'Advising Students',
            icon: Users,
        },
        {
            to: '/advisor/graduation-plans',
            label: 'Graduation Plans',
            icon: GraduationCap,
        },
        {
            to: '/advisor/bachelor-project',
            label: 'Bachelor Project',
            icon: BookOpen,
        },
        {
            to: '/advisor/slot-change-requests',
            label: 'Slot-Change Requests',
            icon: ArrowRightLeft,
        },
    ],

    COORDINATOR: [
        { to: '/coordinator/pending-work', label: 'Pending Work', icon: ClipboardList, group: 'Student Affairs' },
        { to: '/coordinator/students', label: 'Students', icon: Users, group: 'Student Affairs' },

        { to: '/coordinator/slot-change-requests', label: 'Slot Change', icon: ArrowRightLeft, group: 'Requests' },
        { to: '/coordinator/mandatory-course-removals', label: 'Course Removal', icon: BookOpen, group: 'Requests' },
        { to: '/coordinator/extra-hours', label: 'Extra Hours', icon: ClipboardList, group: 'Requests' },

        { to: '/coordinator/student-group-assignment', label: 'Group Assignment', icon: LayoutList, group: 'Scheduling' },
        { to: '/coordinator/standard-schedule-templates', label: 'Schedule Templates', icon: CalendarDays, group: 'Scheduling' },
        { to: '/coordinator/schedule-activity-history', label: 'Schedule History', icon: ClipboardList, group: 'Scheduling' },

        { to: '/coordinator/exit-exams', label: 'Exit Exams', icon: FileCheck2, group: 'Graduation' },
        { to: '/coordinator/graduation-plans', label: 'Graduation Plans', icon: GraduationCap, group: 'Graduation' },
        { to: '/coordinator/bachelor-project', label: 'Bachelor Project', icon: BookOpen, group: 'Graduation' },

        { to: '/coordinator/advisors/add', matchPrefix: '/coordinator/advisors', label: 'Advisor Management', icon: UserRoundCog, group: 'Other' },
        { to: '/coordinator/extra-hours-financial-records', label: 'Financial Records', icon: WalletCards, group: 'Other' },
    ],

    ADMINISTRATOR: [
        {
            to: '/admin/students',
            label: 'Students',
            icon: Users,
        },
        {
            to: '/admin/academic-terms',
            label: 'Academic Terms',
            icon: CalendarDays,
        },
        {
            to: '/admin/courses',
            label: 'Courses',
            icon: BookOpen,
        },
        {
            to: '/admin/course-offerings/view',
            label: 'Course Offerings',
            icon: GraduationCap,
        },
        {
        to: "/admin/schedule-activity-history",
        label: "Schedule History",
        icon: ClipboardList,
        },
        {
  to: "/admin/extra-hours-financial-records",
  label: "Financial Records",
  icon: WalletCards,
},
    ],
};

export const sharedNavigation = [
    {
        to: '/notifications',
        label: 'Notifications',
        icon: Bell,
    },
];
