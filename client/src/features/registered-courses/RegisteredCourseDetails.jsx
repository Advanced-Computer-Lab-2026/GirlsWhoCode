import { SkeletonLine } from '@/components/shared/ApprovedSkeletons.jsx';
import { Tabs } from "@base-ui/react/tabs";
import { BookOpen, FlaskConical, Users } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

const SLOT_TABS = [
  { type: "LECTURE", label: "Lecture", Icon: BookOpen },
  { type: "TUTORIAL", label: "Tutorial", Icon: Users },
  { type: "LAB", label: "Lab", Icon: FlaskConical },
];

export default function RegisteredCourseDetails({
  courseDetails,
  loading,
  onClose,
  inline = false,
  showSlotTabs = false,
}) {
  if (loading) {
    return (
      <Card role="status" aria-busy="true" aria-label="Loading course details">
        <span className="sr-only">Loading course details…</span>
        <CardHeader><SkeletonLine width="12ch" height={20} /><SkeletonLine width="65%" /></CardHeader>
        <CardContent className="space-y-4">
          {showSlotTabs && <div className="flex gap-3">{SLOT_TABS.map(({ type }) => <SkeletonLine key={type} width="8ch" height={30} />)}</div>}
          {Array.from({ length: 2 }, (_, i) => <div className="rounded-md border p-4 space-y-2" key={i}><SkeletonLine width="10ch" height={16} /><div className="grid gap-2 md:grid-cols-2">{Array.from({ length: 4 }, (_, j) => <SkeletonLine key={j} width="70%" />)}</div></div>)}
        </CardContent>
      </Card>
    );
  }

  if (!courseDetails) {
    return null;
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between gap-4">
          <div>
            <CardTitle>
              {courseDetails.course?.code ?? "Course Details"}
            </CardTitle>

            <p className="mt-1 text-sm text-muted-foreground">
              {courseDetails.course?.name ?? ""}
            </p>
          </div>

          {!inline && <Button
            type="button"
            variant="outline"
            onClick={onClose}
          >
            Close
          </Button>}
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {showSlotTabs ? (
          <Tabs.Root defaultValue={SLOT_TABS[0].type} className="space-y-4">
            <Tabs.List className="academic-records-tabs registered-course-slot-tabs pb-1" aria-label="Assigned session types">
              {SLOT_TABS.map(({ type, label, Icon }) => (
                <Tabs.Tab
                  key={type}
                  value={type}
                  className={({ active }) => `academic-records-tab registered-course-slot-tab${active ? " academic-records-tab--active" : ""}`}
                >
                  <Icon size={16} aria-hidden="true" />
                  <span>{label}</span>
                </Tabs.Tab>
              ))}
            </Tabs.List>
            {SLOT_TABS.map(({ type }) => (
              <Tabs.Panel key={type} value={type} className="space-y-4">
                <AssignedSlots slots={courseDetails.assignedSlots?.filter((slot) => slot.type === type)} />
              </Tabs.Panel>
            ))}
          </Tabs.Root>
        ) : (
          <AssignedSlots slots={courseDetails.assignedSlots} />
        )}
      </CardContent>
    </Card>
  );
}

function AssignedSlots({ slots }) {
  if (!slots?.length) {
    return (
      <p className="text-sm text-muted-foreground">
        No assigned lecture, tutorial, or lab slots found.
      </p>
    );
  }

  return slots.map((slot) => (
    <div
      key={slot._id}
      className="rounded-md border p-4"
    >
      <div className="font-medium">
        {slot.type
          ? String(slot.type)
              .split(/[_\s]+/)
              .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
              .join(' ')
          : 'Slot'}
      </div>

      <div className="mt-2 grid gap-2 text-sm md:grid-cols-2">
        <p>
          <span className="font-medium">
            Group:
          </span>{" "}
          {slot.groupNumber}
        </p>

        <p>
          <span className="font-medium">
            Day:
          </span>{" "}
          {slot.day}
        </p>

        <p>
          <span className="font-medium">
            Time:
          </span>{" "}
          {slot.startTime} - {slot.endTime}
        </p>

        <p>
          <span className="font-medium">
            Room:
          </span>{" "}
          {slot.room}
        </p>
      </div>
    </div>
  ));
}
