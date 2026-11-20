import { z } from "zod";

const empty = z.strictObject({});

const integerQuery = (max, fallback) =>
  z
    .string()
    .regex(/^[1-9]\d*$/)
    .transform(Number)
    .pipe(z.number().int().max(max))
    .default(fallback);

const financialFilterQuery =
  z.strictObject({
    search: z
      .string()
      .trim()
      .max(200)
      .default(""),

    fromDate: z
      .string()
      .trim()
      .default(""),

    toDate: z
      .string()
      .trim()
      .default(""),

    settlementOption: z
      .enum([
        "",
        "WALLET",
        "PAYMENT_GATEWAY",
        "DEFERRED_CHARGE",
        "NEXT_UNIVERSITY_INSTALLMENT",
      ])
      .transform((value) => value === "DEFERRED_CHARGE" ? "NEXT_UNIVERSITY_INSTALLMENT" : value)
      .default(""),

    status: z
      .enum([
        "",
        "PENDING",
        "SUCCEEDED",
        "FAILED",
        "CANCELLED",
      ])
      .default(""),
  });

export const myFinancialHistorySchema =
  z.strictObject({
    params: empty,

    query: z.strictObject({
      page: integerQuery(100000, 1),
      pageSize: integerQuery(100, 20),
      search: z.string().trim().max(100).default(""),
      recordType: z.enum([
        "", "PAYMENT_ATTEMPT", "DEFERRED_CHARGE", "REFUND", "DEFERRED_CHARGE_CANCELLATION",
      ]).default(""),
      status: z.enum(["", "PENDING", "SUCCEEDED", "FAILED", "CANCELLED"]).default(""),
      settlementOption: z.enum([
        "", "WALLET", "PAYMENT_GATEWAY", "NEXT_UNIVERSITY_INSTALLMENT",
      ]).default(""),
      academicTermId: z.union([z.literal(""), z.string().regex(/^[0-9a-f]{24}$/i)]).default(""),
      fromDate: z.string().trim().max(10).default(""),
      toDate: z.string().trim().max(10).default(""),
      sortBy: z.enum(["date", "amount"]).default("date"),
      sortOrder: z.enum(["asc", "desc"]).default("desc"),
    }),

    body: empty,
  });

export const allFinancialRecordsSchema =
  z.strictObject({
    params: empty,

    query: z.strictObject({
      page: integerQuery(100000, 1),
      pageSize: integerQuery(100, 20),

      ...financialFilterQuery.shape,
    }),

    body: empty,
  });

/*
 * Requirement 127:
 * Coordinator/Admin exports all financial records
 * matching the currently applied filters.
 *
 * No pagination is used for export.
 */
export const exportFinancialRecordsSchema =
  z.strictObject({
    params: empty,

    query: financialFilterQuery,

    body: empty,
  });

export const financialRecordDetailsSchema =
  z.strictObject({
    params: z.strictObject({
      recordId: z
        .string()
        .trim()
        .min(1),
    }),

    query: empty,

    body: empty,
  });

export const reverseFinancialRecordSchema =
  z.strictObject({
    params: z.strictObject({
      recordId: z
        .string()
        .trim()
        .min(1),
    }),

    query: empty,

    body: z.strictObject({
      reason: z
        .string()
        .trim()
        .min(3)
        .max(500),
    }),
  });