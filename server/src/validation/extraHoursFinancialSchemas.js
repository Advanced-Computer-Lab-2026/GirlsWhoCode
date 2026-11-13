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
      ])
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
    }),

    body: empty,
  });

export const allFinancialRecordsSchema =
  z.strictObject({
    params: empty,

    query: z.strictObject({
      page: integerQuery(100000, 1),
      pageSize: integerQuery(100, 20),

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
        ])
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