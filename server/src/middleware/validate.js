export function validateBody(schema) {
  return (req, res, next) => {
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'Invalid request payload.',
        details: parsed.error.flatten().fieldErrors,
      });
    }
    req.validatedBody = parsed.data;
    return next();
  };
}
