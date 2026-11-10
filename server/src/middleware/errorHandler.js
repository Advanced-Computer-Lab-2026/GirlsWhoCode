export function errorHandler(error, _req, res, _next) {
  console.error(error);

  const candidateStatus =
    error.status ?? error.statusCode;

  const status =
    Number.isInteger(candidateStatus) &&
    candidateStatus >= 400 &&
    candidateStatus <= 599
      ? candidateStatus
      : 500;

  const code =
    typeof error.code === "string"
      ? error.code
      : "INTERNAL_SERVER_ERROR";

  const message =
    status !== 500 &&
    typeof error.message === "string"
      ? error.message
      : "An unexpected error occurred.";

  return res.status(status).json({
    error: {
      code,
      message,
      ...(error.errors
        ? { errors: error.errors }
        : {}),
    },
  });
}