export function errorHandler(error, _req, res, _next) {
  console.error(error);

  const status =
    Number.isInteger(error.status) &&
    error.status >= 400 &&
    error.status <= 599
      ? error.status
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
    },
  });
}