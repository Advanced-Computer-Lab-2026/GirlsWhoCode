import {
    ArrowRightLeft,
    Bell,
    BookOpen,
    CalendarDays,
    ClipboardList,
    Clock3,
    FileText,
    FileCheck2,
    Flag,
    GraduationCap,
    Coffee,
    House,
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
        to: '/student/guc-futures',
        label: 'GUC Futures',
        icon: Coffee,
    },
    { to: '/student/teamup', label: 'TeamUp', icon: Users },
    { to: '/student/mochi-world', label: "Mochi's World", icon: Clock3 },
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
        to: '/student/scheduling-preferences',
        label: 'Scheduling Preferences',
        icon: ClipboardList,
    },
    {
        to: '/student/graduation-plan',
        label: 'Graduation Plan',
        icon: GraduationCap,
    },
    {
        to: '/student/extra-hours',
        label: 'Extra Hours',
        icon: ClipboardList,
    },
    {
        to: '/student/guc-futures',
        label: 'GUC Futures',
        icon: Coffee,
    },
    { to: '/student/teamup', label: 'TeamUp', icon: Users },
    { to: '/student/mochi-world', label: "Mochi's World", icon: Clock3 },
],


    ADVISOR: [
        { to: "/advisor/home", label: "Home", icon: House },
        { to: '/advisor/guc-futures', label: 'GUC Futures', icon: Coffee },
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
            to: '/advisor/slot-change-requests',
            label: 'Slot-Change Requests',
            icon: ArrowRightLeft,
        },
    ],

    COORDINATOR: [
        { to: '/coordinator/home', label: 'Home', icon: House },
        { to: '/coordinator/students', label: 'Students', icon: Users },

        { to: '/coordinator/slot-change-requests', label: 'Slot Change', icon: ArrowRightLeft, group: 'Requests' },
        { to: '/coordinator/mandatory-course-removals', label: 'Course Removal', icon: BookOpen, group: 'Requests' },
        { to: '/coordinator/extra-hours', label: 'Extra Hours', icon: ClipboardList, group: 'Requests' },
        { to: '/coordinator/community-library', label: 'Community Library', icon: Flag, group: 'Requests' },

        { to: '/coordinator/student-group-assignment', label: 'Group Assignment', icon: LayoutList, group: 'Scheduling' },
        { to: '/coordinator/standard-schedule-templates', label: 'Schedule Templates', icon: CalendarDays, group: 'Scheduling' },
        { to: '/coordinator/schedule-activity-history', label: 'Schedule History', icon: ClipboardList, group: 'Scheduling' },

        { to: '/coordinator/exit-exams', label: 'Exit Exams', icon: FileCheck2, group: 'Graduation' },
        { to: '/coordinator/graduation-plans', label: 'Graduation Plans', icon: GraduationCap, group: 'Graduation' },
        { to: '/coordinator/guc-futures', label: 'GUC Futures', icon: Coffee, group: 'Graduation' },

        { to: '/coordinator/advisors', matchPrefix: '/coordinator/advisors', label: 'Advisor Management', icon: UserRoundCog },
        { to: '/coordinator/extra-hours-financial-records', label: 'Financial Records', icon: WalletCards },
    ],

    ADMINISTRATOR: [
        {
            to: '/admin/guc-futures',
            label: 'GUC Futures',
            icon: Coffee,
        },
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
