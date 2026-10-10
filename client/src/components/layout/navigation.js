import {
    Bell,
    BookOpen,
    CalendarDays,
    CircleUserRound,
    ClipboardList,
    FileText,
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
            to: '/student/wallet',
            label: 'Wallet',
            icon: WalletCards,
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
            to: '/student/wallet',
            label: 'Wallet',
            icon: WalletCards,
        },
    ],

    ADVISOR: [
        {
            to: '/advisor/students',
            label: 'Advising Students',
            icon: Users,
        },
    ],

    COORDINATOR: [
        {
            to: '/coordinator/students',
            label: 'Students',
            icon: Users,
        },
        {
            to: '/coordinator/advisors/add',
            label: 'Add Advisor',
            icon: UserRoundCog,
        },
        {
            to: '/coordinator/advisors/remove',
            label: 'Remove Advisor',
            icon: UserRoundCog,
        },
        {
            to: '/coordinator/advisors/assign',
            label: 'Assign Advisor',
            icon: UserRoundCog,
        },
        {
            to: '/coordinator/student-group-assignment',
            label: 'Student Group Assignment',
            icon: LayoutList,
        },
        {
            to: '/coordinator/standard-schedule-templates',
            label: 'Standard Schedule Templates',
            icon: CalendarDays,
        },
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
    ],
};

export const sharedNavigation = [
    {
        to: '/notifications',
        label: 'Notifications',
        icon: Bell,
    },
];