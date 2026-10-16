
import test, { mock } from "node:test";
import assert from "node:assert/strict";
import express from "express";

import pendingWorkRoutes from "./pendingWorkRoutes.js";
import { User } from "../models/User.js";
import { Student } from "../models/Student.js";
import { SlotChangeRequest } from "../models/SlotChangeRequest.js";
import { SwapRequest } from "../models/SwapRequest.js";
import { ExtraHoursRequest } from "../models/ExtraHoursRequest.js";
import { MandatoryCourseRemovalRequest } from "../models/MandatoryCourseRemovalRequest.js";
import { ExitExamRequest } from "../models/ExitExamRequest.js";

const coordinatorId = "507f1f77bcf86cd799439011";

async function requestApp(path, user = null) {
  const app = express();

  // Test-only session injection.
  // The production route still uses the real auth middleware.
  app.use((req, _res, next) => {
    req.session = user
      ? { userId: coordinatorId }
      : {};
    next();
  });

  app.use("/api/coordinator/pending-work", pendingWorkRoutes);

  const server = app.listen(0);

  try {
    await new Promise((resolve) => {
      if (server.listening) resolve();
      else server.once("listening", resolve);
    });

    const { port } = server.address();

    const response = await fetch(
      `http://127.0.0.1:${port}${path}`,
    );

    return {
      status: response.status,
      body: await response.json(),
    };
  } finally {
    await new Promise((resolve) => {
      server.close(resolve);
    });
  }
}

function mockAccount(role) {
  mock.method(User, "findById", () => ({
    select: () => ({
      lean: async () => ({
        _id: coordinatorId,
        fullName: "Test User",
        gucEmail: "test@guc.edu.eg",
        role,
        accountStatus: "ACTIVE",
      }),
    }),
  }));
}

test.afterEach(() => {
  mock.restoreAll();
});

test("Rejects unauthenticated requests with 401", async () => {
  const result = await requestApp(
    "/api/coordinator/pending-work",
  );

  assert.equal(result.status, 401);
  assert.equal(result.body.error.code, "UNAUTHENTICATED");
});

test("Rejects administrators with 403", async () => {
  mockAccount("ADMINISTRATOR");

  const result = await requestApp(
    "/api/coordinator/pending-work",
    true,
  );

  assert.equal(result.status, 403);
  assert.equal(result.body.error.code, "FORBIDDEN");
});

test("Rejects invalid query parameters", async () => {
  mockAccount("COORDINATOR");

  const result = await requestApp(
    "/api/coordinator/pending-work?studentType=INVALID",
    true,
  );

  assert.equal(result.status, 400);
  assert.equal(result.body.error.code, "VALIDATION_ERROR");
});

test("Rejects unsupported request types", async () => {
  mockAccount("COORDINATOR");

  const result = await requestApp(
    "/api/coordinator/pending-work?requestType=unknown",
    true,
  );

  assert.equal(result.status, 400);
});

test("Allows a coordinator to retrieve an empty dashboard", async () => {
  mockAccount("COORDINATOR");

  mock.method(Student, "aggregate", async (pipeline) => {
    const facet = pipeline.at(-1)?.$facet;

    if (facet?.byStudentType) {
      return [{
        byStudentType: [],
        byAdvisor: [],
        byRequestType: [],
      }];
    }

    return [{
      data: [],
      count: [],
    }];
  });

  const result = await requestApp(
    "/api/coordinator/pending-work?page=1&pageSize=20",
    true,
  );

  assert.equal(result.status, 200);

  assert.deepEqual(result.body.data, []);

  assert.deepEqual(result.body.meta, {
    page: 1,
    pageSize: 20,
    total: 0,
    totalPages: 0,
  });

  assert.deepEqual(result.body.groups, {
    byStudentType: [],
    byAdvisor: [],
    byRequestType: [],
  });

  assert.equal(Student.aggregate.mock.calls.length, 2);
});


test("Returns student details, pending requests and grouping summaries", async () => {
  mockAccount("COORDINATOR");

  const studentId = "507f1f77bcf86cd799439012";

  mock.method(Student, "aggregate", async (pipeline) => {
    const facet = pipeline.at(-1)?.$facet;

    if (facet?.byStudentType) {
      return [{
        byStudentType: [{
          _id: "ADVISING",
          studentCount: 1,
          pendingRequestCount: 1,
        }],
        byAdvisor: [{
          _id: null,
          studentCount: 1,
          pendingRequestCount: 1,
        }],
        byRequestType: [{
          _id: "slot_change",
          studentCount: 1,
          pendingRequestCount: 1,
        }],
      }];
    }

    return [{
      data: [{
        _id: studentId,
        studentNumber: "1001",
        studentType: "ADVISING",
        major: "CS",
        currentSemester: 5,
        academicStanding: "good_academic_standing",
        assignedAdvisorId: null,
        workflowStatus: "draft",
        blockingStep: "ADVISOR_REVIEW_REQUIRED",
        workflowLastUpdatedAt: new Date("2026-10-10"),
        studentUser: {
          fullName: "Test Student",
          gucEmail: "test@student.guc.edu.eg",
          accountStatus: "ACTIVE",
        },
        advisor: null,
      }],
      count: [{ total: 1 }],
    }];
  });

  const requestModels = [
    SwapRequest,
    SlotChangeRequest,
    ExtraHoursRequest,
    MandatoryCourseRemovalRequest,
    ExitExamRequest,
  ];

  for (const Model of requestModels) {
    mock.method(Model, "find", () => ({
      lean: async () =>
        Model === SlotChangeRequest
          ? [{
              _id: "507f1f77bcf86cd799439013",
              studentId,
              status: "PENDING",
              submittedAt: new Date("2026-10-11"),
            }]
          : [],
    }));
  }

  const result = await requestApp(
    "/api/coordinator/pending-work?page=1&pageSize=20",
    true,
  );

  assert.equal(result.status, 200);
  assert.equal(result.body.data.length, 1);

  const student = result.body.data[0];

  assert.equal(student.studentNumber, "1001");
  assert.equal(student.studentType, "ADVISING");
  assert.equal(student.workflowStatus, "draft");
  assert.equal(student.pendingRequestCount, 1);

  assert.equal(student.requests.length, 1);
  assert.equal(student.requests[0].requestType, "slot_change");
  assert.equal(student.requests[0].isPending, true);

  assert.equal(result.body.meta.total, 1);

  assert.deepEqual(result.body.groups.byRequestType, [{
    key: "slot_change",
    studentCount: 1,
    pendingRequestCount: 1,
  }]);
});
